import Database from 'better-sqlite3';
import { count, eq, sql } from 'drizzle-orm';
import { schema } from '../../packages/persistence/src/index.ts';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectionFor, createApp } from '../app-fixture.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import type { AgentRunner, ClaudeEvent, RunInput } from '../../packages/runner/src/claude.ts';
import { undoOrganizations } from '../migration-fixture.ts';
import { snapshotLegacy, replayLegacy } from '../legacy-postgres-fixture.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

type Script = (input: RunInput) => Promise<{ exitCode: number | null; failure: string | null; stopped?: boolean }>;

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
  let sandboxAvailable = false;
  const settings = (agentRunner?: AgentRunner) => ({ sandbox: async () => ({ available: sandboxAvailable, detail: 'test' }), databasePath: join(directory, 'app.sqlite'), baseUrl: origin, authSecret: 'synthetic-chat-key-not-real-credentials-only', bootstrapEmail: 'admin@arzov.local', bootstrapOrganization: { key: 'ARZ', name: 'Arzov' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, agentRunner,
    workspacesRoot: join(directory, 'workspaces'), environment: (userId: string) => ({ env: { HOME: `/homes/${userId}`, PATH: '/bin' }, deniedPaths: ['/homes'] }), runRetryDelayMs: 1 });
  const headers = () => ({ origin, cookie });

  async function login(email: string, secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  beforeEach(async () => {
    calls.length = 0;
    sandboxAvailable = false;
    script = scripted([]);
    directory = await mkdtemp(join(tmpdir(), 'arz-chat-test-'));
    app = await createApp(settings(runner));
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login('admin@arzov.local', initial);
    await app.inject({ method: 'POST', url: '/api/account/password', headers: headers(), payload: { currentPassword: initial, newPassword: password } });
    cookie = await login('admin@arzov.local', password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  const open = async (payload: object = { agentKey: 'ceo', harness: 'claude', model: 'sonnet' }) => app.inject({ method: 'POST', url: '/api/chat/sessions', headers: headers(), payload });
  const session = async () => (await open()).json().session as { id: string };
  const send = (id: string, payload: object) => app.inject({ method: 'POST', url: `/api/chat/sessions/${id}/messages`, headers: headers(), payload });
  const thread = async (id: string) => (await app.inject({ url: `/api/chat/sessions/${id}`, headers: headers() })).json();
  const settled = (id: string) => vi.waitFor(async () => {
    const current = await thread(id);
    expect(current.runs.some((run: { status: string }) => run.status === 'running')).toBe(false);
    return current;
  });

  it('opens sessions only with primary agents and lists the caller’s sessions newest first', async () => {
    expect((await open({ agentKey: 'worker', harness: 'claude', model: 'opus' })).statusCode).toBe(400);
    expect((await open({ agentKey: 'unknown', harness: 'claude', model: 'opus' })).statusCode).toBe(400);
    expect((await open({ agentKey: 'ceo', harness: 'claude', model: 'gpt' })).statusCode).toBe(400);
    expect((await open({ agentKey: 'ceo', harness: 'gemini', model: 'x' })).statusCode).toBe(400);
    expect((await open({ agentKey: 'ceo', model: 'opus' })).statusCode).toBe(400);
    expect((await open({ agentKey: 'ceo', harness: 'claude', model: 'opus', effort: 'ultra' })).statusCode).toBe(400);
    expect((await open({ agentKey: 'ceo', harness: 'opencode', model: 'big-pickle' })).statusCode).toBe(400);
    expect((await open({ agentKey: 'ceo', harness: 'claude', model: 'opus', effort: 'max' })).json().session.effort).toBe('max');
    const created = await open();
    expect(created.statusCode).toBe(201);
    expect(created.json().session).toMatchObject({ agentKey: 'ceo', harness: 'claude', model: 'sonnet', effort: null, title: 'New session' });
    expect(created.json().session).not.toHaveProperty('runtimeSessionId');
    expect(created.json().session).not.toHaveProperty('sessionId');
    const second = await session();
    const listed = (await app.inject({ url: '/api/chat/sessions', headers: headers() })).json().sessions;
    expect(listed.map((entry: { id: string }) => entry.id).slice(0, 2)).toEqual([second.id, created.json().session.id]);
    expect(await thread(second.id)).toEqual({ session: expect.objectContaining({ id: second.id }), messages: [], runs: [], activity: [] });
  });

  it('starts a local runner event as an audited run without fabricating a human message', async () => {
    const id = (await session()).id;
    const connection = await connectionFor(join(directory, 'app.sqlite'));
    const store = await openPersistence(connection);
    try {
      const user = (await app.inject({ url: '/api/session', headers: headers() })).json().user;
      const actor = { id: user.id, organizationId: user.organization.id };
      const run = await store.chat.beginLocalEvent({ id, actor, eventRef: 'job-1:analysis', now: new Date('2026-11-01T12:00:00Z'), presetSession: true });
      const current = await store.chat.thread(id, actor);
      expect(current.messages).toEqual([]);
      expect(current.runs).toMatchObject([{ id: run.runId, origin: 'local-event', description: 'Local review job-1:analysis', status: 'running' }]);
      await expect(store.chat.beginLocalEvent({ id, actor, eventRef: 'job-1:result', now: new Date(), presetSession: true })).rejects.toThrow(/already working/i);
      await store.chat.finish(run, null, null, new Date());
      await expect(store.chat.beginLocalEvent({ id, actor, eventRef: 'job-1:analysis', now: new Date(), presetSession: true })).rejects.toThrow(/already handled/i);
    } finally { await connection.close(); }
  });

  it('works on an optional project: chosen when opening or on any message, cleared with null, and described to the agent', async () => {
    const promptOf = () => { const args = calls.at(-1)!.invocation.args; return args[args.indexOf('--append-system-prompt') + 1]!; };
    expect((await open({ agentKey: 'ceo', harness: 'claude', model: 'sonnet', projectKey: 'NOPE' })).statusCode).toBe(400);
    // The reserved organization scope is not a project to work on.
    expect((await open({ agentKey: 'ceo', harness: 'claude', model: 'sonnet', projectKey: 'ORG' })).statusCode).toBe(400);
    expect((await open()).json().session.projectKey).toBeNull();
    const created = await open({ agentKey: 'ceo', harness: 'claude', model: 'sonnet', projectKey: 'STG' });
    expect(created.statusCode).toBe(201);
    const { id } = created.json().session;
    expect(created.json().session.projectKey).toBe('STG');
    await send(id, { body: 'Plan the next release', model: 'sonnet', effort: null });
    await settled(id);
    expect(promptOf()).toMatch(/This chat works on the project .* \(STG\)/);
    expect(promptOf()).toContain('projectKey "STG"');
    // Omitted keeps the project; another key switches it; null works without one.
    await send(id, { body: 'Switch', model: 'sonnet', effort: null, projectKey: 'ARZ' });
    await settled(id);
    expect((await thread(id)).session.projectKey).toBe('ARZ');
    expect(promptOf()).toMatch(/\(ARZ\)/);
    await send(id, { body: 'No project now', model: 'sonnet', effort: null, projectKey: null });
    await settled(id);
    expect((await thread(id)).session.projectKey).toBeNull();
    expect(promptOf()).not.toContain('This chat works on the project');
    expect((await send(id, { body: 'Bad', model: 'sonnet', effort: null, projectKey: 'ORG' })).statusCode).toBe(400);
    // Bare projects are described without empty parts.
    await app.inject({ method: 'POST', url: '/api/projects', headers: headers(), payload: { key: 'WEB', name: 'Website', description: '' } });
    expect((await app.inject({ method: 'POST', url: '/api/projects/WEB/repositories', headers: headers(), payload: { github: 'Arzov/web', layer: 'App', purpose: 'Site' } })).json()).toMatchObject({ repository: { github: 'Arzov/web' } });
    await app.inject({ method: 'POST', url: '/api/projects', headers: headers(), payload: { key: 'EMP', name: 'Empty', description: 'Nothing yet.' } });
    await send(id, { body: 'Web', model: 'sonnet', effort: null, projectKey: 'WEB' });
    await settled(id);
    expect(promptOf()).toContain('This chat works on the project Website (WEB).\n');
    expect(promptOf()).toContain('- Arzov/web (App): Site\n');
    await send(id, { body: 'Empty', model: 'sonnet', effort: null, projectKey: 'EMP' });
    await settled(id);
    expect(promptOf()).toContain('It has no registered repositories yet.');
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
    expect(calls[0]!.invocation.args).not.toContain('--effort');
    // The run uses the sender's own home and logins, and cannot read other people's homes.
    expect(calls[0]!.invocation.env).toMatchObject({ HOME: expect.stringMatching(/^\/homes\/\S+$/), PATH: '/bin' });
    expect(calls[0]!.invocation.args).toContain('Read(//homes/**)');
  });

  it('switches runtime mid-session, passes unseen history to each runtime, and resumes each runtime session', async () => {
    const { id } = await session();
    script = scripted([{ kind: 'session', sessionId: 'claude-side' }, { kind: 'text', agent: 'ceo', text: 'Plan: ship the landing page.' }]);
    await send(id, { body: 'Draft a plan', model: 'sonnet' });
    await settled(id);
    script = scripted([{ kind: 'session', sessionId: 'ses_open' }, { kind: 'text', agent: 'ceo', text: 'Reviewed with OpenCode.' }]);
    await send(id, { body: 'Review it', harness: 'opencode', model: 'opencode/big-pickle' });
    let current = await settled(id);
    expect(calls[1]!.invocation.command).toBe('opencode');
    expect(calls[1]!.prompt).toContain('Conversation so far');
    expect(calls[1]!.prompt).toContain('[User] Draft a plan');
    expect(calls[1]!.prompt).toContain('[CEO] Plan: ship the landing page.');
    expect(calls[1]!.prompt.endsWith('Message from admin@arzov.local:\nReview it')).toBe(true);
    expect(current.session).toMatchObject({ harness: 'opencode', model: 'opencode/big-pickle' });
    expect(current.runs.map((run: { harness: string }) => run.harness)).toEqual(['claude', 'opencode']);
    script = scripted([{ kind: 'text', agent: 'ceo', text: 'Back on Claude.' }]);
    await send(id, { body: 'Summarize', harness: 'claude', model: 'haiku' });
    current = await settled(id);
    expect(calls[2]!.invocation.args).toContain('--resume');
    expect(calls[2]!.prompt).not.toContain('Draft a plan');
    expect(calls[2]!.prompt).toContain('[User] Review it');
    expect(calls[2]!.prompt).toContain('[CEO] Reviewed with OpenCode.');
    script = scripted([]);
    await send(id, { body: 'Again on OpenCode', harness: 'opencode', model: 'opencode/big-pickle' });
    await settled(id);
    expect(calls[3]!.invocation.args).toEqual(expect.arrayContaining(['--session', 'ses_open']));
    expect(calls[3]!.prompt).toContain('[CEO] Back on Claude.');
    expect(calls[3]!.prompt).not.toContain('[User] Review it');
    expect((await send(id, { body: 'x', agentKey: 'worker', model: 'opus' })).statusCode).toBe(400);
    expect((await send(id, { body: 'x', harness: 'gemini', model: 'opus' })).statusCode).toBe(400);
  });

  it('bounds long histories, records activity and classifies limit and sign-in failures', async () => {
    const { id } = await session();
    script = scripted([{ kind: 'session', sessionId: 's' }, { kind: 'text', agent: 'ceo', text: 'y'.repeat(7000) }]);
    for (const body of ['one', 'two', 'three', 'four']) { await send(id, { body: `${body} ${'x'.repeat(7000)}`, model: 'sonnet' }); await settled(id); }
    script = scripted([
      { kind: 'activity', agent: 'ceo', text: 'Read /app/README.md' },
      { kind: 'activity', agent: 'worker', text: 'Grep worker' },
      { kind: 'result', isError: true, text: "You've hit your usage limit. Try again at 5 PM.", costUsd: null },
    ], { exitCode: 1, failure: 'Codex exited with code 1' });
    await send(id, { body: 'Long history', harness: 'opencode', model: 'opencode/big-pickle' });
    const current = await settled(id);
    expect(calls.at(-1)!.prompt).toContain('(earlier messages omitted)');
    expect(calls.at(-1)!.prompt.length).toBeLessThan(30_000);
    expect(current.runs.at(-1)).toMatchObject({ status: 'failed', errorKind: 'limit' });
    expect(current.activity.slice(-2).map((entry: { agent: string; text: string; runId: string }) => [entry.agent, entry.text, entry.runId])).toEqual([
      ['ceo', 'Read /app/README.md', current.runs.at(-1).id], ['worker', 'Grep worker', current.runs.at(-1).id],
    ]);
    script = scripted([{ kind: 'result', isError: true, text: 'Not logged in · Please run /login', costUsd: null }]);
    await send(id, { body: 'Who am I', model: 'sonnet', harness: 'claude' });
    expect((await settled(id)).runs.at(-1)).toMatchObject({ errorKind: 'auth' });
  });

  it('runs OpenCode sessions, stores the session id the CLI reports, and resumes it', async () => {
    const { id } = (await open({ agentKey: 'ceo', harness: 'opencode', model: 'opencode/big-pickle', effort: 'high' })).json().session;
    script = scripted([
      { kind: 'session', sessionId: 'ses_runtime' },
      { kind: 'delegation-started', ref: 'call_1', agentType: 'worker', description: 'Reply' },
      { kind: 'text', agent: 'worker', text: 'PONG' },
      { kind: 'delegation-finished', ref: 'call_1', succeeded: true, summary: 'PONG' },
      { kind: 'text', agent: 'ceo', text: 'It said PONG' },
    ]);
    await send(id, { body: 'Delegate', model: 'opencode/big-pickle', effort: 'high' });
    const current = await settled(id);
    expect(calls[0]!.invocation.command).toBe('opencode');
    expect(calls[0]!.parse!('{"type":"text","part":{"text":"from opencode"}}')).toEqual([{ kind: 'text', agent: 'ceo', text: 'from opencode' }]);
    expect(calls[0]!.invocation.args).not.toContain('--session');
    expect(current.runs.map((run: { agentKey: string; harness: string; effort: string | null }) => [run.agentKey, run.harness, run.effort])).toEqual([['ceo', 'opencode', 'high'], ['worker', 'opencode', 'high']]);
    expect((await send(id, { body: 'x', model: 'opus', effort: null })).statusCode).toBe(400);
    script = scripted([]);
    await send(id, { body: 'Again', model: 'openai/gpt-4.1', effort: null });
    await settled(id);
    expect(calls[1]!.invocation.args).toEqual(expect.arrayContaining(['--session', 'ses_runtime', '-m', 'openai/gpt-4.1']));
  });

  const transient = { kind: 'result' as const, isError: true, text: 'Unexpected server error. Check server logs for details.', costUsd: null };

  it('retries a momentary OpenCode server error that happens before any output, and answers normally', async () => {
    const { id } = (await open({ agentKey: 'ceo', harness: 'opencode', model: 'opencode/big-pickle' })).json().session;
    const attempts = [scripted([{ kind: 'session', sessionId: 'ses_a' }, transient]), scripted([{ kind: 'session', sessionId: 'ses_b' }, { kind: 'text', agent: 'ceo', text: 'Hola, ¿en qué te ayudo?' }])];
    script = (input) => attempts.shift()!(input);
    await send(id, { body: 'hola', model: 'opencode/big-pickle', effort: null });
    const current = await settled(id);
    expect(calls).toHaveLength(2);
    expect(current.runs[0]).toMatchObject({ status: 'succeeded', error: null });
    expect(current.messages.filter((message: { role: string }) => message.role === 'ceo').map((message: { body: string }) => message.body)).toEqual(['Hola, ¿en qué te ayudo?']);
  });

  it('does not retry once the runtime has produced output or for other failures, and says how many times it tried', async () => {
    const { id } = (await open({ agentKey: 'ceo', harness: 'opencode', model: 'opencode/big-pickle' })).json().session;
    // After output (text, tools, thinking) a retry could repeat work: the failure is reported as it is.
    script = scripted([{ kind: 'text', agent: 'ceo', text: 'Working on it' }, transient]);
    await send(id, { body: 'one', model: 'opencode/big-pickle', effort: null });
    expect((await settled(id)).runs[0]).toMatchObject({ status: 'failed', error: 'Unexpected server error. Check server logs for details.' });
    expect(calls).toHaveLength(1);
    // Failures that are not momentary are not retried either.
    calls.length = 0;
    script = scripted([{ kind: 'result', isError: true, text: 'Not logged in · Please run /login', costUsd: null }]);
    await send(id, { body: 'two', model: 'opencode/big-pickle', effort: null });
    await vi.waitFor(async () => expect((await thread(id)).runs.filter((run: { status: string }) => run.status === 'failed')).toHaveLength(2));
    expect(calls).toHaveLength(1);
    // A server that keeps failing is tried three times, then the person is told what to do.
    calls.length = 0;
    script = scripted([transient]);
    await send(id, { body: 'three', model: 'opencode/big-pickle', effort: null });
    await vi.waitFor(async () => expect((await thread(id)).runs.filter((run: { status: string }) => run.status === 'failed')).toHaveLength(3));
    expect(calls).toHaveLength(3);
    const last = (await thread(id)).runs.at(-1);
    expect(last.error).toMatch(/Unexpected server error.*Tried 3 times.*send the message again or choose another model/i);
  });

  it('gives every run of a chat session the same working directory, so runtimes that remember it can resume', async () => {
    // OpenCode and Claude Code tie a conversation to the folder it started in: a new random folder per run made every resume fail.
    const first = (await open({ agentKey: 'ceo', harness: 'opencode', model: 'opencode/big-pickle' })).json().session;
    const other = (await open({ agentKey: 'ceo', harness: 'opencode', model: 'opencode/big-pickle' })).json().session;
    script = scripted([{ kind: 'session', sessionId: 'ses_a' }, { kind: 'text', agent: 'ceo', text: 'one' }]);
    await send(first.id, { body: 'first', model: 'opencode/big-pickle', effort: null });
    await settled(first.id);
    await send(first.id, { body: 'second', model: 'opencode/big-pickle', effort: null });
    await vi.waitFor(async () => expect((await thread(first.id)).runs).toHaveLength(2));
    await settled(first.id);
    await send(other.id, { body: 'elsewhere', model: 'opencode/big-pickle', effort: null });
    await settled(other.id);
    expect(calls).toHaveLength(3);
    expect(calls[0]!.invocation.cwd).toBe(calls[1]!.invocation.cwd);
    expect(calls[0]!.invocation.cwd).toContain(first.id);
    expect(calls[2]!.invocation.cwd).not.toBe(calls[0]!.invocation.cwd);
    // The second run does resume the runtime session the first one reported.
    expect(calls[1]!.invocation.args).toEqual(expect.arrayContaining(['--session', 'ses_a']));
  });

  it('forgets runtime sessions that were tied to a throwaway folder when upgrading, so the next message starts a working one', async () => {
    const { id } = (await open({ agentKey: 'ceo', harness: 'opencode', model: 'opencode/big-pickle' })).json().session;
    script = scripted([{ kind: 'session', sessionId: 'ses_stale' }, { kind: 'text', agent: 'ceo', text: 'hi' }]);
    await send(id, { body: 'hola', model: 'opencode/big-pickle', effort: null });
    await settled(id);
    await app.close();
    await snapshotLegacy(join(directory, 'app.sqlite'));
    const legacy = new Database(join(directory, 'app.sqlite'));
    try {
      // Later migrations replay too, so what they added goes first.
      legacy.exec('DROP TABLE IF EXISTS organization_logo; ALTER TABLE organization DROP COLUMN logo_updated_at; ALTER TABLE chat_session DROP COLUMN project_key; DROP TABLE IF EXISTS task_comment; DROP TABLE IF EXISTS worktree; DROP INDEX IF EXISTS task_assignee_idx; ALTER TABLE task DROP COLUMN assignee_id;');
      legacy.prepare('DELETE FROM __drizzle_migrations WHERE created_at >= ?').run(1793000000022);
    } finally { legacy.close(); }
    await replayLegacy(join(directory, 'app.sqlite'));
    app = await createApp(settings(runner));
    cookie = await login('admin@arzov.local', password);
    calls.length = 0;
    script = scripted([{ kind: 'session', sessionId: 'ses_fresh' }, { kind: 'text', agent: 'ceo', text: 'again' }]);
    await send(id, { body: 'sigues ahi?', model: 'opencode/big-pickle', effort: null });
    await vi.waitFor(async () => expect((await thread(id)).runs).toHaveLength(2));
    await settled(id);
    expect(calls[0]!.invocation.args).not.toContain('--session');
    // The conversation so far is replayed to the new runtime session from the app's own history.
    expect(calls[0]!.prompt).toContain('hola');
  });

  it('runs agents inside the sandbox wherever it works, and read-only where it does not', async () => {
    const message = async (body: string) => { const { id } = await session(); await send(id, { body, model: 'sonnet', effort: null }); await settled(id); return calls.at(-1)!; };
    // Available: the same command, wrapped, with write tools and the person's own folders only.
    sandboxAvailable = true;
    const sandboxed = await message('write');
    const { command, args, cwd } = sandboxed.invocation;
    const env = sandboxed.invocation.env ?? {};
    expect(command).toBe('bwrap');
    const inner = args.slice(args.indexOf('--') + 1);
    expect(inner[0]).toBe('claude');
    expect(inner).toEqual(expect.arrayContaining(['Edit', 'Write', 'Bash', '--permission-mode', 'bypassPermissions']));
    expect(inner.join(' ')).toContain('run commands and change files');
    // The sandbox already hides everyone else's home, so no file-tool deny rule may block the person's own clones and worktrees.
    expect(inner).not.toContain('--disallowedTools');
    expect(args).toEqual(expect.arrayContaining(['--tmpfs', directory, '--tmpfs', '/homes', '--tmpfs', '/tmp']));
    expect(args.join(' ')).toContain(`--bind ${env.HOME} ${env.HOME}`);
    expect(args.join(' ')).toContain(`--bind ${cwd} ${cwd}`);
    // Every worktree is hidden but the person's own in this organization, which comes back writable.
    expect(args).toEqual(expect.arrayContaining(['--tmpfs', join(directory, 'workspaces')]));
    expect(args.join(' ')).toMatch(new RegExp(`--bind ${join(directory, 'workspaces')}/[A-Z]+/[^ ]+ `));
    expect(env.HOME).toMatch(/^\/homes\//);
    // The sandbox does not work on this host: fail closed, read-only.
    sandboxAvailable = false;
    const closed = await message('closed');
    expect(closed.invocation.command).toBe('claude');
    expect(closed.invocation.args).not.toContain('Bash');
    expect(closed.invocation.args.join(' ')).toContain('cannot edit repository files');
    // Without the sandbox, file tools are kept out of other people's homes by deny rules instead.
    expect(closed.invocation.args).toEqual(expect.arrayContaining(['--disallowedTools', 'Read(//homes/**)']));
  });

  it('runs Codex sessions without resuming before the CLI reports a thread', async () => {
    const { id } = (await open({ agentKey: 'ceo', harness: 'codex', model: 'default', effort: 'ultra' })).json().session;
    script = scripted([{ kind: 'result', isError: true, text: 'Not signed in', costUsd: null }], { exitCode: 1, failure: 'Codex exited with code 1' });
    await send(id, { body: 'Hi', model: 'default', effort: 'ultra' });
    expect((await settled(id)).runs[0]).toMatchObject({ harness: 'codex', status: 'failed', error: 'Not signed in' });
    expect(calls[0]!.invocation.command).toBe('codex');
    script = scripted([{ kind: 'session', sessionId: 'thread-1' }, { kind: 'text', agent: 'ceo', text: 'Hello' }]);
    await send(id, { body: 'Again', model: 'gpt-6-astra', effort: null });
    await settled(id);
    expect(calls[1]!.invocation.args).not.toContain('resume');
    script = scripted([]);
    await send(id, { body: 'Third', model: 'gpt-6-astra', effort: null });
    await settled(id);
    expect(calls[2]!.invocation.args.slice(-3)).toEqual(['resume', 'thread-1', '-']);
  });

  it('applies the chosen effort per message, records it on the run, and lets the Worker inherit it', async () => {
    const { id } = await session();
    script = scripted([{ kind: 'delegation-started', ref: 'w', agentType: 'worker', description: 'Check' }, { kind: 'delegation-finished', ref: 'w', succeeded: true, summary: '' }]);
    await send(id, { body: 'Think hard', model: 'opus', effort: 'high' });
    let current = await settled(id);
    expect(calls[0]!.invocation.args).toEqual(expect.arrayContaining(['--effort', 'high']));
    expect(current.session.effort).toBe('high');
    expect(current.runs.map((run: { agentKey: string; effort: string | null }) => [run.agentKey, run.effort])).toEqual([['ceo', 'high'], ['worker', 'high']]);
    script = scripted([]);
    await send(id, { body: 'Quick', model: 'haiku', effort: null });
    current = await settled(id);
    expect(calls[1]!.invocation.args).not.toContain('--effort');
    expect(current.session.effort).toBeNull();
    expect((await send(id, { body: 'x', model: 'opus', effort: 'turbo' })).statusCode).toBe(400);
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
    const database = await connectionFor(join(directory, 'app.sqlite'));
    await database.db.execute(sql`DROP TABLE chat_message CASCADE`);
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
    await vi.waitFor(() => expect(release).toBeDefined());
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
    const task = (await app.inject({ method: 'POST', url: '/api/tasks', headers: headers(), payload: { title: 'Legacy chat', projectKey: 'ARZ' } })).json().task;
    await app.close();
    await snapshotLegacy(join(directory, 'app.sqlite'));
    const database = new Database(join(directory, 'app.sqlite'));
    undoOrganizations(database);
    const owner = (database.prepare('SELECT id FROM user').get() as { id: string }).id;
    database.exec('DROP TABLE chat_activity; DROP TABLE chat_runtime_session; DROP TABLE chat_message; DROP TABLE chat_run; DROP TABLE chat_session;');
    for (const statement of readFileSync('packages/persistence/legacy-sqlite-migrations/0003_agent_chat.sql', 'utf8').split('--> statement-breakpoint')) database.exec(statement);
    database.prepare("INSERT INTO agent_conversation VALUES ('c1', ?, 'claude', 'opus', 'claude-s1', 1, ?, 1000)").run(task.id, owner);
    database.prepare("INSERT INTO agent_run VALUES ('r1', 'c1', NULL, NULL, 'ceo', 'claude', 'opus', 'selected', 'succeeded', '', NULL, ?, 1000, 2000)").run(owner);
    database.prepare("INSERT INTO agent_run VALUES ('r2', 'c1', 'r1', 'w', 'worker', 'claude', 'opus', 'inherited', 'succeeded', 'Read', NULL, ?, 1500, 1800)").run(owner);
    database.prepare("INSERT INTO agent_message VALUES ('m1', 'c1', 1, 'user', ?, 'r1', 'hola', 1000)").run(owner);
    // Drizzle applies migrations newer than the last recorded one: undo 0009 and 0011 too and re-run from 0005.
    database.exec('DROP INDEX task_archived_idx; ALTER TABLE task DROP COLUMN archived_at; ALTER TABLE task DROP COLUMN repositories;');
    database.prepare('DELETE FROM __drizzle_migrations WHERE created_at >= 1793000000005').run();
    database.close();
    await replayLegacy(join(directory, 'app.sqlite'));
    app = await createApp(settings(runner));
    cookie = await login('admin@arzov.local', password);
    const [migrated] = (await app.inject({ url: '/api/chat/sessions', headers: headers() })).json().sessions;
    expect(migrated).toMatchObject({ id: 'c1', agentKey: 'ceo', title: 'ARZ-1 · Legacy chat', model: 'opus' });
    const current = await thread('c1');
    expect(current.messages.map((message: { body: string }) => message.body)).toEqual(['hola']);
    expect(current.runs.map((run: { id: string; parentRunId: string | null }) => [run.id, run.parentRunId])).toEqual([['r1', null], ['r2', 'r1']]);
    await send('c1', { body: 'Follow-up', model: 'opus' });
    await settled('c1');
    // Migration 0022 forgets runtime sessions started in throwaway folders: the follow-up starts a fresh one and gets the history.
    expect(calls.at(-1)!.invocation.args).not.toContain('--resume');
    expect(calls.at(-1)!.prompt).toContain('hola');
    expect((await thread('c1')).session.title).toBe('ARZ-1 · Legacy chat');
  });

  it('deletes a session with its messages, runs and activity, but not while it runs or for other users', async () => {
    const { id } = await session();
    const keep = await session();
    script = scripted([{ kind: 'session', sessionId: 's' }, { kind: 'activity', agent: 'ceo', text: 'Read x' }, { kind: 'text', agent: 'ceo', text: 'Done' }]);
    await send(id, { body: 'Work', model: 'sonnet' });
    await settled(id);
    const remove = (target: string) => app.inject({ method: 'DELETE', url: `/api/chat/sessions/${target}`, headers: headers() });
    let release!: () => void;
    script = () => new Promise((resolve) => { release = () => resolve({ exitCode: 0, failure: null }); });
    await send(keep.id, { body: 'Long', model: 'sonnet' });
    expect((await remove(keep.id)).statusCode).toBe(409);
    await vi.waitFor(() => expect(release).toBeDefined());
    release();
    await settled(keep.id);
    expect((await remove(id)).json()).toEqual({ deleted: true });
    expect((await app.inject({ url: `/api/chat/sessions/${id}`, headers: headers() })).statusCode).toBe(404);
    expect((await remove(id)).statusCode).toBe(404);
    expect((await app.inject({ url: '/api/chat/sessions', headers: headers() })).json().sessions.map((entry: { id: string }) => entry.id)).toEqual([keep.id]);
    const database = await connectionFor(join(directory, 'app.sqlite'));
    for (const table of [schema.chatMessage, schema.chatRun, schema.chatActivity, schema.chatRuntimeSession]) {
      expect((await database.db.select({ n: count() }).from(table).where(eq(table.sessionId, id)))[0]!.n).toBe(0);
    }
  });

  it('stops a running agent on request and records the timeline of thinking, tools and delegation', async () => {
    const { id } = await session();
    let signal: AbortSignal | undefined;
    script = (input) => new Promise((resolve) => {
      input.onEvent({ kind: 'thinking', agent: 'ceo', text: 'Plan the steps' });
      input.onEvent({ kind: 'delegation-started', ref: 'w1', agentType: 'worker', description: 'Check repos' });
      input.onEvent({ kind: 'activity', agent: 'worker', text: 'Read README.md' });
      signal = input.signal;
      input.signal!.addEventListener('abort', () => resolve({ exitCode: null, failure: 'Stopped by the user', stopped: true }));
    });
    await send(id, { body: 'Long job', model: 'sonnet' });
    await vi.waitFor(() => expect(signal).toBeDefined());
    const stop = await app.inject({ method: 'POST', url: `/api/chat/sessions/${id}/stop`, headers: headers(), payload: {} });
    expect(stop.statusCode).toBe(202);
    const current = await settled(id);
    expect(signal!.aborted).toBe(true);
    expect(current.runs[0]).toMatchObject({ status: 'failed', stopped: true, error: 'Stopped by the user', errorKind: null });
    expect(current.activity.map((entry: { kind: string; agent: string; text: string }) => [entry.kind, entry.agent, entry.text])).toEqual([
      ['thinking', 'ceo', 'Plan the steps'],
      ['delegation', 'worker', 'Delegated to worker: Check repos'],
      ['tool', 'worker', 'Read README.md'],
    ]);
    expect((await app.inject({ method: 'POST', url: `/api/chat/sessions/${id}/stop`, headers: headers(), payload: {} })).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: '/api/chat/sessions/missing/stop', headers: headers(), payload: {} })).statusCode).toBe(404);
    script = scripted([{ kind: 'delegation-started', ref: 'w2', agentType: 'worker', description: 'Second' }, { kind: 'delegation-finished', ref: 'w2', succeeded: false, summary: '' }]);
    await send(id, { body: 'Again', model: 'sonnet' });
    const after = await settled(id);
    expect(after.activity.slice(-2).map((entry: { kind: string; text: string }) => [entry.kind, entry.text])).toEqual([['delegation', 'Delegated to worker: Second'], ['delegation', 'Subagent failed']]);
  });

  it('answers 503 without a runtime and marks runs interrupted by a restart as failed', async () => {
    const { id } = await session();
    script = () => new Promise(() => undefined);
    const started = calls.length;
    await send(id, { body: 'Never finishes', model: 'opus' });
    await vi.waitFor(() => expect(calls.length).toBe(started + 1));
    await app.close();
    app = await createApp(settings());
    cookie = await login('admin@arzov.local', password);
    expect((await send(id, { body: 'x', model: 'opus' })).statusCode).toBe(503);
    expect((await thread(id)).runs[0]).toMatchObject({ status: 'failed', error: 'Interrupted by an application restart' });
  });
});
