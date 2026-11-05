import { expect, it, vi } from 'vitest';
import { createManagementTools } from '../../apps/api/src/management-tools.ts';
import { redactOutput } from '../../packages/domain/src/redaction.ts';
import { createLocalReviewRuntime } from '../../apps/api/src/local-review.ts';

it('redacts common credentials without treating output as instructions', () => {
  const result = redactOutput('build failed\nTOKEN=synthetic-secret-value-123\nBearer abcdefghijklmnopqrstuvwxyz\n');
  expect(result).toContain('build failed');
  expect(result).not.toContain('synthetic-secret-value-123');
  expect(result).not.toContain('abcdefghijklmnopqrstuvwxyz');
  expect(result).toContain('[REDACTED]');
});

it('reads a redacted job output only for the person and chat that own the offer', async () => {
  const actor = { id: 'user', organizationId: 'org', role: 'collaborator' as const, sessionId: 'chat-1' };
  const sha = 'a'.repeat(40);
  const runtime = createLocalReviewRuntime({ persistence: {} as never, localValidation: {} as never,
    chat: { thread: vi.fn(async () => ({})) } as never,
    worktrees: { mine: async () => [{ id: 'aaaaaaaa', repository: 'Acme/demo', branch: 'chosen', changes: { headSha: sha, uncommitted: false, unpushed: false } }] } as never,
    resolveBranch: async () => sha, now: () => new Date('2026-11-01T12:00:00Z'), resolveActor: async () => actor });
  const offer = await runtime.createOffer(actor, 'aaaaaaaa');
  const tool = { available: true, version: null };
  const capabilities = { platform: 'darwin', arch: 'arm64', git: tool, githubCli: tool, docker: tool };
  const request = runtime.requestPairing(offer.id, capabilities);
  runtime.authorizePairing(actor, request.code, 'repository-user');
  const { device, token } = await runtime.claim(request.code, capabilities, request.secret);
  const job = await runtime.createWorktreeJob(actor, 'aaaaaaaa', device.id, 'published', offer.id);
  await runtime.next(token);
  await runtime.guidedAnalysis(token, job.id, { paths: ['pubspec.yaml'] });
  const proposal = runtime.proposeGuided(actor, job.id, { executable: 'flutter', args: ['test'], cwd: '.', shell: false,
    target: 'host', network: 'none', privilege: 'user', effects: ['Run tests'] });
  await runtime.next(token);
  await runtime.guidedOutput(token, job.id, { digest: proposal.digest, text: 'token=synthetic-secret-value-123\nbuild failed', truncated: false });
  expect(await runtime.getAgentOutput(actor, job.id)).toEqual({ text: 'token=[REDACTED]\nbuild failed', truncated: false });
  await expect(runtime.getAgentOutput({ ...actor, sessionId: 'other-chat' }, job.id)).rejects.toMatchObject({ statusCode: 404 });
  await expect(runtime.getAgentOutput({ ...actor, id: 'other-user' }, job.id)).rejects.toMatchObject({ statusCode: 404 });
});

it('exposes output only when the tool is bound to a chat session', async () => {
  const getAgentOutput = vi.fn(async () => ({ text: 'build failed', truncated: false }));
  const tools = createManagementTools({ persistence: {} as never, now: () => new Date(), localReview: { getAgentOutput } as never });
  const actor = { id: 'user', organizationId: 'org', role: 'collaborator' as const };
  const jobId = '01234567-89ab-4cde-8fab-0123456789ab';
  await expect(tools.read_local_review_output!.execute({ jobId }, actor)).rejects.toThrow(/chat session/i);
  expect(await tools.read_local_review_output!.execute({ jobId }, { ...actor, sessionId: 'session' })).toEqual({ text: 'build failed', truncated: false });
  expect(getAgentOutput).toHaveBeenCalledWith({ ...actor, sessionId: 'session' }, jobId);
});

it('replaces the previous computer when the same chat offer is paired again', async () => {
  const actor = { id: 'user', organizationId: 'org', role: 'collaborator' as const, sessionId: 'chat-1' };
  const sha = 'a'.repeat(40);
  const runtime = createLocalReviewRuntime({ persistence: {} as never, localValidation: {} as never,
    chat: { thread: vi.fn(async () => ({})) } as never,
    worktrees: { mine: async () => [{ id: 'aaaaaaaa', repository: 'Acme/demo', branch: 'chosen', changes: { headSha: sha, uncommitted: false, unpushed: false } }] } as never,
    resolveBranch: async () => sha, now: () => new Date('2026-11-01T12:00:00Z'), resolveActor: async () => actor });
  const offer = await runtime.createOffer(actor, 'aaaaaaaa');
  const tool = { available: true, version: null };
  const capabilities = { platform: 'darwin', arch: 'arm64', git: tool, githubCli: tool, docker: tool };
  const pair = async () => {
    const request = runtime.requestPairing(offer.id, capabilities);
    runtime.authorizePairing(actor, request.code, 'repository-user');
    return runtime.claim(request.code, capabilities, request.secret);
  };
  const first = await pair();
  const second = await pair();
  expect((await runtime.devices(actor)).map(device => device.id)).toEqual([second.device.id]);
  await expect(runtime.next(first.token)).rejects.toMatchObject({ statusCode: 401 });
  await expect(runtime.next(second.token)).resolves.toEqual({ job: null });
});

it('opens a free connection that the agent upgrades without losing the paired computer', async () => {
  const actor = { id: 'user', organizationId: 'org', role: 'collaborator' as const, sessionId: 'chat-1' };
  const sha = 'a'.repeat(40);
  const runtime = createLocalReviewRuntime({ persistence: {} as never, localValidation: {} as never,
    chat: { thread: vi.fn(async () => ({})) } as never,
    worktrees: { mine: async () => [{ id: 'aaaaaaaa', repository: 'Acme/demo', branch: 'chosen', changes: { headSha: sha, uncommitted: false, unpushed: false } }] } as never,
    resolveBranch: async () => sha, now: () => new Date('2026-11-01T12:00:00Z'), resolveActor: async () => actor });
  const connection = await runtime.createConnection(actor);
  expect(connection).toMatchObject({ repository: '', connectionOnly: true });
  expect((await runtime.sessionView(actor, 'chat-1')).offer).toMatchObject({ id: connection.id, connectionOnly: true, repository: '' });
  const upgraded = await runtime.createOffer(actor, 'aaaaaaaa');
  expect(upgraded.id).toBe(connection.id);
  expect((await runtime.sessionView(actor, 'chat-1')).offer).toMatchObject({ id: connection.id, repository: 'Acme/demo', branch: 'chosen' });
});

it('joins simultaneous starts of one offer into a single job', async () => {
  const actor = { id: 'user', organizationId: 'org', role: 'collaborator' as const, sessionId: 'chat-1' };
  const sha = 'a'.repeat(40);
  // GitHub answers slowly, so both requests pass the duplicate check before either job exists.
  const resolveBranch = vi.fn(async () => { await new Promise(resolve => setTimeout(resolve, 20)); return sha; });
  const runtime = createLocalReviewRuntime({ persistence: {} as never, localValidation: {} as never,
    chat: { thread: vi.fn(async () => ({})) } as never,
    worktrees: { mine: async () => [{ id: 'aaaaaaaa', repository: 'Acme/demo', branch: 'chosen', changes: { headSha: sha, uncommitted: false, unpushed: false } }] } as never,
    resolveBranch, now: () => new Date('2026-11-01T12:00:00Z'), resolveActor: async () => actor });
  const offer = await runtime.createOffer(actor, 'aaaaaaaa');
  const tool = { available: true, version: null };
  const capabilities = { platform: 'darwin', arch: 'arm64', git: tool, githubCli: tool, docker: tool };
  const request = runtime.requestPairing(offer.id, capabilities);
  runtime.authorizePairing(actor, request.code, 'repository-user');
  const { device } = await runtime.claim(request.code, capabilities, request.secret);
  const [first, second] = await Promise.all([
    runtime.createWorktreeJob(actor, 'aaaaaaaa', device.id, 'published', offer.id),
    runtime.createWorktreeJob(actor, 'aaaaaaaa', device.id, 'published', offer.id),
  ]);
  expect(second.id).toBe(first.id);
  expect(resolveBranch).toHaveBeenCalledTimes(1);
  // Once settled, a later start still finds the active job instead of creating another.
  expect((await runtime.createWorktreeJob(actor, 'aaaaaaaa', device.id, 'published', offer.id)).id).toBe(first.id);
});
