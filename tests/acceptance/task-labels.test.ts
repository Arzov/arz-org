import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app-fixture.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';
import { undoLabelCatalog } from '../migration-fixture.ts';
import { snapshotLegacy, replayLegacy } from '../legacy-postgres-fixture.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Labels-Passw0rd-2026!';

describe('organization labels: an admin-managed vocabulary that replaces task type and department', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let admin: string;
  let member: string;
  const settings = () => ({ databasePath: join(directory, 'app.sqlite'), baseUrl: origin, authSecret: 'synthetic-labels-not-real-credentials', bootstrapOrganization: { key: 'ARZ', name: 'Arzov' }, bootstrapEmail: 'admin@arzov.local', bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
  const call = (cookie: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object, organization?: string) =>
    app.inject({ method, url, headers: { origin, cookie, ...organization ? { 'x-arzov-organization': organization } : {} }, ...payload ? { payload } : {} });
  const login = async (email: string, secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } })).cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  const labels = async (cookie = admin) => (await call(cookie, 'GET', '/api/labels')).json().labels as string[];

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'arz-labels-'));
    app = await createApp(settings());
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    admin = await login('admin@arzov.local', initial);
    await call(admin, 'POST', '/api/account/password', { currentPassword: initial, newPassword: password });
    admin = await login('admin@arzov.local', password);
    const invitation = (await call(admin, 'POST', '/api/invitations', { email: 'dev@example.com', name: 'Dev' })).json().invitationToken;
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation, password } });
    member = await login('dev@example.com', password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('starts empty, lets only admins add normalized labels, and lists them to everyone and in the catalog', async () => {
    expect(await labels()).toEqual([]);
    expect((await call(member, 'POST', '/api/labels', { name: 'Bug' })).statusCode).toBe(403);
    const added = await call(admin, 'POST', '/api/labels', { name: '  Ｂug  ' });
    expect(added.statusCode).toBe(201);
    expect(added.json().labels).toEqual(['bug']);
    // Adding the same label again changes nothing.
    expect((await call(admin, 'POST', '/api/labels', { name: 'BUG' })).json().labels).toEqual(['bug']);
    await call(admin, 'POST', '/api/labels', { name: 'dept:finance' });
    expect(await labels(member)).toEqual(['bug', 'dept:finance']);
    expect((await call(member, 'GET', '/api/catalog')).json().labels).toEqual(['bug', 'dept:finance']);
    for (const name of ['', ' ', 'x'.repeat(41), 'bad\nlabel', 'bad​label', 123]) {
      expect((await call(admin, 'POST', '/api/labels', { name })).statusCode).toBe(400);
    }
    expect((await call(admin, 'POST', '/api/labels', { name: 'ok', extra: 1 })).statusCode).toBe(400);
  });

  it('removes labels only for admins, keeping them on the tasks that already carry them', async () => {
    await call(admin, 'POST', '/api/labels', { name: 'bug' });
    await call(admin, 'POST', '/api/labels', { name: 'ux' });
    const task = (await call(member, 'POST', '/api/tasks', { title: 'Tagged', projectKey: 'STG', labels: ['bug', 'ux'] })).json().task;
    expect((await call(member, 'DELETE', '/api/labels/bug')).statusCode).toBe(403);
    expect((await call(admin, 'DELETE', '/api/labels/nope')).statusCode).toBe(404);
    expect((await call(admin, 'DELETE', '/api/labels/BUG')).json().labels).toEqual(['ux']);
    expect((await call(admin, 'GET', `/api/tasks/${task.id}`)).json().task.labels).toEqual(['bug', 'ux']);
    // A removed label that is already on a task can stay or go, but cannot be added anywhere else.
    expect((await call(member, 'PATCH', `/api/tasks/${task.id}`, { version: 1, labels: ['bug'] })).statusCode).toBe(200);
    const other = (await call(member, 'POST', '/api/tasks', { title: 'Other', projectKey: 'STG' })).json().task;
    expect((await call(member, 'PATCH', `/api/tasks/${other.id}`, { version: 1, labels: ['bug'] })).statusCode).toBe(400);
  });

  it('only lets tasks use organization labels, naming the available ones when a label is unknown', async () => {
    await call(admin, 'POST', '/api/labels', { name: 'bug' });
    await call(admin, 'POST', '/api/labels', { name: 'release ready' });
    const unknown = await call(member, 'POST', '/api/tasks', { title: 'Nope', projectKey: 'STG', labels: ['bug', 'invented'] });
    expect(unknown.statusCode).toBe(400);
    expect(unknown.json().error).toMatch(/"invented" is not an organization label.*admin.*Available: bug, release ready/s);
    const ok = await call(member, 'POST', '/api/tasks', { title: 'Yes', projectKey: 'STG', labels: ['  RELEASE  Ready ', 'bug'] });
    expect(ok.statusCode).toBe(201);
    expect(ok.json().task.labels).toEqual(['release ready', 'bug']);
    expect((await call(member, 'GET', '/api/tasks?label=Bug')).json().total).toBe(1);
    expect((await call(member, 'PATCH', `/api/tasks/${ok.json().task.id}`, { version: 1, labels: ['bug', 'made-up'] })).statusCode).toBe(400);
    // Without any labels defined, tasks simply have none.
    expect((await call(member, 'POST', '/api/tasks', { title: 'Plain', projectKey: 'STG' })).json().task.labels).toEqual([]);
  });

  it('no longer has task type or department, in the model, the inputs or the filters', async () => {
    const task = (await call(member, 'POST', '/api/tasks', { title: 'Plain', projectKey: 'STG' })).json().task;
    expect(task).not.toHaveProperty('type');
    expect(task).not.toHaveProperty('department');
    expect((await call(member, 'POST', '/api/tasks', { title: 'Typed', projectKey: 'STG', type: 'bug' })).statusCode).toBe(400);
    expect((await call(member, 'POST', '/api/tasks', { title: 'Dept', projectKey: 'STG', department: 'tch' })).statusCode).toBe(400);
    expect((await call(member, 'PATCH', `/api/tasks/${task.id}`, { version: 1, type: 'bug' })).statusCode).toBe(400);
    expect((await call(member, 'GET', '/api/tasks?type=bug')).statusCode).toBe(400);
    expect((await call(member, 'GET', '/api/tasks?department=tch')).statusCode).toBe(400);
  });

  it('keeps each organization\'s labels to itself', async () => {
    const first = (await call(admin, 'GET', '/api/session')).json().user.organization.id as string;
    const created = await call(admin, 'POST', '/api/organizations', { name: 'Beta', key: 'BET' });
    const other = created.json().organization.id as string;
    await call(admin, 'POST', '/api/labels', { name: 'bug' }, first);
    expect((await call(admin, 'GET', '/api/labels', undefined, other)).json().labels).toEqual([]);
    await call(admin, 'POST', '/api/labels', { name: 'beta-only' }, other);
    expect((await call(admin, 'GET', '/api/labels', undefined, first)).json().labels).toEqual(['bug']);
    expect((await call(admin, 'GET', '/api/labels', undefined, other)).json().labels).toEqual(['beta-only']);
    // A task in one organization cannot use the other's labels.
    expect((await call(admin, 'POST', '/api/tasks', { title: 'Mixed', projectKey: 'ORG', labels: ['bug'] }, other)).statusCode).toBe(400);
  });

  it('turns the old type and department into labels, and the labels in use into the vocabulary, when upgrading', async () => {
    await call(admin, 'POST', '/api/labels', { name: 'old' });
    const task = (await call(admin, 'POST', '/api/tasks', { title: 'Legacy', projectKey: 'STG', labels: ['old'] })).json().task;
    const plain = (await call(admin, 'POST', '/api/tasks', { title: 'Default type', projectKey: 'STG' })).json().task;
    await app.close();
    await snapshotLegacy(join(directory, 'app.sqlite'));
    const legacy = new Database(join(directory, 'app.sqlite'));
    try {
      undoLabelCatalog(legacy);
      legacy.prepare("UPDATE task SET type = 'bug', department = 'tch' WHERE id = ?").run(task.id);
      legacy.prepare('DELETE FROM __drizzle_migrations WHERE created_at >= ?').run(1793000000021);
    } finally { legacy.close(); }
    await replayLegacy(join(directory, 'app.sqlite'));
    app = await createApp(settings());
    admin = await login('admin@arzov.local', password);
    expect((await call(admin, 'GET', `/api/tasks/${task.id}`)).json().task).toMatchObject({ labels: ['old', 'type:bug', 'dept:tch'], version: 1 });
    // The default type adds no noise.
    expect((await call(admin, 'GET', `/api/tasks/${plain.id}`)).json().task.labels).toEqual([]);
    expect(await labels()).toEqual(['dept:tch', 'old', 'type:bug']);
    expect((await call(admin, 'GET', `/api/tasks/${task.id}`)).json().task).not.toHaveProperty('type');
  });
});
