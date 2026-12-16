import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, max, or, sql, type AnyColumn } from 'drizzle-orm';
import type { Transactions } from './database.ts';
import type { ActivityKind, AgentRun, ChatActivity, ChatEffort, ChatMessage, ChatModel, ChatRole, ChatSession, ChatThread } from '../../domain/src/chat.ts';
import type { Harness, RunErrorKind } from '../../domain/src/runtimes.ts';
import { TaskError } from '../../domain/src/tasks.ts';
import * as schema from './schema.ts';
import { attachmentDTO, ATTACHMENT_TTL } from './attachments.ts';

const TITLE_LENGTH = 80;
const ACTIVITY_LIMIT = 300;
const iso = (value: Date | null) => value ? value.toISOString() : null;
const sessionDTO = ({ runtimeSessionId: _c, sessionStarted: _s, titled: _t, createdBy: _b, position: _p, ...row }: typeof schema.chatSession.$inferSelect): ChatSession =>
  ({ ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() });
const runDTO = ({ sessionId: _s, externalRef: _r, initiatedBy: _i, position: _p, ...row }: typeof schema.chatRun.$inferSelect): AgentRun =>
  ({ ...row, agentKey: row.agentKey as AgentRun['agentKey'], startedAt: row.startedAt.toISOString(), finishedAt: iso(row.finishedAt) });
const messageDTO = ({ sessionId: _s, seq: _q, clientMessageId: _k, requestPayload: _r, ...row }: typeof schema.chatMessage.$inferSelect): ChatMessage =>
  ({ ...row, createdAt: row.createdAt.toISOString() });
const activityDTO = ({ sessionId: _s, seq: _q, ...row }: typeof schema.chatActivity.$inferSelect): ChatActivity =>
  ({ ...row, createdAt: row.createdAt.toISOString() });

export interface BegunRun {
  sessionId: string; harness: Harness; agentKey: string; effort: ChatEffort | null; runId: string;
  /** Runtime-side session to resume, when that runtime already holds this conversation. */
  runtimeSessionId: string | null; resume: boolean;
  /** Chat messages this runtime session has not seen yet (oldest first), excluding the new message. */
  unseen: Pick<ChatMessage, 'role' | 'body' | 'attachments'>[];
  attachmentIds?: string[];
  replayed?: boolean;
}

/** A person in the organization they are acting in. */
export interface Owner { id: string; organizationId: string }

export function createChatStore(transactions: Transactions) {
  const db = transactions.use;
  const { transaction } = transactions;
  async function withAttachments(row: typeof schema.chatMessage.$inferSelect): Promise<ChatMessage> {
    const links = await db().select({ attachment: schema.chatAttachment }).from(schema.chatMessageAttachment)
      .innerJoin(schema.chatAttachment, eq(schema.chatMessageAttachment.attachmentId, schema.chatAttachment.id))
      .where(eq(schema.chatMessageAttachment.messageId, row.id)).orderBy(asc(schema.chatMessageAttachment.order));
    return { ...messageDTO(row), ...(links.length ? { attachments: links.map(link => attachmentDTO(link.attachment)) } : {}) };
  }
  /** Sessions are private to their creator, inside the organization they were created in. */
  async function owned(id: string, owner: Owner) {
    const [row] = await db().select().from(schema.chatSession)
      .where(and(eq(schema.chatSession.id, id), eq(schema.chatSession.createdBy, owner.id), eq(schema.chatSession.organizationId, owner.organizationId)));
    if (!row) throw new TaskError(404, 'Chat session not found');
    return row;
  }
  const lastSeq = async (sessionId: string) => (await db().select({ seq: max(schema.chatMessage.seq) }).from(schema.chatMessage)
    .where(eq(schema.chatMessage.sessionId, sessionId)))[0]?.seq ?? 0;
  const runtimeKey = (run: Pick<BegunRun, 'sessionId' | 'agentKey' | 'harness'>) => and(
    eq(schema.chatRuntimeSession.sessionId, run.sessionId), eq(schema.chatRuntimeSession.agentKey, run.agentKey),
    eq(schema.chatRuntimeSession.harness, run.harness));

  function append(sessionId: string, role: ChatRole, body: string, runId: string | null, authorId: string | null, now: Date) {
    return transaction(async () => {
      const id = randomUUID();
      await db().insert(schema.chatMessage).values({ id, sessionId, seq: await lastSeq(sessionId) + 1, role, authorId, runId, body, createdAt: now });
      await db().update(schema.chatSession).set({ updatedAt: now }).where(eq(schema.chatSession.id, sessionId));
      return id;
    });
  }

  return {
    /** Ownership checks for controls such as Stop do not need to load the conversation. */
    async assertAccess(id: string, owner: Owner): Promise<void> { await owned(id, owner); },
    async create(input: { agentKey: string; harness: Harness; model: ChatModel; effort: ChatEffort | null; projectKey?: string | null; repositories?: string[]; taskId?: string; owner: Owner; now: Date }): Promise<ChatSession> {
      return transaction(async () => {
      let projectKey = input.projectKey ?? null;
      if (input.taskId) {
        const [task] = await db().select({ id: schema.task.id, projectKey: schema.task.projectKey }).from(schema.task).where(and(eq(schema.task.id, input.taskId), eq(schema.task.organizationId, input.owner.organizationId), isNull(schema.task.archivedAt)));
        if (!task) throw new TaskError(404, 'Task not found');
        if (input.projectKey && input.projectKey !== task.projectKey) throw new TaskError(400, 'A task-linked chat must use the task project');
        // ORG is a reserved task scope, not a selectable Chat project; the task link remains the authority.
        projectKey = task.projectKey === 'ORG' ? null : task.projectKey;
      }
      const [row] = await db().insert(schema.chatSession).values({
        id: randomUUID(), organizationId: input.owner.organizationId, agentKey: input.agentKey, title: 'New session', harness: input.harness, model: input.model, effort: input.effort, projectKey, repositories: input.repositories ?? [],
        createdBy: input.owner.id, createdAt: input.now, updatedAt: input.now,
      }).returning();
      if (input.taskId) await db().insert(schema.chatTaskLink).values({ sessionId: row!.id, taskId: input.taskId });
      return { ...sessionDTO(row!), taskId: input.taskId ?? null };
      });
    },
    /**
     * What the agent office shows for one person: their chats in this organization, the runs still going or finished since
     * `since`, and the latest step of each running turn (per agent side, so a subagent shows its own step).
     */
    async office(owner: Owner, since: Date) {
      const sessions = await db().select({ id: schema.chatSession.id, title: schema.chatSession.title, agentKey: schema.chatSession.agentKey, projectKey: schema.chatSession.projectKey, updatedAt: schema.chatSession.updatedAt })
        .from(schema.chatSession).where(and(eq(schema.chatSession.createdBy, owner.id), eq(schema.chatSession.organizationId, owner.organizationId)));
      const ids = sessions.map(session => session.id);
      if (!ids.length) return { sessions: [], runs: [], steps: [] };
      const runs = await db().select({ id: schema.chatRun.id, sessionId: schema.chatRun.sessionId, parentRunId: schema.chatRun.parentRunId, agentKey: schema.chatRun.agentKey, status: schema.chatRun.status,
        stopped: schema.chatRun.stopped, errorKind: schema.chatRun.errorKind, startedAt: schema.chatRun.startedAt, finishedAt: schema.chatRun.finishedAt })
        .from(schema.chatRun).where(and(inArray(schema.chatRun.sessionId, ids), or(eq(schema.chatRun.status, 'running'), gt(schema.chatRun.finishedAt, since))))
        .orderBy(asc(schema.chatRun.startedAt), asc(schema.chatRun.position));
      const running = [...new Set(runs.filter(run => run.status === 'running').map(run => run.parentRunId ?? run.id))];
      const steps = running.length ? await db().select({ runId: schema.chatActivity.runId, agent: schema.chatActivity.agent, kind: schema.chatActivity.kind, text: schema.chatActivity.text, createdAt: schema.chatActivity.createdAt })
        .from(schema.chatActivity).where(and(inArray(schema.chatActivity.runId, running), inArray(schema.chatActivity.kind, ['tool', 'delegation'])))
        .orderBy(desc(schema.chatActivity.seq)).limit(running.length * 40) : [];
      return {
        sessions: sessions.map(session => ({ ...session, updatedAt: session.updatedAt.toISOString() })),
        runs: runs.map(run => ({ ...run, startedAt: run.startedAt.toISOString(), finishedAt: iso(run.finishedAt) })),
        // Newest first: the first match per (run, side) is that side's current step.
        steps: steps.map(step => ({ ...step, createdAt: step.createdAt.toISOString() })),
      };
    },
    async list(owner: Owner): Promise<ChatSession[]> {
      const sessions = await db().select().from(schema.chatSession).where(and(eq(schema.chatSession.createdBy, owner.id), eq(schema.chatSession.organizationId, owner.organizationId)))
        .orderBy(desc(schema.chatSession.updatedAt), desc(schema.chatSession.position));
      return Promise.all(sessions.map(async row => ({ ...sessionDTO(row), taskId: (await db().select().from(schema.chatTaskLink).where(eq(schema.chatTaskLink.sessionId, row.id)))[0]?.taskId ?? null })));
    },
    async thread(id: string, owner: Owner): Promise<ChatThread> {
      const session = await owned(id, owner);
      return {
        session: { ...sessionDTO(session), taskId: (await db().select().from(schema.chatTaskLink).where(eq(schema.chatTaskLink.sessionId, id)))[0]?.taskId ?? null },
        messages: await Promise.all((await db().select().from(schema.chatMessage).where(eq(schema.chatMessage.sessionId, id))
          .orderBy(asc(schema.chatMessage.seq))).map(withAttachments)),
        runs: (await db().select().from(schema.chatRun).where(eq(schema.chatRun.sessionId, id))
          .orderBy(asc(schema.chatRun.startedAt), asc(schema.chatRun.position))).map(runDTO),
        activity: (await db().select().from(schema.chatActivity).where(eq(schema.chatActivity.sessionId, id))
          .orderBy(desc(schema.chatActivity.seq)).limit(ACTIVITY_LIMIT)).reverse().map(activityDTO),
      };
    },
    /** UI-only keyset pagination by whole primary runs (including delegations), or individual legacy unlinked messages. */
    async history(id: string, owner: Owner, input: { before?: string; limit?: number } = {}): Promise<ChatThread> {
      const session = await owned(id, owner);
      const limit = input.limit ?? 20;
      if (!Number.isInteger(limit) || limit < 1 || limit > 50 || input.before && !/^(run|message):[0-9a-f-]{36}$/i.test(input.before)) throw new TaskError(400, 'Invalid history page');
      let cursor: { at: Date; kind: string; position: number } | undefined;
      if (input.before) {
        const [kind, key] = input.before.split(':');
        const [row] = kind === 'run'
          ? await db().select({ at: schema.chatRun.startedAt, position: schema.chatRun.position }).from(schema.chatRun).where(and(eq(schema.chatRun.id, key!), eq(schema.chatRun.sessionId, id), isNull(schema.chatRun.parentRunId)))
          : await db().select({ at: schema.chatMessage.createdAt, position: schema.chatMessage.seq }).from(schema.chatMessage).where(and(eq(schema.chatMessage.id, key!), eq(schema.chatMessage.sessionId, id), isNull(schema.chatMessage.runId)));
        if (!row) throw new TaskError(404, 'History cursor not found in this chat');
        cursor = { ...row, kind: kind! };
      }
      const before = (time: AnyColumn, kind: string, position: AnyColumn) => cursor
        ? sql`(${time}, ${kind}, ${position}) < (${cursor.at.toISOString()}::timestamptz, ${cursor.kind}, ${cursor.position})` : undefined;
      const [roots, unlinked] = await Promise.all([
        db().select().from(schema.chatRun).where(and(eq(schema.chatRun.sessionId, id), isNull(schema.chatRun.parentRunId), before(schema.chatRun.startedAt, 'run', schema.chatRun.position))).orderBy(desc(schema.chatRun.startedAt), desc(schema.chatRun.position)).limit(limit + 1),
        db().select().from(schema.chatMessage).where(and(eq(schema.chatMessage.sessionId, id), isNull(schema.chatMessage.runId), before(schema.chatMessage.createdAt, 'message', schema.chatMessage.seq))).orderBy(desc(schema.chatMessage.createdAt), desc(schema.chatMessage.seq)).limit(limit + 1),
      ]);
      const candidates = [
        ...roots.map(row => ({ id: row.id, kind: 'run', at: row.startedAt, position: row.position })),
        ...unlinked.map(row => ({ id: row.id, kind: 'message', at: row.createdAt, position: row.seq })),
      ].sort((a, b) => b.at.getTime() - a.at.getTime() || (a.kind === b.kind ? b.position - a.position : a.kind < b.kind ? 1 : -1));
      const hasMore = candidates.length > limit;
      const selected = candidates.slice(0, limit).reverse();
      const primaryIds = selected.filter(row => row.kind === 'run').map(row => row.id);
      const messageIds = selected.filter(row => row.kind === 'message').map(row => row.id);
      const runs = await db().select().from(schema.chatRun).where(and(eq(schema.chatRun.sessionId, id), or(inArray(schema.chatRun.id, primaryIds), inArray(schema.chatRun.parentRunId, primaryIds)))).orderBy(asc(schema.chatRun.startedAt), asc(schema.chatRun.position));
      const runIds = runs.map(row => row.id);
      const messages = await db().select().from(schema.chatMessage).where(and(eq(schema.chatMessage.sessionId, id), or(inArray(schema.chatMessage.runId, runIds), inArray(schema.chatMessage.id, messageIds)))).orderBy(asc(schema.chatMessage.seq));
      const links = messages.length ? await db().select({ messageId: schema.chatMessageAttachment.messageId, attachment: schema.chatAttachment }).from(schema.chatMessageAttachment)
        .innerJoin(schema.chatAttachment, eq(schema.chatMessageAttachment.attachmentId, schema.chatAttachment.id))
        .where(inArray(schema.chatMessageAttachment.messageId, messages.map(row => row.id))).orderBy(asc(schema.chatMessageAttachment.order)) : [];
      const attachments = new Map<string, ReturnType<typeof attachmentDTO>[]>();
      for (const link of links) { const group = attachments.get(link.messageId) ?? []; group.push(attachmentDTO(link.attachment)); attachments.set(link.messageId, group); }
      const oldest = selected[0];
      return {
        session: { ...sessionDTO(session), taskId: (await db().select().from(schema.chatTaskLink).where(eq(schema.chatTaskLink.sessionId, id)))[0]?.taskId ?? null },
        messages: messages.map(row => ({ ...messageDTO(row), ...(attachments.has(row.id) ? { attachments: attachments.get(row.id)! } : {}) })),
        runs: runs.map(runDTO),
        activity: (await db().select().from(schema.chatActivity).where(and(eq(schema.chatActivity.sessionId, id), inArray(schema.chatActivity.runId, runIds))).orderBy(desc(schema.chatActivity.seq)).limit(ACTIVITY_LIMIT)).reverse().map(activityDTO),
        ...(hasMore || input.before ? { history: { hasMore, before: hasMore && oldest ? `${oldest.kind}:${oldest.id}` : null } } : {}),
      };
    },
    /**
     * Atomically records the human message and the agent run; one active run per session. The agent and runtime
     * may change on any message: each (agent, runtime) keeps its own CLI session and receives what it has not seen.
     */
    begin(input: { id: string; agentKey: string; harness: Harness; presetSession: boolean; model: ChatModel; effort: ChatEffort | null; projectKey?: string | null; repositories?: string[]; actor: Owner; body: string; now: Date; attachmentIds?: string[]; clientMessageId?: string }): Promise<BegunRun> {
      return transaction(async () => {
        const session = await owned(input.id, input.actor);
        const ids = input.attachmentIds ?? [];
        if (ids.length > 8 || new Set(ids).size !== ids.length || ids.some(id => !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))) throw new TaskError(400, 'Invalid attachment IDs');
        if (input.clientMessageId !== undefined && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.clientMessageId)) throw new TaskError(400, 'Invalid client message ID');
        const payload = JSON.stringify([input.body, ids, input.model, input.effort, input.agentKey, input.harness, input.projectKey === undefined ? { unchanged: true } : { projectKey: input.projectKey }, ...input.repositories === undefined ? [] : [{ repositories: input.repositories }]]);
        if (input.clientMessageId) {
          const [previous] = await db().select().from(schema.chatMessage).where(and(eq(schema.chatMessage.sessionId, session.id), eq(schema.chatMessage.authorId, input.actor.id), eq(schema.chatMessage.clientMessageId, input.clientMessageId)));
          if (previous) {
            if (previous.requestPayload !== payload) throw new TaskError(409, 'Client message ID was used for a different request');
            const [runtime] = await db().select().from(schema.chatRuntimeSession).where(runtimeKey({ sessionId: session.id, agentKey: input.agentKey, harness: input.harness }));
            return { sessionId: session.id, agentKey: input.agentKey, harness: input.harness, effort: input.effort, runId: previous.runId!, runtimeSessionId: runtime?.runtimeSessionId ?? null, resume: !!runtime?.started, unseen: [], ...(ids.length ? { attachmentIds: ids } : {}), replayed: true };
          }
        }
        const attachments = [];
        for (const id of ids) {
          const [row] = await db().select().from(schema.chatAttachment).where(and(eq(schema.chatAttachment.id, id), eq(schema.chatAttachment.ownerId, input.actor.id), eq(schema.chatAttachment.organizationId, input.actor.organizationId)));
          if (!row || row.sessionId && row.sessionId !== session.id || !row.sessionId && row.createdAt.getTime() + ATTACHMENT_TTL <= input.now.getTime()) throw new TaskError(404, 'Attachment not found');
          attachments.push(row);
        }
        if (attachments.reduce((sum, row) => sum + row.size, 0) > 25 * 1024 * 1024) throw new TaskError(400, 'Message attachments exceed 25 MiB');
        if (!input.body.trim() && !attachments.length) throw new TaskError(400, 'A message requires text or attachments');
        const [active] = await db().select({ id: schema.chatRun.id }).from(schema.chatRun).where(and(
          eq(schema.chatRun.sessionId, session.id), eq(schema.chatRun.status, 'running'), isNull(schema.chatRun.parentRunId),
        ));
        if (active) throw new TaskError(409, 'The agent is already working in this session');
        const title = session.titled ? {} : { title: (input.body.replace(/\s+/g, ' ').trim() || attachments[0]?.name || 'Attached files').slice(0, TITLE_LENGTH), titled: true };
        await db().update(schema.chatSession).set({ agentKey: input.agentKey, harness: input.harness, model: input.model, effort: input.effort, ...input.projectKey !== undefined ? { projectKey: input.projectKey } : {}, ...input.repositories !== undefined ? { repositories: input.repositories } : {}, ...title })
          .where(eq(schema.chatSession.id, session.id));
        const key = { sessionId: session.id, agentKey: input.agentKey, harness: input.harness };
        let [runtime] = await db().select().from(schema.chatRuntimeSession).where(runtimeKey(key));
        if (!runtime) {
          [runtime] = await db().insert(schema.chatRuntimeSession).values({ ...key, runtimeSessionId: input.presetSession ? randomUUID() : null }).returning();
        }
        const unseenMessages = await db().select().from(schema.chatMessage)
          .where(and(eq(schema.chatMessage.sessionId, session.id), gt(schema.chatMessage.seq, runtime!.syncedSeq)))
          .orderBy(asc(schema.chatMessage.seq));
        const unseen = await Promise.all(unseenMessages.map(async row => { const message = await withAttachments(row); return { role: message.role, body: message.body, ...(message.attachments ? { attachments: message.attachments } : {}) }; }));
        const runId = randomUUID();
        await db().insert(schema.chatRun).values({
          id: runId, sessionId: session.id, agentKey: input.agentKey, harness: input.harness, model: input.model, effort: input.effort, origin: 'selected',
          status: 'running', initiatedBy: input.actor.id, startedAt: input.now,
        });
        const messageId = await append(session.id, 'user', input.body, runId, input.actor.id, input.now);
        if (input.clientMessageId) await db().update(schema.chatMessage).set({ clientMessageId: input.clientMessageId, requestPayload: payload }).where(eq(schema.chatMessage.id, messageId));
        for (const [order, attachment] of attachments.entries()) {
          await db().update(schema.chatAttachment).set({ sessionId: session.id }).where(eq(schema.chatAttachment.id, attachment.id));
          await db().insert(schema.chatMessageAttachment).values({ messageId, attachmentId: attachment.id, order });
        }
        const attachmentIds = [...new Set([...ids, ...unseen.flatMap(message => message.attachments?.map(file => file.id) ?? [])])];
        return {
          ...key, effort: input.effort, runId, unseen,
          ...(attachmentIds.length ? { attachmentIds } : {}),
          runtimeSessionId: runtime!.runtimeSessionId, resume: runtime!.started && runtime!.runtimeSessionId !== null,
        };
      });
    },
    /** An authorized local event starts a CEO run, never a forged human message or an invented model choice. */
    beginLocalEvent(input: { id: string; actor: Owner; eventRef: string; presetSession: boolean; now: Date }): Promise<BegunRun> {
      return transaction(async () => {
        if (!/^[A-Za-z0-9:-]{1,100}$/.test(input.eventRef)) throw new TaskError(400, 'Invalid local event');
        const session = await owned(input.id, input.actor);
        const [active] = await db().select({ id: schema.chatRun.id }).from(schema.chatRun).where(and(
          eq(schema.chatRun.sessionId, session.id), eq(schema.chatRun.status, 'running'), isNull(schema.chatRun.parentRunId)));
        if (active) throw new TaskError(409, 'The agent is already working in this session');
        const [repeated] = await db().select({ id: schema.chatRun.id }).from(schema.chatRun).where(and(
          eq(schema.chatRun.sessionId, session.id), eq(schema.chatRun.origin, 'local-event'), eq(schema.chatRun.externalRef, input.eventRef)));
        if (repeated) throw new TaskError(409, 'Local event was already handled');
        const key = { sessionId: session.id, agentKey: session.agentKey, harness: session.harness };
        let [runtime] = await db().select().from(schema.chatRuntimeSession).where(runtimeKey(key));
        if (!runtime) [runtime] = await db().insert(schema.chatRuntimeSession).values({ ...key, runtimeSessionId: input.presetSession ? randomUUID() : null }).returning();
        const unseenRows = await db().select().from(schema.chatMessage)
          .where(and(eq(schema.chatMessage.sessionId, session.id), gt(schema.chatMessage.seq, runtime!.syncedSeq)))
          .orderBy(asc(schema.chatMessage.seq));
        const unseen = await Promise.all(unseenRows.map(async row => { const message = await withAttachments(row); return { role: message.role, body: message.body, ...(message.attachments ? { attachments: message.attachments } : {}) }; }));
        const attachmentIds = [...new Set(unseen.flatMap(message => message.attachments?.map(file => file.id) ?? []))];
        const runId = randomUUID();
        await db().insert(schema.chatRun).values({ id: runId, ...key, model: session.model, effort: session.effort,
          origin: 'local-event', externalRef: input.eventRef, description: `Local review ${input.eventRef}`, status: 'running', initiatedBy: input.actor.id, startedAt: input.now });
        await db().update(schema.chatSession).set({ updatedAt: input.now }).where(eq(schema.chatSession.id, session.id));
        return { ...key, effort: session.effort, runId, unseen, ...(attachmentIds.length ? { attachmentIds } : {}), runtimeSessionId: runtime!.runtimeSessionId,
          resume: runtime!.started && runtime!.runtimeSessionId !== null };
      });
    },
    append,
    activity(run: Pick<BegunRun, 'sessionId' | 'runId'>, agent: 'ceo' | 'worker', text: string, now: Date, kind: ActivityKind = 'tool') {
      return transaction(async () => {
        const last = (await db().select({ seq: max(schema.chatActivity.seq) }).from(schema.chatActivity).where(eq(schema.chatActivity.sessionId, run.sessionId)))[0]?.seq ?? 0;
        await db().insert(schema.chatActivity).values({ id: randomUUID(), sessionId: run.sessionId, runId: run.runId, seq: last + 1, agent, kind, text: text.slice(0, kind === 'thinking' ? 20_000 : kind === 'output' ? 4000 : 400), createdAt: now });
      });
    },
    /** Records that the runtime session exists; CLIs that assign their own id report it here. */
    async markSessionStarted(run: Pick<BegunRun, 'sessionId' | 'agentKey' | 'harness'>, runtimeSessionId?: string) {
      await db().update(schema.chatRuntimeSession).set({ started: true, ...(runtimeSessionId ? { runtimeSessionId } : {}) }).where(runtimeKey(run));
    },
    async startDelegation(parent: BegunRun, input: { ref: string; agentKey: string; description: string; model: string; origin: 'inherited'; now: Date }) {
      const [run] = await db().select().from(schema.chatRun).where(eq(schema.chatRun.id, parent.runId));
      await db().insert(schema.chatRun).values({
        id: randomUUID(), sessionId: parent.sessionId, parentRunId: parent.runId, externalRef: input.ref,
        agentKey: input.agentKey, harness: run!.harness, model: input.model, effort: run!.effort, origin: input.origin, status: 'running',
        description: input.description, initiatedBy: run!.initiatedBy, startedAt: input.now,
      });
    },
    /** Returns true when a matching running delegation was finished. */
    async finishDelegation(parentRunId: string, ref: string, succeeded: boolean, now: Date): Promise<boolean> {
      return (await db().update(schema.chatRun).set({ status: succeeded ? 'succeeded' : 'failed', error: succeeded ? null : 'Delegation failed', finishedAt: now })
        .where(and(eq(schema.chatRun.parentRunId, parentRunId), eq(schema.chatRun.externalRef, ref), eq(schema.chatRun.status, 'running'))).returning({ id: schema.chatRun.id })).length > 0;
    },
    /**
     * Ends the run; a started runtime session has now seen every message of the chat session. Delegations still open fail, unless
     * `delegationsDone`: a runtime whose subagents report back to the primary in the background (OpenCode 2) only ends once they have.
     */
    finish(run: BegunRun, error: string | null, errorKind: RunErrorKind | null, now: Date, stopped = false, delegationsDone = false) {
      return transaction(async () => {
        const open = and(eq(schema.chatRun.parentRunId, run.runId), eq(schema.chatRun.status, 'running'));
        if (delegationsDone && !error && !stopped) await db().update(schema.chatRun).set({ status: 'succeeded', finishedAt: now }).where(open);
        else await db().update(schema.chatRun).set({ status: 'failed', error: stopped ? 'Stopped by the user' : 'Delegation did not finish before the CEO run ended', stopped, finishedAt: now }).where(open);
        await db().update(schema.chatRun).set({ status: error ? 'failed' : 'succeeded', error, errorKind: error ? errorKind : null, stopped, finishedAt: now })
          .where(eq(schema.chatRun.id, run.runId));
        await db().update(schema.chatRuntimeSession).set({ syncedSeq: await lastSeq(run.sessionId) })
          .where(and(runtimeKey(run), eq(schema.chatRuntimeSession.started, true)));
      });
    },
    /** Deletes a session with its messages, runs, activity and runtime-session links; never while a run is active. */
    /** Renames a session without touching its activity order or its agent-authored history. */
    async rename(id: string, owner: Owner, title: string): Promise<ChatSession> {
      const session = await owned(id, owner);
      const clean = title.replace(/\s+/g, ' ').trim().slice(0, TITLE_LENGTH);
      if (!clean) throw new TaskError(400, 'A chat title cannot be empty');
      if (clean !== session.title) await db().update(schema.chatSession).set({ title: clean, titled: true }).where(eq(schema.chatSession.id, id));
      return { ...sessionDTO({ ...session, title: clean, titled: true }), taskId: (await db().select().from(schema.chatTaskLink).where(eq(schema.chatTaskLink.sessionId, id)))[0]?.taskId ?? null };
    },
    /** Saves the project and reference repositories the person picked, so they are still there when the chat is opened again. */
    async setContext(id: string, owner: Owner, input: { projectKey?: string | null; repositories?: string[] }): Promise<ChatSession> {
      const session = await owned(id, owner);
      const next = { ...input.projectKey !== undefined ? { projectKey: input.projectKey } : {}, ...input.repositories !== undefined ? { repositories: input.repositories } : {} };
      if (Object.keys(next).length) await db().update(schema.chatSession).set(next).where(eq(schema.chatSession.id, id));
      return { ...sessionDTO({ ...session, ...next }), taskId: (await db().select().from(schema.chatTaskLink).where(eq(schema.chatTaskLink.sessionId, id)))[0]?.taskId ?? null };
    },
    async remove(id: string, owner: Owner, beforeRemove?: () => Promise<() => Promise<void>>) {
      const cleanup = await transaction(async () => {
        await owned(id, owner);
        if ((await db().select({ id: schema.chatRun.id }).from(schema.chatRun).where(and(eq(schema.chatRun.sessionId, id), eq(schema.chatRun.status, 'running')))).length) {
          throw new TaskError(409, 'Wait for the running agent to finish before deleting this session');
        }
        const cleanup = await beforeRemove?.();
        await db().delete(schema.chatActivity).where(eq(schema.chatActivity.sessionId, id));
        await db().delete(schema.chatRuntimeSession).where(eq(schema.chatRuntimeSession.sessionId, id));
        await db().delete(schema.chatMessage).where(eq(schema.chatMessage.sessionId, id));
        await db().delete(schema.chatRun).where(and(eq(schema.chatRun.sessionId, id), isNotNull(schema.chatRun.parentRunId)));
        await db().delete(schema.chatRun).where(eq(schema.chatRun.sessionId, id));
        await db().delete(schema.chatSession).where(eq(schema.chatSession.id, id));
        return cleanup;
      });
      // A rollback never unlinks live bytes. Failed post-commit cleanup is retried by startup reconciliation.
      await cleanup?.().catch(() => { console.error('Artifact byte cleanup deferred until startup reconciliation.'); });
    },
    /** Internal startup recovery only; request handlers must use the owner-checked thread API. */
    async artifactContext(id: string, runId?: string) {
      const [session] = await db().select().from(schema.chatSession).where(eq(schema.chatSession.id, id));
      if (!session?.organizationId) return undefined;
      const [run] = await db().select({ id: schema.chatRun.id }).from(schema.chatRun).where(and(eq(schema.chatRun.sessionId, id), isNull(schema.chatRun.parentRunId), ...runId ? [eq(schema.chatRun.id, runId)] : [])).orderBy(desc(schema.chatRun.startedAt), desc(schema.chatRun.position)).limit(1);
      return run ? { owner: { id: session.createdBy, organizationId: session.organizationId }, runId: run.id } : undefined;
    },
    async failInterrupted(now: Date) {
      await db().update(schema.chatRun).set({ status: 'failed', error: 'Interrupted by an application restart', finishedAt: now })
        .where(eq(schema.chatRun.status, 'running'));
    },
  };
}
