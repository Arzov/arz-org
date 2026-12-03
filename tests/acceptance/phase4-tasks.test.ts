import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { schema } from '../../packages/persistence/src/index.ts';
import { connectionFor, createApp } from '../app-fixture.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Phase-Four-2026!';
describe('phase 4 task labels and explicit attachments', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  const headers = () => ({ origin, cookie });
  const settings = () => ({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-phase-four-not-real-credentials', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapEmail: 'admin@aurora.local', bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
  const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) => app.inject({ method, url, headers: headers(), ...payload ? { payload } : {} });
  /** Tasks only carry labels an admin has added to the organization's vocabulary. */
  const defineLabels = async (...names: string[]) => { for (const name of names) expect((await call('POST', '/api/labels', { name })).statusCode).toBeLessThan(300); };
  const create = (extra: object = {}) => call('POST', '/api/tasks', { title: 'Phase four', projectKey: 'STL', ...extra });
  const register = (github: string, project = 'STL') => call('POST', `/api/projects/${project}/repositories`, { github, purpose: 'Synthetic reference.' });
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'aur-phase-four-'));
    app = await createApp(settings());
    const login = async (secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@aurora.local', password: secret } })).cookies.map(entry => `${entry.name}=${entry.value}`).join('; ');
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login(initial);
    await call('POST', '/api/account/password', { currentPassword: initial, newPassword: password });
    cookie = await login(password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('persists normalized organization labels, filters exactly and rejects no-op or stale label edits', async () => {
    await defineLabels('release ready', 'ux', 'type:custom', 'new', 'stale');
    const response = await create({ labels: ['  Ｒｅｌｅａｓｅ　 Ready ', 'release ready', 'UX', 'type:custom'] });
    expect(response.statusCode).toBe(201);
    const task = response.json().task;
    expect(task).toMatchObject({ labels: ['release ready', 'ux', 'type:custom'], pullRequests: [] });
    expect((await call('GET', '/api/tasks?label=UX')).json()).toMatchObject({ total: 1, tasks: [{ id: task.id }] });
    expect((await call('GET', '/api/tasks?label=release')).json().total).toBe(0);
    expect((await call('PATCH', `/api/tasks/${task.id}`, { version: 1, labels: ['release ready', 'ux', 'type:custom'] })).statusCode).toBe(400);
    expect((await call('PATCH', `/api/tasks/${task.id}`, { version: 1, labels: ['new'] })).json().task).toMatchObject({ version: 2, labels: ['new'] });
    expect((await call('PATCH', `/api/tasks/${task.id}`, { version: 1, labels: ['stale'] })).statusCode).toBe(409);
    expect((await call('GET', `/api/tasks/${task.id}/events`)).json().events).toHaveLength(2);
  });

  it('bounds label arrays and rejects blank, expanded, control and invisible labels', async () => {
    await defineLabels(...Array.from({ length: 20 }, (_, i) => `${i}`), 'x'.repeat(40));
    for (const labels of [[' '], ['x'.repeat(41)], ['bad\nlabel'], ['bad\u200blabel'], Array.from({ length: 21 }, (_, i) => `label-${i}`), [123]]) {
      expect((await create({ labels })).statusCode).toBe(400);
    }
    expect((await create({ labels: Array.from({ length: 20 }, (_, i) => `${i}`) })).statusCode).toBe(201);
    expect((await create({ labels: ['x'.repeat(40)] })).statusCode).toBe(201);
    expect((await create()).json().task).toMatchObject({ labels: [], pullRequests: [] });
  });

  it('keeps full repository identity and rejects ambiguous legacy names', async () => {
    await register('OtherOrg/stl-api');
    expect((await create({ repositories: ['stl-api'] })).statusCode).toBe(400);
    const response = await create({ repositories: ['aurora/stl-api', 'Aurora/stl-api', 'OtherOrg/stl-api'] });
    expect(response.statusCode).toBe(201);
    expect(response.json().task.repositories).toEqual(['Aurora/stl-api', 'OtherOrg/stl-api']);
    expect((await create({ repositories: ['stl-app'] })).json().task.repositories).toEqual(['Aurora/stl-app']);
    expect((await create({ repositories: ['Aurora/aur-org'] })).statusCode).toBe(400);
    expect((await create({ repositories: ['Aurora/..'] })).statusCode).toBe(400);
  });

  it('lets ORG tasks attach organization repositories and register their own without changing the reserved prefix', async () => {
    expect((await register('Aurora/org-tools', 'ORG')).statusCode).toBe(201);
    const response = await create({ projectKey: 'ORG', repositories: ['Aurora/org-tools', 'Aurora/stl-api'] });
    expect(response.statusCode).toBe(201);
    expect(response.json().task).toMatchObject({ identifier: expect.stringMatching(/^ORG-/), repositories: ['Aurora/org-tools', 'Aurora/stl-api'] });
    expect((await create({ repositories: ['Aurora/org-tools'] })).statusCode).toBe(400);
  });

  it('saves explicit PR references offline and enforces the effective repository/PR pair atomically', async () => {
    const response = await create({ repositories: ['Aurora/stl-api'], pullRequests: [{ repository: 'aurora/stl-api', number: 1001 }, { repository: 'Aurora/stl-api', number: 1001 }] });
    expect(response.statusCode).toBe(201);
    const task = response.json().task;
    expect(task.pullRequests).toEqual([{ repository: 'Aurora/stl-api', number: 1001 }]);
    expect((await call('GET', `/api/tasks/pull-requests?ids=${task.id}`)).statusCode).toBe(503);
    expect((await call('PATCH', `/api/tasks/${task.id}`, { version: 1, repositories: [] })).statusCode).toBe(400);
    expect((await call('GET', `/api/tasks/${task.id}`)).json().task).toMatchObject({ version: 1, pullRequests: task.pullRequests });
    expect((await call('PATCH', `/api/tasks/${task.id}`, { version: 1, repositories: [], pullRequests: [] })).json().task).toMatchObject({ version: 2, repositories: [], pullRequests: [] });
    for (const pullRequests of [[{ repository: 'Aurora/stl-app', number: 1 }], [{ repository: 'Aurora/stl-api', number: 0 }], [{ repository: 'Aurora/stl-api', number: Number.MAX_SAFE_INTEGER + 1 }], Array.from({ length: 21 }, (_, i) => ({ repository: 'Aurora/stl-api', number: i + 1 }))]) {
      expect((await create({ repositories: ['Aurora/stl-api'], pullRequests })).statusCode).toBe(400);
    }
  });

  it('preserves historical attachments after registry removal without blocking unrelated edits', async () => {
    const repository = (await register('OtherOrg/historical')).json().repository;
    const task = (await create({ repositories: ['OtherOrg/historical'], pullRequests: [{ repository: 'OtherOrg/historical', number: 7 }] })).json().task;
    await call('DELETE', `/api/projects/STL/repositories/${repository.id}`);
    expect((await call('PATCH', `/api/tasks/${task.id}`, { version: 1, title: 'Keep historical links' })).json().task).toMatchObject({ repositories: ['OtherOrg/historical'], pullRequests: [{ repository: 'OtherOrg/historical', number: 7 }] });
    expect((await create({ repositories: ['OtherOrg/historical'] })).statusCode).toBe(400);
    expect((await call('PATCH', `/api/tasks/${task.id}`, { version: 2, repositories: [], pullRequests: [] })).statusCode).toBe(200);
  });

  it('can retain a stranded legacy short reference while attaching a new registered repository', async () => {
    const task = (await create()).json().task;
    const database = await connectionFor(join(directory, 'app.db'));
    await database.db.execute(sql`UPDATE task SET repositories = ${JSON.stringify(['retired-repo'])} WHERE id = ${task.id}`);
    const response = await call('PATCH', `/api/tasks/${task.id}`, { version: 1, repositories: ['retired-repo', 'Aurora/stl-api'] });
    expect(response.statusCode).toBe(200);
    expect(response.json().task.repositories).toEqual(['retired-repo', 'Aurora/stl-api']);
    expect((await create({ repositories: ['retired-repo'] })).statusCode).toBe(400);
  });

  it('bounds large ORG repository lookups and reports skipped repositories instead of failing the task collection', async () => {
    const task = (await create({ projectKey: 'ORG' })).json().task;
    const database = await connectionFor(join(directory, 'app.db'));
    const organizationId = (await database.db.select().from(schema.taskProject).where(eq(schema.taskProject.key, 'ORG')).limit(1))[0]!.organizationId;
    for (let index = 0; index < 101; index++) await database.db.insert(schema.repository).values({ id: `bulk-${index}`, organizationId, projectKey: 'ORG', github: `BulkOrg/repo-${index}`, purpose: 'Bounded synthetic lookup', createdAt: new Date() });
    await app.close();
    const linkedPullRequests = vi.fn(async (names: string[], identifiers: string[]) => {
      if (names.length > 100) throw new Error('Lookup exceeded the provider boundary');
      return { linked: Object.fromEntries(identifiers.map(identifier => [identifier, []])), inaccessible: [] };
    });
    app = await createApp({ ...settings(), connections: () => ({ repositories: { linkedPullRequests } as never }) });
    const response = await call('GET', `/api/tasks/pull-requests?ids=${task.id}`);
    expect(response.statusCode).toBe(200);
    expect(response.json().pullRequests[task.id]).toEqual([]);
    expect(response.json().unavailable.length).toBeGreaterThan(0);
    expect(new Set(linkedPullRequests.mock.calls.flatMap(([names]) => names)).size).toBeLessThanOrEqual(100);
  });

  it('deduplicates task IDs, safely skips missing tasks, and returns empty arrays without a repository provider call', async () => {
    const task = (await create()).json().task;
    const database = await connectionFor(join(directory, 'app.db'));
    await database.db.delete(schema.repository);
    await app.close();
    const linkedPullRequests = vi.fn(async () => ({ linked: {}, inaccessible: [] }));
    app = await createApp({ ...settings(), connections: () => ({ repositories: { linkedPullRequests } as never }) });
    const response = await call('GET', `/api/tasks/pull-requests?ids=${task.id},${task.id},missing`);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ pullRequests: { [task.id]: [] }, inaccessible: [] });
    expect(linkedPullRequests).not.toHaveBeenCalled();
  });

  it('caps manual PR lookup work across tasks and reports omitted references', async () => {
    const database = await connectionFor(join(directory, 'app.db'));
    const organizationId = (await database.db.select().from(schema.taskProject).where(eq(schema.taskProject.key, 'STL')).limit(1))[0]!.organizationId;
    const actor = (await database.db.select().from(schema.user).where(eq(schema.user.email, 'admin@aurora.local')))[0]!;
    const persistence = await import('../../packages/persistence/src/index.ts');
    const store = await persistence.openPersistence(database);
    const tasks = [];
    for (let index = 0; index < 6; index++) tasks.push(await store.tasks.in(organizationId).create({
      title: `Budget ${index}`, projectKey: 'STL', repositories: ['Aurora/stl-api'],
      pullRequests: Array.from({ length: 20 }, (_unused, ref) => ({ repository: 'Aurora/stl-api', number: index * 20 + ref + 1 })),
    }, { id: actor.id, role: 'admin', organizationId }, new Date()));
    await app.close();
    const linkedPullRequests = vi.fn(async (names: string[], identifiers: string[], refs?: Record<string, { repository: string; number: number }[]>) => ({ linked: Object.fromEntries(identifiers.map(identifier => [identifier, refs?.[identifier] ?? []])), inaccessible: [] }));
    app = await createApp({ ...settings(), connections: () => ({ repositories: { linkedPullRequests } as never }) });
    const response = await call('GET', `/api/tasks/pull-requests?ids=${tasks.map(task => task.id).join(',')}`);
    expect(response.statusCode).toBe(200);
    expect(linkedPullRequests.mock.calls.reduce((sum, call) => sum + (call[2] ? Object.values(call[2]).flat().length : 0), 0)).toBe(100);
    expect(response.json().unavailable).toHaveLength(20);
  });

});
