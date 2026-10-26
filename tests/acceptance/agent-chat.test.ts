import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../apps/api/src/app.ts';
import type { AgentRunner, ClaudeEvent, RunInput } from '../../packages/runner/src/claude.ts';

type Script = (input: RunInput) => Promise<{ exitCode: number | null; failure: string | null }>;

function scripted(events: ClaudeEvent[], result: { exitCode: number | null; failure: string | null } = { exitCode: 0, failure: null }): Script {
  return async ({ onEvent }) => { for (const event of events) onEvent(event); return result; };
}

describe('task chat with the CEO through Claude Code', () => {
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

  async function login(secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@arzov.local', password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  beforeEach(async () => {
    calls.length = 0;
    script = scripted([]);
    directory = await mkdtemp(join(tmpdir(), 'arz-chat-test-'));
    app = await createApp(settings(runner));
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login(initial);
    await app.inject({ method: 'POST', url: '/api/account/password', headers: headers(), payload: { currentPassword: initial, newPassword: password } });
    cookie = await login(password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  async function task() {
    const response = await app.inject({ method: 'POST', url: '/api/tasks', headers: headers(), payload: { title: 'Review match filters', projectKey: 'streeling', description: 'Synthetic description' } });
    return response.json().task as { id: string };
  }
  const send = (id: string, payload: object) => app.inject({ method: 'POST', url: `/api/tasks/${id}/chat`, headers: headers(), payload });
  const thread = async (id: string) => (await app.inject({ url: `/api/tasks/${id}/chat`, headers: headers() })).json();
  const settled = (id: string) => vi.waitFor(async () => {
    const current = await thread(id);
    expect(current.runs.some((run: { status: string }) => run.status === 'running')).toBe(false);
    return current;
  });

  it('starts empty, then records the user message, CEO reply, and an inherited Worker delegation', async () => {
    const { id } = await task();
    expect(await thread(id)).toEqual({ conversation: null, messages: [], runs: [] });
    script = scripted([
      { kind: 'session', sessionId: 'external' },
      { kind: 'delegation-started', ref: 'w1', agentType: 'worker', description: 'Inspect skills' },
      { kind: 'text', agent: 'worker', text: 'Found 17 skills.' },
      { kind: 'delegation-finished', ref: 'w1', succeeded: true, summary: 'Found 17 skills.' },
      { kind: 'text', agent: 'ceo', text: 'The Worker found 17 skills.' },
      { kind: 'result', isError: false, text: 'The Worker found 17 skills.', costUsd: 0.01 },
    ]);
    const accepted = await send(id, { body: 'How many skills do we have?', model: 'sonnet' });
    expect(accepted.statusCode).toBe(202);
    const result = await settled(id);
    expect(result.conversation).toMatchObject({ taskId: id, harness: 'claude', model: 'sonnet' });
    expect(result.messages.map((message: { role: string; body: string }) => [message.role, message.body])).toEqual([
      ['user', 'How many skills do we have?'], ['worker', 'Found 17 skills.'], ['ceo', 'The Worker found 17 skills.'],
    ]);
    const [ceo, worker] = result.runs;
    expect(ceo).toMatchObject({ agentKey: 'ceo', origin: 'selected', harness: 'claude', model: 'sonnet', status: 'succeeded', parentRunId: null });
    expect(worker).toMatchObject({ agentKey: 'worker', origin: 'inherited', harness: 'claude', model: 'sonnet', status: 'succeeded', parentRunId: ceo.id, description: 'Inspect skills' });
    expect(calls[0]!.prompt).toContain('STG-1');
    expect(calls[0]!.prompt).toContain('Review match filters');
    expect(calls[0]!.prompt).toContain('How many skills do we have?');
    expect(calls[0]!.invocation.args).toContain('--session-id');
    expect(calls[0]!.invocation.args).toContain('sonnet');
  });

  it('resumes the same Claude session for follow-ups and records failures truthfully', async () => {
    const { id } = await task();
    script = scripted([{ kind: 'session', sessionId: 's' }, { kind: 'result', isError: true, text: 'Not logged in · Please run /login', costUsd: null }], { exitCode: 1, failure: 'Claude Code exited with code 1' });
    await send(id, { body: 'First', model: 'opus' });
    let current = await settled(id);
    expect(current.runs[0]).toMatchObject({ status: 'failed', error: 'Not logged in · Please run /login' });
    script = scripted([{ kind: 'text', agent: 'ceo', text: 'Second answer' }]);
    await send(id, { body: 'Second', model: 'opus' });
    current = await settled(id);
    expect(calls[1]!.invocation.args).toContain('--resume');
    expect(calls[1]!.prompt).not.toContain('Review match filters');
    expect(current.runs.map((run: { status: string }) => run.status)).toEqual(['failed', 'succeeded']);
    script = scripted([], { exitCode: null, failure: 'Claude Code CLI is not installed in this runtime' });
    await send(id, { body: 'Third', model: 'haiku' });
    current = await settled(id);
    expect(current.conversation.model).toBe('haiku');
    expect(current.runs[2]).toMatchObject({ status: 'failed', error: 'Claude Code CLI is not installed in this runtime', model: 'haiku' });
  });

  it('does not resume a session that never started and fails delegations left open', async () => {
    const { id } = await task();
    script = scripted([], { exitCode: null, failure: 'Claude Code CLI is not installed in this runtime' });
    await send(id, { body: 'First', model: 'opus' });
    await settled(id);
    script = scripted([{ kind: 'session', sessionId: 's' }, { kind: 'delegation-started', ref: 'w2', agentType: 'worker', description: 'Long job' }, { kind: 'delegation-finished', ref: 'unknown', succeeded: true, summary: '' }, { kind: 'delegation-started', ref: 'x', agentType: 'general-purpose', description: 'Ignored' }]);
    await send(id, { body: 'Again', model: 'opus' });
    const current = await settled(id);
    expect(calls[1]!.invocation.args).toContain('--session-id');
    expect(current.runs.filter((run: { agentKey: string }) => run.agentKey === 'worker')).toEqual([expect.objectContaining({ status: 'failed', error: 'Delegation did not finish before the CEO run ended' })]);
  });

  it('rejects concurrent runs, invalid input, unknown tasks and anonymous access', async () => {
    const { id } = await task();
    let release!: () => void;
    script = () => new Promise((resolve) => { release = () => resolve({ exitCode: 0, failure: null }); });
    expect((await send(id, { body: 'Long', model: 'opus' })).statusCode).toBe(202);
    expect((await send(id, { body: 'Overlap', model: 'opus' })).statusCode).toBe(409);
    release();
    await settled(id);
    expect((await send(id, { body: '', model: 'opus' })).statusCode).toBe(400);
    expect((await send(id, { body: 'x', model: 'gpt' })).statusCode).toBe(400);
    expect((await send('missing', { body: 'x', model: 'opus' })).statusCode).toBe(404);
    expect((await app.inject({ url: '/api/tasks/missing/chat', headers: headers() })).statusCode).toBe(404);
    expect((await app.inject({ url: `/api/tasks/${id}/chat`, headers: { origin } })).statusCode).toBe(401);
  });

  it('records failed delegations and sanitizes storage failures', async () => {
    const { id } = await task();
    script = scripted([{ kind: 'delegation-started', ref: 'w3', agentType: 'worker', description: 'Fails' }, { kind: 'delegation-finished', ref: 'w3', succeeded: false, summary: '' }]);
    await send(id, { body: 'Try', model: 'opus' });
    expect((await settled(id)).runs[1]).toMatchObject({ agentKey: 'worker', status: 'failed', error: 'Delegation failed' });
    const database = new Database(join(directory, 'app.sqlite'));
    database.exec('DROP TABLE agent_message;');
    database.close();
    const result = await app.inject({ url: `/api/tasks/${id}/chat`, headers: headers() });
    expect(result.statusCode).toBe(500);
    expect(result.body).not.toContain('agent_message');
  });

  it('records a runner exception as a failed run', async () => {
    const { id } = await task();
    script = async () => { throw new Error('unexpected'); };
    await send(id, { body: 'Boom', model: 'opus' });
    expect((await settled(id)).runs[0]).toMatchObject({ status: 'failed', error: 'Agent run failed unexpectedly' });
  });

  it('answers 503 without a configured runtime and marks runs interrupted by a restart as failed', async () => {
    const { id } = await task();
    script = () => new Promise(() => undefined);
    await send(id, { body: 'Never finishes', model: 'opus' });
    await app.close();
    app = await createApp(settings());
    cookie = await login(password);
    expect((await send(id, { body: 'x', model: 'opus' })).statusCode).toBe(503);
    expect((await thread(id)).runs[0]).toMatchObject({ status: 'failed', error: 'Interrupted by an application restart' });
  });
});
