import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { createCommandRunner } from '../../packages/runner/src/command.ts';
import { createProcessRunner, type SpawnProcess } from '../../packages/runner/src/claude.ts';
import { githubLogin } from '../../packages/runner/src/device-login.ts';

/** A CLI that exits before reading its input: writing to it fails with EPIPE, which must never crash the server. */
function exitsEarly() {
  const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() });
  queueMicrotask(() => {
    child.stdin.emit('error', Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }));
    child.stdout.end('');
    child.emit('close', 1);
  });
  return child;
}
const spawn = vi.fn(() => exitsEarly()) as unknown as SpawnProcess;

describe('a CLI that exits before reading its input never takes the server down', () => {
  it('short commands resolve with the exit code', async () => {
    expect(await createCommandRunner({ spawn, env: {} })('claude', ['-p', '/usage'], { stdin: 'input' })).toEqual({ code: 1, stdout: '', stderr: '' });
    expect(await createCommandRunner({ spawn, env: {} })('codex', ['app-server'], { stdin: 'x', until: () => false })).toMatchObject({ code: 1 });
  });

  it('agent runs end as a failed run', async () => {
    const outcome = await createProcessRunner({ spawn, env: {} }).run({ invocation: { command: 'claude', args: [], cwd: '/' }, prompt: 'hi', onEvent: () => undefined });
    expect(outcome.exitCode).toBe(1);
  });

  it('device sign-ins report that they could not start', async () => {
    await expect(githubLogin({ spawn, env: {} }).start()).rejects.toThrow(/could not start/);
  });
});
