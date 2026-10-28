import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Access-Passw0rd-2026!';

describe('agent access: read-only until an admin lets agents run commands, and only where the sandbox works', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let admin: string;
  let member: string;
  let sandbox = { available: true, detail: 'Bubblewrap works.' };
  const settings = () => ({ databasePath: join(directory, 'app.sqlite'), baseUrl: origin, sandbox: async () => sandbox, authSecret: 'synthetic-access-not-real-credentials', bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
  const call = (cookie: string, method: 'GET' | 'PUT', url: string, payload?: object) => app.inject({ method, url, headers: { origin, cookie }, ...payload ? { payload } : {} });
  const login = async (email: string, secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } })).cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');

  beforeEach(async () => {
    sandbox = { available: true, detail: 'Bubblewrap works.' };
    directory = await mkdtemp(join(tmpdir(), 'arz-access-'));
    app = await createApp(settings());
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    admin = await login('admin@arzov.local', initial);
    await app.inject({ method: 'POST', url: '/api/account/password', headers: { origin, cookie: admin }, payload: { currentPassword: initial, newPassword: password } });
    admin = await login('admin@arzov.local', password);
    const invitation = (await app.inject({ method: 'POST', url: '/api/invitations', headers: { origin, cookie: admin }, payload: { email: 'dev@example.com', name: 'Dev' } })).json().invitationToken;
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation, password } });
    member = await login('dev@example.com', password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('starts read-only, shows everyone the mode and whether the sandbox works here', async () => {
    expect((await call(member, 'GET', '/api/organization/agent-access')).json()).toEqual({ mode: 'read', sandbox });
    expect((await call(admin, 'GET', '/api/organization/agent-access')).json().mode).toBe('read');
  });

  it('lets only admins switch it on, and only when the sandbox is available; switching off always works', async () => {
    expect((await call(member, 'PUT', '/api/organization/agent-access', { mode: 'write' })).statusCode).toBe(403);
    expect((await call(admin, 'PUT', '/api/organization/agent-access', { mode: 'bogus' })).statusCode).toBe(400);
    expect((await call(admin, 'PUT', '/api/organization/agent-access', { mode: 'write', extra: 1 })).statusCode).toBe(400);
    expect((await call(admin, 'PUT', '/api/organization/agent-access', { mode: 'write' })).json()).toEqual({ mode: 'write', sandbox });
    expect((await call(member, 'GET', '/api/organization/agent-access')).json().mode).toBe('write');
    sandbox = { available: false, detail: 'bwrap: No permissions to creating new namespace' };
    expect((await call(admin, 'PUT', '/api/organization/agent-access', { mode: 'read' })).json().mode).toBe('read');
    const refused = await call(admin, 'PUT', '/api/organization/agent-access', { mode: 'write' });
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error).toBe('Agents cannot run commands on this server: bwrap: No permissions to creating new namespace');
    expect((await call(admin, 'GET', '/api/organization/agent-access')).json().mode).toBe('read');
  });

  it('says plainly when the server has no isolation self-test', async () => {
    await app.close();
    app = await createApp({ ...settings(), sandbox: undefined });
    expect((await call(admin, 'GET', '/api/organization/agent-access')).json().sandbox).toEqual({ available: false, detail: 'The isolation self-test is not configured on this server.' });
    expect((await call(admin, 'PUT', '/api/organization/agent-access', { mode: 'write' })).statusCode).toBe(409);
  });
});
