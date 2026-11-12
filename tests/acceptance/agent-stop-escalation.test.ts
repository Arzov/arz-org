import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { afterEach, expect, it, vi } from 'vitest';
import { createProcessRunner } from '../../packages/runner/src/claude.ts';

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it('does not launch an agent after its stop signal has already arrived', async () => {
  const spawn = vi.fn();
  const controller = new AbortController(); controller.abort();
  const outcome = await createProcessRunner({ spawn }).run({ invocation: { command: 'agent', args: [], cwd: '/work' }, prompt: '', onEvent: vi.fn(), signal: controller.signal });
  expect(spawn).not.toHaveBeenCalled();
  expect(outcome.stopped).toBe(true);
});

it('escalates an unresponsive agent to SIGKILL instead of waiting indefinitely', async () => {
  vi.useFakeTimers();
  const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() });
  const controller = new AbortController();
  const result = createProcessRunner({ spawn: () => child }).run({ invocation: { command: 'agent', args: [], cwd: '/work' }, prompt: '', onEvent: vi.fn(), signal: controller.signal });
  controller.abort();
  expect(child.kill).toHaveBeenCalledWith('SIGTERM');
  await vi.advanceTimersByTimeAsync(2000);
  expect(child.kill).toHaveBeenCalledWith('SIGKILL');
  child.emit('close', null);
  expect((await result).stopped).toBe(true);
});

it.skipIf(process.platform === 'win32')('terminates the delegated process group even when the primary CLI exits first', async () => {
  const kill = vi.spyOn(process, 'kill').mockReturnValue(true);
  const child = Object.assign(new EventEmitter(), { pid: 12345, stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() });
  const controller = new AbortController();
  const result = createProcessRunner({ spawn: () => child }).run({ invocation: { command: 'agent', args: [], cwd: '/work' }, prompt: '', onEvent: vi.fn(), signal: controller.signal });
  controller.abort();
  expect(kill).toHaveBeenCalledWith(-12345, 'SIGTERM');
  child.emit('close', 0);
  expect(kill).toHaveBeenCalledWith(-12345, 'SIGKILL');
  expect((await result).stopped).toBe(true);
});
