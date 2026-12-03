import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpawnProcess } from '../../packages/runner/src/claude.ts';
import type { CommandRunner } from '../../packages/runner/src/command.ts';
import { createEnvironments, EnvironmentError } from '../../packages/workspace/src/environments.ts';

let directory: string;
let root: string;
const owner = { organization: 'ACM', person: 'ada' };
const worktree = () => join(root, 'ACM', 'ada', 'acme', 'web', 'abcd1234');
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'aur-env-'));
  root = join(directory, 'workspaces');
  await mkdir(worktree(), { recursive: true });
});
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

/** A pretend bubblewrap: the inner `sh -c` command decides what happens; services keep running until stopped. */
function fakes(behaviour: (command: string, env: Record<string, string>) => { code?: number; output?: string; service?: boolean; listens?: boolean; hang?: boolean } = () => ({})) {
  const seen: { command: string; env: Record<string, string>; args: string[] }[] = [];
  const listening = new Set<number>();
  const spawn = vi.fn((_command: string, args: string[], spawned: { env: Record<string, string> }) => {
    const command = args[args.indexOf('--') + 3]!;
    seen.push({ command, env: spawned.env, args });
    const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn(() => { queueMicrotask(() => child.emit('close', null)); }) });
    const plan = behaviour(command, spawned.env);
    queueMicrotask(() => {
      if (plan.service) { if (plan.listens !== false) listening.add(Number(spawned.env.PORT)); if (plan.output) child.stdout.write(plan.output); if (plan.code !== undefined) child.emit('close', plan.code); return; }
      if (plan.hang) return;
      child.stdout.write(plan.output ?? '');
      child.emit('close', plan.code ?? 0);
    });
    return child;
  }) as unknown as SpawnProcess & ReturnType<typeof vi.fn>;
  const run = vi.fn<CommandRunner>(async () => ({ code: 0, stdout: 'installed', stderr: '' }));
  let next = 30000;
  let clock = 0;
  const environments = createEnvironments({
    root, cache: join(directory, 'cache'), platform: 'linux-64', pixi: '/opt/pixi', run, spawn, uid: 1000, gid: 1000,
    freePort: async () => next++, listening: async (port) => listening.has(port), now: () => new Date(clock), idleMs: 1000, startMs: 300, privateProcesses: true,
  });
  return { environments, spawn, run, seen, tick: (ms: number) => { clock += ms; } };
}
const postgres = { name: 'postgres', setup: 'initdb -D "$SERVICE_DIR"', start: 'postgres -D "$SERVICE_DIR" -p "$PORT"' };

describe('environments to build and test a worktree, prepared by the agent', () => {
  it('installs packages, starts services on their own ports, runs setup, and runs commands with all of it, sandboxed', async () => {
    const { environments, run, seen } = fakes((command) => command.startsWith('postgres') ? { service: true } : command === 'npm test' ? { output: '12 passing' } : {});
    const ready = await environments.up(owner, worktree(), { packages: [{ name: 'nodejs', version: '22.*' }, { name: 'postgresql', version: '16.*' }], services: [postgres], setup: ['npm ci'], env: { NODE_ENV: 'test' } });
    const dir = join(root, 'ACM', 'ada', '.environments', 'abcd1234');
    expect(readFileSync(join(dir, 'pixi.toml'), 'utf8')).toContain('"postgresql" = "16.*"');
    expect(run).toHaveBeenCalledWith('/opt/pixi', ['install', '--manifest-path', join(dir, 'pixi.toml')]);
    expect(ready).toMatchObject({ id: 'abcd1234', services: [{ name: 'postgres', port: 30000, running: true }], env: { PORT_POSTGRES: '30000', NODE_ENV: 'test' }, setup: [{ exitCode: 0 }] });
    // Nothing is written into the repository: everything lives in the environment folder.
    expect(existsSync(join(worktree(), 'pixi.toml'))).toBe(false);
    const printed: string[] = [];
    const result = await environments.exec(owner, worktree(), 'npm test', undefined, (text) => printed.push(text));
    expect(result).toMatchObject({ exitCode: 0, output: '12 passing', timedOut: false });
    expect(printed.join('')).toContain('12 passing');
    const last = seen.at(-1)!;
    expect(last.env).toMatchObject({ PATH: `${join(dir, '.pixi', 'envs', 'default', 'bin')}:/usr/bin:/bin`, PORT_POSTGRES: '30000', NODE_ENV: 'test', HOME: join(dir, 'home') });
    // Every command runs in bubblewrap: all worktrees hidden, only this one and its environment back, writable.
    expect(last.args).toEqual(expect.arrayContaining(['--tmpfs', root, '--bind', worktree(), worktree(), '--bind', dir, dir]));
    // ...and with its own process numbers, so no other environment's processes are visible or reachable.
    expect(last.args).toEqual(expect.arrayContaining(['--unshare-pid', '--proc', '/proc']));
    // The service's setup ran once, before it first started, with its own data folder and port.
    const initdb = seen.find((entry) => entry.command.startsWith('initdb'))!;
    expect(initdb.env).toMatchObject({ PORT: '30000', SERVICE_DIR: join(dir, 'services', 'postgres', 'data') });
    await environments.up(owner, worktree(), { packages: [{ name: 'postgresql' }], services: [postgres] });
    expect(seen.filter((entry) => entry.command.startsWith('initdb'))).toHaveLength(1);
  });

  it('lists, stops and removes environments, and stops idle ones on a sweep', async () => {
    const { environments, tick } = fakes((command) => command.startsWith('postgres') ? { service: true } : {});
    expect(environments.list(owner)).toEqual([]);
    await environments.up(owner, worktree(), { services: [postgres] });
    expect(environments.list(owner)).toMatchObject([{ id: 'abcd1234', services: [{ name: 'postgres', running: true }] }]);
    tick(500);
    expect(environments.sweep()).toEqual([]);
    tick(1000);
    expect(environments.sweep()).toEqual(['ACM/ada/abcd1234']);
    // Remembered on disk, not running.
    expect(environments.list(owner)).toMatchObject([{ id: 'abcd1234', services: [{ name: 'postgres', running: false }], lastUsedAt: '' }]);
    await expect(environments.exec(owner, worktree(), 'npm test')).rejects.toMatchObject({ statusCode: 409 });
    await environments.up(owner, worktree(), {});
    expect(await environments.down(owner, worktree())).toEqual({ stopped: true, removed: false });
    expect(await environments.down(owner, worktree(), true)).toEqual({ stopped: false, removed: true });
    expect(environments.list(owner)).toEqual([]);
  });

  it('says why preparing failed: the installer, a service that never listens or exits, a failed service setup, a failed setup command', async () => {
    const missing = fakes();
    missing.run.mockResolvedValueOnce(null);
    await expect(missing.environments.up(owner, worktree(), { packages: [{ name: 'nodejs' }] })).rejects.toMatchObject({ statusCode: 503 });
    const refused = fakes();
    refused.run.mockResolvedValueOnce({ code: 1, stdout: '', stderr: 'No candidates were found for nodejs ==99' });
    await expect(refused.environments.up(owner, worktree(), { packages: [{ name: 'nodejs', version: '99' }] })).rejects.toThrow(/No candidates were found/);
    // A failed service setup comes first: once it succeeds it is not run again for that environment.
    await expect(fakes((command) => command.startsWith('initdb') ? { code: 1, output: 'initdb: cannot' } : {}).environments.up(owner, worktree(), { services: [postgres] }))
      .rejects.toThrow(/Setting up postgres failed \(exit 1\):\ninitdb: cannot/);
    await expect(fakes((command) => command.startsWith('postgres') ? { service: true, listens: false } : {}).environments.up(owner, worktree(), { services: [postgres] }))
      .rejects.toThrow(/did not start listening/);
    await expect(fakes((command) => command.startsWith('postgres') ? { service: true, listens: false, code: 1, output: 'FATAL: bad option' } : {}).environments.up(owner, worktree(), { services: [postgres] }))
      .rejects.toThrow(/exited:\nFATAL: bad option/);
    const setup = await fakes((command) => command === 'npm ci' ? { code: 1, output: 'ERR! lockfile' } : {}).environments.up(owner, worktree(), { setup: ['npm ci', 'npm run build'] });
    expect(setup.setup).toEqual([expect.objectContaining({ exitCode: 1, output: 'ERR! lockfile' })]);
  });

  it('stops a command that runs too long, and reports a sandbox that cannot start', async () => {
    const slow = fakes((command) => command === 'sleep' ? { hang: true } : {});
    await slow.environments.up(owner, worktree(), {});
    expect(await slow.environments.exec(owner, worktree(), 'sleep', 1)).toMatchObject({ timedOut: true, exitCode: null });
    const broken = fakes();
    await broken.environments.up(owner, worktree(), {});
    broken.spawn.mockImplementationOnce(() => {
      const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() });
      queueMicrotask(() => child.emit('error', new Error('ENOENT')));
      return child;
    });
    expect(await broken.environments.exec(owner, worktree(), 'npm test')).toMatchObject({ exitCode: null, output: 'The sandbox could not start.' });
  });

  it('only works on the person\'s own worktrees in that organization, and refuses bad input', async () => {
    const { environments } = fakes();
    for (const bad of [{ organization: 'acm', person: 'ada' }, { organization: 'ACM', person: '../x' }]) {
      expect(() => environments.list(bad)).toThrow(EnvironmentError);
    }
    await expect(environments.up(owner, join(root, 'ACM', 'grace', 'acme', 'web', 'abcd1234'), {})).rejects.toThrow(/not one of your worktrees/);
    await expect(environments.up(owner, join(root, 'ACM', 'ada', 'acme', 'web', 'not-an-id'), {})).rejects.toThrow(/not one of your worktrees/);
    await expect(environments.up(owner, join(root, 'ACM', 'ada', 'acme', 'web', 'deadbeef'), {})).rejects.toThrow(/does not exist/);
    await expect(environments.up(owner, worktree(), { packages: [{ name: 'Bad Name' }] })).rejects.toThrow(/Invalid environment: packages.0.name/);
    await expect(environments.exec(owner, worktree(), '  ')).rejects.toThrow(/command of up to 4000/);
    await expect(environments.down(owner, '/etc/abcd1234')).rejects.toThrow(/not one of your worktrees/);
  });

  it('works with its default clock and timings, and reports an install failure that printed only to stdout', async () => {
    const environments = createEnvironments({ root, cache: join(directory, 'cache'), platform: 'linux-64', pixi: '/opt/pixi', uid: 1000, gid: 1000,
      run: async () => ({ code: 1, stdout: 'solve failed' }), spawn: (() => { throw new Error('unused'); }) as never, freePort: async () => 1, listening: async () => true });
    expect(environments.list(owner)).toEqual([]);
    expect(environments.sweep()).toEqual([]);
    await expect(environments.up(owner, worktree(), { packages: [{ name: 'nodejs' }] })).rejects.toThrow(/Installing the packages failed:\nsolve failed/);
  });

  it('keeps under the disk quota by removing environments nobody uses, oldest first, and says so when that is not enough', async () => {
    const { utimesSync, mkdirSync: make } = await import('node:fs');
    const envs = join(root, 'ACM', 'grace', '.environments');
    for (const [id, age] of [['00000001', 300], ['00000002', 100]] as const) {
      make(join(envs, id), { recursive: true });
      utimesSync(join(envs, id), new Date(Date.now() - age * 1000), new Date(Date.now() - age * 1000));
    }
    make(join(root, 'ACM', 'grace', 'notes'), { recursive: true });
    const { writeFileSync: write } = await import('node:fs');
    write(join(root, 'ACM', 'stray'), '');
    const sizes: Record<string, number> = { [join(envs, '00000001')]: 30, [join(envs, '00000002')]: 30 };
    let total = 100;
    const usage = vi.fn(async (paths: string[]) => paths.length === 2 ? total : sizes[paths[0]!] ?? 0);
    const make_ = (quota: number) => createEnvironments({ root, cache: join(directory, 'cache'), platform: 'linux-64', pixi: 'pixi', uid: 1000, gid: 1000,
      run: async () => ({ code: 0, stdout: '' }), spawn: fakes().spawn, freePort: async () => 1, listening: async () => true, disk: { quotaBytes: quota, usage } });
    // 100 used, 80 allowed: the oldest unused environment (30) goes, which is enough.
    await make_(80).up(owner, worktree(), {});
    expect(existsSync(join(envs, '00000001'))).toBe(false);
    expect(existsSync(join(envs, '00000002'))).toBe(true);
    // Still over even after removing every unused environment: refused, with what to do.
    total = 100;
    await expect(make_(10).up(owner, worktree(), {})).rejects.toThrow(/out of disk space \(0 GB of 0 GB\)\. Remove worktrees or environments/);
    // Under the quota, nothing is touched.
    total = 1;
    await make_(80).up(owner, worktree(), {});
    // A stray file next to the organizations is not an environment; removing the last unused one can be just enough.
    write(join(root, 'README'), '');
    make(join(envs, '00000002'), { recursive: true });
    total = 100;
    await make_(75).up(owner, worktree(), {});
    expect(existsSync(join(envs, '00000002'))).toBe(false);
    // The whole spec can be wrong, not only one field.
    await expect(make_(80).up(owner, worktree(), { unknown: true })).rejects.toThrow(/Invalid environment: spec:/);
  });
});
