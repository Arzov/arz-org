import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, type AppOptions } from '../app-fixture.ts';
import type { Connections } from '../../apps/api/src/connections.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-GitHub-Org-2026!';

describe('personal GitHub authorization', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  const connections = (_userId: string): Connections => ({
    github: { status: async () => ({ installed: true, connected: false, account: null, loginPending: false }), start: async () => ({ url: 'https://github.com/login/device', code: 'AB12-CD34' }), cancel: () => {}, logout: async () => ({ installed: true, connected: false, account: null, loginPending: false }) },
    repositories: { repositories: listed, repository: async (name: string) => ({ repository: { fullName: name } }) as never },
  });
  const listed = vi.fn(async (_organization?: string | null) => [{ fullName: 'Acme/private', name: 'private', description: null, private: true, defaultBranch: 'main', updatedAt: '2026-11-02T00:00:00.000Z', url: 'https://github.com/Acme/private', language: null, archived: false }]);
  const settings = (): AppOptions => ({
    databasePath: join(directory, 'app.sqlite'), baseUrl: origin, connections,
    authSecret: 'synthetic-github-organization-key-not-real', setupTokenFile: join(directory, 'setup-token'),
  });
  const call = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, cookie: string, payload?: object) =>
    app.inject({ method, url, headers: { origin, cookie }, ...payload ? { payload } : {} });
  async function login(email: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }

  let admin: string;
  let member: string;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'arz-github-organization-'));
    listed.mockClear();
    app = await createApp(settings());
    const token = (await readFile(join(directory, 'setup-token'), 'utf8')).trim();
    await app.inject({ method: 'POST', url: '/api/setup', headers: { origin }, payload: { token, name: 'Owner', email: 'owner@example.com', password, organization: { name: 'Arzov', key: 'ARZ' } } });
    admin = await login('owner@example.com');
    const invitation = (await call('POST', '/api/invitations', admin, { email: 'dev@example.com', name: 'Dev' })).json().invitationToken;
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation, password } });
    member = await login('dev@example.com');
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('lets admins configure the persisted organization description only', async () => {
    expect((await call('PATCH', '/api/organization', admin, { description: 'A shared mission.' })).statusCode).toBe(200);
    expect((await call('GET', '/api/organization/overview', member)).json().organization.description).toBe('A shared mission.');
    expect((await call('PATCH', '/api/organization', member, { description: 'Not allowed.' })).statusCode).toBe(403);
    expect((await call('PATCH', '/api/organization', admin, { description: 'x'.repeat(1001) })).statusCode).toBe(400);
  });

  it('removes organization GitHub endpoints while every member keeps their personal connection', async () => {
    expect((await call('GET', '/api/organization/github', admin)).statusCode).toBe(404);
    expect((await call('PUT', '/api/organization/github', admin, { login: 'Arzov' })).statusCode).toBe(404);
    expect((await call('DELETE', '/api/organization/github', admin)).statusCode).toBe(404);
    expect((await call('POST', '/api/runtime/github/login', member, {})).json()).toEqual({ url: 'https://github.com/login/device', code: 'AB12-CD34' });
    expect((await call('POST', '/api/runtime/github/login', admin, {})).statusCode).toBe(200);
    expect((await call('GET', '/api/runtime/github', member)).statusCode).toBe(200);
    expect((await call('POST', '/api/runtime/github/logout', member, {})).statusCode).toBe(200);
  });

  it('lists the requesting person’s GitHub repositories without organization filtering', async () => {
    expect((await call('GET', '/api/repositories', member)).statusCode).toBe(200);
    expect(listed).toHaveBeenCalledTimes(1);
    expect(listed).toHaveBeenLastCalledWith();
    expect((await call('GET', '/api/repositories', admin)).statusCode).toBe(200);
    expect(listed).toHaveBeenCalledTimes(2);
    expect((await call('GET', '/api/repositories/acme/web', member)).json()).toEqual({ repository: { fullName: 'acme/web' } });
  });
});
