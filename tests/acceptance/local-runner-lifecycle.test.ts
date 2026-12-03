import { expect, it, vi } from 'vitest';
import { createDockerLifecycle } from '../../apps/local-runner/src/lifecycle.ts';

it('installs and starts only when separately dispatched, and stops only its own container', async () => {
  const run = vi.fn(async (_args: string[]) => '');
  const copySource = vi.fn(async (_repository: string, _sha: string, _name: string) => undefined);
  const lifecycle = createDockerLifecycle({ run, copySource, allocatePort: async () => 49152 });
  const job = { id: '01234567-89ab-4cde-8fab-0123456789ab', repository: 'Aurora/stl-app', commitSha: 'a'.repeat(40) };
  await lifecycle.install(job);
  expect(copySource).toHaveBeenCalledOnce();
  expect(run.mock.calls.some(([args]) => args.includes('install'))).toBe(true);
  expect(run.mock.calls.some(([args]) => args.includes('vite'))).toBe(false);
  expect(await lifecycle.start(job)).toBe('http://127.0.0.1:49152');
  expect(run.mock.calls.some(([args]) => args.includes('vite'))).toBe(true);
  await lifecycle.stop(job.id);
  const callsAfterStop = run.mock.calls.length;
  await lifecycle.stop('ffffffff-ffff-4fff-8fff-ffffffffffff');
  expect(run.mock.calls.length).toBe(callsAfterStop);
});

it('rejects starting a job that was not installed in this session', async () => {
  const run = vi.fn(async (_args: string[]) => '');
  const lifecycle = createDockerLifecycle({ run, copySource: vi.fn(async () => undefined), allocatePort: async () => 49152 });
  await expect(lifecycle.start({ id: '01234567-89ab-4cde-8fab-0123456789ab', repository: 'Aurora/stl-app', commitSha: 'a'.repeat(40) })).rejects.toThrow();
  expect(run).not.toHaveBeenCalled();
});
