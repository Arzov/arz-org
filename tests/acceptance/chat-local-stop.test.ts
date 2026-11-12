import Fastify from 'fastify';
import { afterEach, expect, it, vi } from 'vitest';
import { registerChatRoutes } from '../../apps/api/src/chat.ts';
import { createLocalReviewRuntime } from '../../apps/api/src/local-review.ts';

const actor = { id: 'person', organizationId: 'organization', role: 'collaborator' as const, email: 'person@example.com' };
const sha = 'a'.repeat(40);
const tool = { available: true, version: null };
const capabilities = { platform: 'linux', arch: 'x64', worktreesRoot: '/work', git: tool, githubCli: tool, docker: tool };
const now = () => new Date('2026-11-12T12:00:00Z');
const apps: ReturnType<typeof Fastify>[] = [];
afterEach(async () => { await Promise.all(apps.splice(0).map(app => app.close())); });

function localRuntime(resolveBranch = async () => sha) {
  return createLocalReviewRuntime({ persistence: {} as never, localValidation: {} as never,
    chat: { thread: async () => ({}) } as never,
    worktrees: { mine: async () => [{ id: 'aaaaaaaa', repository: 'Example/project', branch: 'feature', changes: { headSha: sha, uncommitted: false, unpushed: false } }] } as never,
    resolveBranch, resolveActor: async () => actor, now });
}

it('accepts Stop when only local work is running and checks ownership first', async () => {
  const app = Fastify(); apps.push(app);
  const assertAccess = vi.fn(async () => undefined);
  const stopLocalWork = vi.fn(() => true);
  const routes = await registerChatRoutes(app, { persistence: { chat: { failInterrupted: async () => {}, assertAccess } } as never,
    workspace: async () => { throw new Error('No agent is needed'); }, authorize: async () => actor, now, stopLocalWork });
  const response = await app.inject({ method: 'POST', url: '/api/chat/sessions/chat/stop', payload: {} });
  expect(response.statusCode).toBe(202);
  expect(response.json()).toEqual({ stopping: true });
  expect(assertAccess).toHaveBeenCalledWith('chat', actor);
  expect(stopLocalWork).toHaveBeenCalledWith(actor, 'chat');
  await expect(routes.continueLocalReview({ sessionId: 'chat', actor, eventRef: 'late-result', jobId: 'job', kind: 'result', summary: 'An action completed late' })).resolves.toBeUndefined();
});

it('stops all local jobs of one chat, cancels their approvals and keeps another chat connected', async () => {
  const runtime = localRuntime();
  const { code } = runtime.createPairing(actor);
  const { device, token } = await runtime.claim(code, capabilities);
  const first = await runtime.createOffer({ ...actor, sessionId: 'first' }, 'aaaaaaaa');
  const job = await runtime.createWorktreeJob(actor, 'aaaaaaaa', device.id, 'published', first.id);
  await runtime.next(token);
  await runtime.guidedAnalysis(token, job.id, { paths: ['package.json'] });
  const proposal = runtime.proposeGuided(actor, job.id, { executable: 'java', args: ['-version'], cwd: '.', target: 'host', privilege: 'user', network: 'none', shell: false, effects: ['Read the version'] });
  const second = await runtime.createOffer({ ...actor, sessionId: 'second' }, 'aaaaaaaa');
  const other = await runtime.createWorktreeJob(actor, 'aaaaaaaa', device.id, 'published', second.id);
  expect(runtime.stopSession(actor, 'first')).toBe(true);
  expect(() => runtime.approveGuided(actor, job.id, proposal.digest)).toThrow();
  expect(runtime.getJob(actor, job.id).status).toBe('stop_requested');
  expect(runtime.getJob(actor, other.id).status).toBe('queued');
  const cancellation = await runtime.next(token);
  expect(cancellation.stops?.map(stop => stop.id)).toEqual([job.id]);
  await runtime.updateState(token, job.id, { state: 'failed' });
  expect(runtime.getJob(actor, job.id).status).toBe('stop_requested');
  await runtime.updateState(token, job.id, { state: 'stopped' });
  expect((await runtime.next(token)).job?.id).toBe(other.id);
  expect((await runtime.devices(actor))[0]?.connected).toBe(true);
  await expect(runtime.createOffer({ ...actor, sessionId: 'first' }, 'aaaaaaaa')).rejects.toThrow(/stopped/i);
  runtime.resumeSession(actor, 'first');
  await expect(runtime.createOffer({ ...actor, sessionId: 'first' }, 'aaaaaaaa')).resolves.toMatchObject({ id: first.id });
});

it('does not enqueue a local job whose preparation completes after Stop', async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const runtime = localRuntime(async () => { await gate; return sha; });
  const { code } = runtime.createPairing(actor);
  const { device, token } = await runtime.claim(code, capabilities);
  const offer = await runtime.createOffer({ ...actor, sessionId: 'chat' }, 'aaaaaaaa');
  const starting = runtime.createWorktreeJob(actor, 'aaaaaaaa', device.id, 'published', offer.id);
  runtime.stopSession(actor, 'chat');
  release();
  await expect(starting).rejects.toThrow(/stopped/i);
  expect((await runtime.next(token)).job).toBeNull();
});

it('cancels services from both the current and an earlier review revision in one delivery', async () => {
  const runtime = localRuntime();
  const { code } = runtime.createPairing(actor);
  const { device, token } = await runtime.claim(code, capabilities);
  const offer = await runtime.createOffer({ ...actor, sessionId: 'chat' }, 'aaaaaaaa');
  const startService = async (port: number) => {
    const job = await runtime.createWorktreeJob(actor, 'aaaaaaaa', device.id, 'published', offer.id);
    await runtime.next(token);
    await runtime.guidedAnalysis(token, job.id, { paths: ['package.json'] });
    const proposal = runtime.proposeGuided(actor, job.id, { executable: 'java', args: ['-jar', 'app.jar'], cwd: '.', target: 'host', privilege: 'user', network: 'required', shell: false, mode: 'service', port, effects: ['Start a local service'] });
    runtime.approveGuided(actor, job.id, proposal.digest);
    await runtime.next(token);
    await runtime.serviceState(token, job.id, proposal.action.actionId, { digest: proposal.digest, status: 'running' });
    await runtime.guidedResult(token, job.id, proposal.digest, { outcome: 'completed', summary: 'Service started' });
    return job.id;
  };
  const first = await startService(8080);
  runtime.refreshSource(actor, first);
  await runtime.updateState(token, first, { state: 'stopped' });
  const second = await startService(8081);
  runtime.stopSession(actor, 'chat');
  const stops = (await runtime.next(token)).stops!;
  expect(stops.map(stop => stop.id).sort()).toEqual([first, second].sort());
  expect(stops.every(stop => !('preserveServices' in stop))).toBe(true);
  await runtime.updateState(token, first, { state: 'stopped', preserveServices: true });
  expect(runtime.getJob(actor, first).status).toBe('stop_requested');
  for (const id of [first, second]) await runtime.updateState(token, id, { state: 'stopped' });
  expect(runtime.listServices({ ...actor, sessionId: 'chat' }).every(service => service.status === 'stopped')).toBe(true);
});
