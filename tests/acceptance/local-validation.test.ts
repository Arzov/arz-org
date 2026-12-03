import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectionFor, createApp } from '../app-fixture.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';
import { GitHubError } from '../../packages/runner/src/github.ts';
import type { LocalValidationRevisionInput } from '../../packages/domain/src/local-validation.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Validation-Password-2026!';
const sha = 'a'.repeat(40);
describe('web local validation, published code and human-reported evidence', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  let organizationId: string;
  let task: { id: string; version: number; status: string };
  let connected: boolean;
  let capabilities: boolean;
  const access = vi.fn(async (_repository: string) => undefined);
  const branch = vi.fn(async (repository: string, name: string) => ({ repository, branch: name, commitSha: sha }));
  const headers = () => ({ origin, cookie, 'x-zorg-organization': organizationId });
  const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: object, extra?: Record<string, string>) => app.inject({ method, url: path, headers: { ...headers(), ...extra }, ...body ? { payload: body } : {} });
  const path = () => `/api/tasks/${task.id}/local-validation`;
  const revisionInput = (): LocalValidationRevisionInput => ({ requestId: randomUUID(), repository: 'Aurora/stl-app', branch: 'feat/local-pilot', instructions: 'Run the tests, then inspect the screen on your local device.' });
  const publish = (input = revisionInput()) => call('POST', `${path()}/revisions`, input);
  const reportInput = () => ({ requestId: randomUUID(), outcome: 'passed', feedback: 'The expected screen works on my computer.', environment: 'macOS; manual local validation; synthetic evidence' });
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'aur-local-validation-'));
    connected = true;
    capabilities = true;
    access.mockReset().mockResolvedValue(undefined);
    branch.mockReset().mockImplementation(async (repository, name) => ({ repository, branch: name, commitSha: sha }));
    app = await createApp({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-local-validation-auth-secret-only', bootstrapEmail: 'owner@example.com', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS,
      // Production constructs repository services even before GitHub login; capability presence is not authentication.
      connections: (() => ({ github: { status: async () => ({ connected }) }, repositories: capabilities ? { repositories: vi.fn(), repository: vi.fn(), validationAccess: access, validationBranch: branch, validationIdentity: async () => 0, assertValidationIdentity: async () => undefined } : { repositories: vi.fn(), repository: vi.fn() } })) as never,
    });
    const login = async (secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'owner@example.com', password: secret } })).cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
    cookie = await login((await readFile(join(directory, 'initial'), 'utf8')).trim());
    await app.inject({ method: 'POST', url: '/api/account/password', headers: { origin, cookie }, payload: { currentPassword: (await readFile(join(directory, 'initial'), 'utf8')).trim(), newPassword: password } });
    cookie = await login(password);
    organizationId = (await app.inject({ url: '/api/session', headers: { cookie } })).json().user.organization.id;
    task = (await call('POST', '/api/tasks', { title: 'Validate locally', projectKey: 'STL', repositories: ['Aurora/stl-app'] })).json().task;
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('pins the published branch, retains history and records feedback without changing the task lifecycle', async () => {
    expect((await call('GET', path())).json()).toEqual({ revisions: [], truncated: false, restricted: false });
    const response = await publish();
    expect(response.statusCode).toBe(201);
    const first = response.json().revision;
    expect(first).toMatchObject({ taskId: task.id, repository: 'Aurora/stl-app', branch: 'feat/local-pilot', commitSha: sha, reports: [] });
    expect(branch).toHaveBeenCalledWith('Aurora/stl-app', 'feat/local-pilot');
    branch.mockResolvedValue({ repository: 'Aurora/stl-app', branch: 'feat/local-pilot', commitSha: 'b'.repeat(40) });
    const second = (await publish()).json().revision;
    expect(second.id).not.toBe(first.id);
    expect(second.commitSha).toBe('b'.repeat(40));
    const result = await call('POST', `${path()}/revisions/${first.id}/reports`, reportInput());
    expect(result.statusCode).toBe(201);
    expect(result.json().report).toMatchObject({ revisionId: first.id, outcome: 'passed', environment: expect.stringContaining('macOS') });
    const history = (await call('GET', path())).json();
    expect(history.revisions).toHaveLength(2);
    expect(history.revisions.find((entry: { id: string }) => entry.id === first.id)).toMatchObject({ commitSha: sha, reports: [{ outcome: 'passed' }] });
    expect(history.revisions.find((entry: { id: string }) => entry.id === second.id).reports).toEqual([]);
    const taskDetails = (await call('GET', `/api/tasks/${task.id}`)).json();
    expect(taskDetails.task).toMatchObject({ version: 1, status: 'backlog', resolution: null });
    const testing = (await call('GET', path())).json();
    expect(testing.revisions[0]).toMatchObject({ id: second.id, commitSha: 'b'.repeat(40) });
    expect(testing.revisions.find((revision: { id: string }) => revision.id === first.id).reports[0]).toMatchObject({ outcome: 'passed', revisionId: first.id });
    expect(testing.lastResult).toMatchObject({ outcome: 'passed', commitSha: sha, authorName: 'Administrator', createdAt: expect.any(String) });
    expect((await call('GET', `/api/tasks/${task.id}/events`)).json().events).toHaveLength(1);
  });

  it('replays identical request IDs but rejects conflicting retries, including after the branch advances', async () => {
    const input = revisionInput();
    const revision = (await publish(input)).json().revision;
    branch.mockResolvedValue({ repository: input.repository, branch: input.branch, commitSha: 'b'.repeat(40) });
    expect((await publish(input)).json().revision.id).toBe(revision.id);
    expect((await publish({ ...input, instructions: 'Different instructions' })).statusCode).toBe(409);
    const report = reportInput();
    const first = (await call('POST', `${path()}/revisions/${revision.id}/reports`, report)).json().report;
    expect((await call('POST', `${path()}/revisions/${revision.id}/reports`, report)).json().report.id).toBe(first.id);
    expect((await call('POST', `${path()}/revisions/${revision.id}/reports`, { ...report, outcome: 'blocked' })).statusCode).toBe(409);
    expect((await call('GET', path())).json().revisions).toHaveLength(1);
    expect((await call('GET', path())).json().revisions[0].reports).toHaveLength(1);
  });

  it('rejects unregistered or unattached repositories, forged SHAs and malformed inputs before provider lookup', async () => {
    for (const extra of [{ repository: 'Other/private' }, { repository: 'Aurora/stl-api' }, { commitSha: 'b'.repeat(40) }, { createdBy: 'forged' }, { branch: '../main' }, { branch: 'bad\nbranch' }, { instructions: ' ' }, { requestId: 'not-uuid' }]) {
      expect((await publish({ ...revisionInput(), ...extra })).statusCode).toBe(400);
    }
    expect(branch).not.toHaveBeenCalled();
    expect(access).not.toHaveBeenCalled();
  });

  it('reports disconnected, denied, missing-branch and unavailable providers instead of recording an unverified revision', async () => {
    connected = false;
    expect((await publish()).json()).toMatchObject({ reason: 'github_disconnected' });
    expect((await call('GET', path())).statusCode).toBe(503);
    connected = true;
    branch.mockRejectedValueOnce(new GitHubError(404, 'Branch unavailable'));
    expect((await publish()).json()).toMatchObject({ reason: 'branch_unavailable' });
    access.mockRejectedValueOnce(new GitHubError(403, 'Repository denied'));
    expect((await publish()).json()).toMatchObject({ reason: 'repository_denied' });
    access.mockRejectedValueOnce(new GitHubError(503, 'Provider unavailable'));
    expect((await publish()).json()).toMatchObject({ reason: 'github_unavailable' });
    expect((await call('GET', path())).json().revisions).toEqual([]);
  });

  it('hides stored private metadata after viewer permission loss and prevents reporting against it', async () => {
    const revision = (await publish()).json().revision;
    access.mockRejectedValue(new GitHubError(403, 'Repository denied'));
    const response = await call('GET', path());
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ revisions: [], restricted: true });
    expect(response.json()).toMatchObject({ resultHistoryIncomplete: true });
    expect(response.json()).not.toHaveProperty('lastResult');
    expect(response.body).not.toContain(sha);
    expect(response.body).not.toContain('feat/local-pilot');
    expect((await call('POST', `${path()}/revisions/${revision.id}/reports`, reportInput())).statusCode).toBe(403);
  });

  it('rejects cross-task and cross-organization substitutions without reading the provider', async () => {
    const revision = (await publish()).json().revision;
    const otherTask = (await call('POST', '/api/tasks', { title: 'Other task', projectKey: 'STL' })).json().task;
    access.mockClear(); branch.mockClear();
    expect((await call('POST', `/api/tasks/${otherTask.id}/local-validation/revisions/${revision.id}/reports`, reportInput())).statusCode).toBe(404);
    const store = await openPersistence(await connectionFor(join(directory, 'app.db')));
    const owner = (await store.findUser('owner@example.com'))!;
    const otherOrg = await store.organizations.create({ key: 'OTH', name: 'Other', createdBy: owner.id }, new Date(), { remember: false });
    expect((await call('GET', path(), undefined, { 'x-zorg-organization': otherOrg.id })).statusCode).toBe(404);
    expect(access).not.toHaveBeenCalled();
  });

  it('blocks archived writes, preserves readable history, validates report input and enforces same-origin/authentication', async () => {
    const revision = (await publish()).json().revision;
    for (const extra of [{ outcome: 'automatic_pass' }, { feedback: ' ' }, { environment: '' }, { requestId: 'bad' }, { createdBy: 'forged' }]) {
      expect((await call('POST', `${path()}/revisions/${revision.id}/reports`, { ...reportInput(), ...extra })).statusCode).toBe(400);
    }
    await call('POST', `/api/tasks/${task.id}/archive`, { version: 1 });
    expect((await publish()).statusCode).toBe(409);
    expect((await call('POST', `${path()}/revisions/${revision.id}/reports`, reportInput())).statusCode).toBe(409);
    expect((await call('GET', path())).json().revisions).toHaveLength(1);
    expect((await app.inject({ url: path() })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: `${path()}/revisions`, headers: { cookie, origin: 'https://wrong.example' }, payload: revisionInput() })).statusCode).toBe(403);
  });

  it('rechecks archive eligibility after the remote branch lookup completes', async () => {
    branch.mockImplementationOnce(async (repository, name) => {
      await call('POST', `/api/tasks/${task.id}/archive`, { version: 1 });
      return { repository, branch: name, commitSha: sha };
    });
    expect((await publish()).statusCode).toBe(409);
    expect((await call('GET', path())).json().revisions).toEqual([]);
  });

  it('bounds history and reports explicitly, keeps task state independent and cascades only on explicit task deletion', async () => {
    let latest: { id: string } | undefined;
    for (let index = 0; index < 21; index++) {
      const response = await publish({ ...revisionInput(), instructions: `Manual instructions ${index}` });
      expect(response.statusCode).toBe(201);
      latest = response.json().revision;
    }
    for (let index = 0; index < 21; index++) expect((await call('POST', `${path()}/revisions/${latest!.id}/reports`, { ...reportInput(), outcome: index % 2 ? 'blocked' : 'changes_requested', feedback: `Manual observation ${index}` })).statusCode).toBe(201);
    const history = (await call('GET', path())).json();
    expect(history.truncated).toBe(true);
    expect(history.revisions).toHaveLength(20);
    expect(history.revisions[0]).toMatchObject({ id: latest!.id, reportsTruncated: true });
    expect(history.revisions[0].reports).toHaveLength(20);
    expect(history.revisions[0].reports[0].feedback).toBe('Manual observation 20');
    expect((await call('GET', `/api/tasks/${task.id}`)).json().task).toMatchObject({ status: 'backlog', version: 1 });
    expect((await call('DELETE', `/api/tasks/${task.id}`, { confirmation: 'delete' })).statusCode).toBe(200);
    expect((await call('GET', path())).statusCode).toBe(404);
  });

  it('refuses inconsistent branch resolutions and sanitizes unexpected provider failures when reading history', async () => {
    branch.mockResolvedValueOnce({ repository: 'Aurora/stl-app', branch: 'a-different-branch', commitSha: sha });
    expect((await publish()).statusCode).toBe(503);
    branch.mockResolvedValueOnce({ repository: 'Aurora/stl-app', branch: 'feat/local-pilot', commitSha: 'not-a-sha' });
    expect((await publish()).statusCode).toBe(503);
    expect((await call('GET', path())).json().revisions).toEqual([]);
    expect((await publish()).statusCode).toBe(201);
    access.mockRejectedValueOnce(new Error('synthetic-private-provider-error-must-not-be-exposed'));
    const failed = await call('GET', path());
    expect(failed.statusCode).toBe(503);
    expect(failed.json()).toMatchObject({ reason: 'github_unavailable' });
    expect(failed.body).not.toContain('synthetic-private-provider-error');
    access.mockRejectedValueOnce(new GitHubError(503, 'Private provider details'));
    const unavailable = await call('GET', path());
    expect(unavailable.statusCode).toBe(503);
    expect(unavailable.body).not.toContain('Private provider details');
  });

  it('does not treat an older repository service as a usable validation provider', async () => {
    capabilities = false;
    const response = await call('GET', path());
    expect(response.statusCode).toBe(503);
    expect((await publish()).statusCode).toBe(503);
    expect(branch).not.toHaveBeenCalled();
    expect(access).not.toHaveBeenCalled();
  });
});
