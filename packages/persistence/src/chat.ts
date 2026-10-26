import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { and, asc, eq, isNull, max, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type { AgentRun, ChatMessage, ChatModel, ChatRole, ChatThread } from '../../domain/src/chat.ts';
import { TaskError } from '../../domain/src/tasks.ts';
import * as schema from './schema.ts';

const iso = (value: Date | null) => value ? value.toISOString() : null;
const runDTO = ({ conversationId: _c, externalRef: _r, initiatedBy: _i, ...row }: typeof schema.agentRun.$inferSelect): AgentRun =>
  ({ ...row, startedAt: row.startedAt.toISOString(), finishedAt: iso(row.finishedAt) });
const messageDTO = ({ conversationId: _c, seq: _s, ...row }: typeof schema.agentMessage.$inferSelect): ChatMessage =>
  ({ ...row, createdAt: row.createdAt.toISOString() });

export interface BegunRun { conversationId: string; sessionId: string; resume: boolean; runId: string }

export function createChatStore(sqlite: Database.Database, db: BetterSQLite3Database<typeof schema>) {
  const conversationOf = (taskId: string) =>
    db.select().from(schema.agentConversation).where(eq(schema.agentConversation.taskId, taskId)).get();

  function append(conversationId: string, role: ChatRole, body: string, runId: string | null, authorId: string | null, now: Date) {
    sqlite.transaction(() => {
      const last = db.select({ seq: max(schema.agentMessage.seq) }).from(schema.agentMessage)
        .where(eq(schema.agentMessage.conversationId, conversationId)).get()?.seq ?? 0;
      db.insert(schema.agentMessage).values({ id: randomUUID(), conversationId, seq: last + 1, role, authorId, runId, body, createdAt: now }).run();
    }).immediate();
  }

  return {
    thread(taskId: string): ChatThread {
      const conversation = conversationOf(taskId);
      if (!conversation) return { conversation: null, messages: [], runs: [] };
      const { sessionId: _s, sessionStarted: _st, createdBy: _b, ...visible } = conversation;
      return {
        conversation: { ...visible, createdAt: visible.createdAt.toISOString() },
        messages: db.select().from(schema.agentMessage).where(eq(schema.agentMessage.conversationId, conversation.id))
          .orderBy(asc(schema.agentMessage.seq)).all().map(messageDTO),
        runs: db.select().from(schema.agentRun).where(eq(schema.agentRun.conversationId, conversation.id))
          .orderBy(asc(schema.agentRun.startedAt), sql`agent_run.rowid`).all().map(runDTO),
      };
    },
    /** Atomically records the human message and the CEO run; one active CEO run per conversation. */
    begin(input: { taskId: string; model: ChatModel; actorId: string; body: string; now: Date }): BegunRun {
      return sqlite.transaction(() => {
        let conversation = conversationOf(input.taskId);
        if (!conversation) {
          conversation = db.insert(schema.agentConversation).values({
            id: randomUUID(), taskId: input.taskId, harness: 'claude', model: input.model, sessionId: randomUUID(),
            createdBy: input.actorId, createdAt: input.now,
          }).returning().get()!;
        } else {
          const active = db.select({ id: schema.agentRun.id }).from(schema.agentRun).where(and(
            eq(schema.agentRun.conversationId, conversation.id), eq(schema.agentRun.status, 'running'), isNull(schema.agentRun.parentRunId),
          )).get();
          if (active) throw new TaskError(409, 'The CEO is already working on this conversation');
          db.update(schema.agentConversation).set({ model: input.model }).where(eq(schema.agentConversation.id, conversation.id)).run();
        }
        const runId = randomUUID();
        db.insert(schema.agentRun).values({
          id: runId, conversationId: conversation.id, agentKey: 'ceo', harness: 'claude', model: input.model, origin: 'selected',
          status: 'running', initiatedBy: input.actorId, startedAt: input.now,
        }).run();
        append(conversation.id, 'user', input.body, runId, input.actorId, input.now);
        return { conversationId: conversation.id, sessionId: conversation.sessionId, resume: conversation.sessionStarted, runId };
      }).immediate();
    },
    append,
    markSessionStarted(conversationId: string) {
      db.update(schema.agentConversation).set({ sessionStarted: true }).where(eq(schema.agentConversation.id, conversationId)).run();
    },
    startDelegation(parent: BegunRun, input: { ref: string; description: string; model: string; origin: 'inherited'; now: Date }) {
      const ceo = db.select().from(schema.agentRun).where(eq(schema.agentRun.id, parent.runId)).get()!;
      db.insert(schema.agentRun).values({
        id: randomUUID(), conversationId: parent.conversationId, parentRunId: parent.runId, externalRef: input.ref,
        agentKey: 'worker', harness: 'claude', model: input.model, origin: input.origin, status: 'running',
        description: input.description, initiatedBy: ceo.initiatedBy, startedAt: input.now,
      }).run();
    },
    finishDelegation(parentRunId: string, ref: string, succeeded: boolean, now: Date) {
      db.update(schema.agentRun).set({ status: succeeded ? 'succeeded' : 'failed', error: succeeded ? null : 'Delegation failed', finishedAt: now })
        .where(and(eq(schema.agentRun.parentRunId, parentRunId), eq(schema.agentRun.externalRef, ref), eq(schema.agentRun.status, 'running'))).run();
    },
    finish(runId: string, error: string | null, now: Date) {
      sqlite.transaction(() => {
        db.update(schema.agentRun).set({ status: 'failed', error: 'Delegation did not finish before the CEO run ended', finishedAt: now })
          .where(and(eq(schema.agentRun.parentRunId, runId), eq(schema.agentRun.status, 'running'))).run();
        db.update(schema.agentRun).set({ status: error ? 'failed' : 'succeeded', error, finishedAt: now }).where(eq(schema.agentRun.id, runId)).run();
      }).immediate();
    },
    failInterrupted(now: Date) {
      db.update(schema.agentRun).set({ status: 'failed', error: 'Interrupted by an application restart', finishedAt: now })
        .where(eq(schema.agentRun.status, 'running')).run();
    },
  };
}
