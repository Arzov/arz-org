import { expect, it, vi } from 'vitest';
import { actionDigest, parseActionProposal } from '../../packages/domain/src/local-action-proposal.ts';
import { createGuidedExecutor, classifyLocalFailure, describeActionFailure } from '../../apps/local-runner/src/guided-executor.ts';
import { asInvokingPerson, elevatedUser, isElevated } from '../../apps/local-runner/src/elevation.ts';

const revision = 'a'.repeat(40);
const proposal = parseActionProposal({ actionId: 'action-1', taskId: 'task-1', actorId: 'user-1', organizationId: 'org-1', deviceId: 'device-1', repository: 'Aurora/demo', revision,
  expiresAt: '2026-11-01T12:10:00Z', executable: 'python3', args: ['--version'], cwd: '.', shell: false, target: 'host', network: 'none', privilege: 'user', effects: ['Read installed Python version'] });

it('runs only a matching, unexpired approved action and cleans its owned workspace', async () => {
  const prepare = vi.fn(async () => '/tmp/owned-workspace');
  const execute = vi.fn(async () => undefined);
  const cleanup = vi.fn(async () => undefined);
  const executor = createGuidedExecutor({ prepare, execute, cleanup, now: () => new Date('2026-11-01T12:00:00Z') });
  const binding = { id: 'job-1', taskId: 'task-1', deviceId: 'device-1', repository: 'Aurora/demo', commitSha: revision };
  await executor.run(binding, proposal, actionDigest(proposal));
  expect(execute).toHaveBeenCalledWith(proposal, '/tmp/owned-workspace', expect.any(AbortSignal));
  await executor.stop(binding.id);
  expect(cleanup).toHaveBeenCalledWith('/tmp/owned-workspace');
});

it('does not prepare source for a changed digest, foreign device or expired approval', async () => {
  const prepare = vi.fn(async () => '/tmp/owned-workspace');
  const executor = createGuidedExecutor({ prepare, execute: vi.fn(async () => undefined), cleanup: vi.fn(async () => undefined), now: () => new Date('2026-11-01T12:11:00Z') });
  const binding = { id: 'job-1', taskId: 'task-1', deviceId: 'device-1', repository: 'Aurora/demo', commitSha: revision };
  await expect(executor.run(binding, proposal, 'f'.repeat(64))).rejects.toThrow();
  await expect(executor.run({ ...binding, deviceId: 'other' }, proposal, actionDigest(proposal))).rejects.toThrow();
  await expect(executor.run(binding, proposal, actionDigest(proposal))).rejects.toThrow(/expired/i);
  expect(prepare).not.toHaveBeenCalled();
});

it('reports a missing or unusable local executable as incompatible, not as a successful test', () => {
  expect(classifyLocalFailure(Object.assign(new Error('hidden path'), { code: 'ENOENT' }))).toBe('incompatible');
  expect(classifyLocalFailure(Object.assign(new Error('hidden path'), { code: 'EACCES' }))).toBe('incompatible');
  expect(classifyLocalFailure(new Error('project failed'))).toBe('failed');
});

it('keeps an approved long-running service owned until stop', async () => {
  const stopService = vi.fn(async () => undefined);
  const cleanup = vi.fn(async () => undefined);
  const executor = createGuidedExecutor({ prepare: vi.fn(async () => '/tmp/owned-workspace'), execute: vi.fn(async () => ({ stop: stopService, summary: 'Service listening on loopback' })), cleanup, now: () => new Date('2026-11-01T12:00:00Z') });
  const binding = { id: 'job-1', taskId: 'task-1', deviceId: 'device-1', repository: 'Aurora/demo', commitSha: revision };
  const service = parseActionProposal({ ...proposal, mode: 'service', port: 4321, network: 'required' });
  expect(await executor.run(binding, service, actionDigest(service))).toBe('Service listening on loopback');
  expect(stopService).not.toHaveBeenCalled();
  await executor.stop(binding.id);
  expect(stopService).toHaveBeenCalledOnce();
  expect(cleanup).toHaveBeenCalledOnce();
});

it('stops every service started by sequential approved actions on the same job', async () => {
  const firstStop = vi.fn(async () => undefined);
  const secondStop = vi.fn(async () => undefined);
  const cleanup = vi.fn(async () => undefined);
  const execute = vi.fn().mockResolvedValueOnce({ stop: firstStop, summary: 'First service started' }).mockResolvedValueOnce({ stop: secondStop, summary: 'Second service started' });
  const executor = createGuidedExecutor({ prepare: vi.fn(async () => '/tmp/owned-workspace'), execute, cleanup, now: () => new Date('2026-11-01T12:00:00Z') });
  const binding = { id: 'job-1', taskId: 'task-1', deviceId: 'device-1', repository: 'Aurora/demo', commitSha: revision };
  const first = parseActionProposal({ ...proposal, mode: 'service', port: 4321, network: 'required' });
  const second = parseActionProposal({ ...first, actionId: 'action-2', port: 4322 });
  await executor.run(binding, first, actionDigest(first));
  await executor.run(binding, second, actionDigest(second));
  await executor.stop(binding.id);
  expect(firstStop).toHaveBeenCalledOnce();
  expect(secondStop).toHaveBeenCalledOnce();
  expect(cleanup).toHaveBeenCalledOnce();
});

it('tries every owned service and reports unverified cleanup rather than deleting a live workspace', async () => {
  const failingStop = vi.fn(async () => { throw new Error('daemon unavailable'); });
  const otherStop = vi.fn(async () => undefined);
  const cleanup = vi.fn(async () => undefined);
  const execute = vi.fn().mockResolvedValueOnce({ stop: failingStop, summary: 'First' }).mockResolvedValueOnce({ stop: otherStop, summary: 'Second' });
  const executor = createGuidedExecutor({ prepare: vi.fn(async () => '/tmp/owned-workspace'), execute, cleanup, now: () => new Date('2026-11-01T12:00:00Z') });
  const binding = { id: 'job-1', taskId: 'task-1', deviceId: 'device-1', repository: 'Aurora/demo', commitSha: revision };
  const first = parseActionProposal({ ...proposal, mode: 'service', port: 4321, network: 'required' });
  const second = parseActionProposal({ ...first, actionId: 'action-2', port: 4322 });
  await executor.run(binding, first, actionDigest(first));
  await executor.run(binding, second, actionDigest(second));
  await expect(executor.stop(binding.id)).rejects.toThrow(/cleanup/i);
  expect(failingStop).toHaveBeenCalledOnce();
  expect(otherStop).toHaveBeenCalledOnce();
  expect(cleanup).not.toHaveBeenCalled();
});

it('executes a taskless published worktree revision without accepting another worktree ID', async () => {
  const prepare = vi.fn(async () => '/tmp/owned-workspace');
  const execute = vi.fn(async () => undefined);
  const executor = createGuidedExecutor({ prepare, execute, cleanup: vi.fn(async () => undefined), now: () => new Date('2026-11-01T12:00:00Z') });
  const { taskId: _taskId, ...rest } = proposal;
  const worktreeAction = parseActionProposal({ ...rest, worktreeId: 'worktree-1', sourceKind: 'published-commit' });
  const binding = { id: 'job-1', worktreeId: 'worktree-1', deviceId: 'device-1', repository: 'Aurora/demo', commitSha: revision };
  await expect(executor.run({ ...binding, worktreeId: 'other' }, worktreeAction, actionDigest(worktreeAction))).rejects.toThrow();
  expect(prepare).not.toHaveBeenCalled();
  await executor.run(binding, worktreeAction, actionDigest(worktreeAction));
  expect(prepare).toHaveBeenCalledWith('Aurora/demo', revision, expect.any(AbortSignal), binding);
  await executor.close();
});

it('never executes a frozen worktree snapshot when its approved digest changes', async () => {
  const prepare = vi.fn(async () => '/tmp/owned-workspace');
  const execute = vi.fn(async () => undefined);
  const executor = createGuidedExecutor({ prepare, execute, cleanup: vi.fn(async () => undefined), now: () => new Date('2026-11-01T12:00:00Z') });
  const { taskId: _taskId, ...rest } = proposal;
  const snapshotAction = parseActionProposal({ ...rest, worktreeId: 'worktree-1', sourceKind: 'worktree-snapshot', sourceDigest: 'b'.repeat(64) });
  const binding = { id: 'job-1', worktreeId: 'worktree-1', sourceDigest: 'b'.repeat(64), deviceId: 'device-1', repository: 'Aurora/demo', commitSha: revision };
  await expect(executor.run({ ...binding, sourceDigest: 'c'.repeat(64) }, snapshotAction, actionDigest(snapshotAction))).rejects.toThrow();
  expect(prepare).not.toHaveBeenCalled();
  await executor.run(binding, snapshotAction, actionDigest(snapshotAction));
  expect(execute).toHaveBeenCalledOnce();
  await executor.close();
});

it('explains why a local action did not produce output', () => {
  expect(describeActionFailure(Object.assign(new Error('spawn'), { code: 'ENOENT' }), 'flutter'))
    .toEqual({ outcome: 'incompatible', summary: expect.stringContaining('flutter: it is not installed or not on PATH') });
  expect(describeActionFailure(Object.assign(new Error('spawn'), { code: 'EACCES' }), 'flutter').summary)
    .toContain('permission denied (EACCES)');
  const empty = describeActionFailure(Object.assign(new Error('exited'), { code: 'EXIT', exitCode: 1, stderr: '', stdout: '' }), '/usr/bin/which');
  expect(empty.outcome).toBe('failed');
  expect(empty.summary).toBe('/usr/bin/which exited with code 1 and printed nothing.');
  const noisy = describeActionFailure(Object.assign(new Error('exited'), { code: 'EXIT', exitCode: 2, stderr: 'Error: unknown command "flutter"\n', stdout: '' }), 'flutter');
  expect(noisy.summary).toContain('exited with code 2: Error: unknown command');
  expect(describeActionFailure(new Error('Approval expired, changed or incompatible with the local runner'), 'flutter').summary)
    .toContain('Approval expired, changed or incompatible with the local runner');
});

it('keeps secrets out of the failure message sent to the server', () => {
  const leaked = describeActionFailure(Object.assign(new Error('exited'), { code: 'EXIT', exitCode: 1, stderr: 'token=synthetic-secret-value-123', stdout: '' }), 'flutter');
  expect(leaked.summary).not.toContain('synthetic-secret-value-123');
  expect(leaked.summary).toContain('[REDACTED]');
});

it('runs an elevated action only inside an administrator session', async () => {
  const execute = vi.fn(async () => undefined);
  const executor = createGuidedExecutor({ prepare: vi.fn(async () => '/tmp/owned-workspace'), execute, cleanup: vi.fn(async () => undefined), now: () => new Date('2026-11-01T12:00:00Z') });
  const elevated = parseActionProposal({ ...proposal, privilege: 'elevated' });
  const binding = { id: 'job-1', taskId: 'task-1', deviceId: 'device-1', repository: 'Aurora/demo', commitSha: revision };
  await expect(executor.run(binding, elevated, actionDigest(elevated))).rejects.toThrow(/incompatible/i);
  await executor.run({ ...binding, elevated: true }, elevated, actionDigest(elevated));
  expect(execute).toHaveBeenCalledOnce();
});

it('detects an administrator session from the process id', () => {
  expect(isElevated({ platform: 'darwin', getuid: () => 0 } as unknown as NodeJS.Process)).toBe(true);
  expect(isElevated({ platform: 'darwin', getuid: () => 501 } as unknown as NodeJS.Process)).toBe(false);
  expect(isElevated({ platform: 'win32' } as unknown as NodeJS.Process)).toBe(false);
});

it('names the preparation step that failed instead of the approved command', () => {
  const failure = describeActionFailure(Object.assign(new Error('Local command failed'), { code: 'EXIT', exitCode: 128, stderr: 'fatal: could not read Username for https://github.com\n', stdout: '', command: 'gh' }), '/bin/echo');
  expect(failure.outcome).toBe('failed');
  expect(failure.summary).toContain('gh exited with code 128');
  expect(failure.summary).toContain('could not read Username');
});

it('prepares the checkout as the person who invoked sudo, not as root', () => {
  expect(elevatedUser({ SUDO_UID: '501', SUDO_GID: '20', SUDO_USER: 'ada' }, 'darwin')).toEqual({ uid: 501, gid: 20, home: '/Users/ada' });
  expect(elevatedUser({ SUDO_UID: '1000', SUDO_GID: '1000', SUDO_USER: 'ana' }, 'linux')).toEqual({ uid: 1000, gid: 1000, home: '/home/ana' });
  expect(elevatedUser({}, 'darwin')).toBeNull();
  expect(elevatedUser({ SUDO_UID: '0', SUDO_GID: '0' }, 'darwin')).toBeNull();
  expect(elevatedUser({ SUDO_UID: 'abc', SUDO_GID: '20' }, 'darwin')).toBeNull();
});

it('runs GitHub reads as the person who invoked sudo so gh finds their sign-in', () => {
  const env = { PATH: '/usr/bin', HOME: '/root' };
  const elevated = (extra: NodeJS.ProcessEnv) => ({ platform: 'linux', getuid: () => 0, env: extra }) as unknown as NodeJS.Process;
  expect(asInvokingPerson(env, elevated({ SUDO_UID: '1000', SUDO_GID: '1000', SUDO_USER: 'ana' }))).toEqual({ env: { PATH: '/usr/bin', HOME: '/home/ana' }, uid: 1000, gid: 1000 });
  expect(asInvokingPerson(env, elevated({ SUDO_UID: '1000', SUDO_GID: '1000' }))).toEqual({ env, uid: 1000, gid: 1000 });
  expect(asInvokingPerson(env, elevated({}))).toEqual({ env });
  expect(asInvokingPerson(env, { platform: 'linux', getuid: () => 1000, env: { SUDO_UID: '1000', SUDO_GID: '1000' } } as unknown as NodeJS.Process)).toEqual({ env });
});
