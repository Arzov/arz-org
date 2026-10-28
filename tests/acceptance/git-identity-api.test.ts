import Database from 'better-sqlite3';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../apps/api/src/app.ts';
import type { Connections } from '../../apps/api/src/connections.ts';
import type { AgentRunner, RunInput } from '../../packages/runner/src/claude.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';
import { createGitIdentity } from '../../packages/runner/src/git-identity.ts';
import type { CommandRunner } from '../../packages/runner/src/command.ts';

describe('the person\'s Git identity in Connectors and through their agent', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  let duringRun: (input: RunInput) => Promise<void>;
  const runner: AgentRunner = { run: async (input) => { await duringRun(input); return { exitCode: 0, failure: null }; } };
  const origin = 'http://localhost:3000';
  const password = 'Synthetic-Mcp-Password-2026!';
  let config: Record<string, string>;
  let connected: boolean;
  const settings = () => ({ connections: () => ({ gitIdentity: createGitIdentity({ run: fakeRun }), github: { status: async () => ({ installed: true, connected, account: connected ? 'octo-dev' : null, loginPending: false }), start: vi.fn(), cancel: vi.fn(), logout: vi.fn() } }),  databasePath: join(directory, 'app.sqlite'), baseUrl: origin, authSecret: 'synthetic-mcp-key-not-real-credentials-only', bootstrapEmail: 'admin@arzov.local', bootstrapOrganization: { key: 'ARZ', name: 'Arzov' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, agentRunner: runner, mcpUrl: 'http://127.0.0.1:3000/api/mcp' });
  let organization = '';
  const headers = () => ({ origin, cookie, ...organization ? { 'x-arzov-organization': organization } : {} });

  async function login(secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@arzov.local', password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  beforeEach(async () => {
    duringRun = async () => undefined;
    organization = '';
    config = {};
    connected = true;
    directory = await mkdtemp(join(tmpdir(), 'arz-mcp-test-'));
    app = await createApp(settings());
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login(initial);
    await app.inject({ method: 'POST', url: '/api/account/password', headers: headers(), payload: { currentPassword: initial, newPassword: password } });
    cookie = await login(password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  const rpc = (token: string | undefined, body: object, extra: Record<string, string> = {}) => app.inject({
    method: 'POST', url: '/api/mcp', payload: body,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json', ...extra },
  });
  const call = async (token: string, name: string, args: object = {}) => {
    const response = await rpc(token, { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name, arguments: args } });
    const result = response.json().result as { content: { text: string }[]; isError?: boolean };
    return { isError: !!result.isError, data: JSON.parse(result.content[0]!.text) };
  };

  /** Admins define the label vocabulary in the app; agents can only use it. */
  const defineLabels = async (...names: string[]) => { for (const name of names) await app.inject({ method: 'POST', url: '/api/labels', headers: headers(), payload: { name } }); };

  /** Runs one chat message and hands the test the per-run MCP token while the run is active. */
  async function withRunToken(test: (token: string, input: RunInput) => Promise<void>) {
    const session = (await app.inject({ method: 'POST', url: '/api/chat/sessions', headers: headers(), payload: { agentKey: 'ceo', harness: 'claude', model: 'sonnet' } })).json().session;
    let configPath = '';
    let token = '';
    const finished = new Promise<void>((resolve, reject) => {
      duringRun = async (input) => {
        configPath = input.invocation.args[input.invocation.args.indexOf('--mcp-config') + 1]!;
        expect(statSync(configPath).mode & 0o077).toBe(0);
        const config = JSON.parse(readFileSync(configPath, 'utf8'));
        expect(config.mcpServers.arzov).toMatchObject({ type: 'http', url: 'http://127.0.0.1:3000/api/mcp' });
        expect(input.invocation.args).toEqual(expect.arrayContaining(['--allowedTools', 'mcp__arzov']));
        token = config.mcpServers.arzov.headers.Authorization.replace('Bearer ', '');
        try { await test(token, input); resolve(); }
        catch (error) { reject(error); }
      };
    });
    await app.inject({ method: 'POST', url: `/api/chat/sessions/${session.id}/messages`, headers: headers(), payload: { body: 'Work the tasks', model: 'sonnet' } });
    await finished;
    await vi.waitFor(async () => expect((await app.inject({ url: `/api/chat/sessions/${session.id}`, headers: headers() })).json().runs[0].status).toBe('succeeded'));
    expect(existsSync(configPath)).toBe(false);
    expect((await rpc(token, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).statusCode).toBe(401);
  }

  /** gh answers for one account; git keeps a global config in memory. */
  const fakeRun: CommandRunner = async (command, args) => {
    if (command === 'gh' && args[1] === 'user') return connected ? { code: 0, stdout: '42\tocto-dev\tAda Lovelace\t\n' } : { code: 1, stdout: '' };
    if (command === 'gh' && args[1] === 'user/emails') return { code: 0, stdout: 'ada@company.example\n' };
    if (args[2] === '--get') return config[args[3]!] === undefined ? { code: 1, stdout: '' } : { code: 0, stdout: `${config[args[3]!]}\n` };
    config[args[2]!] = args[3]!;
    return { code: 0, stdout: '' };
  };
  const identity = () => app.inject({ url: '/api/runtime/github/identity', headers: headers() });

  it('shows the identity taken from the connected GitHub account and lets the person change it in Connectors', async () => {
    expect((await identity()).json()).toEqual({ identity: { name: 'Ada Lovelace', email: 'ada@company.example', from: 'github' } });
    const changed = await app.inject({ method: 'PUT', url: '/api/runtime/github/identity', headers: headers(), payload: { name: 'Ada L.', email: 'ada@corp.example' } });
    expect(changed.json()).toEqual({ identity: { name: 'Ada L.', email: 'ada@corp.example', from: 'custom' } });
    // Reading it again (GitHub still connected) keeps the person's choice.
    expect((await identity()).json().identity).toMatchObject({ email: 'ada@corp.example', from: 'custom' });
    expect((await app.inject({ method: 'PUT', url: '/api/runtime/github/identity', headers: headers(), payload: { name: 'A', email: 'nope' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'PUT', url: '/api/runtime/github/identity', headers: headers(), payload: { name: 'A' } })).statusCode).toBe(400);
  });

  it('reads whatever is set when GitHub is not connected, and nothing when nothing is', async () => {
    connected = false;
    expect((await identity()).json()).toEqual({ identity: null });
    config = { 'user.name': 'Me', 'user.email': 'me@example.com' };
    expect((await identity()).json()).toEqual({ identity: { name: 'Me', email: 'me@example.com', from: 'custom' } });
  });

  it('lets the agent read and change the identity in the person\'s own environment when asked', async () => {
    await withRunToken(async (token) => {
      expect((await call(token, 'git_identity_get')).data).toEqual({ identity: { name: 'Ada Lovelace', email: 'ada@company.example', from: 'github' } });
      expect((await call(token, 'git_identity_set', { name: 'Ada Lovelace', email: 'ada@arzov.example' })).data).toEqual({ identity: { name: 'Ada Lovelace', email: 'ada@arzov.example', from: 'custom' } });
      expect(config['user.email']).toBe('ada@arzov.example');
      expect((await call(token, 'git_identity_set', { name: 'Ada', email: 'bad' })).isError).toBe(true);
    });
  });
});
