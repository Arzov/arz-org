import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { and, asc, desc, eq, isNull, max, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type { AgentRun, ChatMessage, ChatModel, ChatRole, ChatSession, ChatThread } from '../../domain/src/chat.ts';
import { TaskError } from '../../domain/src/tasks.ts';
import * as schema from './schema.ts';

const TITLE_LENGTH = 80;
const iso = (value: Date | null) => value ? value.toISOString() : null;
const sessionDTO = ({ claudeSessionId: _c, sessionStarted: _s, titled: _t, createdBy: _b, ...row }: typeof schema.chatSession.$inferSelect): ChatSession =>
  ({ ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() });
const runDTO = ({ sessionId: _s, externalRef: _r, initiatedBy: _i, ...row }: typeof schema.chatRun.$inferSelect): AgentRun =>
  ({ ...row, agentKey: row.agentKey as AgentRun['agentKey'], startedAt: row.startedAt.toISOString(), finishedAt: iso(row.finishedAt) });
const messageDTO = ({ sessionId: _s, seq: _q, ...row }: typeof schema.chatMessage.$inferSelect): ChatMessage =>
  ({ ...row, createdAt: row.createdAt.toISOString() });

export interface BegunRun { sessionId: string; claudeSessionId: string; resume: boolean; runId: string; agentKey: string }

export function createChatStore(sqlite: Database.Database, db: BetterSQLite3Database<typeof schema>) {
  /** Sessions are private to their creator; other users get the same 404 as a missing session. */
  function owned(id: string, ownerId: string) {
    const row = db.select().from(schema.chatSession)
      .where(and(eq(schema.chatSession.id, id), eq(schema.chatSession.createdBy, ownerId))).get();
    if (!row) throw new TaskError(404, 'Chat session not found');
    return row;
  }

  function append(sessionId: string, role: ChatRole, body: string, runId: string | null, authorId: string | null, now: Date) {
    sqlite.transaction(() => {
      const last = db.select({ seq: max(schema.chatMessage.seq) }).from(schema.chatMessage)
        .where(eq(schema.chatMessage.sessionId, sessionId)).get()?.seq ?? 0;
      db.insert(schema.chatMessage).values({ id: randomUUID(), sessionId, seq: last + 1, role, authorId, runId, body, createdAt: now }).run();
      db.update(schema.chatSession).set({ updatedAt: now }).where(eq(schema.chatSession.id, sessionId)).run();
    }).immediate();
  }

  return {
    create(input: { agentKey: string; model: ChatModel; ownerId: string; now: Date }): ChatSession {
      return sessionDTO(db.insert(schema.chatSession).values({
        id: randomUUID(), agentKey: input.agentKey, title: 'New session', harness: 'claude', model: input.model,
        claudeSessionId: randomUUID(), createdBy: input.ownerId, createdAt: input.now, updatedAt: input.now,
      }).returning().get()!);
    },
    list(ownerId: string): ChatSession[] {
      return db.select().from(schema.chatSession).where(eq(schema.chatSession.createdBy, ownerId))
        .orderBy(desc(schema.chatSession.updatedAt), sql`chat_session.rowid DESC`).all().map(sessionDTO);
    },
    thread(id: string, ownerId: string): ChatThread {
      const session = owned(id, ownerId);
      return {
        session: sessionDTO(session),
        messages: db.select().from(schema.chatMessage).where(eq(schema.chatMessage.sessionId, id))
          .orderBy(asc(schema.chatMessage.seq)).all().map(messageDTO),
        runs: db.select().from(schema.chatRun).where(eq(schema.chatRun.sessionId, id))
          .orderBy(asc(schema.chatRun.startedAt), sql`chat_run.rowid`).all().map(runDTO),
      };
    },
    /** Atomically records the human message and the primary agent run; one active run per session. */
    begin(input: { id: string; model: ChatModel; actorId: string; body: string; now: Date }): BegunRun {
      return sqlite.transaction(() => {
        const session = owned(input.id, input.actorId);
        const active = db.select({ id: schema.chatRun.id }).from(schema.chatRun).where(and(
          eq(schema.chatRun.sessionId, session.id), eq(schema.chatRun.status, 'running'), isNull(schema.chatRun.parentRunId),
        )).get();
        if (active) throw new TaskError(409, 'The agent is already working in this session');
        const title = session.titled ? {} : { title: input.body.replace(/\s+/g, ' ').trim().slice(0, TITLE_LENGTH), titled: true };
        db.update(schema.chatSession).set({ model: input.model, ...title }).where(eq(schema.chatSession.id, session.id)).run();
        const runId = randomUUID();
        db.insert(schema.chatRun).values({
          id: runId, sessionId: session.id, agentKey: session.agentKey, harness: 'claude', model: input.model, origin: 'selected',
          status: 'running', initiatedBy: input.actorId, startedAt: input.now,
        }).run();
        append(session.id, 'user', input.body, runId, input.actorId, input.now);
        return { sessionId: session.id, claudeSessionId: session.claudeSessionId, resume: session.sessionStarted, runId, agentKey: session.agentKey };
      }).immediate();
    },
    append,
    markSessionStarted(sessionId: string) {
      db.update(schema.chatSession).set({ sessionStarted: true }).where(eq(schema.chatSession.id, sessionId)).run();
    },
    startDelegation(parent: BegunRun, input: { ref: string; agentKey: string; description: string; model: string; origin: 'inherited'; now: Date }) {
      const run = db.select().from(schema.chatRun).where(eq(schema.chatRun.id, parent.runId)).get()!;
      db.insert(schema.chatRun).values({
        id: randomUUID(), sessionId: parent.sessionId, parentRunId: parent.runId, externalRef: input.ref,
        agentKey: input.agentKey, harness: 'claude', model: input.model, origin: input.origin, status: 'running',
        description: input.description, initiatedBy: run.initiatedBy, startedAt: input.now,
      }).run();
    },
    finishDelegation(parentRunId: string, ref: string, succeeded: boolean, now: Date) {
      db.update(schema.chatRun).set({ status: succeeded ? 'succeeded' : 'failed', error: succeeded ? null : 'Delegation failed', finishedAt: now })
        .where(and(eq(schema.chatRun.parentRunId, parentRunId), eq(schema.chatRun.externalRef, ref), eq(schema.chatRun.status, 'running'))).run();
    },
    finish(runId: string, error: string | null, now: Date) {
      sqlite.transaction(() => {
        db.update(schema.chatRun).set({ status: 'failed', error: 'Delegation did not finish before the CEO run ended', finishedAt: now })
          .where(and(eq(schema.chatRun.parentRunId, runId), eq(schema.chatRun.status, 'running'))).run();
        db.update(schema.chatRun).set({ status: error ? 'failed' : 'succeeded', error, finishedAt: now }).where(eq(schema.chatRun.id, runId)).run();
      }).immediate();
    },
    failInterrupted(now: Date) {
      db.update(schema.chatRun).set({ status: 'failed', error: 'Interrupted by an application restart', finishedAt: now })
        .where(eq(schema.chatRun.status, 'running')).run();
    },
  };
}
