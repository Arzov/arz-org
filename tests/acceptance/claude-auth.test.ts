import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { createClaudeAuth } from '../../packages/runner/src/claude-auth.ts';
import type { SpawnProcess } from '../../packages/runner/src/claude.ts';

// Shapes observed from `claude auth status --json` and `claude auth login` in the container (2.1.296).
const loggedOut = { loggedIn: false, authMethod: 'none', apiProvider: 'firstParty', configDirectory: '/home/node/.claude' };
const loggedIn = { loggedIn: true, authMethod: 'claude.ai', apiProvider: 'firstParty', email: 'owner@aurora.example', orgName: 'Aurora', subscriptionType: 'pro', orgId: 'private' };
const url = 'https://claude.com/cai/oauth/authorize?code=true&client_id=synthetic&state=synthetic';

function child() {
  return Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() });
}
type Child = ReturnType<typeof child>;

function harness(script: (args: string[], process: Child) => void) {
  const spawned: { args: string[]; process: Child }[] = [];
  const spawn = vi.fn((_command: string, args: string[]) => {
    const process = child();
    spawned.push({ args, process });
    queueMicrotask(() => script(args, process));
    return process;
  }) as unknown as SpawnProcess;
  return { spawned, spawn };
}
const finish = (process: Child, output: unknown, code = 0) => { process.stdout.end(typeof output === 'string' ? output : JSON.stringify(output)); process.emit('close', code); };

describe('Claude Code login management', () => {
  it('reports status from JSON even when the CLI exits 1 while logged out, without exposing org ids', async () => {
    let state: object = loggedOut;
    const { spawn, spawned } = harness((_args, process) => finish(process, state, state === loggedOut ? 1 : 0));
    const auth = createClaudeAuth({ spawn, env: { PATH: '/bin', ZORG_AUTH_SECRET: 'x' } });
    expect(await auth.status()).toEqual({ available: true, loggedIn: false, authMethod: 'none', email: null, subscriptionType: null, loginPending: false });
    state = loggedIn;
    expect(await auth.status()).toEqual({ available: true, loggedIn: true, authMethod: 'claude.ai', email: 'owner@aurora.example', subscriptionType: 'pro', loginPending: false });
    expect(spawned[0]!.args).toEqual(['auth', 'status', '--json']);
    expect(spawn).toHaveBeenCalledWith('claude', ['auth', 'status', '--json'], expect.objectContaining({ env: { PATH: '/bin' } }));
  });

  it('reports a missing CLI and unreadable status output', async () => {
    const missing = createClaudeAuth({ env: {}, spawn: harness((_args, process) => process.emit('error', Object.assign(new Error('ENOENT'), { code: 'ENOENT' }))).spawn });
    expect(await missing.status()).toMatchObject({ available: false, loggedIn: false });
    const garbled = createClaudeAuth({ env: {}, spawn: harness((_args, process) => finish(process, 'not json', 0)).spawn });
    await expect(garbled.status()).rejects.toThrow('Unreadable Claude Code status');
  });

  it('captures the authorization URL, reuses a pending login, and completes with the pasted code', async () => {
    const written: string[] = [];
    const { spawn, spawned } = harness((args, process) => {
      if (args[1] === 'status') return finish(process, loggedIn);
      process.stdout.write('Opening browser to sign in…\nIf the browser didn\'t open, visit: ');
      process.stdout.write(`${url}\nPaste code here if prompted > `);
      process.stdin.on('data', (chunk) => { written.push(String(chunk)); finish(process, '\nLogin successful.\n'); });
    });
    const auth = createClaudeAuth({ spawn, env: {} });
    expect(await auth.startLogin()).toEqual({ url });
    expect(await auth.startLogin()).toEqual({ url });
    expect(spawned.filter((entry) => entry.args[1] === 'login')).toHaveLength(1);
    expect(spawned[0]!.args).toEqual(['auth', 'login', '--claudeai']);
    expect((await auth.status()).loginPending).toBe(true);
    expect(await auth.submitCode('  synthetic-code#synthetic-state  ')).toMatchObject({ loggedIn: true });
    expect(written).toEqual(['synthetic-code#synthetic-state\n']);
    expect((await auth.status()).loginPending).toBe(false);
  });

  it('rejects unsafe or unexpected codes and reports a failed exchange', async () => {
    const { spawn } = harness((args, process) => {
      if (args[1] === 'status') return finish(process, loggedOut, 1);
      process.stdout.write(`visit: ${url}\n`);
      process.stdin.on('data', () => finish(process, 'OAuth error: invalid code', 1));
    });
    const auth = createClaudeAuth({ spawn, env: {} });
    await expect(auth.submitCode('code')).rejects.toThrow('No Claude login is in progress');
    await auth.startLogin();
    for (const code of ['', 'no-separator', 'two words#x', 'line\nbreak#x', `${'x'.repeat(2049)}#x`]) await expect(auth.submitCode(code)).rejects.toThrow('Invalid authorization code');
    await expect(auth.submitCode('bad#code')).rejects.toThrow('Claude login failed');
    expect((await auth.status()).loginPending).toBe(false);
  });

  it('fails when the login exits before printing a URL, and cancels or times out pending logins', async () => {
    const early = createClaudeAuth({ env: {}, spawn: harness((_args, process) => finish(process, 'error', 1)).spawn });
    await expect(early.startLogin()).rejects.toThrow('Claude login could not start');
    const absent = createClaudeAuth({ env: {}, spawn: harness((_args, process) => process.emit('error', Object.assign(new Error('x'), { code: 'ENOENT' }))).spawn });
    await expect(absent.startLogin()).rejects.toThrow('Claude login could not start');

    const pending = harness((args, process) => { if (args[1] === 'login') process.stdout.write(`${url}\n`); });
    const auth = createClaudeAuth({ env: {}, spawn: pending.spawn, timeoutMs: 1000 });
    await auth.startLogin();
    auth.cancel();
    expect(pending.spawned[0]!.process.kill).toHaveBeenCalledWith('SIGTERM');
    await expect(auth.submitCode('code')).rejects.toThrow('No Claude login is in progress');
    auth.cancel();

    vi.useFakeTimers();
    try {
      await auth.startLogin();
      vi.advanceTimersByTime(1000);
      expect(pending.spawned[1]!.process.kill).toHaveBeenCalledWith('SIGTERM');
      await expect(auth.submitCode('code')).rejects.toThrow('No Claude login is in progress');
    } finally { vi.useRealTimers(); }
  });

  it('logs out through the CLI and returns the new status', async () => {
    const { spawn, spawned } = harness((args, process) => finish(process, args[1] === 'status' ? loggedOut : 'Logged out', args[1] === 'status' ? 1 : 0));
    const status = await createClaudeAuth({ spawn, env: {} }).logout();
    expect(spawned.map((entry) => entry.args[1])).toEqual(['logout', 'status']);
    expect(status.loggedIn).toBe(false);
  });
});
