import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../apps/api/src/app.ts';
import { ClaudeAuthError, type ClaudeAuth } from '../../packages/runner/src/claude-auth.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

const status = { available: true, loggedIn: false, authMethod: 'none', email: null, subscriptionType: null, loginPending: false };

describe('personal Claude Code login', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  const origin = 'http://localhost:3000';
  const password = 'Synthetic-Runtime-Password-2026!';
  const auth = {
    status: vi.fn(async () => status),
    startLogin: vi.fn(async () => ({ url: 'https://claude.com/cai/oauth/authorize?state=synthetic' })),
    submitCode: vi.fn(async () => ({ ...status, loggedIn: true })),
    cancel: vi.fn(),
    logout: vi.fn(async () => status),
  } satisfies ClaudeAuth;
  const settings = (claudeAuth?: ClaudeAuth) => ({ databasePath: join(directory, 'app.sqlite'), baseUrl: origin, authSecret: 'synthetic-runtime-key-not-real-credentials-only', bootstrapEmail: 'admin@arzov.local', bootstrapOrganization: { key: 'ARZ', name: 'Arzov' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, connections: claudeAuth ? (userId: string) => { if (!adminId) adminId = userId; return { claude: userId === adminId ? claudeAuth : other }; } : undefined });
  let adminId = '';
  const other = { ...auth, status: vi.fn(async () => ({ ...status, email: 'collaborator@example.com', loggedIn: true })), startLogin: vi.fn(async () => ({ url: 'https://claude.com/cai/oauth/authorize?state=other' })) } satisfies ClaudeAuth;
  const headers = () => ({ origin, cookie });
  const call = (method: 'GET' | 'POST', url: string, payload?: object) => app.inject({ method, url, headers: headers(), ...(payload ? { payload } : {}) });

  async function login(email: string, secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  beforeEach(async () => {
    adminId = '';
    vi.clearAllMocks();
    directory = await mkdtemp(join(tmpdir(), 'arz-runtime-test-'));
    app = await createApp(settings(auth));
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login('admin@arzov.local', initial);
    await call('POST', '/api/account/password', { currentPassword: initial, newPassword: password });
    cookie = await login('admin@arzov.local', password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('lets an administrator read status, start a login, submit the code, cancel and log out', async () => {
    expect((await call('GET', '/api/runtime/claude')).json()).toEqual({ status });
    expect((await call('POST', '/api/runtime/claude/login', {})).json()).toEqual({ url: 'https://claude.com/cai/oauth/authorize?state=synthetic' });
    const submitted = await call('POST', '/api/runtime/claude/login/code', { code: 'synthetic#state' });
    expect(submitted.json()).toEqual({ status: { ...status, loggedIn: true } });
    expect(auth.submitCode).toHaveBeenCalledWith('synthetic#state');
    expect((await call('POST', '/api/runtime/claude/login/cancel', {})).json()).toEqual({ status });
    expect(auth.cancel).toHaveBeenCalled();
    expect((await call('POST', '/api/runtime/claude/logout', {})).json()).toEqual({ status });
  });

  it('maps login errors to their status without echoing the code', async () => {
    auth.submitCode.mockRejectedValueOnce(new ClaudeAuthError(400, 'Claude login failed'));
    const failed = await call('POST', '/api/runtime/claude/login/code', { code: 'secret-code' });
    expect(failed.statusCode).toBe(400);
    expect(failed.json()).toEqual({ error: 'Claude login failed' });
    expect(failed.body).not.toContain('secret-code');
    auth.startLogin.mockRejectedValueOnce(new ClaudeAuthError(503, 'Claude login could not start'));
    expect((await call('POST', '/api/runtime/claude/login', {})).statusCode).toBe(503);
    expect((await call('POST', '/api/runtime/claude/login/code', { code: 1 })).statusCode).toBe(400);
    auth.status.mockRejectedValueOnce(new Error('Unreadable Claude Code status'));
    const broken = await call('GET', '/api/runtime/claude');
    expect(broken.statusCode).toBe(500);
    expect(broken.json()).toEqual({ error: 'Request failed' });
  });

  it('gives each person their own Claude login and answers 503 without a configured runtime', async () => {
    await call('GET', '/api/runtime/claude');
    const adminLogins = auth.startLogin.mock.calls.length;
    const invitation = await call('POST', '/api/invitations', { email: 'runtime-collaborator@example.com', name: 'Collaborator' });
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation.json().invitationToken, password } });
    const adminCookie = cookie;
    cookie = await login('runtime-collaborator@example.com', password);
    expect((await call('GET', '/api/runtime/claude')).json().status).toMatchObject({ loggedIn: true, email: 'collaborator@example.com' });
    expect((await call('POST', '/api/runtime/claude/login', {})).json()).toEqual({ url: 'https://claude.com/cai/oauth/authorize?state=other' });
    expect(auth.startLogin).toHaveBeenCalledTimes(adminLogins);
    expect(other.startLogin).toHaveBeenCalled();
    await app.close();
    app = await createApp(settings());
    cookie = adminCookie;
    expect((await call('GET', '/api/runtime/claude')).statusCode).toBe(503);
  });
});
