import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import { eq, sql } from 'drizzle-orm';
import { schema } from '../../packages/persistence/src/index.ts';
import { connectionFor, createApp } from '../app-fixture.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';
import { undoLabelCatalog } from '../migration-fixture.ts';
import { snapshotLegacy, replayLegacy } from '../legacy-postgres-fixture.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Phase-Four-2026!';
describe('phase 4 task labels and explicit attachments', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  const headers = () => ({ origin, cookie });
  const settings = () => ({ databasePath: join(directory, 'app.sqlite'), baseUrl: origin, authSecret: 'synthetic-phase-four-not-real-credentials', bootstrapOrganization: { key: 'ARZ', name: 'Arzov' }, bootstrapEmail: 'admin@arzov.local', bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
  const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) => app.inject({ method, url, headers: headers(), ...payload ? { payload } : {} });
  /** Tasks only carry labels an admin has added to the organization's vocabulary. */
  const defineLabels = async (...names: string[]) => { for (const name of names) expect((await call('POST', '/api/labels', { name })).statusCode).toBeLessThan(300); };
  const create = (extra: object = {}) => call('POST', '/api/tasks', { title: 'Phase four', projectKey: 'STG', ...extra });
  const register = (github: string, project = 'STG') => call('POST', `/api/projects/${project}/repositories`, { github, layer: 'Test', purpose: 'Synthetic reference.' });
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'arz-phase-four-'));
    app = await createApp(settings());
    const login = async (secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@arzov.local', password: secret } })).cookies.map(entry => `${entry.name}=${entry.value}`).join('; ');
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
    await register('OtherOrg/stg-api');
    expect((await create({ repositories: ['stg-api'] })).statusCode).toBe(400);
    const response = await create({ repositories: ['arzov/stg-api', 'Arzov/stg-api', 'OtherOrg/stg-api'] });
    expect(response.statusCode).toBe(201);
    expect(response.json().task.repositories).toEqual(['Arzov/stg-api', 'OtherOrg/stg-api']);
    expect((await create({ repositories: ['stg-app'] })).json().task.repositories).toEqual(['Arzov/stg-app']);
    expect((await create({ repositories: ['Arzov/arz-org'] })).statusCode).toBe(400);
    expect((await create({ repositories: ['Arzov/..'] })).statusCode).toBe(400);
  });

  it('lets ORG tasks attach organization repositories and register their own without changing the reserved prefix', async () => {
    expect((await register('Arzov/org-tools', 'ORG')).statusCode).toBe(201);
    const response = await create({ projectKey: 'ORG', repositories: ['Arzov/org-tools', 'Arzov/stg-api'] });
    expect(response.statusCode).toBe(201);
    expect(response.json().task).toMatchObject({ identifier: expect.stringMatching(/^ORG-/), repositories: ['Arzov/org-tools', 'Arzov/stg-api'] });
    expect((await create({ repositories: ['Arzov/org-tools'] })).statusCode).toBe(400);
  });

  it('saves explicit PR references offline and enforces the effective repository/PR pair atomically', async () => {
    const response = await create({ repositories: ['Arzov/stg-api'], pullRequests: [{ repository: 'arzov/stg-api', number: 1001 }, { repository: 'Arzov/stg-api', number: 1001 }] });
    expect(response.statusCode).toBe(201);
    const task = response.json().task;
    expect(task.pullRequests).toEqual([{ repository: 'Arzov/stg-api', number: 1001 }]);
    expect((await call('GET', `/api/tasks/pull-requests?ids=${task.id}`)).statusCode).toBe(503);
    expect((await call('PATCH', `/api/tasks/${task.id}`, { version: 1, repositories: [] })).statusCode).toBe(400);
    expect((await call('GET', `/api/tasks/${task.id}`)).json().task).toMatchObject({ version: 1, pullRequests: task.pullRequests });
    expect((await call('PATCH', `/api/tasks/${task.id}`, { version: 1, repositories: [], pullRequests: [] })).json().task).toMatchObject({ version: 2, repositories: [], pullRequests: [] });
    for (const pullRequests of [[{ repository: 'Arzov/stg-app', number: 1 }], [{ repository: 'Arzov/stg-api', number: 0 }], [{ repository: 'Arzov/stg-api', number: Number.MAX_SAFE_INTEGER + 1 }], Array.from({ length: 21 }, (_, i) => ({ repository: 'Arzov/stg-api', number: i + 1 }))]) {
      expect((await create({ repositories: ['Arzov/stg-api'], pullRequests })).statusCode).toBe(400);
    }
  });

  it('preserves historical attachments after registry removal without blocking unrelated edits', async () => {
    const repository = (await register('OtherOrg/historical')).json().repository;
    const task = (await create({ repositories: ['OtherOrg/historical'], pullRequests: [{ repository: 'OtherOrg/historical', number: 7 }] })).json().task;
    await call('DELETE', `/api/projects/STG/repositories/${repository.id}`);
    expect((await call('PATCH', `/api/tasks/${task.id}`, { version: 1, title: 'Keep historical links' })).json().task).toMatchObject({ repositories: ['OtherOrg/historical'], pullRequests: [{ repository: 'OtherOrg/historical', number: 7 }] });
    expect((await create({ repositories: ['OtherOrg/historical'] })).statusCode).toBe(400);
    expect((await call('PATCH', `/api/tasks/${task.id}`, { version: 2, repositories: [], pullRequests: [] })).statusCode).toBe(200);
  });

  it('can retain a stranded legacy short reference while attaching a new registered repository', async () => {
    const task = (await create()).json().task;
    const database = await connectionFor(join(directory, 'app.sqlite'));
    await database.db.execute(sql`UPDATE task SET repositories = ${JSON.stringify(['retired-repo'])} WHERE id = ${task.id}`);
    const response = await call('PATCH', `/api/tasks/${task.id}`, { version: 1, repositories: ['retired-repo', 'Arzov/stg-api'] });
    expect(response.statusCode).toBe(200);
    expect(response.json().task.repositories).toEqual(['retired-repo', 'Arzov/stg-api']);
    expect((await create({ repositories: ['retired-repo'] })).statusCode).toBe(400);
  });

  it('bounds large ORG repository lookups and reports skipped repositories instead of failing the task collection', async () => {
    const task = (await create({ projectKey: 'ORG' })).json().task;
    const database = await connectionFor(join(directory, 'app.sqlite'));
    const organizationId = (await database.db.select().from(schema.taskProject).where(eq(schema.taskProject.key, 'ORG')).limit(1))[0]!.organizationId;
    for (let index = 0; index < 101; index++) await database.db.insert(schema.repository).values({ id: `bulk-${index}`, organizationId, projectKey: 'ORG', github: `BulkOrg/repo-${index}`, layer: 'Test', purpose: 'Bounded synthetic lookup', createdAt: new Date() });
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
    const database = await connectionFor(join(directory, 'app.sqlite'));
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
    const database = await connectionFor(join(directory, 'app.sqlite'));
    const organizationId = (await database.db.select().from(schema.taskProject).where(eq(schema.taskProject.key, 'STG')).limit(1))[0]!.organizationId;
    const actor = (await database.db.select().from(schema.user).where(eq(schema.user.email, 'admin@arzov.local')))[0]!;
    const persistence = await import('../../packages/persistence/src/index.ts');
    const store = await persistence.openPersistence(database);
    const tasks = [];
    for (let index = 0; index < 6; index++) tasks.push(await store.tasks.in(organizationId).create({
      title: `Budget ${index}`, projectKey: 'STG', repositories: ['Arzov/stg-api'],
      pullRequests: Array.from({ length: 20 }, (_unused, ref) => ({ repository: 'Arzov/stg-api', number: index * 20 + ref + 1 })),
    }, { id: actor.id, role: 'admin', organizationId }, new Date()));
    await app.close();
    const linkedPullRequests = vi.fn(async (names: string[], identifiers: string[], refs?: Record<string, { repository: string; number: number }[]>) => ({ linked: Object.fromEntries(identifiers.map(identifier => [identifier, refs?.[identifier] ?? []])), inaccessible: [] }));
    app = await createApp({ ...settings(), connections: () => ({ repositories: { linkedPullRequests } as never }) });
    const response = await call('GET', `/api/tasks/pull-requests?ids=${tasks.map(task => task.id).join(',')}`);
    expect(response.statusCode).toBe(200);
    expect(linkedPullRequests.mock.calls.reduce((sum, call) => sum + (call[2] ? Object.values(call[2]).flat().length : 0), 0)).toBe(100);
    expect(response.json().unavailable).toHaveLength(20);
  });

  it('upgrades a synthetic 0014 database without changing task versions or audit history', async () => {
    await defineLabels('old-test');
    const task = (await create({ repositories: ['Arzov/stg-api'], labels: ['old-test'], pullRequests: [] })).json().task;
    await app.close();
    await snapshotLegacy(join(directory, 'app.sqlite'));
    const legacy = new Database(join(directory, 'app.sqlite'));
    try {
      undoLabelCatalog(legacy);
      legacy.exec('DROP TABLE user_mfa; DROP TABLE publication; ALTER TABLE task DROP COLUMN labels; ALTER TABLE task DROP COLUMN pull_requests;');
      legacy.prepare('DELETE FROM __drizzle_migrations WHERE created_at >= ?').run(1793000000015);
    } finally { legacy.close(); }
    await replayLegacy(join(directory, 'app.sqlite'));
    app = await createApp(settings());
    expect((await call('GET', `/api/tasks/${task.id}`)).json().task).toMatchObject({ identifier: task.identifier, version: 1, repositories: task.repositories, labels: [], pullRequests: [] });
    expect((await call('GET', `/api/tasks/${task.id}/events`)).json().events).toHaveLength(1);
  });
});
