import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { testConnection } from '../postgres-fixture.ts';
import { createChatStore } from '../../packages/persistence/src/chat.ts';
import { createTransactions, MIGRATIONS } from '../../packages/persistence/src/database.ts';
import * as schema from '../../packages/persistence/src/schema.ts';
import { registerChatRoutes } from '../../apps/api/src/chat.ts';

let connection: Awaited<ReturnType<typeof testConnection>>;
let store: ReturnType<typeof createChatStore>;
const app = Fastify();
const owner = { id: 'reader', organizationId: 'org' };
const at = new Date('2026-11-11T00:00:00Z');
const runIds = Array.from({ length: 25 }, () => randomUUID());
const childId = randomUUID();
let sessionId: string;

beforeAll(async () => {
  connection = await testConnection(); await connection.migrate(MIGRATIONS);
  const db = connection.db;
  await db.insert(schema.user).values({ id: owner.id, name: 'Reader', email: 'reader@example.test', createdAt: at, updatedAt: at });
  await db.insert(schema.organization).values({ id: owner.organizationId, key: 'EXA', name: 'Example', createdAt: at });
  store = createChatStore(createTransactions(db));
  await registerChatRoutes(app, { persistence: { chat: store } as never, authorize: async request => ({ ...owner, id: request.headers['x-other-person'] ? 'other' : owner.id, email: 'reader@example.test', role: 'collaborator' }), workspace: vi.fn(), now: () => at });
  sessionId = (await store.create({ agentKey: 'ceo', harness: 'claude', model: 'sonnet', effort: null, owner, now: at })).id;
  const root = (id: string) => ({ id, sessionId, agentKey: 'ceo', harness: 'claude' as const, model: 'sonnet', origin: 'selected' as const, status: 'succeeded' as const, initiatedBy: owner.id, startedAt: at, finishedAt: at });
  await db.insert(schema.chatRun).values(runIds.map(root));
  await db.insert(schema.chatRun).values({ ...root(childId), parentRunId: runIds[4], agentKey: 'worker', origin: 'inherited' });
  await db.insert(schema.chatMessage).values(runIds.map((runId, index) => ({ id: randomUUID(), sessionId, seq: index + 1, runId, role: 'ceo' as const, body: `Answer ${index + 1}`, createdAt: at })));
  await db.insert(schema.chatMessage).values({ id: randomUUID(), sessionId, seq: 26, runId: childId, role: 'worker', body: 'Delegated report', createdAt: at });
  await store.append(sessionId, 'user', 'Legacy message', null, owner.id, at);
  await store.activity({ sessionId, runId: runIds[4]! }, 'ceo', 'Old tool output', at, 'output');
  await store.activity({ sessionId, runId: childId }, 'worker', 'Delegated tool', at);
  const attachmentId = randomUUID();
  await db.insert(schema.chatAttachment).values({ id: attachmentId, organizationId: owner.organizationId, ownerId: owner.id, sessionId, name: 'earlier.txt', size: 3, sha256: 'a'.repeat(64), mime: 'text/plain', previewKind: 'text', createdAt: at });
  const [attached] = await db.select({ id: schema.chatMessage.id }).from(schema.chatMessage).where(eq(schema.chatMessage.runId, runIds[4]!));
  await db.insert(schema.chatMessageAttachment).values({ messageId: attached!.id, attachmentId, order: 0 });
}, 30_000);
afterAll(async () => { await app.close(); await connection?.close(); });

it('loads only recent complete turns, then older turns without losing delegation or tool output', async () => {
  const first = (await app.inject(`/api/chat/sessions/${sessionId}`)).json();
  expect(first.runs.map((run: { id: string }) => run.id)).toEqual(runIds.slice(5));
  expect(first.messages.map((message: { body: string }) => message.body)).toEqual(runIds.slice(5).map((_, index) => `Answer ${index + 6}`));
  expect(first.history).toEqual({ hasMore: true, before: `run:${runIds[5]}` });
  const next = randomUUID();
  await connection.db.insert(schema.chatRun).values({ id: next, sessionId, agentKey: 'ceo', harness: 'claude', model: 'sonnet', origin: 'local-event', status: 'succeeded', initiatedBy: owner.id, startedAt: at, finishedAt: at });
  const older = (await app.inject(`/api/chat/sessions/${sessionId}?before=${first.history.before}`)).json();
  expect(older.runs.map((run: { id: string }) => run.id)).toEqual([...runIds.slice(0, 5), childId]);
  expect(older.messages.map((message: { body: string }) => message.body)).toContain('Legacy message');
  expect(older.messages.map((message: { body: string }) => message.body)).toContain('Delegated report');
  expect(older.messages.find((message: { body: string }) => message.body === 'Answer 5').attachments).toMatchObject([{ name: 'earlier.txt', previewKind: 'text' }]);
  expect(older.activity.map((entry: { text: string }) => entry.text)).toEqual(['Old tool output', 'Delegated tool']);
  expect(older.history).toEqual({ hasMore: false, before: null });
  expect((await store.thread(sessionId, owner)).messages).toHaveLength(27);
});

it('validates cursors and limits, scopes cursors to this chat, and checks ownership', async () => {
  for (const query of ['limit=0', 'limit=51', 'limit=1.5', 'before=bad', 'unknown=true']) expect((await app.inject(`/api/chat/sessions/${sessionId}?${query}`)).statusCode).toBe(400);
  expect((await app.inject(`/api/chat/sessions/${sessionId}?before=run:${randomUUID()}`)).statusCode).toBe(404);
  const other = await store.create({ agentKey: 'ceo', harness: 'claude', model: 'sonnet', effort: null, owner, now: at });
  expect((await app.inject(`/api/chat/sessions/${other.id}?before=run:${runIds[0]}`)).statusCode).toBe(404);
  expect((await app.inject({ url: `/api/chat/sessions/${sessionId}`, headers: { 'x-other-person': 'true' } })).statusCode).toBe(404);
  const small = (await app.inject(`/api/chat/sessions/${sessionId}?limit=2`)).json();
  expect(small.runs.filter((run: { parentRunId: string | null }) => !run.parentRunId)).toHaveLength(2);
});

it('paginates legacy unlinked messages and leaves the full runtime conversation available', async () => {
  const legacy = await store.create({ agentKey: 'ceo', harness: 'claude', model: 'sonnet', effort: null, owner, now: at });
  for (let index = 0; index < 4; index++) await store.append(legacy.id, 'user', `Legacy ${index}`, null, owner.id, at);
  const first = (await app.inject(`/api/chat/sessions/${legacy.id}?limit=2`)).json();
  expect(first.messages.map((message: { body: string }) => message.body)).toEqual(['Legacy 2', 'Legacy 3']);
  const previous = (await app.inject(`/api/chat/sessions/${legacy.id}?limit=2&before=${first.history.before}`)).json();
  expect(previous.messages.map((message: { body: string }) => message.body)).toEqual(['Legacy 0', 'Legacy 1']);
  expect(previous.history).toEqual({ hasMore: false, before: null });
  const nextRun = await store.begin({ id: legacy.id, agentKey: 'ceo', harness: 'claude', presetSession: false, model: 'sonnet', effort: null, actor: owner, body: 'Continue', now: at });
  expect(nextRun.unseen.map(message => message.body)).toEqual(['Legacy 0', 'Legacy 1', 'Legacy 2', 'Legacy 3']);
  await store.finish(nextRun, null, null, at);
});
