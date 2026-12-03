import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp } from '../app-fixture.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';
import type { AgentRunner } from '../../packages/runner/src/claude.ts';

let directory: string;
let app: Awaited<ReturnType<typeof createApp>>;
let cookie: string;
const origin = 'http://localhost:3000';
const password = 'Synthetic-Message-Attachment-2026!';
let runner: AgentRunner;
const settings = () => ({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-message-attachment-auth-not-real', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapEmail: 'admin@aurora.local', bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, agentRunner: runner });
const call = (method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object, auth = cookie) => app.inject({ method, url, headers: { origin, cookie: auth }, ...(payload ? { payload } : {}) });
const login = async (email: string, secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } })).cookies.map(entry => `${entry.name}=${entry.value}`).join('; ');
const chat = async () => (await call('POST', '/api/chat/sessions', { agentKey: 'ceo', harness: 'claude', model: 'sonnet' })).json().session.id as string;
const upload = (name = 'notes.txt', bytes = Buffer.from('Supporting facts')) => call('POST', '/api/chat/attachments', { name, base64: bytes.toString('base64') });
const settled = (id: string) => vi.waitFor(async () => expect((await call('GET', `/api/chat/sessions/${id}`)).json().runs.some((run: { status: string }) => run.status === 'running')).toBe(false));
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'aur-message-attachments-'));
  runner = { run: vi.fn(async () => ({ exitCode: 0, failure: null })) };
  app = await createApp(settings());
  const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
  cookie = await login('admin@aurora.local', initial);
  await call('POST', '/api/account/password', { currentPassword: initial, newPassword: password });
  cookie = await login('admin@aurora.local', password);
});
afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

it('binds a file to its user message, not Artifacts, and keeps it after restart', async () => {
  const staged = await upload(); expect(staged.statusCode).toBe(201);
  const file = staged.json().attachment;
  const id = await chat();
  const sent = await call('POST', `/api/chat/sessions/${id}/messages`, { body: 'Use these facts', model: 'sonnet', attachmentIds: [file.id], clientMessageId: randomUUID() });
  expect(sent.statusCode).toBe(202);
  await settled(id);
  const thread = (await call('GET', `/api/chat/sessions/${id}`)).json();
  expect(thread.messages[0]).toMatchObject({ body: 'Use these facts', attachments: [{ id: file.id, name: 'notes.txt', size: 16 }] });
  expect((await call('GET', '/api/artifacts?all=true')).json().artifacts).toHaveLength(0);
  expect((await call('GET', `/api/chat/attachments/${file.id}/download`)).body).toBe('Supporting facts');
  expect((await call('DELETE', `/api/chat/attachments/${file.id}`)).statusCode).toBe(409);
  await app.close(); app = await createApp(settings());
  expect((await call('GET', `/api/chat/sessions/${id}`)).json().messages[0].attachments[0].id).toBe(file.id);
});

it('accepts image-only messages and makes retry idempotent without another run', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8V8AAAAASUVORK5CYII=', 'base64');
  const file = (await upload('screenshot.png', png)).json().attachment;
  expect(file.previewKind).toBe('image');
  expect((await call('GET', `/api/chat/attachments/${file.id}/preview`)).json()).toMatchObject({ kind: 'image', mime: 'image/png' });
  const id = await chat(); const key = randomUUID();
  const input = { body: '', model: 'sonnet', attachmentIds: [file.id], clientMessageId: key };
  expect((await call('POST', `/api/chat/sessions/${id}/messages`, input)).statusCode).toBe(202);
  await settled(id);
  expect((await call('POST', `/api/chat/sessions/${id}/messages`, input)).statusCode).toBe(202);
  const thread = (await call('GET', `/api/chat/sessions/${id}`)).json();
  expect(thread.messages).toHaveLength(1); expect(thread.runs).toHaveLength(1);
  const invocation = vi.mocked(runner.run).mock.calls[0]![0].invocation;
  expect(invocation.args).toEqual(expect.arrayContaining(['--input-format', 'stream-json']));
  expect(JSON.parse(invocation.stdin!.trim()).message.content).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'image' })]));
  expect((await call('POST', `/api/chat/sessions/${id}/messages`, { ...input, body: 'different' })).statusCode).toBe(409);
});

it('rejects unsafe uploads and foreign chat/owner bindings; resends within the same chat preserve files', async () => {
  expect((await upload('../escape')).statusCode).toBe(400);
  expect((await upload('large.bin', Buffer.alloc(10 * 1024 * 1024 + 1))).statusCode).toBe(400);
  expect((await upload('document.pdf', Buffer.from('%PDF-1.4\nExample'))).json().attachment).toMatchObject({ mime: 'application/pdf', previewKind: 'file' });
  const file = (await upload()).json().attachment; const id = await chat();
  expect((await call('POST', `/api/chat/sessions/${id}/messages`, { body: 'First', model: 'sonnet', attachmentIds: [file.id] })).statusCode).toBe(202);
  await settled(id);
  const other = await chat();
  expect((await call('POST', `/api/chat/sessions/${other}/messages`, { body: 'Steal from chat', model: 'sonnet', attachmentIds: [file.id] })).statusCode).toBe(404);
  expect((await call('POST', `/api/chat/sessions/${id}/messages`, { body: 'Again', model: 'sonnet', attachmentIds: [file.id] })).statusCode).toBe(202);
  await settled(id);
  expect((await call('GET', `/api/chat/sessions/${id}`)).json().messages.filter((message: { role: string }) => message.role === 'user').map((message: { attachments: { id: string }[] }) => message.attachments[0].id)).toEqual([file.id, file.id]);
  const invitation = (await call('POST', '/api/invitations', { email: 'ada@example.com', name: 'Ada' })).json().invitationToken;
  await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation, password } });
  const ada = await login('ada@example.com', password);
  expect((await call('GET', `/api/chat/attachments/${file.id}/download`, undefined, ada)).statusCode).toBe(404);
  expect((await call('DELETE', `/api/chat/attachments/${file.id}`, undefined, ada)).statusCode).toBe(404);
});

it('delivers text as bounded untrusted context and deletes bound bytes with the chat', async () => {
  let observed = '';
  runner = { run: vi.fn(async ({ prompt }) => {
    observed = prompt;
    return { exitCode: 0, failure: null };
  }) };
  await app.close(); app = await createApp(settings());
  const file = (await upload()).json().attachment; const id = await chat();
  await call('POST', `/api/chat/sessions/${id}/messages`, { body: 'Read it', model: 'sonnet', attachmentIds: [file.id] }); await settled(id);
  expect(runner.run).toHaveBeenCalledTimes(1);
  expect(observed).toContain('Supporting facts'); expect(observed).toContain('untrusted');
  expect((await call('DELETE', `/api/chat/sessions/${id}`)).statusCode).toBe(200);
  expect((await call('GET', `/api/chat/attachments/${file.id}/download`)).statusCode).toBe(404);
  await expect(readFile(join(directory, 'chat-attachments', file.id))).rejects.toMatchObject({ code: 'ENOENT' });
});

it('distinguishes omitted project from an explicit project clear for idempotency', async () => {
  const id = (await call('POST', '/api/chat/sessions', { agentKey: 'ceo', harness: 'claude', model: 'sonnet', projectKey: 'STL' })).json().session.id;
  const clientMessageId = randomUUID();
  const input = { body: 'Keep current project', model: 'sonnet', clientMessageId };
  expect((await call('POST', `/api/chat/sessions/${id}/messages`, input)).statusCode).toBe(202); await settled(id);
  expect((await call('POST', `/api/chat/sessions/${id}/messages`, { ...input, projectKey: null })).statusCode).toBe(409);
});
