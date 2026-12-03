import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, type AppOptions } from '../app-fixture.ts';
import type { Connections } from '../../apps/api/src/connections.ts';
import { ConnectionError, type DeviceLogin } from '../../packages/runner/src/device-login.ts';
import { GitHubError } from '../../packages/runner/src/github.ts';
import type { RuntimeOption } from '../../packages/domain/src/runtimes.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

const disconnected = { installed: true, connected: false, account: null, loginPending: false };
const device = (url: string) => ({
  status: vi.fn(async () => disconnected),
  start: vi.fn(async () => ({ url, code: 'AB12-CD34' })),
  cancel: vi.fn(),
  logout: vi.fn(async () => disconnected),
}) satisfies DeviceLogin;
const options: RuntimeOption[] = [{ harness: 'opencode', name: 'OpenCode', installed: true, connected: true, models: [{ id: 'opencode/big-pickle', label: 'opencode/big-pickle', efforts: ['high'] }] }];
const repo = { fullName: 'acme/web', name: 'web', description: null, private: true, defaultBranch: 'main', updatedAt: '2026-10-26T00:00:00Z', url: 'u', language: null, archived: false };

describe('runtime connections, options and GitHub repositories over HTTP', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  const origin = 'http://localhost:3000';
  const password = 'Synthetic-Runtime-Api-2026!';
  let codex: ReturnType<typeof device>;
  let github: ReturnType<typeof device>;
  let connections: Connections;
  const people: string[] = [];
  const settings = (extra: Partial<AppOptions> = {}): AppOptions => ({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-runtime-api-key-not-real-only', bootstrapEmail: 'admin@aurora.local', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, connections: (userId) => { people.push(userId); return userId === people[0] ? connections : { catalog: connections.catalog, github: device('https://github.com/login/device') }; }, ...extra });
  const headers = () => ({ origin, cookie });
  const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) => app.inject({ method, url, headers: headers(), ...(payload ? { payload } : {}) });

  async function login(email: string, secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  beforeEach(async () => {
    people.length = 0;
    codex = device('https://auth.openai.com/codex/device');
    github = device('https://github.com/login/device');
    let openCodeKey: string | null = null;
    connections = {
      catalog: { options: vi.fn(async () => options), invalidate: vi.fn() },
      codex, github,
      opencode: {
        list: vi.fn(async () => openCodeKey ? [{ provider: 'opencode', type: 'api' }, { provider: 'opencode-go', type: 'api' }] : []),
        getApiKey: vi.fn(async (provider: string) => ['opencode', 'opencode-go'].includes(provider) ? openCodeKey : null),
        getUnifiedStatus: vi.fn(async () => ({ connected: !!openCodeKey, configured: !!openCodeKey })),
        setUnifiedApiKey: vi.fn(async (key: string) => { if (key.length < 8) throw new Error('Invalid provider or API key'); openCodeKey = key; return { connected: true, configured: true }; }),
        removeUnifiedApiKey: vi.fn(async () => { openCodeKey = null; return { connected: false, configured: false }; }),
      },
      usage: { usage: vi.fn(async () => [{ harness: 'codex' as const, available: true, plan: 'Plus', windows: [{ label: 'Weekly', usedPercent: 28, resetsAt: null }], spend: null, note: null }]) },
      repositories: {
        repositories: vi.fn(async () => [repo]),
        repository: vi.fn(async (name: string) => {
          if (name === 'missing') throw new GitHubError(404, 'Repository not found');
          return { repository: repo, readme: '# Aurora', branches: [{ name: 'main', protected: true }], pullRequests: [] };
        }),
      },
    };
    directory = await mkdtemp(join(tmpdir(), 'aur-runtime-api-'));
    app = await createApp(settings());
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login('admin@aurora.local', initial);
    await call('POST', '/api/account/password', { currentPassword: initial, newPassword: password });
    cookie = await login('admin@aurora.local', password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('lets an administrator connect Codex and GitHub with device codes and refreshes runtime options', async () => {
    for (const [name, login] of [['codex', codex], ['github', github]] as const) {
      expect((await call('GET', `/api/runtime/${name}`)).json()).toEqual({ status: disconnected });
      expect((await call('POST', `/api/runtime/${name}/login`, {})).json()).toEqual({ url: expect.stringContaining('https://'), code: 'AB12-CD34' });
      expect((await call('POST', `/api/runtime/${name}/login/cancel`, {})).json()).toEqual({ status: disconnected });
      expect(login.cancel).toHaveBeenCalled();
      expect((await call('POST', `/api/runtime/${name}/logout`, {})).json()).toEqual({ status: disconnected });
    }
    expect(connections.catalog!.invalidate).toHaveBeenCalled();
    codex.start.mockRejectedValueOnce(new ConnectionError(503, 'Login could not start'));
    const failed = await call('POST', '/api/runtime/codex/login', {});
    expect(failed.statusCode).toBe(503);
    expect(failed.json()).toEqual({ error: 'Login could not start' });
    expect((await call('GET', '/api/runtime/unknown')).statusCode).toBe(404);
  });

  it('shows provider usage to administrators and refreshes it on request', async () => {
    expect((await call('GET', '/api/runtime/usage')).json().usage[0]).toMatchObject({ harness: 'codex', plan: 'Plus' });
    await call('GET', '/api/runtime/usage?refresh=true');
    await call('GET', '/api/runtime/usage?harness=claude&refresh=true');
    expect(connections.usage!.usage).toHaveBeenNthCalledWith(1, false, undefined);
    expect(connections.usage!.usage).toHaveBeenNthCalledWith(2, true, undefined);
    // One provider at a time, so a slow one never holds the others back.
    expect(connections.usage!.usage).toHaveBeenNthCalledWith(3, true, 'claude');
    expect((await call('GET', '/api/runtime/usage?harness=gemini')).statusCode).toBe(400);
  });

  it('stores one OpenCode API key without echoing it and removes both internal provider credentials', async () => {
    expect((await call('GET', '/api/runtime/opencode')).json()).toEqual({ status: { connected: false, configured: false } });
    const key = 'oc_sk_synthetic-secret-123';
    const saved = await call('PUT', '/api/runtime/opencode/key', { apiKey: key });
    expect(saved.json()).toEqual({ status: { connected: true, configured: true } });
    expect(saved.body).not.toContain(key);
    expect(connections.opencode!.setUnifiedApiKey).toHaveBeenCalledWith(key);
    expect(await connections.opencode!.getApiKey('opencode')).toBe(key);
    expect(await connections.opencode!.getApiKey('opencode-go')).toBe(key);
    expect((await call('PUT', '/api/runtime/opencode/key', { apiKey: 'short' })).statusCode).toBe(400);
    expect((await call('PUT', '/api/runtime/opencode/key', { key: 'x' })).statusCode).toBe(400);
    expect((await call('DELETE', '/api/runtime/opencode/key')).json()).toEqual({ status: { connected: false, configured: false } });
    expect(await connections.opencode!.getApiKey('opencode')).toBeNull();
    expect(await connections.opencode!.getApiKey('opencode-go')).toBeNull();
    expect((await call('PUT', '/api/runtime/opencode/providers/opencode-go', { apiKey: key })).statusCode).toBe(404);
    (connections.opencode!.getUnifiedStatus as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('disk failure'));
    const broken = await call('GET', '/api/runtime/opencode');
    expect(broken.statusCode).toBe(500);
    expect(broken.body).not.toContain('disk failure');
  });

  it('lets every person manage their own connections, separately from others', async () => {
    await call('GET', '/api/runtime/options');
    const invitation = await call('POST', '/api/invitations', { email: 'runtime-api@example.com', name: 'Collaborator' });
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation.json().invitationToken, password } });
    cookie = await login('runtime-api@example.com', password);
    expect((await call('GET', '/api/runtime/options')).json()).toEqual({ runtimes: options });
    // A member connects their own GitHub whether or not an admin linked an organization's.
    expect((await call('POST', '/api/runtime/github/login', {})).json()).toMatchObject({ url: 'https://github.com/login/device' });
    for (const url of ['/api/runtime/codex', '/api/runtime/opencode', '/api/runtime/usage', '/api/repositories']) expect((await call('GET', url)).statusCode).toBe(503);
    expect(new Set(people).size).toBe(2);
  });

  it('answers 503 for every runtime feature when connections are not configured', async () => {
    await app.close();
    app = await createApp(settings({ connections: undefined }));
    for (const url of ['/api/runtime/options', '/api/runtime/codex', '/api/runtime/opencode', '/api/repositories', '/api/repositories/acme/x']) {
      expect((await call('GET', url)).statusCode).toBe(503);
    }
  });
});
