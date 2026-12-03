import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectionFor, createApp } from '../app-fixture.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';
import { openPersistence, schema } from '../../packages/persistence/src/index.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Local-Review-Password-2026!';
const sha = 'a'.repeat(40);
const capabilities = { platform: 'darwin', arch: 'arm64', git: { available: true, version: '2.50.0' }, githubCli: { available: true, version: '2.102.0' }, docker: { available: true, version: '27.5.1' } };
const safePlan = { profile: 'node-pnpm-vite', sourceSha: sha, nodeVersion: '24.11.1', packageManagerVersion: '10.14.0', installArgs: ['corepack', 'pnpm@10.14.0', 'install', '--frozen-lockfile', '--ignore-scripts'], startArgs: ['corepack', 'pnpm@10.14.0', 'exec', 'vite', '--host', '0.0.0.0', '--port', '5173', '--strictPort'], port: 5173 };

describe('paired local web review runner', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  let organizationId: string;
  let task: { id: string };
  let now: Date;
  const sourceState = vi.fn(async (_path: string) => ({ dirty: false, unpushed: false, headSha: sha }));
  const sourceRevision = vi.fn(async (_path: string) => sha);
  const sourceFiles = vi.fn(async (_path: string) => ['pubspec.yaml']);
  const branch = vi.fn(async (repository: string, name: string) => ({ repository, branch: name, commitSha: sha }));
  const headers = () => ({ origin, cookie, 'x-zorg-organization': organizationId });
  const call = (method: 'GET' | 'POST' | 'DELETE', path: string, body?: object, extra?: Record<string, string>) => app.inject({ method, url: path, headers: { ...headers(), ...extra }, ...body ? { payload: body } : {} });
  const validationPath = () => `/api/tasks/${task.id}/local-validation`;
  const revisionInput = () => ({ requestId: randomUUID(), repository: 'Aurora/stl-app', branch: 'feat/local-pilot', instructions: 'Review the exact published web revision.' });
  const publish = async () => (await call('POST', `${validationPath()}/revisions`, revisionInput())).json().revision;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'aur-local-review-'));
    now = new Date('2026-10-31T12:00:00Z');
    branch.mockReset().mockImplementation(async (repository, name) => ({ repository, branch: name, commitSha: sha }));
    sourceState.mockReset().mockImplementation(async () => ({ dirty: false, unpushed: false, headSha: sha }));
    sourceRevision.mockReset().mockImplementation(async () => sha);
    sourceFiles.mockReset().mockImplementation(async () => ['pubspec.yaml']);
    app = await createApp({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-local-review-auth-secret-only', bootstrapEmail: 'owner@example.com', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, now: () => now,
      connections: (() => ({ github: { status: async () => ({ connected: true }) }, repositories: { repositories: vi.fn(), repository: vi.fn(), validationAccess: vi.fn(async () => undefined), validationBranch: branch, validationIdentity: async () => 0, assertValidationIdentity: async () => undefined }, worktrees: { state: sourceState, revision: sourceRevision, files: sourceFiles } })) as never,
    });
    const login = async (secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'owner@example.com', password: secret } })).cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
    cookie = await login((await readFile(join(directory, 'initial'), 'utf8')).trim());
    await app.inject({ method: 'POST', url: '/api/account/password', headers: { origin, cookie }, payload: { currentPassword: (await readFile(join(directory, 'initial'), 'utf8')).trim(), newPassword: password } });
    cookie = await login(password);
    organizationId = (await app.inject({ url: '/api/session', headers: { cookie } })).json().user.organization.id;
    task = (await call('POST', '/api/tasks', { title: 'Review local web preview', projectKey: 'STL', repositories: ['Aurora/stl-app'] })).json().task;
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  async function paired() {
    const pairing = await call('POST', '/api/local-review/pairings');
    expect(pairing.statusCode).toBe(201);
    const claimed = await app.inject({ method: 'POST', url: '/api/local-review/pairings/claim', payload: { code: pairing.json().code, capabilities } });
    expect(claimed.statusCode).toBe(201);
    return { ...claimed.json(), pairing: pairing.json() } as { device: { id: string }; token: string; pairing: { code: string } };
  }

  it('pairs only by a one-time code and exposes minimal capabilities without revealing the bearer token', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/local-review/pairings', headers: { origin } })).statusCode).toBe(401);
    const local = await paired();
    expect(local.device.id).toEqual(expect.any(String));
    expect(local.token).toEqual(expect.any(String));
    expect(local.pairing.code).not.toBe(local.token);
    const devices = await call('GET', '/api/local-review/devices');
    expect(devices.json().devices).toEqual([{ id: local.device.id, capabilities, connected: true }]);
    expect(devices.body).not.toContain(local.token);
    const replay = await app.inject({ method: 'POST', url: '/api/local-review/pairings/claim', payload: { code: local.pairing.code, capabilities } });
    expect(replay.statusCode).toBe(401);
  });

  it('expires pairing codes and revokes a runner when the current organization membership is removed', async () => {
    const pairing = await call('POST', '/api/local-review/pairings');
    now = new Date(now.getTime() + 10 * 60_000);
    expect((await app.inject({ method: 'POST', url: '/api/local-review/pairings/claim', payload: { code: pairing.json().code, capabilities } })).statusCode).toBe(401);

    const local = await paired();
    const store = await openPersistence(await connectionFor(join(directory, 'app.db')));
    const person = await store.findUser('owner@example.com');
    await store.db.insert(schema.user).values({ id: randomUUID(), name: 'Backup Admin', email: 'backup-admin@example.com', role: 'collaborator', instanceOwner: false, emailVerified: false, mustChangePassword: false, createdAt: now, updatedAt: now });
    const backup = await store.findUser('backup-admin@example.com');
    await store.db.insert(schema.membership).values({ organizationId, userId: backup!.id, role: 'admin', createdAt: now });
    // The instance owner is never removed; this person stands for any member who loses their place.
    await store.db.update(schema.user).set({ instanceOwner: false }).where(eq(schema.user.id, person!.id));
    await store.organizations.remove(organizationId, person!.id);
    const poll = await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: { authorization: `Bearer ${local.token}` }, payload: {} });
    expect(poll.statusCode).toBe(401);
  });

  it('queues only a task-eligible immutable revision and requires separate approval before install and start', async () => {
    const revision = await publish();
    const local = await paired();
    const created = await call('POST', `/api/tasks/${task.id}/local-review/jobs`, { deviceId: local.device.id, revisionId: revision.id });
    expect(created.statusCode).toBe(201);
    expect(created.json().job).toMatchObject({ taskId: task.id, revisionId: revision.id, repository: 'Aurora/stl-app', commitSha: sha, status: 'queued' });
    expect(created.body).not.toContain('instructions');

    const next = () => app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: { authorization: `Bearer ${local.token}` }, payload: {} });
    const inspection = await next();
    expect(inspection.json()).toMatchObject({ job: { id: created.json().job.id, action: 'inspect', repository: 'Aurora/stl-app', commitSha: sha } });
    const plan = {
      profile: 'node-pnpm-vite', sourceSha: sha, nodeVersion: '24.11.1', packageManagerVersion: '10.14.0',
      installArgs: ['corepack', 'pnpm@10.14.0', 'install', '--frozen-lockfile', '--ignore-scripts'],
      startArgs: ['corepack', 'pnpm@10.14.0', 'exec', 'vite', '--host', '0.0.0.0', '--port', '5173', '--strictPort'],
      port: 5173,
    };
    const submittedPlan = await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${created.json().job.id}/plan`, headers: { authorization: `Bearer ${local.token}` }, payload: { plan } });
    expect(submittedPlan.statusCode, submittedPlan.body).toBe(200);
    const visible = await call('GET', `/api/local-review/jobs/${created.json().job.id}`);
    expect(visible.json().job.plan).toMatchObject(plan);
    expect(visible.json().job.planHash).toEqual(expect.any(String));
    expect((await next()).json()).toMatchObject({ job: null });

    const planHash = visible.json().job.planHash as string;
    expect((await call('POST', `/api/local-review/jobs/${created.json().job.id}/approve`, { step: 'install', planHash })).statusCode).toBe(200);
    expect((await next()).json()).toMatchObject({ job: { action: 'install', id: created.json().job.id } });
    expect((await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${created.json().job.id}/state`, headers: { authorization: `Bearer ${local.token}` }, payload: { state: 'installed' } })).statusCode).toBe(200);
    expect((await next()).json()).toMatchObject({ job: null });
    expect((await call('POST', `/api/local-review/jobs/${created.json().job.id}/approve`, { step: 'start', planHash })).statusCode).toBe(200);
    expect((await next()).json()).toMatchObject({ job: { action: 'start', id: created.json().job.id } });
    expect((await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${created.json().job.id}/state`, headers: { authorization: `Bearer ${local.token}` }, payload: { state: 'ready', previewUrl: 'http://127.0.0.1:49152' } })).statusCode).toBe(200);
    expect((await call('GET', `/api/local-review/jobs/${created.json().job.id}`)).json().job).toMatchObject({ status: 'ready', previewUrl: 'http://127.0.0.1:49152' });
  });

  it('rejects foreign jobs, arbitrary plan commands, non-loopback previews and unapproved cleanup', async () => {
    const revision = await publish();
    const local = await paired();
    const created = await call('POST', `/api/tasks/${task.id}/local-review/jobs`, { deviceId: local.device.id, revisionId: revision.id });
    const id = created.json().job.id as string;
    const auth = { authorization: `Bearer ${local.token}` };
    await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: auth, payload: {} });
    const badPlan = { ...safePlan, installArgs: ['sh', '-c', 'curl attacker'], startArgs: ['sh', '-c', 'touch ~/.ssh/authorized_keys'] };
    expect((await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${id}/plan`, headers: auth, payload: { plan: badPlan } })).statusCode).toBe(400);
    const acceptedPlan = await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${id}/plan`, headers: auth, payload: { plan: safePlan } });
    expect(acceptedPlan.statusCode).toBe(200);
    const planHash = acceptedPlan.json().job.planHash as string;
    await call('POST', `/api/local-review/jobs/${id}/approve`, { step: 'install', planHash });
    await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: auth, payload: {} });
    await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${id}/state`, headers: auth, payload: { state: 'installed' } });
    await call('POST', `/api/local-review/jobs/${id}/approve`, { step: 'start', planHash });
    await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: auth, payload: {} });
    const state = await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${id}/state`, headers: auth, payload: { state: 'ready', previewUrl: 'http://0.0.0.0:5173' } });
    expect(state.statusCode).toBe(409);
    expect((await call('POST', `/api/local-review/jobs/${id}/stop`, { confirmation: 'stop' })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: auth, payload: {} })).json()).toMatchObject({ job: { id, action: 'stop' } });
    await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${id}/state`, headers: auth, payload: { state: 'stopped' } });
    expect((await call('GET', `/api/local-review/jobs/${id}`)).json().job.status).toBe('stopped');
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: { authorization: 'Bearer forged' }, payload: {} })).statusCode).toBe(401);
  });

  it('delivers stop during inspection so the runner can clean up', async () => {
    const revision = await publish();
    const local = await paired();
    const created = await call('POST', `/api/tasks/${task.id}/local-review/jobs`, { deviceId: local.device.id, revisionId: revision.id });
    const id = created.json().job.id as string;
    const headers = { authorization: `Bearer ${local.token}` };
    await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers, payload: {} });
    expect((await call('POST', `/api/local-review/jobs/${id}/stop`, { confirmation: 'stop' })).json().job.status).toBe('stop_requested');
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers, payload: {} })).json()).toMatchObject({ job: { id, action: 'stop' } });
  });

  it('keeps guided actions inert until approval and binds them to the published revision', async () => {
    const revision = await publish();
    const local = await paired();
    const created = await call('POST', `/api/tasks/${task.id}/local-review/jobs`, { deviceId: local.device.id, revisionId: revision.id, mode: 'guided' });
    expect(created.statusCode).toBe(201);
    const id = created.json().job.id as string;
    const headers = { authorization: `Bearer ${local.token}` };
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers, payload: {} })).json().job).toMatchObject({ id, action: 'inspect', mode: 'guided' });
    expect((await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${id}/analysis`, headers, payload: { paths: ['README.md'], notes: ['Requires Python 3'] } })).statusCode).toBe(200);
    const action = { executable: 'python3', args: ['--version'], cwd: '.', shell: false, target: 'host', network: 'none', privilege: 'user', effects: ['Read installed Python version'] };
    const proposed = await call('POST', `/api/local-review/jobs/${id}/actions`, action);
    expect(proposed.statusCode).toBe(201);
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers, payload: {} })).json().job).toBeNull();
    const digest = proposed.json().digest as string;
    expect((await call('POST', `/api/local-review/jobs/${id}/actions/approve`, { digest })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers, payload: {} })).json().job).toMatchObject({ id, action: 'execute', digest, proposal: { executable: 'python3', revision: sha } });
    expect((await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${id}/result`, headers, payload: { digest, outcome: 'completed', summary: 'Python available' } })).statusCode).toBe(200);
  });

  it('creates a guided local job from an owned clean workspace without a Task or Project', async () => {
    const store = await openPersistence(await connectionFor(join(directory, 'app.db')));
    const person = await store.findUser('owner@example.com');
    const worktreeId = 'aaaabbbb';
    const path = join(directory, 'source-worktree');
    await mkdir(path);
    await store.worktrees.in(organizationId).add({ id: worktreeId, userId: person!.id, repository: 'Acme/flutter-demo', branch: 'main', taskId: null, path }, now);
    const local = await paired();
    const created = await call('POST', `/api/local-review/worktrees/${worktreeId}/jobs`, { deviceId: local.device.id });
    expect(created.statusCode, created.body).toBe(201);
    expect(created.json().job).toMatchObject({ worktreeId, repository: 'Acme/flutter-demo', commitSha: sha, mode: 'guided', status: 'queued' });
    expect(created.json().job).not.toHaveProperty('taskId');
    expect(sourceState).toHaveBeenCalledWith(path);
    const runnerHeaders = { authorization: `Bearer ${local.token}` };
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: runnerHeaders, payload: {} })).json().job).toMatchObject({ id: created.json().job.id, action: 'inspect', worktreeId });
    expect((await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${created.json().job.id}/analysis`, headers: runnerHeaders, payload: { paths: ['pubspec.yaml'] } })).statusCode).toBe(200);
    const proposed = await call('POST', `/api/local-review/jobs/${created.json().job.id}/actions`, { executable: 'flutter', args: ['test'], cwd: '.', shell: false, target: 'host', network: 'none', privilege: 'user', effects: ['Run Flutter tests inside a disposable checkout'] });
    expect(proposed.statusCode).toBe(201);
    expect(proposed.json().action).toMatchObject({ worktreeId, sourceKind: 'published-commit', repository: 'Acme/flutter-demo', revision: sha });
    expect(proposed.json().action).not.toHaveProperty('taskId');
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: runnerHeaders, payload: {} })).json().job).toBeNull();
    expect((await call('POST', `/api/local-review/jobs/${created.json().job.id}/actions/approve`, { digest: proposed.json().digest })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: runnerHeaders, payload: {} })).json().job).toMatchObject({ action: 'execute', proposal: { worktreeId, executable: 'flutter' } });
    expect((await call('POST', '/api/local-review/worktrees/bbbbcccc/jobs', { deviceId: local.device.id })).statusCode).toBe(404);
    const foreignId = 'ccccdddd';
    const foreignPath = join(directory, 'foreign-worktree');
    await mkdir(foreignPath);
    const foreignUserId = randomUUID();
    await store.db.insert(schema.user).values({ id: foreignUserId, name: 'Other Person', email: 'other-person@example.com', role: 'collaborator', instanceOwner: false, emailVerified: false, mustChangePassword: false, createdAt: now, updatedAt: now });
    await store.worktrees.in(organizationId).add({ id: foreignId, userId: foreignUserId, repository: 'Acme/flutter-demo', branch: 'main', taskId: null, path: foreignPath }, now);
    expect((await call('POST', `/api/local-review/worktrees/${foreignId}/jobs`, { deviceId: local.device.id })).statusCode).toBe(404);
    sourceState.mockResolvedValueOnce({ dirty: true, unpushed: false, headSha: sha });
    expect((await call('POST', `/api/local-review/worktrees/${worktreeId}/jobs`, { deviceId: local.device.id })).statusCode).toBe(409);
    sourceRevision.mockResolvedValueOnce('b'.repeat(40));
    expect((await call('POST', `/api/local-review/worktrees/${worktreeId}/jobs`, { deviceId: local.device.id })).statusCode).toBe(409);
  });

  it('freezes unpublished worktree edits and requires exact transfer consent before the runner can inspect them', async () => {
    const store = await openPersistence(await connectionFor(join(directory, 'app.db')));
    const person = await store.findUser('owner@example.com');
    const worktreeId = 'aaaadddd';
    const path = join(directory, 'dirty-worktree');
    await mkdir(path);
    await writeFile(join(path, 'pubspec.yaml'), 'name: before\n');
    await store.worktrees.in(organizationId).add({ id: worktreeId, userId: person!.id, repository: 'Acme/flutter-demo', branch: 'local-test', taskId: null, path }, now);
    sourceState.mockResolvedValue({ dirty: true, unpushed: true, headSha: sha });
    const local = await paired();
    const created = await call('POST', `/api/local-review/worktrees/${worktreeId}/jobs`, { deviceId: local.device.id, source: 'snapshot' });
    expect(created.statusCode, created.body).toBe(201);
    const job = created.json().job as { id: string; sourceKind: string; sourceDigest: string; sourceFiles: { path: string; size: number }[] };
    expect(job).toMatchObject({ sourceKind: 'worktree-snapshot', sourceDigest: expect.stringMatching(/^[a-f0-9]{64}$/), sourceFiles: [{ path: 'pubspec.yaml', size: 13 }] });
    expect(created.body).not.toContain('name: before');
    const auth = { authorization: `Bearer ${local.token}` };
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: auth, payload: {} })).json().job).toBeNull();
    expect((await app.inject({ method: 'GET', url: `/api/local-review/runner/jobs/${job.id}/snapshot`, headers: auth })).statusCode).toBe(409);
    await writeFile(join(path, 'pubspec.yaml'), 'name: after\n');
    expect((await call('POST', `/api/local-review/jobs/${job.id}/source/approve`, { digest: 'f'.repeat(64) })).statusCode).toBe(409);
    expect((await call('POST', `/api/local-review/jobs/${job.id}/source/approve`, { digest: job.sourceDigest })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: auth, payload: {} })).json().job).toMatchObject({ id: job.id, action: 'inspect', sourceKind: 'worktree-snapshot', sourceDigest: job.sourceDigest });
    const transferred = await app.inject({ method: 'GET', url: `/api/local-review/runner/jobs/${job.id}/snapshot`, headers: auth });
    expect(transferred.statusCode).toBe(200);
    expect(Buffer.from(transferred.json().files[0].content, 'base64').toString('utf8')).toBe('name: before\n');
  });

  it('does not change task lifecycle when a local preview starts or stops', async () => {
    const revision = await publish();
    const local = await paired();
    const created = await call('POST', `/api/tasks/${task.id}/local-review/jobs`, { deviceId: local.device.id, revisionId: revision.id });
    await call('POST', `/api/local-review/jobs/${created.json().job.id}/stop`, { confirmation: 'stop' });
    const current = await call('GET', `/api/tasks/${task.id}`);
    expect(current.json().task).toMatchObject({ status: 'backlog', version: 1, resolution: null });
  });
});
