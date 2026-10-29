import { spawn as nodeSpawn } from 'node:child_process';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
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

/** The processes this supervisor can see: pid, parent and resident memory. */
export type ProcessTable = () => { pid: number; ppid: number; rssKb: number }[];
/* v8 ignore start -- reads the real /proc; tests give their own table */
export const readProcesses: ProcessTable = () => readdirSync('/proc').filter((name) => /^\d+$/.test(name)).flatMap((name) => {
  try {
    const stat = readFileSync(`/proc/${name}/stat`, 'utf8');
    const ppid = Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]);
    const rss = /VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${name}/status`, 'utf8'))?.[1];
    return [{ pid: Number(name), ppid, rssKb: Number(rss ?? 0) }];
  } catch { return []; }
});
/* v8 ignore stop */
/** Memory in use by every process below `root` (the whole environment), in bytes. */
export function memoryBelow(root: number, table: ReturnType<ProcessTable>): number {
  const children = new Map<number, number[]>();
  for (const entry of table) children.set(entry.ppid, [...children.get(entry.ppid) ?? [], entry.pid]);
  const rss = new Map(table.map((entry) => [entry.pid, entry.rssKb]));
  let total = 0;
  const pending = [...children.get(root) ?? []];
  for (let pid = pending.pop(); pid !== undefined; pid = pending.pop()) { total += rss.get(pid)! * 1024; pending.push(...children.get(pid) ?? []); }
  return total;
}

export function serveSupervisor(socketPath: string, spawn: typeof nodeSpawn = nodeSpawn, limits: { memoryBytes?: number; intervalMs?: number; table?: ProcessTable; pid?: number } = {}): Server {
  const children = new Map<number, ReturnType<typeof nodeSpawn>>();
  /** Each command runs in its own process group, so stopping it stops everything it started. */
  const stop = (child: ReturnType<typeof nodeSpawn>, signal: NodeJS.Signals) => { try { process.kill(-child.pid!, signal); } catch { child.kill(signal); } };
  let notify: (message: string) => void = () => undefined;
  // The environment's memory limit: over it, everything the environment runs is stopped and told why.
  const watchdog = limits.memoryBytes ? setInterval(() => {
    if (memoryBelow(limits.pid ?? process.pid, (limits.table ?? readProcesses)()) <= limits.memoryBytes!) return;
    notify(`\n[Arzov Org] Stopped: this environment used more than ${Math.round(limits.memoryBytes! / 2 ** 30)} GB of memory.\n`);
    for (const child of children.values()) stop(child, 'SIGKILL');
  }, limits.intervalMs ?? 2000) : undefined;
  watchdog?.unref();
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
        if (request.op === 'kill') { const child = children.get(request.target); if (child) stop(child, request.signal ?? 'SIGTERM'); continue; }
        if (request.op !== 'spawn') continue;
        const child = spawn(request.command, request.args, { cwd: request.cwd, env: request.env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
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
    notify = (message) => { for (const id of children.keys()) send({ id, event: 'stderr', data: message }); };
    connection.on('close', () => { for (const child of children.values()) stop(child, 'SIGKILL'); });
  });
  rmSync(socketPath, { force: true });
  server.listen(socketPath);
  server.on('close', () => clearInterval(watchdog));
  return server;
}

/* v8 ignore next 2 -- the process entry point, started inside the sandbox */
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) serveSupervisor(process.argv[2]!, nodeSpawn, { memoryBytes: Number(process.argv[3]) || undefined });
