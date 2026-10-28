import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../apps/api/src/app.ts';
import type { Connections } from '../../apps/api/src/connections.ts';
import { CloneError } from '../../packages/runner/src/clones.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Clones-Passw0rd-2026!';

describe('clones over HTTP: any repository the person can reach, personal, with the isolation self-test', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let admin: string;
  let member: string;
  const ensure = vi.fn(async (full: string) => ({ repository: full, path: `/home/node/users/u1/repos/${full}`, branch: 'main', updatedAt: '2026-10-28T00:00:00.000Z', permissions: { pull: true, push: true, admin: false } }));
  const list = vi.fn(async () => [{ repository: 'Arzov/stg-api', path: '/home/node/users/u1/repos/Arzov/stg-api', branch: 'main', updatedAt: '2026-10-28T00:00:00.000Z' }]);
  const remove = vi.fn(async (full: string) => { if (full === 'Arzov/stg-app') throw new CloneError(409, 'Arzov/stg-app has uncommitted changes. Commit and push or discard them first.'); });
  const connections = (): Connections => ({ clones: { ensure, list, remove } as never });
  const sandbox = vi.fn(async () => ({ available: true, detail: 'User and mount namespaces work.' }));
  const settings = () => ({ databasePath: join(directory, 'app.sqlite'), baseUrl: origin, connections, sandbox, authSecret: 'synthetic-clones-not-real-credentials', bootstrapOrganization: { key: 'ARZ', name: 'Arzov' }, bootstrapEmail: 'admin@arzov.local', bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
  const call = (cookie: string, method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) => app.inject({ method, url, headers: { origin, cookie }, ...payload ? { payload } : {} });
  const login = async (email: string, secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } })).cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');

  beforeEach(async () => {
    ensure.mockClear(); remove.mockClear(); sandbox.mockClear();
    directory = await mkdtemp(join(tmpdir(), 'arz-clones-api-'));
    app = await createApp(settings());
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    admin = await login('admin@arzov.local', initial);
    await call(admin, 'POST', '/api/account/password', { currentPassword: initial, newPassword: password });
    admin = await login('admin@arzov.local', password);
    const invitation = (await call(admin, 'POST', '/api/invitations', { email: 'dev@example.com', name: 'Dev Person' })).json().invitationToken;
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation, password } });
    member = await login('dev@example.com', password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('clones registered repositories under their registered spelling, and any other the person reaches on GitHub, showing paths relative to their home', async () => {
    const response = await call(member, 'POST', '/api/clones', { repository: 'arzov/STG-api' });
    expect(response.statusCode).toBe(201);
    expect(ensure).toHaveBeenCalledWith('Arzov/stg-api');
    expect(response.json().clone).toEqual({ repository: 'Arzov/stg-api', path: '~/repos/Arzov/stg-api', branch: 'main', updatedAt: '2026-10-28T00:00:00.000Z', permissions: { pull: true, push: true, admin: false } });
    // Not registered: still allowed, it is just work without a project; GitHub decides whether the person may copy it.
    expect((await call(member, 'POST', '/api/clones', { repository: 'Somebody/else' })).statusCode).toBe(201);
    expect(ensure).toHaveBeenLastCalledWith('Somebody/else');
    expect((await call(member, 'POST', '/api/clones', { repository: 'bad' })).statusCode).toBe(400);
    expect((await call(member, 'POST', '/api/clones', {})).statusCode).toBe(400);
  });

  it('lists the person\'s own clones, removes one, and passes on why it cannot', async () => {
    expect((await call(member, 'GET', '/api/clones')).json()).toEqual({ clones: [{ repository: 'Arzov/stg-api', path: '~/repos/Arzov/stg-api', branch: 'main', updatedAt: '2026-10-28T00:00:00.000Z' }] });
    expect((await call(member, 'DELETE', '/api/clones/Arzov/stg-api')).json()).toEqual({ removed: true });
    expect(remove).toHaveBeenCalledWith('Arzov/stg-api');
    const blocked = await call(member, 'DELETE', '/api/clones/Arzov/stg-app');
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().error).toMatch(/uncommitted changes/);
  });

  it('answers 503 when clones are not configured, and requires a signed-in person', async () => {
    await app.close();
    app = await createApp({ ...settings(), connections: () => ({}) });
    expect((await call(member, 'GET', '/api/clones')).statusCode).toBe(503);
    expect((await app.inject({ method: 'GET', url: '/api/clones', headers: { origin } })).statusCode).toBe(401);
  });

  it('reports the isolation self-test to admins only, and says so plainly when it is unavailable', async () => {
    expect((await call(member, 'GET', '/api/sandbox')).statusCode).toBe(403);
    expect((await call(admin, 'GET', '/api/sandbox')).json()).toEqual({ available: true, detail: 'User and mount namespaces work.' });
    await app.close();
    app = await createApp({ ...settings(), sandbox: undefined });
    expect((await call(admin, 'GET', '/api/sandbox')).json()).toEqual({ available: false, detail: 'The isolation self-test is not configured on this server.' });
  });
});
