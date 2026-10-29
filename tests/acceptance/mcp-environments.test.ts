import { existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectionFor, createApp } from '../app-fixture.ts';
import type { AgentRunner, RunInput } from '../../packages/runner/src/claude.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';
import { WorkspaceUnavailable, type WorkspaceClient } from '../../packages/workspace/src/client.ts';

describe('build and test environments through the agent tools', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  let duringRun: (input: RunInput) => Promise<void>;
  const runner: AgentRunner = { run: async (input) => { await duringRun(input); return { exitCode: 0, failure: null }; } };
  const origin = 'http://localhost:3000';
  const password = 'Synthetic-Mcp-Password-2026!';
  let workspace: WorkspaceClient | undefined;
  const settings = () => ({ workspace, workspacesRoot: join(directory, 'workspaces'),  databasePath: join(directory, 'app.sqlite'), baseUrl: origin, authSecret: 'synthetic-mcp-key-not-real-credentials-only', bootstrapEmail: 'admin@arzov.local', bootstrapOrganization: { key: 'ARZ', name: 'Arzov' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, agentRunner: runner, mcpUrl: 'http://127.0.0.1:3000/api/mcp' });
  let organization = '';
  const headers = () => ({ origin, cookie, ...organization ? { 'x-arzov-organization': organization } : {} });

  async function login(secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@arzov.local', password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  beforeEach(async () => {
    duringRun = async () => undefined;
    organization = '';
    workspace = fake();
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

  function fake(): WorkspaceClient {
    return {
      up: vi.fn(async () => ({ id: 'abcd1234', services: [{ name: 'postgres', port: 30000, running: true }], setup: [] })) as never,
      exec: vi.fn(async () => ({ exitCode: 0, output: '12 passing', timedOut: false, durationMs: 9 })),
      list: vi.fn(async () => ({ environments: [] })),
      down: vi.fn(async () => ({ stopped: true, removed: false })),
    };
  }
  /** A worktree of the admin's in the organization's workspace folder, as worktree_create leaves it. */
  async function worktree(id = 'abcd1234', path = join(directory, 'workspaces', 'ARZ', 'someone', 'acme', 'web', id)) {
    const store = await openPersistence(await connectionFor(join(directory, 'app.sqlite')));
    const admin = (await store.findUser('admin@arzov.local'))!;
    const organization = (await store.organizations.of(admin.id))[0]!;
    await mkdir(path, { recursive: true });
    await store.worktrees.in(organization.id).add({ id, userId: admin.id, repository: 'acme/web', branch: 'topic', taskId: null, path }, new Date());
    return { admin, path };
  }

  it('prepares, runs in, lists and stops a worktree\'s environment in the workspace, as the person', async () => {
    const { admin, path } = await worktree();
    await withRunToken(async (token) => {
      const spec = { packages: [{ name: 'nodejs', version: '22.*' }], services: [{ name: 'postgres', start: 'postgres -p "$PORT"' }], setup: ['npm ci'] };
      expect((await call(token, 'env_up', { worktree: 'abcd1234', spec })).data).toMatchObject({ id: 'abcd1234', services: [{ name: 'postgres', port: 30000 }] });
      expect(workspace!.up).toHaveBeenCalledWith({ organization: 'ARZ', person: admin.id }, path, spec);
      expect((await call(token, 'env_exec', { worktree: 'abcd1234', command: 'npm test', timeoutSeconds: 60 })).data).toMatchObject({ exitCode: 0, output: '12 passing' });
      expect(workspace!.exec).toHaveBeenCalledWith({ organization: 'ARZ', person: admin.id }, path, 'npm test', 60_000, expect.any(Function));
      await call(token, 'env_exec', { worktree: 'abcd1234', command: 'npm test' });
      expect(workspace!.exec).toHaveBeenLastCalledWith(expect.anything(), path, 'npm test', undefined, expect.any(Function));
      expect((await call(token, 'env_status')).data).toEqual({ environments: [] });
      expect((await call(token, 'env_down', { worktree: 'abcd1234', remove: true })).data).toEqual({ stopped: true, removed: false });
      expect(workspace!.down).toHaveBeenCalledWith({ organization: 'ARZ', person: admin.id }, path, true);
      await call(token, 'env_down', { worktree: 'abcd1234' });
      expect(workspace!.down).toHaveBeenLastCalledWith(expect.anything(), path, false);
    });
  });

  it('shows what a workspace command prints in the run\'s work log while it runs', async () => {
    await worktree();
    (workspace!.exec as ReturnType<typeof vi.fn>).mockImplementationOnce(async (_owner, _path, _command, _timeout, onOutput: (text: string) => void) => {
      onOutput('\u001b[32m✓\u001b[0m 3 passing\r');
      onOutput('\n');
      return { exitCode: 0, output: '3 passing', timedOut: false, durationMs: 5 };
    });
    let sessionId = '';
    await withRunToken(async (token) => {
      expect((await call(token, 'env_exec', { worktree: 'abcd1234', command: 'npm test' })).data).toMatchObject({ exitCode: 0 });
      sessionId = (await app.inject({ url: '/api/chat/sessions', headers: headers() })).json().sessions[0].id;
    });
    const thread = (await app.inject({ url: `/api/chat/sessions/${sessionId}`, headers: headers() })).json();
    expect(thread.activity).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'output', text: '✓ 3 passing' })]));
  });

  it('refuses worktrees that are not the person\'s or predate workspaces, and passes on why the workspace refused', async () => {
    await worktree('0ld0ld00', join(directory, 'home', 'work', 'acme', 'web', '0ld0ld00'));
    await withRunToken(async (token) => {
      expect((await call(token, 'env_up', { worktree: 'missing1', spec: {} })).data).toEqual({ error: 'Worktree not found' });
      expect((await call(token, 'env_exec', { worktree: '0ld0ld00', command: 'npm test' })).data.error).toMatch(/opened before workspaces existed/);
      (workspace!.list as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new WorkspaceUnavailable(409, 'Prepare the environment first (env_up).'));
      expect((await call(token, 'env_status')).data).toEqual({ error: 'Prepare the environment first (env_up).' });
    });
  });

  it('says so when no workspace runs on this server, and takes a worktree\'s environment with it when it is removed', async () => {
    const { createEnvironmentActions } = await import('../../apps/api/src/environments.ts');
    const { path } = await worktree();
    workspace = undefined;
    await app.close();
    app = await createApp(settings());
    cookie = await login(password);
    await withRunToken(async (token) => {
      expect((await call(token, 'env_status')).data).toEqual({ error: 'The workspace is not running on this server.' });
    });
    const store = await openPersistence(await connectionFor(join(directory, 'app.sqlite')));
    const admin = (await store.findUser('admin@arzov.local'))!;
    const actor = { id: admin.id, role: 'admin' as const, organizationId: (await store.organizations.of(admin.id))[0]!.id };
    const client = fake();
    await createEnvironmentActions({ persistence: store, workspace: client, workspacesRoot: join(directory, 'workspaces') }).forget(actor, path);
    expect(client.down).toHaveBeenCalledWith({ organization: 'ARZ', person: admin.id }, path, true);
    (client.down as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('gone'));
    await expect(createEnvironmentActions({ persistence: store, workspace: client, workspacesRoot: join(directory, 'workspaces') }).forget(actor, path)).resolves.toBeUndefined();
    await expect(createEnvironmentActions({ persistence: store }).forget(actor, path)).resolves.toBeUndefined();
  });

  it('lets the person see their environments and stop or remove one from the app; starting stays with the agent', async () => {
    const { admin, path } = await worktree();
    (workspace!.list as ReturnType<typeof vi.fn>).mockResolvedValueOnce({ environments: [{ id: 'abcd1234', services: [{ name: 'postgres', port: 30000, running: true }] }] });
    expect((await app.inject({ url: '/api/environments', headers: headers() })).json()).toEqual({ environments: [{ id: 'abcd1234', services: [{ name: 'postgres', port: 30000, running: true }] }] });
    expect(workspace!.list).toHaveBeenCalledWith({ organization: 'ARZ', person: admin.id });
    expect((await app.inject({ method: 'POST', url: '/api/environments/abcd1234/down', headers: headers(), payload: { remove: true } })).json()).toEqual({ stopped: true, removed: false });
    expect(workspace!.down).toHaveBeenCalledWith({ organization: 'ARZ', person: admin.id }, path, true);
    await app.inject({ method: 'POST', url: '/api/environments/abcd1234/down', headers: headers() });
    expect(workspace!.down).toHaveBeenLastCalledWith(expect.anything(), path, false);
    expect((await app.inject({ method: 'POST', url: '/api/environments/missing1/down', headers: headers(), payload: {} })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: '/api/environments/abcd1234/down', headers: headers(), payload: { remove: 'yes' } })).statusCode).toBe(400);
    (workspace!.list as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new WorkspaceUnavailable(503, 'The workspace is not running on this server.'));
    expect((await app.inject({ url: '/api/environments', headers: headers() })).statusCode).toBe(503);
    expect((await app.inject({ url: '/api/environments', headers: { origin } })).statusCode).toBe(401);
  });
});
