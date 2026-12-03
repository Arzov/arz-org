import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectionFor, createApp } from '../app-fixture.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';
import { openPersistence, schema } from '../../packages/persistence/src/index.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Local-Review-Password-2026!';
const sha = 'b'.repeat(40);
const capabilities = { platform: 'linux', arch: 'x64', git: { available: true, version: null }, githubCli: { available: false, version: null }, docker: { available: true, version: '27.5.1' } };
const safePlan = { profile: 'node-pnpm-vite', sourceSha: sha, nodeVersion: '24.11.1', packageManagerVersion: '10.14.0', installArgs: ['corepack', 'pnpm@10.14.0', 'install', '--frozen-lockfile', '--ignore-scripts'], startArgs: ['corepack', 'pnpm@10.14.0', 'exec', 'vite', '--host', '0.0.0.0', '--port', '5173', '--strictPort'], port: 5173 };

describe('local review protocol refusals', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  let organizationId: string;
  let task: { id: string; version: number };
  let now: Date;
  let githubConnected: boolean;
  const branch = vi.fn(async (repository: string, name: string) => ({ repository, branch: name, commitSha: sha }));
  const headers = () => ({ origin, cookie, 'x-zorg-organization': organizationId });
  const call = (method: 'GET' | 'POST' | 'DELETE', path: string, body?: object) => app.inject({ method, url: path, headers: headers(), ...body ? { payload: body } : {} });
  const publish = async () => (await call('POST', `/api/tasks/${task.id}/local-validation/revisions`, { requestId: randomUUID(), repository: 'Aurora/stl-app', branch: 'feat/local-pilot', instructions: 'Review the exact published web revision.' })).json().revision;
  const pairedToken = async () => {
    const pairing = (await call('POST', '/api/local-review/pairings')).json();
    return (await app.inject({ method: 'POST', url: '/api/local-review/pairings/claim', payload: { code: pairing.code, capabilities } })).json() as { device: { id: string }; token: string };
  };
  const runner = (token: string, path: string, body: object = {}) => app.inject({ method: 'POST', url: path, headers: { authorization: `Bearer ${token}` }, payload: body });

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'aur-local-review-protocol-'));
    now = new Date('2026-10-31T12:00:00Z');
    githubConnected = true;
    branch.mockReset().mockImplementation(async (repository, name) => ({ repository, branch: name, commitSha: sha }));
    app = await createApp({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-local-review-auth-secret-only', bootstrapEmail: 'owner@example.com', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, now: () => now,
      connections: (() => ({ github: { status: async () => ({ connected: githubConnected }) }, repositories: { repositories: vi.fn(), repository: vi.fn(), validationAccess: vi.fn(async () => undefined), validationBranch: branch, validationIdentity: async () => 0, assertValidationIdentity: async () => undefined } })) as never,
    });
    const login = async (secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'owner@example.com', password: secret } })).cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
    cookie = await login((await readFile(join(directory, 'initial'), 'utf8')).trim());
    await app.inject({ method: 'POST', url: '/api/account/password', headers: { origin, cookie }, payload: { currentPassword: (await readFile(join(directory, 'initial'), 'utf8')).trim(), newPassword: password } });
    cookie = await login(password);
    organizationId = (await app.inject({ url: '/api/session', headers: { cookie } })).json().user.organization.id;
    task = (await call('POST', '/api/tasks', { title: 'Review local web preview', projectKey: 'STL', repositories: ['Aurora/stl-app'] })).json().task;
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('rejects bearer-less, forged and malformed runner traffic before it can touch a job', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', payload: {} })).statusCode).toBe(403);
    expect((await runner('forged', '/api/local-review/runner/next')).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: { authorization: `Bearer ${'z'.repeat(43)}` } })).statusCode).toBe(401);
    expect((await runner('forged', `/api/local-review/runner/jobs/${randomUUID()}/plan`, { plan: safePlan })).statusCode).toBe(401);
    expect((await runner('forged', `/api/local-review/runner/jobs/${randomUUID()}/state`, { state: 'stopped' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/local-review/pairings/claim', payload: { code: 'short' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/local-review/pairings/claim', payload: { code: 'x'.repeat(43), capabilities } })).statusCode).toBe(401);
    const pairing = (await call('POST', '/api/local-review/pairings')).json();
    expect((await app.inject({ method: 'POST', url: '/api/local-review/pairings/claim', payload: { code: pairing.code, capabilities: { platform: 'beos' } } })).statusCode).toBe(400);
    const local = await pairedToken();
    expect((await runner(local.token, '/api/local-review/runner/next', { unexpected: true })).statusCode).toBe(400);
    expect((await runner(local.token, '/api/local-review/runner/next')).json()).toEqual({ job: null });
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: { authorization: `Bearer ${local.token}` } })).json()).toEqual({ job: null });
  });

  it('disconnects computers, cancels only their own jobs and refuses ownership borrowed from another pairing', async () => {
    const revision = await publish();
    const first = await pairedToken();
    const second = await pairedToken();
    const created = await call('POST', `/api/tasks/${task.id}/local-review/jobs`, { deviceId: first.device.id, revisionId: revision.id });
    expect(created.statusCode).toBe(201);
    const id = created.json().job.id as string;
    expect((await runner(second.token, '/api/local-review/runner/next')).json()).toEqual({ job: null });
    expect((await runner(second.token, `/api/local-review/runner/jobs/${id}/state`, { state: 'stopped' })).statusCode).toBe(404);
    expect((await call('DELETE', `/api/local-review/devices/${first.device.id}`)).json()).toEqual({ revoked: true });
    expect((await call('GET', `/api/local-review/jobs/${id}`)).json().job.status).toBe('stopped');
    expect((await call('DELETE', `/api/local-review/devices/${first.device.id}`)).statusCode).toBe(404);
    expect((await call('DELETE', `/api/local-review/devices/${randomUUID()}`)).statusCode).toBe(404);
  });

  it('requires the plan to match the approval step and reports only terminal states it reached', async () => {
    const revision = await publish();
    const local = await pairedToken();
    const id = (await call('POST', `/api/tasks/${task.id}/local-review/jobs`, { deviceId: local.device.id, revisionId: revision.id })).json().job.id as string;
    expect((await call('POST', `/api/local-review/jobs/${id}/approve`, { step: 'install', planHash: 'f'.repeat(64) })).statusCode).toBe(409);
    expect((await runner(local.token, `/api/local-review/runner/next`)).json().job.action).toBe('inspect');
    expect((await runner(local.token, `/api/local-review/runner/jobs/${id}/plan`, { plan: { ...safePlan, nodeVersion: '20.0.0' } })).statusCode).toBe(400);
    expect((await runner(local.token, `/api/local-review/runner/jobs/${id}/state`, { state: 'ready' })).statusCode).toBe(409);
    expect((await runner(local.token, `/api/local-review/runner/jobs/${id}/plan`, { plan: safePlan })).statusCode).toBe(200);
    const planHash = (await call('GET', `/api/local-review/jobs/${id}`)).json().job.planHash as string;
    expect((await call('POST', `/api/local-review/jobs/${id}/approve`, { step: 'start', planHash })).statusCode).toBe(409);
    expect((await call('POST', `/api/local-review/jobs/${id}/approve`, { step: 'install', planHash: 'f'.repeat(64) })).statusCode).toBe(409);
    expect((await call('POST', `/api/local-review/jobs/${id}/approve`, { step: 'install', planHash })).statusCode).toBe(200);
    expect((await call('POST', `/api/local-review/jobs/${id}/approve`, { step: 'install', planHash })).statusCode).toBe(409);
    expect((await runner(local.token, `/api/local-review/runner/jobs/${id}/state`, { state: 'ready', previewUrl: 'http://127.0.0.1:49152' })).statusCode).toBe(409);
    expect((await runner(local.token, `/api/local-review/runner/next`)).json().job.action).toBe('install');
    expect((await runner(local.token, `/api/local-review/runner/jobs/${id}/state`, { state: 'installed' })).statusCode).toBe(200);
    expect((await runner(local.token, `/api/local-review/runner/jobs/${id}/state`, { state: 'failed' })).json().job).toMatchObject({ status: 'failed', failure: 'preview-failed' });
    expect((await runner(local.token, `/api/local-review/runner/jobs/${id}/state`, { state: 'failed' })).statusCode).toBe(409);
    expect((await call('POST', `/api/local-review/jobs/${id}/stop`, { confirmation: 'stop' })).json().job.status).toBe('failed');
    expect((await call('GET', `/api/local-review/jobs/${randomUUID()}`)).statusCode).toBe(404);
  });

  it('runs one inspected job through approval to a loopback preview and a confirmed stop', async () => {
    const revision = await publish();
    const local = await pairedToken();
    const id = (await call('POST', `/api/tasks/${task.id}/local-review/jobs`, { deviceId: local.device.id, revisionId: revision.id })).json().job.id as string;
    await runner(local.token, '/api/local-review/runner/next');
    await runner(local.token, `/api/local-review/runner/jobs/${id}/plan`, { plan: safePlan });
    const planHash = (await call('GET', `/api/local-review/jobs/${id}`)).json().job.planHash as string;
    await call('POST', `/api/local-review/jobs/${id}/approve`, { step: 'install', planHash });
    await runner(local.token, '/api/local-review/runner/next');
    await runner(local.token, `/api/local-review/runner/jobs/${id}/state`, { state: 'installed' });
    await call('POST', `/api/local-review/jobs/${id}/approve`, { step: 'start', planHash });
    expect((await runner(local.token, '/api/local-review/runner/next')).json().job.action).toBe('start');
    expect((await runner(local.token, `/api/local-review/runner/jobs/${id}/state`, { state: 'ready', previewUrl: 'http://127.0.0.1:49152/path?ignored=1' })).statusCode).toBe(409);
    await runner(local.token, `/api/local-review/runner/jobs/${id}/state`, { state: 'ready', previewUrl: 'http://127.0.0.1:49152' });
    expect((await call('GET', `/api/local-review/jobs/${id}`)).json().job).toMatchObject({ status: 'ready', previewUrl: 'http://127.0.0.1:49152' });
    expect((await runner(local.token, '/api/local-review/runner/next')).json()).toEqual({ job: null });
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: { authorization: `Bearer ${local.token}` } })).json()).toEqual({ job: null });
    expect((await call('POST', `/api/local-review/jobs/${id}/stop`, { confirmation: 'stop' })).json().job.status).toBe('stop_requested');
    expect((await runner(local.token, '/api/local-review/runner/next')).json().job.action).toBe('stop');
    expect((await runner(local.token, `/api/local-review/runner/jobs/${id}/state`, { state: 'stopped' })).json().job.status).toBe('stopped');
    expect((await call('POST', `/api/local-review/jobs/${id}/stop`, { confirmation: 'stop' })).json().job.status).toBe('stopped');
    expect((await runner(local.token, `/api/local-review/runner/jobs/${id}/plan`, { plan: safePlan })).statusCode).toBe(409);
  });

  it('refuses archived tasks, unknown revisions, unknown computers and a disconnected GitHub', async () => {
    const revision = await publish();
    const local = await pairedToken();
    expect((await call('POST', `/api/tasks/${randomUUID()}/local-review/jobs`, { deviceId: local.device.id, revisionId: revision.id })).statusCode).toBe(404);
    expect((await call('POST', `/api/tasks/${task.id}/archive`, { version: task.version })).statusCode).toBe(200);
    expect((await call('POST', `/api/tasks/${task.id}/local-review/jobs`, { deviceId: local.device.id, revisionId: revision.id })).statusCode).toBe(409);
    expect((await call('POST', `/api/tasks/${task.id}/restore`, { version: task.version + 1 })).statusCode).toBe(200);
    expect((await call('POST', `/api/tasks/${task.id}/local-review/jobs`, { deviceId: local.device.id, revisionId: randomUUID() })).statusCode).toBe(404);
    expect((await call('POST', `/api/tasks/${task.id}/local-review/jobs`, { deviceId: randomUUID(), revisionId: revision.id })).statusCode).toBe(404);
    githubConnected = false;
    expect((await call('POST', `/api/tasks/${task.id}/local-review/jobs`, { deviceId: local.device.id, revisionId: revision.id })).statusCode).toBe(503);
  });

  it('expires bearer tokens, rejects a body-less same-origin poll and cancels an in-flight job on disconnect', async () => {
    const revision = await publish();
    const local = await pairedToken();
    const id = (await call('POST', `/api/tasks/${task.id}/local-review/jobs`, { deviceId: local.device.id, revisionId: revision.id })).json().job.id as string;
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: { origin }, payload: {} })).statusCode).toBe(401);
    await runner(local.token, '/api/local-review/runner/next');
    await runner(local.token, `/api/local-review/runner/jobs/${id}/plan`, { plan: safePlan });
    const planHash = (await call('GET', `/api/local-review/jobs/${id}`)).json().job.planHash as string;
    expect((await call('POST', `/api/local-review/jobs/${id}/approve`, { step: 'install', planHash: 'short' })).statusCode).toBe(400);
    expect((await call('POST', `/api/local-review/jobs/${id}/approve`, { step: 'install', planHash })).statusCode).toBe(200);
    expect((await call('DELETE', `/api/local-review/devices/${local.device.id}`)).json()).toEqual({ revoked: true });
    expect((await call('GET', `/api/local-review/jobs/${id}`)).json().job.status).toBe('stop_requested');
    expect((await runner(local.token, '/api/local-review/runner/next')).statusCode).toBe(401);
    const fresh = await pairedToken();
    now = new Date(now.getTime() + 13 * 60 * 60_000);
    expect((await runner(fresh.token, '/api/local-review/runner/next')).statusCode).toBe(401);
  });

  it('cancels a pending pairing when the pairing user is no longer a member', async () => {
    const pairing = (await call('POST', '/api/local-review/pairings')).json();
    const store = await openPersistence(await connectionFor(join(directory, 'app.db')));
    const owner = await store.findUser('owner@example.com');
    await store.db.insert(schema.user).values({ id: randomUUID(), name: 'Backup Admin', email: 'backup-admin@example.com', role: 'collaborator', instanceOwner: false, emailVerified: false, mustChangePassword: false, createdAt: now, updatedAt: now });
    const backup = await store.findUser('backup-admin@example.com');
    await store.db.insert(schema.membership).values({ organizationId, userId: backup!.id, role: 'admin', createdAt: now });
    // The instance owner is never removed; this person stands for any member who loses their place.
    await store.db.update(schema.user).set({ instanceOwner: false }).where(eq(schema.user.id, owner!.id));
    await store.organizations.remove(organizationId, owner!.id);
    expect((await app.inject({ method: 'POST', url: '/api/local-review/pairings/claim', payload: { code: pairing.code, capabilities } })).statusCode).toBe(401);
  });
});
