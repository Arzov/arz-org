import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { createConnection, type Socket } from 'node:net';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import type { SpawnProcess } from '../../runner/src/claude.ts';
import { sandboxed } from '../../runner/src/sandbox.ts';
import type { Isolation } from './environments.ts';
import type { SupervisorEvent, SupervisorRequest } from './supervisor.ts';

/** pasta's private network: its own loopback, the internet, and no ports forwarded in or out. */
export const PASTA_FLAGS = ['--config-net', '--quiet', '--tcp-ports', 'none', '--udp-ports', 'none', '--tcp-ns', 'none', '--udp-ns', 'none', '--no-map-gw'];

/**
 * Starts one environment's isolation: bubblewrap (its own view of the files: only its worktree and folder), inside it pasta
 * (a private network with internet), inside that the supervisor, which starts the environment's commands and services. The
 * runner reaches the supervisor over a short socket path of its own.
 */
export function createIsolator(options: {
  spawn: SpawnProcess; root: string; cache: string;
  /** A folder for the supervisors' sockets, with short paths (Unix sockets allow about 100 characters). */
  sockets: string;
  pasta: string; node: string; supervisor: string; uid: number; gid: number;
  waitMs?: number;
}) {
  const waitMs = options.waitMs ?? 10_000;
  return async (where: { path: string; dir: string; key: string }): Promise<Isolation> => {
    const folder = join(options.sockets, createHash('sha256').update(where.key).digest('hex').slice(0, 16));
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const socketPath = join(folder, 's');
    const invocation = sandboxed({ command: options.pasta, args: [...PASTA_FLAGS, '--', options.node, options.supervisor, socketPath], cwd: where.path, env: { PATH: '/usr/bin:/bin' } }, {
      uid: options.uid, gid: options.gid, home: join(where.dir, 'home'), workspace: where.dir, cwd: where.path,
      hide: [options.root, options.cache, '/tmp'], writable: [where.path, folder], devices: ['/dev/net/tun'],
    });
    const outer = options.spawn(invocation.command, invocation.args, { cwd: where.path, env: invocation.env!, stdio: ['pipe', 'pipe', 'pipe'] });
    let exited = false;
    let said = '';
    outer.stderr.on('data', (chunk: Buffer | string) => { said = (said + chunk.toString()).slice(-2000); });
    outer.stdout.resume();
    outer.stdin.on('error', () => undefined);
    outer.on('error', () => { exited = true; });
    outer.on('close', () => { exited = true; });
    const deadline = Date.now() + waitMs;
    let connection: Socket | undefined;
    while (!connection) {
      if (exited || Date.now() > deadline) { outer.kill('SIGKILL'); throw new Error(said.trim() || 'it did not answer in time'); }
      if (existsSync(socketPath)) connection = await new Promise<Socket | undefined>((resolve) => {
        const socket = createConnection(socketPath);
        socket.once('connect', () => resolve(socket));
        socket.once('error', () => resolve(undefined));
      });
      if (!connection) await new Promise((wait) => setTimeout(wait, 50));
    }
    return supervised(connection, () => { outer.kill('SIGTERM'); rmSync(folder, { recursive: true, force: true }); });
  };
}

/** The runner's side of a supervisor connection, shaped like starting a local process. */
export function supervised(connection: Socket, stop: () => void): Isolation {
  let next = 0;
  const processes = new Map<number, EventEmitter & { stdout: PassThrough; stderr: PassThrough }>();
  const probes = new Map<number, (open: boolean) => void>();
  const send = (request: SupervisorRequest) => { if (connection.writable) connection.write(`${JSON.stringify(request)}\n`); };
  // A supervisor that ended mid-write must never take the workspace down with an unhandled error.
  connection.on('error', () => undefined);
  let buffer = '';
  connection.setEncoding('utf8');
  connection.on('data', (chunk: string) => {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop()!;
    for (const line of lines) {
      const event = JSON.parse(line) as SupervisorEvent;
      if (event.event === 'probe') { probes.get(event.id)?.(event.open); probes.delete(event.id); continue; }
      const child = processes.get(event.id);
      if (!child) continue;
      if (event.event === 'stdout' || event.event === 'stderr') child[event.event].write(event.data);
      else { processes.delete(event.id); child.stdout.end(); child.stderr.end(); child.emit(event.event, event.event === 'close' ? event.code : new Error('spawn failed')); }
    }
  });
  // The supervisor (the whole environment) is gone: what was running there ended.
  connection.on('close', () => {
    for (const child of processes.values()) child.emit('close', null);
    processes.clear();
    for (const answer of probes.values()) answer(false);
    probes.clear();
  });
  const spawn = ((command: string, args: string[], spawned: { cwd: string; env: Record<string, string> }) => {
    const id = ++next;
    const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: (signal: NodeJS.Signals) => send({ id: ++next, op: 'kill', target: id, signal }) });
    processes.set(id, child);
    send({ id, op: 'spawn', command, args, cwd: spawned.cwd, env: spawned.env });
    return child;
  }) as unknown as SpawnProcess;
  return {
    spawn,
    listening: (port) => new Promise((resolve) => {
      if (!connection.writable) return resolve(false);
      const id = ++next;
      probes.set(id, resolve);
      send({ id, op: 'probe', port });
    }),
    close: () => { connection.destroy(); stop(); },
  };
}
