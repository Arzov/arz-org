import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app-fixture.ts';
import type { Connections } from '../../apps/api/src/connections.ts';
import type { CommandRunner } from '../../packages/runner/src/command.ts';
import { createGitHub, GitHubError } from '../../packages/runner/src/github.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

const pull = (number: number, extra: Record<string, unknown>) => ({ number, title: `PR ${number}`, body: null, html_url: `https://github.com/Aurora/stl-api/pull/${number}`, state: 'open', draft: false, merged_at: null, updated_at: '2026-10-27T00:00:00Z', head: { ref: `feat/x-${number}` }, ...extra });

describe('linked pull requests from GitHub', () => {
  it('matches task identifiers in branch, title or body, ignoring case and longer numbers, and caches each repository', async () => {
    const run = vi.fn(async (_command: string, args: string[]) => args[1]!.includes('stl-infra') ? { code: 1, stdout: '', stderr: 'gh: Not Found (HTTP 404)' } : ({ code: 0, stdout: JSON.stringify(args[1]!.includes('stl-api') ? [
      pull(1, { head: { ref: 'feat/stl-12-teams' } }),
      pull(2, { title: 'STL-12: finish teams', draft: true }),
      pull(3, { body: 'Closes STL-12.', state: 'closed', merged_at: '2026-10-26T00:00:00Z' }),
      pull(4, { title: 'STL-120 is different', state: 'closed' }),
      pull(5, { title: 'Refs STL-3', state: 'closed', head: null }),
    ] : []) })) as unknown as CommandRunner;
    const github = createGitHub({ run });
    const { linked, inaccessible } = await github.linkedPullRequests(['Aurora/stl-api', 'Aurora/stl-app', 'Aurora/stl-infra'], ['STL-12', 'STL-3', 'STL-9']);
    expect(inaccessible).toEqual(['Aurora/stl-infra']);
    expect(linked['STL-12']!.map((entry) => [entry.number, entry.state])).toEqual([[1, 'open'], [2, 'draft'], [3, 'merged']]);
    expect(linked['STL-3']).toEqual([{ repository: 'Aurora/stl-api', number: 5, title: 'Refs STL-3', url: 'https://github.com/Aurora/stl-api/pull/5', state: 'closed', branch: null, updatedAt: '2026-10-27T00:00:00Z' }]);
    expect(linked['STL-9']).toEqual([]);
    await github.linkedPullRequests(['Aurora/stl-api'], ['STL-12']);
    expect(run).toHaveBeenCalledTimes(3);
    const failing = createGitHub({ run: (async () => ({ code: 1, stdout: '' })) as CommandRunner, ttlMs: 0 });
    await expect(failing.linkedPullRequests(['Aurora/stl-api'], ['STL-1'])).rejects.toBeInstanceOf(GitHubError);
    // The product assumes no owner: a short name is refused rather than guessed.
    await expect(createGitHub({ run }).linkedPullRequests(['stl-api'], ['STL-1'])).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('task repositories and their pull requests', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  let linkedPullRequests: ReturnType<typeof vi.fn>;
  const origin = 'http://localhost:3000';
  const password = 'Synthetic-Repos-Password-2026!';
  const headers = () => ({ origin, cookie });
  const create = (payload: object) => app.inject({ method: 'POST', url: '/api/tasks', headers: headers(), payload: { title: 'Teams', projectKey: 'STL', ...payload } });
  async function login(secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@aurora.local', password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  async function start(connections?: Connections) {
    app = await createApp({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-repos-key-not-real-credentials-only', bootstrapEmail: 'admin@aurora.local', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, connections: connections && (() => connections) });
  }
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'aur-task-repos-'));
    linkedPullRequests = vi.fn(async (names: string[], identifiers: string[]) => ({ inaccessible: names.filter((name) => name === 'Aurora/stl-infra'), linked: Object.fromEntries(identifiers.map((identifier) => [identifier, [{ repository: 'Aurora/stl-api', number: 7, title: identifier, url: 'https://github.com/Aurora/stl-api/pull/7', state: 'open', branch: null, updatedAt: 'now' }]])) }));
    await start({ repositories: { repositories: vi.fn(), repository: vi.fn(), linkedPullRequests } as never });
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login(initial);
    await app.inject({ method: 'POST', url: '/api/account/password', headers: headers(), payload: { currentPassword: initial, newPassword: password } });
    cookie = await login(password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('tags tasks only with repositories registered for their project and updates them', async () => {
    const task = (await create({ repositories: ['stl-api', 'stl-app', 'stl-api'] })).json().task;
    expect(task.repositories).toEqual(['Aurora/stl-api', 'Aurora/stl-app']);
    expect((await create({})).json().task.repositories).toEqual([]);
    expect((await create({ repositories: ['aur-org'] })).statusCode).toBe(400);
    expect((await create({ repositories: ['../etc'] })).statusCode).toBe(400);
    const patched = await app.inject({ method: 'PATCH', url: `/api/tasks/${task.id}`, headers: headers(), payload: { version: 1, repositories: ['stl-infra'] } });
    expect(patched.json().task).toMatchObject({ repositories: ['Aurora/stl-infra'], version: 2 });
    const same = await app.inject({ method: 'PATCH', url: `/api/tasks/${task.id}`, headers: headers(), payload: { version: 2, repositories: ['stl-infra'] } });
    expect(same.statusCode).toBe(400);
  });

  it('returns pull requests per task id from its project repositories', async () => {
    const stellar = (await create({})).json().task;
    const aurora = (await create({ projectKey: 'AUR' })).json().task;
    const response = await app.inject({ url: `/api/tasks/pull-requests?ids=${stellar.id},${aurora.id},missing`, headers: headers() });
    expect(response.statusCode).toBe(200);
    expect(response.json().pullRequests[stellar.id][0]).toMatchObject({ number: 7, title: 'STL-1' });
    expect(Object.keys(response.json().pullRequests)).toEqual([aurora.id, stellar.id]);
    expect(response.json().inaccessible).toEqual(['Aurora/stl-infra']);
    expect(linkedPullRequests).toHaveBeenCalledWith(['Aurora/stl-api', 'Aurora/stl-app', 'Aurora/stl-infra'], ['STL-1']);
    expect(linkedPullRequests).toHaveBeenCalledWith(['Aurora/aur-credentials', 'Aurora/aur-org'], ['AUR-1']);
    expect((await app.inject({ url: '/api/tasks/pull-requests', headers: headers() })).statusCode).toBe(400);
    expect((await app.inject({ url: `/api/tasks/pull-requests?ids=${stellar.id}`, headers: { origin } })).statusCode).toBe(401);
    linkedPullRequests.mockRejectedValueOnce(new GitHubError(503, 'GitHub is not connected'));
    expect((await app.inject({ url: `/api/tasks/pull-requests?ids=${stellar.id}`, headers: headers() })).statusCode).toBe(503);
    linkedPullRequests.mockRejectedValueOnce(new Error('boom'));
    expect((await app.inject({ url: `/api/tasks/pull-requests?ids=${stellar.id}`, headers: headers() })).statusCode).toBe(500);
  });

  it('answers 503 for pull requests without GitHub', async () => {
    await app.close();
    await start();
    const task = (await create({})).json().task;
    expect((await app.inject({ url: `/api/tasks/pull-requests?ids=${task.id}`, headers: headers() })).statusCode).toBe(503);
  });
});
