import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectionFor, createApp } from '../app-fixture.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import type { RunInput } from '../../packages/runner/src/claude.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Local-Offer-Password-2026!';
const sha = 'b'.repeat(40);
const capabilities = { platform: 'darwin', arch: 'arm64', git: { available: true, version: '2.50.0' }, githubCli: { available: true, version: '2.102.0' }, docker: { available: true, version: '27.5.1' } };

describe('local review offered in the chat', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  let organizationId: string;
  let other: string;
  let worktreeId: string;
  let sessionId: string;
  const now = new Date('2026-11-01T12:00:00Z');
  const sourceState = vi.fn(async () => ({ dirty: false, unpushed: false, headSha: sha }));
  const sourceRevision = vi.fn(async () => sha);
  const sourceFiles = vi.fn(async () => ['pubspec.yaml']);
  const localEvents = vi.fn(async (_input: RunInput) => ({ exitCode: 0, failure: null }));
  const headers = () => ({ origin, cookie, host: 'localhost:3000', 'x-zorg-organization': organizationId });
  const call = (method: 'GET' | 'POST' | 'DELETE', path: string, body?: object, auth = true) =>
    app.inject({ method, url: path, headers: auth ? headers() : { origin }, ...body ? { payload: body } : {} });

  beforeEach(async () => {
    localEvents.mockClear();
    directory = await mkdtemp(join(tmpdir(), 'aur-local-offer-'));
    await writeFile(join(directory, 'runner.mjs'), '#!/usr/bin/env node\nconsole.log("runner fixture");\n');
    process.env.ZORG_RUNNER_BUNDLE = join(directory, 'runner.mjs');
    app = await createApp({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-local-offer-auth-secret-only', bootstrapEmail: 'owner@example.com', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, now: () => now,
      agentRunner: { run: localEvents },
      connections: (() => ({ github: { status: async () => ({ connected: true }) }, repositories: { repositories: vi.fn(), repository: vi.fn(), validationAccess: vi.fn(async () => undefined), validationBranch: async (repository: string, branch: string) => ({ repository, branch, commitSha: sha }), validationIdentity: async () => 0, assertValidationIdentity: async () => undefined }, worktrees: { state: sourceState, revision: sourceRevision, files: sourceFiles } })) as never,
    });
    const login = async (email: string, secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } })).cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login('owner@example.com', initial);
    await app.inject({ method: 'POST', url: '/api/account/password', headers: { origin, cookie }, payload: { currentPassword: initial, newPassword: password } });
    cookie = await login('owner@example.com', password);
    organizationId = (await app.inject({ url: '/api/session', headers: { cookie } })).json().user.organization.id;
    const invitation = (await call('POST', '/api/invitations', { email: 'other@example.com', name: 'Other Person' })).json().invitationToken;
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation, password } });
    other = await login('other@example.com', password);
    const store = await openPersistence(await connectionFor(join(directory, 'app.db')));
    const person = await store.findUser('owner@example.com');
    worktreeId = 'aaaabbbb';
    const path = join(directory, 'source-worktree');
    await mkdir(path);
    await store.worktrees.in(organizationId).add({ id: worktreeId, userId: person!.id, repository: 'Acme/flutter-demo', branch: 'main', taskId: null, path }, now);
    sessionId = (await call('POST', '/api/chat/sessions', { agentKey: 'ceo', harness: 'claude', model: 'sonnet' })).json().session.id;
  });
  afterEach(async () => {
    delete process.env.ZORG_RUNNER_BUNDLE;
    await app?.close();
    await rm(directory, { recursive: true, force: true });
  });

  it('serves one paste-anywhere command per operating system and the public runner bundle', async () => {
    const offer = await call('POST', `/api/chat/sessions/${sessionId}/local-review-offers`, { worktreeId });
    const offerId = offer.json().offer.id as string;
    const view = (await call('GET', `/api/chat/sessions/${sessionId}/local-review`)).json();
    expect(view.launcher).toMatchObject({ version: expect.stringMatching(/^[a-f0-9]{12}$/) });
    const url = `${origin}/api/local-review/runner.mjs?v=${view.launcher.version}`;
    expect(view.launcher).toMatchObject({ origin, offerId });
    expect(view.launcher.posix).toContain(`curl -fsSL '${url}' -o "$zorg_root/.zorg-runner/runtime/runner.mjs"`);
    expect(view.launcher.posix).toContain('--root "$zorg_root"');
    expect(view.launcher.windows).toContain('"$zorgRoot\\.zorg-runner\\runtime\\runner.mjs"');
    expect(view.launcher.windows).toMatch(/--root \$zorgRoot \} \}$/);
    expect(view.launcher.fallback).toContain('pnpm exec tsx apps/local-runner/src/cli.ts');

    const bundle = await app.inject({ method: 'GET', url: `/api/local-review/runner.mjs?v=${view.launcher.version}` });
    expect(bundle.statusCode, bundle.body).toBe(200);
    expect(bundle.headers['content-type']).toContain('text/javascript');
    expect(bundle.headers['x-runner-version']).toBe(view.launcher.version);
    expect(bundle.body).toContain('runner fixture');

    const other = await call('GET', '/api/local-review/devices');
    expect(other.statusCode).toBe(200);
  });

  it('reports an unbuilt runner instead of inventing a command', async () => {
    process.env.ZORG_RUNNER_BUNDLE = join(directory, 'missing.mjs');
    const offer = await call('POST', `/api/chat/sessions/${sessionId}/local-review-offers`, { worktreeId });
    expect(offer.statusCode, offer.body).toBe(201);
    const view = (await call('GET', `/api/chat/sessions/${sessionId}/local-review`)).json();
    expect(view.launcher).toBeNull();
    const bundle = await app.inject({ method: 'GET', url: '/api/local-review/runner.mjs' });
    expect(bundle.statusCode).toBe(503);
  });

  it('keeps a free local connection on the Chats screen and upgrades it for a later chat worktree', async () => {
    const connection = await call('POST', '/api/local-review/connections', {});
    expect(connection.statusCode, connection.body).toBe(201);
    const offerId = connection.json().offer.id as string;
    expect((await call('GET', '/api/local-review')).json()).toMatchObject({ offer: { id: offerId, connectionOnly: true }, devices: [], job: null });

    const upgraded = await call('POST', `/api/chat/sessions/${sessionId}/local-review-offers`, { worktreeId });
    expect(upgraded.json().offer.id).toBe(offerId);
    expect((await call('GET', '/api/local-review')).json()).toMatchObject({ offer: { id: offerId, worktreeId, repository: 'Acme/flutter-demo', branch: 'main' } });

    expect((await call('POST', '/api/local-review/disconnect', {})).statusCode).toBe(200);
    // The shared connection stays available so the panel can list remembered computers and offer a new command.
    expect((await call('GET', '/api/local-review')).json()).toMatchObject({ offer: { id: offerId, connectionOnly: true }, devices: [], job: null });
  });

  it('accepts a foreground runner that has no browser origin', async () => {
    const offer = await call('POST', `/api/chat/sessions/${sessionId}/local-review-offers`, { worktreeId });
    const offerId = offer.json().offer.id as string;
    const unknown = await app.inject({ method: 'POST', url: '/api/local-review/pairings/request', payload: { offerId: '11111111-1111-4111-8111-111111111111', capabilities } });
    expect(unknown.statusCode, unknown.body).toBe(404);
    const created = await app.inject({ method: 'POST', url: '/api/local-review/pairings/request', payload: { offerId, capabilities } });
    expect(created.statusCode, created.body).toBe(201);
    expect(created.json().secret).toMatch(/^[A-Za-z0-9_-]{32,}$/);
  });

  it('offers a review in the chat and pairs a computer with one approval, without typing a code', async () => {
    const offer = await call('POST', `/api/chat/sessions/${sessionId}/local-review-offers`, { worktreeId });
    expect(offer.statusCode, offer.body).toBe(201);
    expect(offer.json().offer).toMatchObject({ worktreeId, repository: 'Acme/flutter-demo', branch: 'main' });
    const offerId = offer.json().offer.id as string;

    const before = await call('GET', `/api/chat/sessions/${sessionId}/local-review`);
    expect(before.json()).toMatchObject({ offer: { id: offerId, worktreeId }, pendingPairing: null, devices: [], job: null });

    // The runner asks for its own pairing; the browser never transcribes a code.
    const requested = await call('POST', '/api/local-review/pairings/request', { offerId, capabilities }, false);
    expect(requested.statusCode, requested.body).toBe(201);
    const code = requested.json().code as string;
    const secret = requested.json().secret as string;
    expect(secret).not.toBe(code);

    const waiting = await call('GET', `/api/chat/sessions/${sessionId}/local-review`);
    expect(waiting.json().pendingPairing).toMatchObject({ code, capabilities, authorized: false });

    // A computer cannot claim before the person approves it.
    expect((await call('POST', '/api/local-review/pairings/claim', { code, secret, capabilities }, false)).statusCode).toBe(409);
    // Another person cannot approve this person's offer.
    expect((await app.inject({ method: 'POST', url: `/api/local-review/pairings/${code}/authorize`, headers: { origin, cookie: other } })).statusCode).toBe(404);
    expect((await call('POST', `/api/local-review/pairings/${code}/authorize`)).statusCode).toBe(200);
    // The secret must match the runner that asked.
    expect((await call('POST', '/api/local-review/pairings/claim', { code, secret: 'x'.repeat(43), capabilities }, false)).statusCode).toBe(401);
    const claimed = await call('POST', '/api/local-review/pairings/claim', { code, secret, capabilities }, false);
    expect(claimed.statusCode, claimed.body).toBe(201);
    const token = claimed.json().token as string;
    expect(claimed.json().mode).toBe('requested');
    expect((await call('POST', '/api/local-review/pairings/claim', { code, secret, capabilities }, false)).statusCode).toBe(401);

    const paired = await call('GET', `/api/chat/sessions/${sessionId}/local-review`);
    expect(paired.json().devices).toHaveLength(1);
    expect(paired.json().devices[0]).toMatchObject({ id: claimed.json().device.id, capabilities, connected: true });
    expect(paired.json().pendingPairing).toBeNull();

    expect((await call('POST', `/api/local-review/worktrees/${worktreeId}/jobs`, { deviceId: claimed.json().device.id })).statusCode).toBe(404);

    const job = await call('POST', `/api/local-review/worktrees/${worktreeId}/jobs`, { deviceId: claimed.json().device.id, offerId });
    expect(job.statusCode, job.body).toBe(201);
    expect(job.json().job).toMatchObject({ offerId, worktreeId, mode: 'guided', sourceKind: 'published-commit', commitSha: sha });

    const started = await call('GET', `/api/chat/sessions/${sessionId}/local-review`);
    expect(started.json().job).toMatchObject({ id: job.json().job.id, offerId, status: 'queued' });
    const runner = await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: { authorization: `Bearer ${token}` }, payload: {} });
    expect(runner.json().job).toMatchObject({ id: job.json().job.id, action: 'inspect', offerId });
  });

  it('keeps the offer private to its chat session and its worktree', async () => {
    const offerId = (await call('POST', `/api/chat/sessions/${sessionId}/local-review-offers`, { worktreeId })).json().offer.id as string;
    expect((await app.inject({ url: `/api/chat/sessions/${sessionId}/local-review`, headers: { origin } })).statusCode).toBe(401);
    expect((await app.inject({ url: `/api/chat/sessions/${sessionId}/local-review`, headers: { origin, cookie: other } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: `/api/chat/sessions/${sessionId}/local-review-offers`, headers: { origin, cookie: other }, payload: { worktreeId } })).statusCode).toBe(404);
    expect((await call('POST', `/api/chat/sessions/${sessionId}/local-review-offers`, { worktreeId: 'ccccdddd' })).statusCode).toBe(404);
    expect((await call('POST', '/api/local-review/pairings/request', { offerId, capabilities }, false)).statusCode).toBe(201);
    const requested = await call('POST', '/api/local-review/pairings/request', { offerId: '00000000-0000-4000-8000-000000000000', capabilities }, false);
    expect(requested.statusCode).toBe(404);
  });

  it('reuses the selected chat offer when the agent retries, preserving the existing pairing', async () => {
    const first = (await call('POST', `/api/chat/sessions/${sessionId}/local-review-offers`, { worktreeId })).json().offer;
    const { code } = (await call('POST', '/api/local-review/pairings/request', { offerId: first.id, capabilities }, false)).json();
    const second = (await call('POST', `/api/chat/sessions/${sessionId}/local-review-offers`, { worktreeId })).json().offer;
    expect(second.id).toBe(first.id);
    expect((await call('GET', `/api/chat/sessions/${sessionId}/local-review`)).json().pendingPairing.code).toBe(code);
  });

  it('disconnects only the selected chat session, revokes its device and stops its job', async () => {
    const offer = (await call('POST', `/api/chat/sessions/${sessionId}/local-review-offers`, { worktreeId })).json().offer;
    expect(offer.branch).toBe('main'); // The branch came from the person's worktree, not a runner default.
    const { code, secret } = (await call('POST', '/api/local-review/pairings/request', { offerId: offer.id, capabilities }, false)).json();
    await call('POST', `/api/local-review/pairings/${code}/authorize`);
    const claim = (await call('POST', '/api/local-review/pairings/claim', { code, secret, capabilities }, false)).json();
    const started = await call('POST', `/api/local-review/worktrees/${worktreeId}/jobs`, { deviceId: claim.device.id, offerId: offer.id });
    expect(started.statusCode).toBe(201);
    expect((await app.inject({ method: 'POST', url: `/api/chat/sessions/${sessionId}/local-review/disconnect`, headers: { origin, cookie: other }, payload: {} })).statusCode).toBe(404);
    const disconnected = await call('POST', `/api/chat/sessions/${sessionId}/local-review/disconnect`, {});
    expect(disconnected.statusCode, disconnected.body).toBe(200);
    expect(disconnected.json()).toEqual({ disconnected: true });
    expect((await call('GET', `/api/chat/sessions/${sessionId}/local-review`)).json()).toMatchObject({ offer: null, devices: [], job: null });
    expect((await call('POST', '/api/local-review/pairings/request', { offerId: offer.id, capabilities }, false)).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: { authorization: `Bearer ${claim.token}` }, payload: {} })).statusCode).toBe(401);
  });

  it('binds one-time repository-user consent to the selected chat offer and dispatches bounded Flutter actions', async () => {
    const offer = (await call('POST', `/api/chat/sessions/${sessionId}/local-review-offers`, { worktreeId })).json().offer;
    const { code, secret } = (await call('POST', '/api/local-review/pairings/request', { offerId: offer.id, capabilities }, false)).json();
    const consent = await call('POST', `/api/local-review/pairings/${code}/authorize`, { scope: 'repository-user' });
    expect(consent.statusCode, consent.body).toBe(200);
    expect((await call('GET', `/api/chat/sessions/${sessionId}/local-review`)).json().offer).toMatchObject({ autonomy: 'repository-user', branch: 'main' });
    const claim = (await call('POST', '/api/local-review/pairings/claim', { code, secret, capabilities }, false)).json();
    const started = await call('POST', `/api/local-review/worktrees/${worktreeId}/jobs`, { deviceId: claim.device.id, offerId: offer.id });
    expect(started.json().job).toMatchObject({ autonomy: 'repository-user', branch: 'main' });
    const jobId = started.json().job.id as string;
    // Two cards of the same chat may both auto-start: the second start reuses the active job instead of hiding it behind a duplicate.
    const again = await call('POST', `/api/local-review/worktrees/${worktreeId}/jobs`, { deviceId: claim.device.id, offerId: offer.id });
    expect(again.json().job.id).toBe(jobId);
    const bearer = { authorization: `Bearer ${claim.token}` };
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: bearer, payload: {} })).json().job).toMatchObject({ id: jobId, action: 'inspect' });
    const analysis = await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${jobId}/analysis`, headers: bearer, payload: { paths: ['pubspec.yaml'] } });
    expect(analysis.statusCode, analysis.body).toBe(200);
    const activity = await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${jobId}/activity`, headers: bearer, payload: { message: 'Pulling ghcr.io/cirruslabs/flutter:stable' } });
    expect(activity.statusCode, activity.body).toBe(200);
    expect((await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${jobId}/activity`, headers: bearer, payload: { message: 'x'.repeat(2000) } })).statusCode).toBe(400);
    const texts = ((await call('GET', `/api/chat/sessions/${sessionId}/local-review`)).json().job.activity as { text: string }[]).map(entry => entry.text);
    expect(texts).toContain('Pulling ghcr.io/cirruslabs/flutter:stable');
    expect(texts.some(text => /agent is preparing/.test(text))).toBe(true);
    await vi.waitFor(() => expect(localEvents).toHaveBeenCalledTimes(1));
    expect(localEvents.mock.calls[0]?.[0].prompt).toContain(`Local runner event for job ${jobId}`);
    expect(localEvents.mock.calls[0]?.[0].prompt).toContain('read_local_review_output');
    expect(localEvents.mock.calls[0]?.[0].prompt).toContain('target=container');
    expect(localEvents.mock.calls[0]?.[0].prompt).toMatch(/Mobile apps.*host toolchain.*mode=device/);
    await vi.waitFor(async () => expect((await call('GET', `/api/chat/sessions/${sessionId}`)).json().runs[0]).toMatchObject({ origin: 'local-event', status: 'succeeded' }));
    expect((await call('GET', `/api/chat/sessions/${sessionId}`)).json().messages).toEqual([]);
    const proposal = await call('POST', `/api/local-review/jobs/${jobId}/actions`, { executable: 'flutter', args: ['pub', 'get'], cwd: '.', shell: false,
      target: 'host', network: 'required', privilege: 'user', effects: ['Install dependencies into the local checkout'] });
    expect(proposal.statusCode, proposal.body).toBe(201);
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: bearer, payload: {} })).json().job).toMatchObject({ id: jobId, action: 'execute' });
    const output = await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${jobId}/output`, headers: bearer,
      payload: { digest: proposal.json().digest, text: 'Resolving packages…', truncated: false } });
    expect(output.statusCode, output.body).toBe(200);
    expect((await call('GET', `/api/chat/sessions/${sessionId}/local-review`)).json().job.output).toMatchObject({ text: 'Resolving packages…', truncated: false });
    expect((await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${jobId}/output`, headers: bearer,
      payload: { digest: 'f'.repeat(64), text: 'forged', truncated: false } })).statusCode).toBe(409);
    const escapedOutput = await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${jobId}/output`, headers: bearer,
      payload: { digest: proposal.json().digest, text: '\n'.repeat(12_000), truncated: true } });
    expect(escapedOutput.statusCode, escapedOutput.body).toBe(200);
    await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${jobId}/output`, headers: bearer,
      payload: { digest: proposal.json().digest, text: 'Resolving packages…', truncated: false } });
    expect((await app.inject({ url: `/api/chat/sessions/${sessionId}/local-review`, headers: { origin, cookie: other } })).statusCode).toBe(404);
    const result = await app.inject({ method: 'POST', url: `/api/local-review/runner/jobs/${jobId}/result`, headers: bearer,
      payload: { digest: proposal.json().digest, outcome: 'failed', summary: 'Dependency installation failed' } });
    expect(result.statusCode, result.body).toBe(200);
    expect((await call('GET', `/api/chat/sessions/${sessionId}/local-review`)).json().job.output).toMatchObject({ text: 'Resolving packages…', truncated: false });
    await vi.waitFor(() => expect(localEvents).toHaveBeenCalledTimes(2));
  });
});
