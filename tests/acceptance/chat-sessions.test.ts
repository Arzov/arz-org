import Database from 'better-sqlite3';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../apps/api/src/app.ts';
import type { AgentRunner, ClaudeEvent, RunInput } from '../../packages/runner/src/claude.ts';

type Script = (input: RunInput) => Promise<{ exitCode: number | null; failure: string | null }>;

function scripted(events: ClaudeEvent[], result: { exitCode: number | null; failure: string | null } = { exitCode: 0, failure: null }): Script {
  return async ({ onEvent }) => { for (const event of events) onEvent(event); return result; };
}

describe('chat sessions with a primary agent through Claude Code', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  let script: Script;
  const calls: RunInput[] = [];
  const runner: AgentRunner = { run: (input) => { calls.push(input); return script(input); } };
  const origin = 'http://localhost:3000';
  const password = 'Synthetic-Chat-Password-2026!';
  const settings = (agentRunner?: AgentRunner) => ({ databasePath: join(directory, 'app.sqlite'), configRoot: process.cwd(), baseUrl: origin, authSecret: 'synthetic-chat-key-not-real-credentials-only', bootstrapEmail: 'admin@arzov.local', bootstrapPasswordFile: join(directory, 'initial'), agentRunner });
  const headers = () => ({ origin, cookie });

  async function login(email: string, secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  beforeEach(async () => {
    calls.length = 0;
    script = scripted([]);
    directory = await mkdtemp(join(tmpdir(), 'arz-chat-test-'));
    app = await createApp(settings(runner));
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login('admin@arzov.local', initial);
    await app.inject({ method: 'POST', url: '/api/account/password', headers: headers(), payload: { currentPassword: initial, newPassword: password } });
    cookie = await login('admin@arzov.local', password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  const open = async (payload: object = { agentKey: 'ceo', model: 'sonnet' }) => app.inject({ method: 'POST', url: '/api/chat/sessions', headers: headers(), payload });
  const session = async () => (await open()).json().session as { id: string };
  const send = (id: string, payload: object) => app.inject({ method: 'POST', url: `/api/chat/sessions/${id}/messages`, headers: headers(), payload });
  const thread = async (id: string) => (await app.inject({ url: `/api/chat/sessions/${id}`, headers: headers() })).json();
  const settled = (id: string) => vi.waitFor(async () => {
    const current = await thread(id);
    expect(current.runs.some((run: { status: string }) => run.status === 'running')).toBe(false);
    return current;
  });

  it('opens sessions only with primary agents and lists the caller’s sessions newest first', async () => {
    expect((await open({ agentKey: 'worker', model: 'opus' })).statusCode).toBe(400);
    expect((await open({ agentKey: 'unknown', model: 'opus' })).statusCode).toBe(400);
    expect((await open({ agentKey: 'ceo', model: 'gpt' })).statusCode).toBe(400);
    const created = await open();
    expect(created.statusCode).toBe(201);
    expect(created.json().session).toMatchObject({ agentKey: 'ceo', harness: 'claude', model: 'sonnet', title: 'New session' });
    expect(created.json().session).not.toHaveProperty('sessionId');
    const second = await session();
    const listed = (await app.inject({ url: '/api/chat/sessions', headers: headers() })).json().sessions;
    expect(listed.map((entry: { id: string }) => entry.id)).toEqual([second.id, created.json().session.id]);
    expect(await thread(second.id)).toEqual({ session: expect.objectContaining({ id: second.id }), messages: [], runs: [] });
  });

  it('records the message, CEO reply and an inherited Worker delegation, and titles the session', async () => {
    const { id } = await session();
    script = scripted([
      { kind: 'session', sessionId: 'external' },
      { kind: 'delegation-started', ref: 'w1', agentType: 'worker', description: 'Inspect skills' },
      { kind: 'text', agent: 'worker', text: 'Found 17 skills.' },
      { kind: 'delegation-finished', ref: 'w1', succeeded: true, summary: 'Found 17 skills.' },
      { kind: 'text', agent: 'ceo', text: 'The Worker found 17 skills.' },
      { kind: 'result', isError: false, text: 'The Worker found 17 skills.', costUsd: 0.01 },
    ]);
    expect((await send(id, { body: 'How many skills do we have?', model: 'sonnet' })).statusCode).toBe(202);
    const result = await settled(id);
    expect(result.session.title).toBe('How many skills do we have?');
    expect(result.messages.map((message: { role: string; body: string }) => [message.role, message.body])).toEqual([
      ['user', 'How many skills do we have?'], ['worker', 'Found 17 skills.'], ['ceo', 'The Worker found 17 skills.'],
    ]);
    const [ceo, worker] = result.runs;
    expect(ceo).toMatchObject({ agentKey: 'ceo', origin: 'selected', model: 'sonnet', status: 'succeeded', parentRunId: null });
    expect(worker).toMatchObject({ agentKey: 'worker', origin: 'inherited', model: 'sonnet', status: 'succeeded', parentRunId: ceo.id });
    expect(calls[0]!.prompt).toBe('Message from admin@arzov.local:\nHow many skills do we have?');
    expect(calls[0]!.invocation.args).toContain('--session-id');
  });

  it('resumes the Claude session, truncates long titles, and records failures truthfully', async () => {
    const { id } = await session();
    script = scripted([{ kind: 'session', sessionId: 's' }, { kind: 'result', isError: true, text: 'Not logged in · Please run /login', costUsd: null }], { exitCode: 1, failure: 'Claude Code exited with code 1' });
    await send(id, { body: `Plan ${'x'.repeat(200)}`, model: 'opus' });
    let current = await settled(id);
    expect(current.session.title).toHaveLength(80);
    expect(current.runs[0]).toMatchObject({ status: 'failed', error: 'Not logged in · Please run /login' });
    script = scripted([{ kind: 'text', agent: 'ceo', text: 'Second' }]);
    await send(id, { body: 'Second', model: 'haiku' });
    current = await settled(id);
    expect(calls[1]!.invocation.args).toContain('--resume');
    expect(current.session.model).toBe('haiku');
    expect(current.session.title).toHaveLength(80);
  });

  it('does not resume a session that never started and fails delegations left open', async () => {
    const { id } = await session();
    script = scripted([], { exitCode: null, failure: 'Claude Code CLI is not installed in this runtime' });
    await send(id, { body: 'First', model: 'opus' });
    await settled(id);
    script = scripted([{ kind: 'session', sessionId: 's' }, { kind: 'delegation-started', ref: 'w2', agentType: 'worker', description: 'Long job' }, { kind: 'delegation-finished', ref: 'unknown', succeeded: true, summary: '' }, { kind: 'delegation-started', ref: 'x', agentType: 'general-purpose', description: 'Ignored' }]);
    await send(id, { body: 'Again', model: 'opus' });
    const current = await settled(id);
    expect(calls[1]!.invocation.args).toContain('--session-id');
    expect(current.runs.filter((run: { agentKey: string }) => run.agentKey === 'worker')).toEqual([expect.objectContaining({ status: 'failed', error: 'Delegation did not finish before the CEO run ended' })]);
  });

  it('records failed delegations, runner exceptions and sanitizes storage failures', async () => {
    const { id } = await session();
    script = scripted([{ kind: 'delegation-started', ref: 'w3', agentType: 'worker', description: 'Fails' }, { kind: 'delegation-finished', ref: 'w3', succeeded: false, summary: '' }]);
    await send(id, { body: 'Try', model: 'opus' });
    expect((await settled(id)).runs[1]).toMatchObject({ agentKey: 'worker', status: 'failed', error: 'Delegation failed' });
    script = async () => { throw new Error('unexpected'); };
    await send(id, { body: 'Boom', model: 'opus' });
    expect((await settled(id)).runs.at(-1)).toMatchObject({ status: 'failed', error: 'Agent run failed unexpectedly' });
    const database = new Database(join(directory, 'app.sqlite'));
    database.exec('DROP TABLE chat_message;');
    database.close();
    const result = await app.inject({ url: `/api/chat/sessions/${id}`, headers: headers() });
    expect(result.statusCode).toBe(500);
    expect(result.body).not.toContain('chat_message');
  });

  it('rejects concurrent runs, invalid input, other users’ sessions and anonymous access', async () => {
    const { id } = await session();
    let release!: () => void;
    script = () => new Promise((resolve) => { release = () => resolve({ exitCode: 0, failure: null }); });
    expect((await send(id, { body: 'Long', model: 'opus' })).statusCode).toBe(202);
    expect((await send(id, { body: 'Overlap', model: 'opus' })).statusCode).toBe(409);
    release();
    await settled(id);
    expect((await send(id, { body: '', model: 'opus' })).statusCode).toBe(400);
    expect((await send('missing', { body: 'x', model: 'opus' })).statusCode).toBe(404);
    const invitation = await app.inject({ method: 'POST', url: '/api/invitations', headers: headers(), payload: { email: 'other@example.com', name: 'Other' } });
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation.json().invitationToken, password } });
    cookie = await login('other@example.com', password);
    expect((await app.inject({ url: `/api/chat/sessions/${id}`, headers: headers() })).statusCode).toBe(404);
    expect((await send(id, { body: 'x', model: 'opus' })).statusCode).toBe(404);
    expect((await app.inject({ url: '/api/chat/sessions', headers: headers() })).json().sessions).toEqual([]);
    expect((await app.inject({ url: '/api/chat/sessions', headers: { origin } })).statusCode).toBe(401);
  });

  it('migrates task-bound conversations into titled CEO sessions that keep their Claude session', async () => {
    const task = (await app.inject({ method: 'POST', url: '/api/tasks', headers: headers(), payload: { title: 'Legacy chat', projectKey: 'arzov' } })).json().task;
    await app.close();
    const database = new Database(join(directory, 'app.sqlite'));
    const owner = (database.prepare('SELECT id FROM user').get() as { id: string }).id;
    database.exec('DROP TABLE chat_message; DROP TABLE chat_run; DROP TABLE chat_session;');
    for (const statement of readFileSync('packages/persistence/migrations/0003_agent_chat.sql', 'utf8').split('--> statement-breakpoint')) database.exec(statement);
    database.prepare("INSERT INTO agent_conversation VALUES ('c1', ?, 'claude', 'opus', 'claude-s1', 1, ?, 1000)").run(task.id, owner);
    database.prepare("INSERT INTO agent_run VALUES ('r1', 'c1', NULL, NULL, 'ceo', 'claude', 'opus', 'selected', 'succeeded', '', NULL, ?, 1000, 2000)").run(owner);
    database.prepare("INSERT INTO agent_run VALUES ('r2', 'c1', 'r1', 'w', 'worker', 'claude', 'opus', 'inherited', 'succeeded', 'Read', NULL, ?, 1500, 1800)").run(owner);
    database.prepare("INSERT INTO agent_message VALUES ('m1', 'c1', 1, 'user', ?, 'r1', 'hola', 1000)").run(owner);
    database.prepare('DELETE FROM __drizzle_migrations WHERE created_at = 1793000000005').run();
    database.close();
    app = await createApp(settings(runner));
    cookie = await login('admin@arzov.local', password);
    const [migrated] = (await app.inject({ url: '/api/chat/sessions', headers: headers() })).json().sessions;
    expect(migrated).toMatchObject({ id: 'c1', agentKey: 'ceo', title: 'ARZ-1 · Legacy chat', model: 'opus' });
    const current = await thread('c1');
    expect(current.messages.map((message: { body: string }) => message.body)).toEqual(['hola']);
    expect(current.runs.map((run: { id: string; parentRunId: string | null }) => [run.id, run.parentRunId])).toEqual([['r1', null], ['r2', 'r1']]);
    await send('c1', { body: 'Follow-up', model: 'opus' });
    await settled('c1');
    expect(calls.at(-1)!.invocation.args).toContain('--resume');
    expect((await thread('c1')).session.title).toBe('ARZ-1 · Legacy chat');
  });

  it('answers 503 without a runtime and marks runs interrupted by a restart as failed', async () => {
    const { id } = await session();
    script = () => new Promise(() => undefined);
    await send(id, { body: 'Never finishes', model: 'opus' });
    await app.close();
    app = await createApp(settings());
    cookie = await login('admin@arzov.local', password);
    expect((await send(id, { body: 'x', model: 'opus' })).statusCode).toBe(503);
    expect((await thread(id)).runs[0]).toMatchObject({ status: 'failed', error: 'Interrupted by an application restart' });
  });
});
