import { spawn as nodeSpawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { createConnection, createServer, type Server, type Socket } from 'node:net';
import { pathToFileURL } from 'node:url';

/**
 * Runs inside one environment's sandbox and private network: it starts that environment's commands and services, so all
 * of them share the same files and the same loopback, and nothing outside sees them. The runner talks to it over a Unix
 * socket, one JSON message per line.
 */
export type SupervisorRequest =
  | { id: number; op: 'spawn'; command: string; args: string[]; cwd: string; env: Record<string, string> }
  | { id: number; op: 'kill'; target: number; signal?: NodeJS.Signals }
  | { id: number; op: 'probe'; port: number };
export type SupervisorEvent =
  | { id: number; event: 'stdout' | 'stderr'; data: string }
  | { id: number; event: 'close'; code: number | null }
  | { id: number; event: 'error' }
  | { id: number; event: 'probe'; open: boolean };

/** Whether something listens on a port of this environment's own loopback. */
const probe = (port: number) => new Promise<boolean>((resolve) => {
  const socket = createConnection({ host: '127.0.0.1', port });
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('error', () => resolve(false));
});

export function serveSupervisor(socketPath: string, spawn: typeof nodeSpawn = nodeSpawn): Server {
  const children = new Map<number, ReturnType<typeof nodeSpawn>>();
  const server = createServer((connection: Socket) => {
    const send = (event: SupervisorEvent) => { if (connection.writable) connection.write(`${JSON.stringify(event)}\n`); };
    // A runner that went away mid-write must never take the environment's supervisor down with an unhandled error.
    connection.on('error', () => undefined);
    let buffer = '';
    connection.setEncoding('utf8');
    connection.on('data', (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split('\n');
      buffer = lines.pop()!;
      for (const line of lines) {
        let request: SupervisorRequest;
        try { request = JSON.parse(line) as SupervisorRequest; } catch { continue; }
        if (request.op === 'probe') { void probe(request.port).then((open) => send({ id: request.id, event: 'probe', open })); continue; }
        if (request.op === 'kill') { children.get(request.target)?.kill(request.signal ?? 'SIGTERM'); continue; }
        if (request.op !== 'spawn') continue;
        const child = spawn(request.command, request.args, { cwd: request.cwd, env: request.env, stdio: ['ignore', 'pipe', 'pipe'] });
        children.set(request.id, child);
        child.stdout!.setEncoding('utf8');
        child.stderr!.setEncoding('utf8');
        child.stdout!.on('data', (data: string) => send({ id: request.id, event: 'stdout', data }));
        child.stderr!.on('data', (data: string) => send({ id: request.id, event: 'stderr', data }));
        child.on('error', () => { children.delete(request.id); send({ id: request.id, event: 'error' }); });
        child.on('close', (code) => { children.delete(request.id); send({ id: request.id, event: 'close', code }); });
      }
    });
    // The runner went away: nothing of this environment keeps running.
    connection.on('close', () => { for (const child of children.values()) child.kill('SIGKILL'); });
  });
  rmSync(socketPath, { force: true });
  server.listen(socketPath);
  return server;
}

/* v8 ignore next 2 -- the process entry point, started inside the sandbox */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) serveSupervisor(process.argv[2]!);
