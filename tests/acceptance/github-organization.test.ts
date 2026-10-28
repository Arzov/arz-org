import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, type AppOptions } from '../../apps/api/src/app.ts';
import type { Connections } from '../../apps/api/src/connections.ts';
import { GitHubError } from '../../packages/runner/src/github.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-GitHub-Org-2026!';

describe('GitHub organization link: admin-only, verified per member', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  /** Who is a member of which GitHub organization, per Arzov user id; `null` means GitHub is not connected. */
  const github = new Map<string, Record<string, boolean> | null>();
  let unreachable = false;
  let withoutChecker = false;
  const connections = (userId: string): Connections => withoutChecker ? {} : ({
    githubMembership: { check: async (login) => {
      if (unreachable) throw new GitHubError(503, 'GitHub could not be reached. Try again later.');
      const known = github.get(userId);
      if (!known) return 'not-connected';
      return known[login] ? 'member' : 'not-member';
    } },
    github: { status: async () => ({ installed: true, connected: false, account: null, loginPending: false }), start: async () => ({ url: 'https://github.com/login/device', code: 'AB12-CD34' }), cancel: () => {}, logout: async () => ({ installed: true, connected: false, account: null, loginPending: false }) },
    repositories: { repositories: listed, repository: async (name: string) => ({ repository: { fullName: name } }) as never },
  });
  /** Which GitHub organization a listing asked for: the linked one, or none. */
  const listed = vi.fn(async (_organization?: string | null) => []);
  const settings = (): AppOptions => ({
    databasePath: join(directory, 'app.sqlite'), baseUrl: origin, connections,
    authSecret: 'synthetic-github-organization-key-not-real', setupTokenFile: join(directory, 'setup-token'),
  });
  const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, cookie: string, payload?: object) =>
    app.inject({ method, url, headers: { origin, cookie }, ...payload ? { payload } : {} });
  async function login(email: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }

  let admin: string;
  let member: string;
  let adminId: string;
  let memberId: string;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'arz-github-organization-'));
    github.clear();
    unreachable = false;
    withoutChecker = false;
    app = await createApp(settings());
    const token = (await readFile(join(directory, 'setup-token'), 'utf8')).trim();
    await app.inject({ method: 'POST', url: '/api/setup', headers: { origin }, payload: { token, name: 'Owner', email: 'owner@example.com', password, organization: { name: 'Arzov', key: 'ARZ' } } });
    admin = await login('owner@example.com');
    adminId = (await call('GET', '/api/session', admin)).json().user.id;
    const invitation = (await call('POST', '/api/invitations', admin, { email: 'dev@example.com', name: 'Dev' })).json().invitationToken;
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation, password } });
    member = await login('dev@example.com');
    memberId = (await call('GET', '/api/session', member)).json().user.id;
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('starts unlinked and reports it to every member', async () => {
    expect((await call('GET', '/api/organization/github', member)).json()).toEqual({ login: null, membership: 'unlinked' });
  });

  it('lets only admins link, and only after verifying the admin belongs to that GitHub organization', async () => {
    github.set(adminId, { Arzov: true });
    expect((await call('PUT', '/api/organization/github', member, { login: 'Arzov' })).statusCode).toBe(403);
    expect((await call('PUT', '/api/organization/github', admin, { login: 'bad login!' })).statusCode).toBe(400);
    expect((await call('PUT', '/api/organization/github', admin, { login: 'Elsewhere' })).statusCode).toBe(409);
    github.set(adminId, null);
    expect((await call('PUT', '/api/organization/github', admin, { login: 'Arzov' })).statusCode).toBe(409);
    github.set(adminId, { Arzov: true });
    const linked = await call('PUT', '/api/organization/github', admin, { login: 'Arzov' });
    expect(linked.statusCode).toBe(200);
    expect(linked.json()).toEqual({ login: 'Arzov', membership: 'member' });
  });

  it('warns members who are not in the GitHub organization, or have not connected GitHub, without blocking anything: GitHub decides access', async () => {
    github.set(adminId, { Arzov: true });
    await call('PUT', '/api/organization/github', admin, { login: 'Arzov' });
    github.set(memberId, null);
    expect((await call('GET', '/api/organization/github', member)).json()).toEqual({ login: 'Arzov', membership: 'not-connected' });
    expect((await call('GET', '/api/repositories', member)).statusCode).toBe(200);
    github.set(memberId, { Arzov: false });
    expect((await call('GET', '/api/organization/github', member)).json()).toEqual({ login: 'Arzov', membership: 'not-member' });
    expect((await call('GET', '/api/repositories', member)).statusCode).toBe(200);
    github.set(memberId, { Arzov: true });
    expect((await call('GET', '/api/repositories', member)).statusCode).toBe(200);
  });

  it('lets anyone connect their own GitHub whether or not an organization is linked: a company may have no GitHub organization', async () => {
    expect((await call('POST', '/api/runtime/github/login', member, {})).json()).toEqual({ url: 'https://github.com/login/device', code: 'AB12-CD34' });
    expect((await call('POST', '/api/runtime/github/login', admin, {})).statusCode).toBe(200);
    github.set(adminId, { Arzov: true });
    await call('PUT', '/api/organization/github', admin, { login: 'Arzov' });
    expect((await call('POST', '/api/runtime/github/login', member, {})).json()).toEqual({ url: 'https://github.com/login/device', code: 'AB12-CD34' });
    // Reading status and disconnecting never depend on the link.
    await call('DELETE', '/api/organization/github', admin);
    expect((await call('GET', '/api/runtime/github', member)).statusCode).toBe(200);
    expect((await call('POST', '/api/runtime/github/logout', member, {})).statusCode).toBe(200);
  });

  it('lists the linked GitHub organization\'s repositories, or everything the person reaches when none is linked, and reads one by owner/name', async () => {
    expect((await call('GET', '/api/repositories', member)).statusCode).toBe(200);
    expect(listed).toHaveBeenLastCalledWith(null);
    github.set(adminId, { Arzov: true });
    await call('PUT', '/api/organization/github', admin, { login: 'Arzov' });
    await call('GET', '/api/repositories', member);
    expect(listed).toHaveBeenLastCalledWith('Arzov');
    expect((await call('GET', '/api/repositories/acme/web', member)).json()).toEqual({ repository: { fullName: 'acme/web' } });
  });

  it('lets admins unlink, and leaves repository reads open when nothing is linked', async () => {
    github.set(adminId, { Arzov: true });
    await call('PUT', '/api/organization/github', admin, { login: 'Arzov' });
    expect((await call('DELETE', '/api/organization/github', member)).statusCode).toBe(403);
    expect((await call('DELETE', '/api/organization/github', admin)).json()).toEqual({ login: null, membership: 'unlinked' });
    github.set(memberId, null);
    expect((await call('GET', '/api/repositories', member)).statusCode).toBe(200);
  });

  it('reports GitHub outages without unlinking or blocking, and a missing checker as not connected', async () => {
    github.set(adminId, { Arzov: true });
    await call('PUT', '/api/organization/github', admin, { login: 'Arzov' });
    unreachable = true;
    expect((await call('GET', '/api/organization/github', admin)).statusCode).toBe(503);
    expect((await call('PUT', '/api/organization/github', admin, { login: 'Arzov' })).statusCode).toBe(503);
    expect((await call('GET', '/api/repositories', member)).statusCode).toBe(200);
    unreachable = false;
    withoutChecker = true;
    expect((await call('GET', '/api/organization/github', member)).json()).toEqual({ login: 'Arzov', membership: 'not-connected' });
  });
});
