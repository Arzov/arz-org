import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { createLocalValidationPreview, LOCAL_VALIDATION_PREVIEW, previewDatabaseUrl } from '../../apps/api/src/local-validation-preview.ts';
import { openPersistence, schema, writePrivateFile, type Connection } from '../../packages/persistence/src/index.ts';
import { testConnection } from '../postgres-fixture.ts';
import { hashPassword } from 'better-auth/crypto';
import { sql } from 'drizzle-orm';

const PREVIEW_DATABASE_URL = 'postgresql://preview:preview-only-synthetic@db:5432/preview';
const previewWith = (database: Connection, dataDirectory: string) => createLocalValidationPreview(PREVIEW_DATABASE_URL, dataDirectory, async () => database);

it('accepts only the dedicated synthetic preview database target before connecting', async () => {
  const target = 'postgresql://preview:preview-only-synthetic@db:5432/preview';
  expect(previewDatabaseUrl(target)).toBe(target);
  for (const value of [
    'postgresql://arzov:private@db:5432/arzov',
    'postgresql://preview:preview-only-synthetic@localhost:5432/preview',
    'postgresql://preview:preview-only-synthetic@db:5433/preview',
    'postgresql://preview:preview-only-synthetic@db:5432/preview?host=production-db',
  ]) expect(() => previewDatabaseUrl(value)).toThrow(/dedicated synthetic preview database/i);
  expect(() => previewDatabaseUrl(undefined)).toThrow(/DATABASE_URL/);
  const connect = vi.fn(async () => { throw new Error('Unexpected database connection'); });
  await expect(createLocalValidationPreview('postgresql://arzov:private@db:5432/arzov', '/unused', connect)).rejects.toThrow(/dedicated synthetic preview database/i);
  expect(connect).not.toHaveBeenCalled();
});

it('seeds a clearly synthetic preview, uses separate cookies and supports revision-specific feedback without providers', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'arz-preview-'));
  const database = await testConnection();
  const borrowed = { ...database, close: async () => undefined };
  let app = await previewWith(borrowed, directory);
  try {
    const login = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin: LOCAL_VALIDATION_PREVIEW.origin }, payload: { email: LOCAL_VALIDATION_PREVIEW.email, password: LOCAL_VALIDATION_PREVIEW.password } });
    expect(login.statusCode).toBe(200);
    expect(login.cookies.length).toBeGreaterThan(0);
    expect(login.cookies.every(cookie => cookie.name.startsWith('arzov-validation-preview'))).toBe(true);
    const cookie = login.cookies.map(value => `${value.name}=${value.value}`).join('; ');
    const headers = { cookie, origin: LOCAL_VALIDATION_PREVIEW.origin };
    const catalog = (await app.inject({ url: '/api/catalog', headers })).json();
    expect(catalog.organization.name).toMatch(/PREVIEW.*synthetic.*simulated/i);
    const list = (await app.inject({ url: '/api/tasks?projectKey=WEB', headers })).json();
    expect(list.tasks).toHaveLength(1);
    const taskId = list.tasks[0].id;
    const chats = (await app.inject({ url: '/api/chat/sessions', headers })).json().sessions;
    expect(chats).toEqual(expect.arrayContaining([expect.objectContaining({ taskId, title: 'Try the chat-first testing flow' })]));
    const linkedChat = chats.find((entry: { taskId?: string }) => entry.taskId === taskId);
    expect((await app.inject({ url: `/api/chat/sessions/${linkedChat.id}`, headers })).json()).toMatchObject({ session: { taskId }, runs: [], messages: [] });
    const path = `/api/tasks/${taskId}/local-validation`;
    const historyResponse = await app.inject({ url: path, headers });
    expect(historyResponse.json()).toMatchObject({ revisions: expect.any(Array) });
    const history = historyResponse.json();
    expect(history.revisions).toHaveLength(2);
    expect(history.revisions[0].instructions).toMatch(/simulated|synthetic/i);
    const revisionId = history.revisions[0].id;
    expect((await app.inject({ url: '/api/repositories', headers })).json().repositories).toEqual([expect.objectContaining({ fullName: 'Demo/local-validation' })]);
    expect((await app.inject({ url: '/api/repositories/Demo/local-validation', headers })).json()).toMatchObject({ branches: [{ name: 'preview/v1' }, { name: 'preview/v2' }], pullRequests: [] });
    expect((await app.inject({ url: '/api/repositories/Elsewhere/not-preview', headers })).statusCode).toBe(403);
    const published = await app.inject({ method: 'POST', url: `${path}/revisions`, headers, payload: { requestId: crypto.randomUUID(), repository: 'Demo/local-validation', branch: 'preview/v2', instructions: 'Synthetic instructions only.' } });
    expect(published.statusCode).toBe(201);
    expect(published.json().revision.commitSha).toBe('b'.repeat(40));
    expect((await app.inject({ method: 'POST', url: `${path}/revisions`, headers, payload: { requestId: crypto.randomUUID(), repository: 'Demo/local-validation', branch: 'main', instructions: 'Unknown simulated ref.' } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: '/api/runtime/github/login', headers })).statusCode).toBe(503);
    const requestId = crypto.randomUUID();
    const response = await app.inject({ method: 'POST', url: `${path}/revisions/${revisionId}/reports`, headers, payload: { requestId, outcome: 'passed', feedback: 'Preview works on my screen.', environment: 'Synthetic local browser test' } });
    expect(response.statusCode).toBe(201);
    expect((await app.inject({ url: path, headers })).json().revisions.find((revision: { id: string }) => revision.id === revisionId).reports).toEqual(expect.arrayContaining([expect.objectContaining({ feedback: 'Preview works on my screen.' })]));
    expect((await app.inject({ url: '/api/session', headers })).json().user.mustChangePassword).toBe(false);
    const invitation = await app.inject({ method: 'POST', url: '/api/invitations', headers, payload: { email: 'guest@example.invalid', name: 'Synthetic guest' } });
    expect(invitation.statusCode).toBe(201);
    const accepted = await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin: LOCAL_VALIDATION_PREVIEW.origin }, payload: { token: invitation.json().invitationToken, password: 'Guest-Only-Synthetic-2026!' } });
    expect(accepted.statusCode).toBe(201);
    const guest = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin: LOCAL_VALIDATION_PREVIEW.origin }, payload: { email: 'guest@example.invalid', password: 'Guest-Only-Synthetic-2026!' } });
    const guestHeaders = { origin: LOCAL_VALIDATION_PREVIEW.origin, cookie: guest.cookies.map(value => `${value.name}=${value.value}`).join('; ') };
    expect((await app.inject({ url: '/api/tasks?projectKey=WEB', headers: guestHeaders })).json().tasks).toHaveLength(1);
    expect((await app.inject({ url: path, headers: guestHeaders })).json()).toMatchObject({ reason: 'github_disconnected' });
    await app.close();
    app = await previewWith(borrowed, directory);
    expect((await app.inject({ url: '/api/catalog', headers })).statusCode).toBe(200);
    expect((await app.inject({ url: '/api/tasks?projectKey=WEB', headers })).json().tasks).toHaveLength(1);
    const logout = await app.inject({ method: 'POST', url: '/api/runtime/github/logout', headers });
    expect(logout.json()).toMatchObject({ status: { connected: false, account: null } });
    expect((await app.inject({ url: path, headers })).json()).toMatchObject({ reason: 'github_disconnected' });
    expect((await app.inject({ url: '/api/health' })).json()).toEqual({ status: 'ok' });
  } finally { await app.close(); await database.close(); await rm(directory, { recursive: true, force: true }); }
});

it('refuses to seed or migrate a non-preview installation and preserves its identity', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'arz-preview-refusal-'));
  const database = await testConnection();
  const store = await openPersistence(database);
  await store.setup({ email: 'real-installation@example.com', name: 'Existing owner', passwordHash: 'synthetic-only', organization: { key: 'ACM', name: 'Existing installation' } }, new Date());
  let closes = 0;
  const borrowed = { ...database, close: async () => { closes++; } };
  try {
    await expect(previewWith(borrowed, directory)).rejects.toThrow(/empty|synthetic|preview/i);
    expect(closes).toBe(1);
    expect(await store.findUser('real-installation@example.com')).toMatchObject({ name: 'Existing owner' });
    expect(await store.findUser(LOCAL_VALIDATION_PREVIEW.email)).toBeUndefined();
    expect(await database.db.select().from(schema.installation)).toEqual([]);
  } finally { await database.close(); await rm(directory, { recursive: true, force: true }); }
});

it('refuses a migrated but empty application database before creating public preview credentials', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'arz-preview-empty-app-'));
  const database = await testConnection();
  const store = await openPersistence(database);
  let closes = 0;
  const borrowed = { ...database, close: async () => { closes++; } };
  try {
    await expect(previewWith(borrowed, directory)).rejects.toThrow(/empty|preview|synthetic/i);
    expect(closes).toBe(1);
    expect(await store.findUser(LOCAL_VALIDATION_PREVIEW.email)).toBeUndefined();
    expect(await store.db.select().from(schema.installation)).toEqual([]);
    await expect(stat(secretFile(directory))).rejects.toMatchObject({ code: 'ENOENT' });
  } finally { await database.close(); await rm(directory, { recursive: true, force: true }); }
});

it('reopens only its known marked synthetic installation without reseeding reports or tasks', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'arz-preview-reopen-'));
  const database = await testConnection();
  const store = await openPersistence(database);
  const secretFile = join(directory, 'auth-secret');
  writePrivateFile(secretFile, 'synthetic-preview-secret-never-used-for-installations');
  await store.setup({ email: LOCAL_VALIDATION_PREVIEW.email, name: 'Synthetic preview owner', passwordHash: await hashPassword(LOCAL_VALIDATION_PREVIEW.password), organization: { key: 'PRV', name: 'PREVIEW — synthetic data, GitHub simulated' } }, new Date());
  const owner = await store.findUser(LOCAL_VALIDATION_PREVIEW.email);
  const organization = (await store.organizations.of(owner!.id))[0]!;
  await store.tasks.initializeCatalog(organization.id);
  await store.definitions.in(organization.id).importRaw.project('WEB', { name: 'Synthetic web preview', prefix: 'WEB', description: 'Synthetic preview fixtures only.' });
  await store.definitions.in(organization.id).importRaw.repository('WEB', { github: LOCAL_VALIDATION_PREVIEW.repository, layer: 'web', purpose: 'SIMULATED only.' }, new Date());
  const task = await store.tasks.in(organization.id).create({ projectKey: 'WEB', title: 'Try local validation — synthetic demo', repositories: [LOCAL_VALIDATION_PREVIEW.repository] }, { id: owner!.id, organizationId: organization.id, role: 'admin' }, new Date());
  const validation = store.localValidation.in(organization.id);
  const revision = await validation.createRevision(task.id, { requestId: crypto.randomUUID(), repository: LOCAL_VALIDATION_PREVIEW.repository, branch: 'preview/v1', instructions: 'SIMULATED only.' }, 'a'.repeat(40), owner!.id, new Date());
  const preservedReport = await validation.createReport(task.id, revision.id, { requestId: crypto.randomUUID(), outcome: 'changes_requested', feedback: 'Synthetic report to preserve.', environment: 'Synthetic preview fixture' }, owner!.id, new Date());
  await database.db.insert(schema.installation).values({ id: 1, revision: 'local-validation-preview-v1', snapshot: JSON.stringify({ synthetic: true, github: 'simulated', email: LOCAL_VALIDATION_PREVIEW.email, repository: LOCAL_VALIDATION_PREVIEW.repository }), initializedAt: new Date() });
  let app: Awaited<ReturnType<typeof createLocalValidationPreview>> | undefined;
  try {
    app = await previewWith(database, directory);
    const login = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin: LOCAL_VALIDATION_PREVIEW.origin }, payload: { email: LOCAL_VALIDATION_PREVIEW.email, password: LOCAL_VALIDATION_PREVIEW.password } });
    expect(login.statusCode).toBe(200);
    expect((await store.tasks.in(organization.id).list({ projectKey: 'WEB', limit: 100, offset: 0 })).tasks).toHaveLength(1);
    expect((await store.localValidation.in(organization.id).history(task.id)).revisions[0]!.reports[0]!.id).toBe(preservedReport.id);
  } finally { await app?.close(); await database.close(); await rm(directory, { recursive: true, force: true }); }
});

it('refuses a marked preview database after an unknown application relation appears', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'arz-preview-marked-extra-relation-'));
  const database = await testConnection();
  const borrowed = { ...database, close: async () => undefined };
  let app: Awaited<ReturnType<typeof createLocalValidationPreview>> | undefined;
  try {
    app = await previewWith(borrowed, directory);
    await app.close();
    app = undefined;
    await database.db.execute(sql`CREATE VIEW public.preview_shadow AS SELECT 1 AS value`);
    await database.db.execute(sql`CREATE SCHEMA preview_archive`);
    await database.db.execute(sql`CREATE TABLE preview_archive.record (id integer)`);
    await database.db.execute(sql`CREATE SEQUENCE public.unrelated_seq`);
    await database.db.execute(sql`CREATE SEQUENCE preview_archive.hidden_seq`);
    await expect(previewWith(borrowed, directory)).rejects.toThrow(/unknown pre-existing database schema/i);
  } finally { await app?.close(); await database.close(); await rm(directory, { recursive: true, force: true }); }
});

it('refuses an unknown pre-existing database relation before migrating tables or creating an auth secret', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'arz-preview-unknown-schema-'));
  const database = await testConnection();
  await database.db.execute(sql`CREATE TABLE "user" (id TEXT, email TEXT, name TEXT, instance_owner BOOLEAN)`);
  await database.db.execute(sql`INSERT INTO "user" (id, email, name, instance_owner) VALUES ('real', 'someone@example.com', 'Real owner', true)`);
  let closes = 0;
  const borrowed = { ...database, close: async () => { closes++; } };
  try {
    await expect(previewWith(borrowed, directory)).rejects.toThrow(/unknown pre-existing database schema|synthetic owner|preview marker/i);
    expect(closes).toBe(1);
    expect(await database.db.execute(sql`SELECT to_regclass('public.installation') as marker`) as { rows: { marker: string | null }[] }).toMatchObject({ rows: [{ marker: null }] });
    await expect(stat(secretFile(directory))).rejects.toMatchObject({ code: 'ENOENT' });
  } finally { await database.close(); await rm(directory, { recursive: true, force: true }); }
});

it('refuses unknown views and non-public schema relations before preview initialization', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'arz-preview-unknown-relations-'));
  const database = await testConnection();
  await database.db.execute(sql`CREATE VIEW public.preview_shadow AS SELECT 1 AS value`);
  await database.db.execute(sql`CREATE SCHEMA preview_archive`);
  await database.db.execute(sql`CREATE TABLE preview_archive.record (id integer)`);
  await database.db.execute(sql`CREATE SEQUENCE public.unrelated_seq`);
  await database.db.execute(sql`CREATE SEQUENCE preview_archive.hidden_seq`);
  let closes = 0;
  const borrowed = { ...database, close: async () => { closes++; } };
  try {
    await expect(previewWith(borrowed, directory)).rejects.toThrow(/unknown pre-existing database schema/i);
    expect(closes).toBe(1);
    await expect(stat(secretFile(directory))).rejects.toMatchObject({ code: 'ENOENT' });
  } finally { await database.close(); await rm(directory, { recursive: true, force: true }); }
});

function secretFile(directory: string) { return join(directory, 'auth-secret'); }
