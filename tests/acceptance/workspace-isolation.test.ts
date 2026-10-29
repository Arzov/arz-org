import { EventEmitter } from 'node:events';
import { realpathSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createConnection, createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpawnProcess } from '../../packages/runner/src/claude.ts';
import { createEnvironments, type Isolation } from '../../packages/workspace/src/environments.ts';
import { createIsolator, PASTA_FLAGS, supervised } from '../../packages/workspace/src/isolation.ts';
import { memoryBelow, serveSupervisor } from '../../packages/workspace/src/supervisor.ts';

let directory: string;
const servers: Server[] = [];
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'arz-iso-')); });
afterEach(async () => {
  for (const server of servers.splice(0)) await new Promise((done) => server.close(done));
  await rm(directory, { recursive: true, force: true });
});
const connect = (path: string) => new Promise<ReturnType<typeof createConnection>>((resolve) => { const socket = createConnection(path); socket.once('connect', () => resolve(socket)); });
async function supervisor() {
  const path = join(directory, 's');
  servers.push(serveSupervisor(path));
  await new Promise((wait) => setTimeout(wait, 50));
  return path;
}
const run = (isolation: Isolation, command: string) => new Promise<{ code: number | null; out: string; err: string }>((done) => {
  const child = isolation.spawn('sh', ['-c', command], { cwd: directory, env: { PATH: process.env.PATH!, NAME: 'env' }, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = ''; let err = '';
  child.stdout.on('data', (chunk) => { out += chunk; });
  child.stderr.on('data', (chunk) => { err += chunk; });
  child.on('close', (code) => done({ code, out, err }));
});

describe('one environment, one sandbox and private network, with a supervisor inside', () => {
  it('starts commands with their folder and variables, streams their output and exit code, probes ports and stops what it started', async () => {
    const stop = vi.fn();
    const isolation = supervised(await connect(await supervisor()), stop);
    expect(await run(isolation, 'echo "hi $NAME from $(pwd)"; echo oops >&2; exit 3')).toEqual({ code: 3, out: `hi env from ${realpathSync(directory)}\n`, err: 'oops\n' });
    const listener = createServer().listen(0, '127.0.0.1');
    await new Promise((wait) => listener.once('listening', wait));
    expect(await isolation.listening((listener.address() as { port: number }).port)).toBe(true);
    listener.close();
    expect(await isolation.listening(1)).toBe(false);
    const long = isolation.spawn('sh', ['-c', 'sleep 30'], { cwd: directory, env: { PATH: process.env.PATH! }, stdio: ['pipe', 'pipe', 'pipe'] });
    const ended = new Promise((done) => long.on('close', done));
    long.kill('SIGTERM');
    expect(await ended).toBeNull();
    const missing = isolation.spawn('/nonexistent/command', [], { cwd: directory, env: {}, stdio: ['pipe', 'pipe', 'pipe'] });
    expect(await new Promise((done) => missing.on('error', done))).toBeInstanceOf(Error);
    isolation.close();
    expect(stop).toHaveBeenCalled();
    expect(await isolation.listening(1)).toBe(false);
  });

  it('ends everything still running when the connection goes away, and ignores lines it cannot read', async () => {
    const path = await supervisor();
    const socket = await connect(path);
    socket.write('not json\n');
    const isolation = supervised(socket, () => undefined);
    const long = isolation.spawn('sh', ['-c', 'sleep 30'], { cwd: directory, env: { PATH: process.env.PATH! }, stdio: ['pipe', 'pipe', 'pipe'] });
    const pendingProbe = new Promise((done) => { void isolation.listening(65000).then(done); });
    const ended = new Promise((done) => long.on('close', done));
    socket.destroy();
    expect(await ended).toBeNull();
    expect(await pendingProbe).toBe(false);
    // Unknown requests are ignored by the supervisor.
    const raw = await connect(path);
    raw.write(`${JSON.stringify({ id: 1, op: 'nope' })}\n`);
    raw.destroy();
  });

  it('wraps pasta and the supervisor in the environment\'s sandbox, with the network tunnel, and says why it did not start', async () => {
    const seen: string[][] = [];
    const worktree = join(directory, 'w', 'ACM', 'ada', 'acme', 'web', 'abcd1234');
    await mkdir(worktree, { recursive: true });
    const starts = ((_command: string, args: string[]) => {
      seen.push(args);
      const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() });
      // The real outer process ends with the supervisor listening on the socket it was given.
      servers.push(serveSupervisor(args.at(-1)!));
      return child;
    }) as unknown as SpawnProcess;
    const isolator = createIsolator({ spawn: starts, root: join(directory, 'w'), cache: join(directory, 'tools'), sockets: join(directory, 'ns'), pasta: '/usr/bin/pasta', node: '/usr/local/bin/node', supervisor: '/app/sup.ts', uid: 1000, gid: 1000, privateProcesses: true });
    const isolation = await isolator({ path: worktree, dir: join(directory, 'env'), key: 'ACM/ada/abcd1234' });
    const args = seen[0]!;
    expect(args).toEqual(expect.arrayContaining(['--dev-bind', '/dev/net/tun', '/dev/net/tun', '--bind', worktree, worktree]));
    // Its own process numbers: an environment cannot see or signal another's processes.
    expect(args).toEqual(expect.arrayContaining(['--unshare-pid', '--proc', '/proc']));
    expect(args.slice(args.indexOf('--') + 1, args.indexOf('--') + 2 + PASTA_FLAGS.length)).toEqual(['/usr/bin/pasta', ...PASTA_FLAGS]);
    expect(args).toEqual(expect.arrayContaining(['/usr/local/bin/node', '/app/sup.ts']));
    expect((await run(isolation, 'echo inside')).out).toBe('inside\n');
    isolation.close();

    const failing = createIsolator({ spawn: ((() => {
      const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() });
      queueMicrotask(() => { child.stderr.write('Failed to open tun socket in namespace\n'); child.emit('close', 1); });
      return child;
    }) as unknown as SpawnProcess), root: directory, cache: directory, sockets: join(directory, 'ns2'), pasta: 'pasta', node: 'node', supervisor: 's', uid: 1, gid: 1 });
    await expect(failing({ path: worktree, dir: join(directory, 'env'), key: 'k' })).rejects.toThrow('Failed to open tun socket in namespace');
    const silent = createIsolator({ spawn: ((() => Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() })) as unknown as SpawnProcess),
      root: directory, cache: directory, sockets: join(directory, 'ns3'), pasta: 'pasta', node: 'node', supervisor: 's', uid: 1, gid: 1, waitMs: 100 });
    await expect(silent({ path: worktree, dir: join(directory, 'env'), key: 'k' })).rejects.toThrow('it did not answer in time');
  });

  it('runs an environment\'s services, setup and commands inside its isolation, and closes it when the environment stops', async () => {
    const root = join(directory, 'workspaces');
    const worktree = join(root, 'ACM', 'ada', 'acme', 'web', 'abcd1234');
    await mkdir(worktree, { recursive: true });
    const commands: string[] = [];
    const closed = vi.fn();
    const listening = new Set<number>();
    const isolation: Isolation = {
      spawn: ((command: string, args: string[], spawned: { env: Record<string, string> }) => {
        commands.push(`${command} ${args.join(' ')}`);
        const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn(() => child.emit('close', null)) });
        if (args[1]!.startsWith('postgres')) listening.add(Number(spawned.env.PORT));
        else queueMicrotask(() => { child.stdout.write('done'); child.emit('close', 0); });
        return child;
      }) as unknown as SpawnProcess,
      listening: async (port) => listening.has(port),
      close: closed,
    };
    const outside = vi.fn();
    let fail = false;
    const environments = createEnvironments({ root, cache: join(directory, 'cache'), platform: 'linux-64', pixi: 'pixi', run: async () => ({ code: 0, stdout: '' }), spawn: outside as never,
      freePort: async () => 40000, listening: async () => false, uid: 1000, gid: 1000,
      isolate: async () => { if (fail) throw new Error('no tun device'); return isolation; } });
    const owner = { organization: 'ACM', person: 'ada' };
    await environments.up(owner, worktree, { services: [{ name: 'postgres', start: 'postgres -p "$PORT"' }], setup: ['npm ci'] });
    expect(await environments.exec(owner, worktree, 'npm test')).toMatchObject({ exitCode: 0, output: 'done' });
    // Inside the isolation commands run as they are: the sandbox already wraps the whole environment.
    expect(commands).toEqual(['sh -c postgres -p "$PORT"', 'sh -c npm ci', 'sh -c npm test']);
    expect(outside).not.toHaveBeenCalled();
    await environments.down(owner, worktree);
    expect(closed).toHaveBeenCalled();
    fail = true;
    await expect(environments.up(owner, worktree, {})).rejects.toMatchObject({ statusCode: 503, message: "The environment's sandbox could not start: no tun device" });
  });

  it('adds up the memory of everything below the environment, and stops all of it when it goes over the limit', async () => {
    const table = [{ pid: 10, ppid: 1, rssKb: 999 }, { pid: 11, ppid: 10, rssKb: 100 }, { pid: 12, ppid: 11, rssKb: 50 }, { pid: 13, ppid: 10, rssKb: 25 }, { pid: 20, ppid: 2, rssKb: 5000 }];
    // Only the supervisor's descendants count; the supervisor itself and unrelated processes do not.
    expect(memoryBelow(10, table)).toBe(175 * 1024);
    expect(memoryBelow(99, table)).toBe(0);
    const path = join(directory, 'limited');
    servers.push(serveSupervisor(path, undefined, { memoryBytes: 2 ** 30, intervalMs: 20, pid: 1, table: () => [{ pid: 2, ppid: 1, rssKb: 3 * 2 ** 20 }] }));
    await new Promise((wait) => setTimeout(wait, 50));
    const isolation = supervised(await connect(path), () => undefined);
    const outcome = await run(isolation, 'sleep 30');
    expect(outcome.code).toBeNull();
    expect(outcome.err).toContain('[Arzov Org] Stopped: this environment used more than 1 GB of memory.');
    isolation.close();
    // Under the limit, nothing is stopped.
    const calm = join(directory, 'calm');
    servers.push(serveSupervisor(calm, undefined, { memoryBytes: 2 ** 30, intervalMs: 20, pid: 1, table: () => [] }));
    await new Promise((wait) => setTimeout(wait, 50));
    const fine = supervised(await connect(calm), () => undefined);
    expect(await run(fine, 'sleep 0.1; echo fine')).toMatchObject({ code: 0, out: 'fine\n' });
    fine.close();
  });

  it('pins each environment to its share of CPUs and hands the supervisor its memory limit', async () => {
    const worktree = join(directory, 'w', 'ACM', 'ada', 'acme', 'web', 'abcd1234');
    await mkdir(worktree, { recursive: true });
    const seen: string[][] = [];
    const starts = ((command: string, args: string[]) => {
      seen.push([command, ...args]);
      const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() });
      servers.push(serveSupervisor(args.at(-2)!));
      return child;
    }) as unknown as SpawnProcess;
    const isolator = createIsolator({ spawn: starts, root: join(directory, 'w'), cache: join(directory, 'tools'), sockets: join(directory, 'ns'), pasta: '/usr/bin/pasta', node: 'node', supervisor: 'sup.ts', uid: 1000, gid: 1000,
      limits: { taskset: '/usr/bin/taskset', cpus: 2, available: 4, memoryBytes: 4 * 2 ** 30 } });
    const isolation = await isolator({ path: worktree, dir: join(directory, 'env'), key: 'ACM/ada/abcd1234' });
    const inner = seen[0]!.slice(seen[0]!.indexOf('--') + 1);
    expect(inner.slice(0, 2)).toEqual(['/usr/bin/taskset', '-c']);
    expect(inner[2]).toMatch(/^[0-3],[0-3]$/);
    expect(new Set(inner[2]!.split(',')).size).toBe(2);
    expect(inner.at(-1)).toBe(String(4 * 2 ** 30));
    isolation.close();
  });
});
