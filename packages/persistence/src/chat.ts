import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { and, asc, desc, eq, gt, isNotNull, isNull, max, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type { ActivityKind, AgentRun, ChatActivity, ChatEffort, ChatMessage, ChatModel, ChatRole, ChatSession, ChatThread } from '../../domain/src/chat.ts';
import type { Harness, RunErrorKind } from '../../domain/src/runtimes.ts';
import { TaskError } from '../../domain/src/tasks.ts';
import * as schema from './schema.ts';

const TITLE_LENGTH = 80;
const ACTIVITY_LIMIT = 300;
const iso = (value: Date | null) => value ? value.toISOString() : null;
const sessionDTO = ({ runtimeSessionId: _c, sessionStarted: _s, titled: _t, createdBy: _b, ...row }: typeof schema.chatSession.$inferSelect): ChatSession =>
  ({ ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() });
const runDTO = ({ sessionId: _s, externalRef: _r, initiatedBy: _i, ...row }: typeof schema.chatRun.$inferSelect): AgentRun =>
  ({ ...row, agentKey: row.agentKey as AgentRun['agentKey'], startedAt: row.startedAt.toISOString(), finishedAt: iso(row.finishedAt) });
const messageDTO = ({ sessionId: _s, seq: _q, ...row }: typeof schema.chatMessage.$inferSelect): ChatMessage =>
  ({ ...row, createdAt: row.createdAt.toISOString() });
const activityDTO = ({ sessionId: _s, seq: _q, ...row }: typeof schema.chatActivity.$inferSelect): ChatActivity =>
  ({ ...row, createdAt: row.createdAt.toISOString() });

export interface BegunRun {
  sessionId: string; harness: Harness; agentKey: string; effort: ChatEffort | null; runId: string;
  /** Runtime-side session to resume, when that runtime already holds this conversation. */
  runtimeSessionId: string | null; resume: boolean;
  /** Chat messages this runtime session has not seen yet (oldest first), excluding the new message. */
  unseen: Pick<ChatMessage, 'role' | 'body'>[];
}

/** A person in the organization they are acting in. */
export interface Owner { id: string; organizationId: string }

export function createChatStore(sqlite: Database.Database, db: BetterSQLite3Database<typeof schema>) {
  /** Sessions are private to their creator; other users get the same 404 as a missing session. */
  /** Sessions are private to their creator, inside the organization they were created in. */
  function owned(id: string, owner: Owner) {
    const row = db.select().from(schema.chatSession)
      .where(and(eq(schema.chatSession.id, id), eq(schema.chatSession.createdBy, owner.id), eq(schema.chatSession.organizationId, owner.organizationId))).get();
    if (!row) throw new TaskError(404, 'Chat session not found');
    return row;
  }
  const lastSeq = (sessionId: string) => db.select({ seq: max(schema.chatMessage.seq) }).from(schema.chatMessage)
    .where(eq(schema.chatMessage.sessionId, sessionId)).get()?.seq ?? 0;
  const runtimeKey = (run: Pick<BegunRun, 'sessionId' | 'agentKey' | 'harness'>) => and(
    eq(schema.chatRuntimeSession.sessionId, run.sessionId), eq(schema.chatRuntimeSession.agentKey, run.agentKey),
    eq(schema.chatRuntimeSession.harness, run.harness));

  function append(sessionId: string, role: ChatRole, body: string, runId: string | null, authorId: string | null, now: Date) {
    sqlite.transaction(() => {
      db.insert(schema.chatMessage).values({ id: randomUUID(), sessionId, seq: lastSeq(sessionId) + 1, role, authorId, runId, body, createdAt: now }).run();
      db.update(schema.chatSession).set({ updatedAt: now }).where(eq(schema.chatSession.id, sessionId)).run();
    }).immediate();
  }

  return {
    create(input: { agentKey: string; harness: Harness; model: ChatModel; effort: ChatEffort | null; projectKey?: string | null; owner: Owner; now: Date }): ChatSession {
      return sessionDTO(db.insert(schema.chatSession).values({
        id: randomUUID(), organizationId: input.owner.organizationId, agentKey: input.agentKey, title: 'New session', harness: input.harness, model: input.model, effort: input.effort, projectKey: input.projectKey ?? null,
        createdBy: input.owner.id, createdAt: input.now, updatedAt: input.now,
      }).returning().get()!);
    },
    list(owner: Owner): ChatSession[] {
      return db.select().from(schema.chatSession).where(and(eq(schema.chatSession.createdBy, owner.id), eq(schema.chatSession.organizationId, owner.organizationId)))
        .orderBy(desc(schema.chatSession.updatedAt), sql`chat_session.rowid DESC`).all().map(sessionDTO);
    },
    thread(id: string, owner: Owner): ChatThread {
      const session = owned(id, owner);
      return {
        session: sessionDTO(session),
        messages: db.select().from(schema.chatMessage).where(eq(schema.chatMessage.sessionId, id))
          .orderBy(asc(schema.chatMessage.seq)).all().map(messageDTO),
        runs: db.select().from(schema.chatRun).where(eq(schema.chatRun.sessionId, id))
          .orderBy(asc(schema.chatRun.startedAt), sql`chat_run.rowid`).all().map(runDTO),
        activity: db.select().from(schema.chatActivity).where(eq(schema.chatActivity.sessionId, id))
          .orderBy(desc(schema.chatActivity.seq)).limit(ACTIVITY_LIMIT).all().reverse().map(activityDTO),
      };
    },
    /**
     * Atomically records the human message and the agent run; one active run per session. The agent and runtime
     * may change on any message: each (agent, runtime) keeps its own CLI session and receives what it has not seen.
     */
    begin(input: { id: string; agentKey: string; harness: Harness; presetSession: boolean; model: ChatModel; effort: ChatEffort | null; projectKey?: string | null; actor: Owner; body: string; now: Date }): BegunRun {
      return sqlite.transaction(() => {
        const session = owned(input.id, input.actor);
        const active = db.select({ id: schema.chatRun.id }).from(schema.chatRun).where(and(
          eq(schema.chatRun.sessionId, session.id), eq(schema.chatRun.status, 'running'), isNull(schema.chatRun.parentRunId),
        )).get();
        if (active) throw new TaskError(409, 'The agent is already working in this session');
        const title = session.titled ? {} : { title: input.body.replace(/\s+/g, ' ').trim().slice(0, TITLE_LENGTH), titled: true };
        db.update(schema.chatSession).set({ agentKey: input.agentKey, harness: input.harness, model: input.model, effort: input.effort, ...input.projectKey !== undefined ? { projectKey: input.projectKey } : {}, ...title })
          .where(eq(schema.chatSession.id, session.id)).run();
        const key = { sessionId: session.id, agentKey: input.agentKey, harness: input.harness };
        let runtime = db.select().from(schema.chatRuntimeSession).where(runtimeKey(key)).get();
        if (!runtime) {
          runtime = db.insert(schema.chatRuntimeSession).values({ ...key, runtimeSessionId: input.presetSession ? randomUUID() : null }).returning().get()!;
        }
        const unseen = db.select({ role: schema.chatMessage.role, body: schema.chatMessage.body }).from(schema.chatMessage)
          .where(and(eq(schema.chatMessage.sessionId, session.id), gt(schema.chatMessage.seq, runtime.syncedSeq)))
          .orderBy(asc(schema.chatMessage.seq)).all();
        const runId = randomUUID();
        db.insert(schema.chatRun).values({
          id: runId, sessionId: session.id, agentKey: input.agentKey, harness: input.harness, model: input.model, effort: input.effort, origin: 'selected',
          status: 'running', initiatedBy: input.actor.id, startedAt: input.now,
        }).run();
        append(session.id, 'user', input.body, runId, input.actor.id, input.now);
        return {
          ...key, effort: input.effort, runId, unseen,
          runtimeSessionId: runtime.runtimeSessionId, resume: runtime.started && runtime.runtimeSessionId !== null,
        };
      }).immediate();
    },
    append,
    activity(run: Pick<BegunRun, 'sessionId' | 'runId'>, agent: 'ceo' | 'worker', text: string, now: Date, kind: ActivityKind = 'tool') {
      sqlite.transaction(() => {
        const last = db.select({ seq: max(schema.chatActivity.seq) }).from(schema.chatActivity).where(eq(schema.chatActivity.sessionId, run.sessionId)).get()?.seq ?? 0;
        db.insert(schema.chatActivity).values({ id: randomUUID(), sessionId: run.sessionId, runId: run.runId, seq: last + 1, agent, kind, text: text.slice(0, kind === 'thinking' ? 20_000 : kind === 'output' ? 4000 : 400), createdAt: now }).run();
      }).immediate();
    },
    /** Records that the runtime session exists; CLIs that assign their own id report it here. */
    markSessionStarted(run: Pick<BegunRun, 'sessionId' | 'agentKey' | 'harness'>, runtimeSessionId?: string) {
      db.update(schema.chatRuntimeSession).set({ started: true, ...(runtimeSessionId ? { runtimeSessionId } : {}) }).where(runtimeKey(run)).run();
    },
    startDelegation(parent: BegunRun, input: { ref: string; agentKey: string; description: string; model: string; origin: 'inherited'; now: Date }) {
      const run = db.select().from(schema.chatRun).where(eq(schema.chatRun.id, parent.runId)).get()!;
      db.insert(schema.chatRun).values({
        id: randomUUID(), sessionId: parent.sessionId, parentRunId: parent.runId, externalRef: input.ref,
        agentKey: input.agentKey, harness: run.harness, model: input.model, effort: run.effort, origin: input.origin, status: 'running',
        description: input.description, initiatedBy: run.initiatedBy, startedAt: input.now,
      }).run();
    },
    /** Returns true when a matching running delegation was finished. */
    finishDelegation(parentRunId: string, ref: string, succeeded: boolean, now: Date): boolean {
      return db.update(schema.chatRun).set({ status: succeeded ? 'succeeded' : 'failed', error: succeeded ? null : 'Delegation failed', finishedAt: now })
        .where(and(eq(schema.chatRun.parentRunId, parentRunId), eq(schema.chatRun.externalRef, ref), eq(schema.chatRun.status, 'running'))).run().changes > 0;
    },
    /** Ends the run; a started runtime session has now seen every message of the chat session. */
    finish(run: BegunRun, error: string | null, errorKind: RunErrorKind | null, now: Date, stopped = false) {
      sqlite.transaction(() => {
        db.update(schema.chatRun).set({ status: 'failed', error: 'Delegation did not finish before the CEO run ended', finishedAt: now })
          .where(and(eq(schema.chatRun.parentRunId, run.runId), eq(schema.chatRun.status, 'running'))).run();
        db.update(schema.chatRun).set({ status: error ? 'failed' : 'succeeded', error, errorKind: error ? errorKind : null, stopped, finishedAt: now })
          .where(eq(schema.chatRun.id, run.runId)).run();
        db.update(schema.chatRuntimeSession).set({ syncedSeq: lastSeq(run.sessionId) })
          .where(and(runtimeKey(run), eq(schema.chatRuntimeSession.started, true))).run();
      }).immediate();
    },
    /** Deletes a session with its messages, runs, activity and runtime-session links; never while a run is active. */
    remove(id: string, owner: Owner) {
      sqlite.transaction(() => {
        owned(id, owner);
        if (db.select({ id: schema.chatRun.id }).from(schema.chatRun).where(and(eq(schema.chatRun.sessionId, id), eq(schema.chatRun.status, 'running'))).get()) {
          throw new TaskError(409, 'Wait for the running agent to finish before deleting this session');
        }
        db.delete(schema.chatActivity).where(eq(schema.chatActivity.sessionId, id)).run();
        db.delete(schema.chatRuntimeSession).where(eq(schema.chatRuntimeSession.sessionId, id)).run();
        db.delete(schema.chatMessage).where(eq(schema.chatMessage.sessionId, id)).run();
        db.delete(schema.chatRun).where(and(eq(schema.chatRun.sessionId, id), isNotNull(schema.chatRun.parentRunId))).run();
        db.delete(schema.chatRun).where(eq(schema.chatRun.sessionId, id)).run();
        db.delete(schema.chatSession).where(eq(schema.chatSession.id, id)).run();
      }).immediate();
    },
    failInterrupted(now: Date) {
      db.update(schema.chatRun).set({ status: 'failed', error: 'Interrupted by an application restart', finishedAt: now })
        .where(eq(schema.chatRun.status, 'running')).run();
    },
  };
}
