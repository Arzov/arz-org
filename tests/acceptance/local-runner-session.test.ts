import { expect, it, vi } from 'vitest';
import { createRunnerSession } from '../../apps/local-runner/src/session.ts';

it('dispatches approved actions once and cleans owned resources after authorization loss', async () => {
  const inspect = vi.fn(async () => undefined);
  const install = vi.fn(async () => undefined);
  const start = vi.fn(async () => undefined);
  const stop = vi.fn(async () => undefined);
  const session = createRunnerSession({ inspect, install, start, stop });
  await session.dispatch({ id: 'job-1', action: 'inspect' });
  await session.dispatch({ id: 'job-1', action: 'install' });
  await session.dispatch({ id: 'job-1', action: 'install' });
  expect(inspect).toHaveBeenCalledTimes(1);
  expect(install).toHaveBeenCalledTimes(1);
  expect(start).not.toHaveBeenCalled();
  await session.close();
  expect(stop).toHaveBeenCalledWith('job-1');
});

it('stops only the job selected by the runner protocol', async () => {
  const stop = vi.fn(async () => undefined);
  const session = createRunnerSession({ inspect: vi.fn(async () => undefined), install: vi.fn(async () => undefined), start: vi.fn(async () => undefined), stop });
  await session.dispatch({ id: 'job-1', action: 'inspect' });
  await session.dispatch({ id: 'job-2', action: 'inspect' });
  await session.dispatch({ id: 'job-1', action: 'stop' });
  expect(stop).toHaveBeenCalledTimes(1);
  expect(stop).toHaveBeenCalledWith('job-1');
});

it('allows sequential approved actions but never replays the same action ID', async () => {
  const execute = vi.fn(async () => undefined);
  const session = createRunnerSession({ inspect: vi.fn(async () => undefined), install: vi.fn(async () => undefined), start: vi.fn(async () => undefined), stop: vi.fn(async () => undefined), execute });
  await session.dispatch({ id: 'job-1', action: 'inspect' });
  await session.dispatch({ id: 'job-1', action: 'execute', actionId: 'action-1' });
  await session.dispatch({ id: 'job-1', action: 'execute', actionId: 'action-1' });
  await session.dispatch({ id: 'job-1', action: 'execute', actionId: 'action-2' });
  expect(execute).toHaveBeenCalledTimes(2);
  await session.close();
});

it('upgrades a source refresh to a full stop without waiting to start service cancellation', async () => {
  let release!: () => void;
  const preserved = new Promise<void>(resolve => { release = resolve; });
  const stop = vi.fn(async (_id: string, options?: { preserveServices?: boolean }) => { if (options?.preserveServices) await preserved; });
  const session = createRunnerSession({ inspect: async () => {}, install: async () => {}, start: async () => {}, stop });
  await session.dispatch({ id: 'job', action: 'inspect' });
  const refreshing = session.dispatch({ id: 'job', action: 'stop', preserveServices: true });
  await vi.waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
  const stopping = session.dispatch({ id: 'job', action: 'stop' });
  await vi.waitFor(() => expect(stop).toHaveBeenCalledWith('job', { preserveServices: false }));
  release();
  await Promise.all([refreshing, stopping]);
});
