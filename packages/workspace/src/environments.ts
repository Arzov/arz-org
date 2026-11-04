import { createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve, sep } from 'node:path';
import type { SpawnProcess } from '../../runner/src/claude.ts';
import type { CommandRunner } from '../../runner/src/command.ts';
import { sandboxed } from '../../runner/src/sandbox.ts';
import { environmentSpec, manifest, type EnvironmentSpec } from './spec.ts';

export class EnvironmentError extends Error {
  constructor(readonly statusCode: 400 | 404 | 409 | 503, message: string) { super(message); }
}
/** Who an environment belongs to: an organization key and a person; nobody reaches another person's environments. */
export interface Owner { organization: string; person: string }
export interface ServiceState { name: string; port: number; running: boolean }
export interface EnvironmentView {
  worktree: string; id: string; packages: EnvironmentSpec['packages']; services: ServiceState[];
  /** Variables every command gets: the services' ports, plus what the agent set. */
  env: Record<string, string>; lastUsedAt: string;
}
export interface ExecResult { exitCode: number | null; output: string; timedOut: boolean; durationMs: number }
/** One environment's own sandbox and private network: its commands and services start there and only see each other. */
export interface Isolation { spawn: SpawnProcess; listening: (port: number) => Promise<boolean>; close: () => void }

const SEGMENT = /^[A-Za-z0-9_-]{1,64}$/;
const WORKTREE_ID = /^[0-9a-f]{8}$/;
const OUTPUT_LIMIT = 64 * 1024;
const MAX_COMMAND_MS = 15 * 60_000;
const variable = (name: string) => name.toUpperCase().replace(/[^A-Z0-9]/g, '_');

/**
 * Environments for building and testing worktrees, one per worktree. The agent describes what the repository needs; packages
 * come from conda-forge through pixi (no root, nothing preinstalled), services run in the background on their own ports,
 * and every command runs in bubblewrap with only that worktree and its environment in view.
 */
export function createEnvironments(options: {
  /** Where the worktrees are (the shared `/workspaces` volume). */
  root: string;
  /** Shared package cache (`PIXI_CACHE_DIR`). */
  cache: string;
  /** conda platform of this server, such as linux-64 or linux-aarch64. */
  platform: string;
  pixi: string;
  /** Runs pixi itself (long timeout). */
  run: CommandRunner;
  /** Starts sandboxed commands and services. */
  spawn: SpawnProcess;
  /** A free local port for a service. */
  freePort: () => Promise<number>;
  /** Whether something listens on a local port yet. */
  listening: (port: number) => Promise<boolean>;
  uid: number; gid: number;
  now?: () => Date;
  idleMs?: number;
  /** How long a service may take to start listening. */
  startMs?: number;
  /** Each command's sandbox its own process numbers and /proc, where the host allows it. */
  privateProcesses?: boolean;
  /** Gives each environment its own sandbox and private network; without it, every command gets a sandbox of its own and services share the workspace's loopback. */
  isolate?: (where: { path: string; dir: string; key: string }) => Promise<Isolation>;
  /** The disk all worktrees, environments and the package cache may use, and how to measure a folder (bytes). */
  disk?: { quotaBytes: number; usage: (paths: string[]) => Promise<number> };
}) {
  const now = options.now ?? (() => new Date());
  const idleMs = options.idleMs ?? 30 * 60_000;
  const startMs = options.startMs ?? 30_000;
  const live = new Map<string, { services: Map<string, { port: number; stop: () => void; running: boolean }>; lastUsed: number; spec: EnvironmentSpec; worktree: string; isolation?: Isolation }>();
  const queues = new Map<string, Promise<unknown>>();

  /** One operation at a time per environment. */
  function serial<T>(key: string, work: () => Promise<T>): Promise<T> {
    const next = (queues.get(key) ?? Promise.resolve()).then(work, work);
    queues.set(key, next.catch(() => undefined));
    return next;
  }
  function personal(owner: Owner) {
    if (!/^[A-Z]{3}$/.test(owner.organization) || !SEGMENT.test(owner.person)) throw new EnvironmentError(400, 'Invalid owner');
    return join(options.root, owner.organization, owner.person);
  }
  /** The worktree must be one of this person's, in this organization, and still be there. */
  function locate(owner: Owner, worktree: string) {
    const base = personal(owner);
    const path = resolve(worktree);
    const id = basename(path);
    if (!path.startsWith(base + sep) || !WORKTREE_ID.test(id) || path.split(sep).length !== base.split(sep).length + 3) throw new EnvironmentError(400, 'That is not one of your worktrees.');
    if (!existsSync(path)) throw new EnvironmentError(404, 'That worktree does not exist.');
    const dir = join(base, '.environments', id);
    return { path, id, dir, key: `${owner.organization}/${owner.person}/${id}` };
  }
  const prefix = (dir: string) => join(dir, '.pixi', 'envs', 'default');
  function baseEnv(dir: string, extra: Record<string, string>): Record<string, string> {
    return {
      PATH: `${join(prefix(dir), 'bin')}:/usr/bin:/bin`, HOME: join(dir, 'home'), TMPDIR: join(dir, 'tmp'), LANG: 'C.UTF-8',
      CONDA_PREFIX: prefix(dir), ENV_DIR: dir, ...extra,
    };
  }
  function portsOf(state: { services: Map<string, { port: number }> }) {
    return Object.fromEntries([...state.services].map(([name, service]) => [`PORT_${variable(name)}`, String(service.port)]));
  }
  /** A command in its own private view: the worktree and this environment, nothing else of anyone's. */
  function sandbox(where: { path: string; dir: string }, command: string, env: Record<string, string>) {
    return sandboxed({ command: 'sh', args: ['-c', command], cwd: where.path, env }, {
      uid: options.uid, gid: options.gid, home: join(where.dir, 'home'), workspace: where.dir, cwd: where.path,
      hide: [options.root, options.cache, '/tmp'], writable: [where.path], privateProcesses: options.privateProcesses,
    });
  }
  /** Starts a command inside the environment's own isolation, or else in a sandbox of its own. */
  function launch(where: { path: string; dir: string }, command: string, env: Record<string, string>, isolation?: Isolation) {
    if (isolation) return isolation.spawn('sh', ['-c', command], { cwd: where.path, env, stdio: ['pipe', 'pipe', 'pipe'] });
    const invocation = sandbox(where, command, env);
    return options.spawn(invocation.command, invocation.args, { cwd: where.path, env: invocation.env!, stdio: ['pipe', 'pipe', 'pipe'] });
  }
  /** Runs to completion, keeping the end of what it printed. */
  function finish(where: { path: string; dir: string }, command: string, env: Record<string, string>, timeoutMs: number, isolation?: Isolation, onOutput?: (text: string) => void): Promise<ExecResult> {
    const started = Date.now();
    return new Promise((done) => {
      const child = launch(where, command, env, isolation);
      let output = '';
      let timedOut = false;
      const keep = (chunk: Buffer | string) => { output = (output + chunk.toString()).slice(-OUTPUT_LIMIT); onOutput?.(chunk.toString()); };
      child.stdout.on('data', keep);
      child.stderr.on('data', keep);
      child.stdin.on('error', () => undefined);
      child.stdin.end();
      const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); }, timeoutMs);
      child.on('error', () => { clearTimeout(timer); done({ exitCode: null, output: 'The sandbox could not start.', timedOut, durationMs: Date.now() - started }); });
      child.on('close', (code) => { clearTimeout(timer); done({ exitCode: code, output, timedOut, durationMs: Date.now() - started }); });
    });
  }
  function view(where: { path: string; id: string }, state: NonNullable<ReturnType<typeof live.get>>): EnvironmentView {
    return {
      worktree: where.path, id: where.id, packages: state.spec.packages,
      services: [...state.services].map(([name, service]) => ({ name, port: service.port, running: service.running })),
      env: { ...portsOf(state), ...state.spec.env }, lastUsedAt: new Date(state.lastUsed).toISOString(),
    };
  }
  function stopAll(key: string) {
    const state = live.get(key);
    for (const service of state?.services.values() ?? []) service.stop();
    state?.services.clear();
    state?.isolation?.close();
  }

  async function startService(where: { path: string; dir: string }, service: EnvironmentSpec['services'][number], env: Record<string, string>, port: number, isolation?: Isolation) {
    const dir = join(where.dir, 'services', service.name);
    mkdirSync(dir, { recursive: true });
    const own = { ...env, PORT: String(port), SERVICE_DIR: join(dir, 'data') };
    if (service.setup && !existsSync(join(dir, '.ready'))) {
      const prepared = await finish(where, service.setup, own, 10 * 60_000, isolation);
      if (prepared.exitCode !== 0) throw new EnvironmentError(409, `Setting up ${service.name} failed (exit ${prepared.exitCode}):\n${prepared.output.slice(-4000)}`);
      writeFileSync(join(dir, '.ready'), '');
    }
    mkdirSync(join(where.dir, 'logs'), { recursive: true });
    const log = createWriteStream(join(where.dir, 'logs', `${service.name}.log`), { flags: 'a' });
    const child = launch(where, service.start, own, isolation);
    const record = { port, running: true, stop: () => { record.running = false; child.kill('SIGTERM'); } };
    let exited = false;
    let tail = '';
    const keep = (chunk: Buffer | string) => { log.write(chunk); tail = (tail + chunk.toString()).slice(-4000); };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.stdin.on('error', () => undefined);
    child.stdin.end();
    child.on('error', () => { exited = true; record.running = false; });
    child.on('close', () => { exited = true; record.running = false; log.end(); });
    const deadline = Date.now() + startMs;
    while (!await (isolation?.listening ?? options.listening)(port)) {
      if (exited || Date.now() > deadline) {
        record.stop();
        throw new EnvironmentError(409, `${service.name} did not start listening on its port ($PORT, ${port})${exited ? ' and exited' : ''}:\n${tail}`);
      }
      await new Promise((wait) => setTimeout(wait, 200));
    }
    return record;
  }

  /**
   * Keeps the workspace under its disk quota: environments nobody is using (not running) go first, the longest unused first;
   * if that is not enough, nothing new is prepared until someone removes what they no longer need.
   */
  async function makeRoom(keep: string) {
    if (!options.disk) return;
    let used = await options.disk.usage([options.root, options.cache]);
    if (used <= options.disk.quotaBytes) return;
    const idle = (existsSync(options.root) ? readdirSync(options.root) : []).flatMap((organization) => {
      const people = join(options.root, organization);
      return (statSync(people).isDirectory() ? readdirSync(people) : []).flatMap((person) => {
        const base = join(people, person, '.environments');
        return existsSync(base) ? readdirSync(base).map((id) => ({ key: `${organization}/${person}/${id}`, dir: join(base, id) })) : [];
      });
    }).filter((entry) => entry.key !== keep && !live.has(entry.key)).map((entry) => ({ ...entry, at: statSync(entry.dir).mtimeMs })).sort((a, b) => a.at - b.at);
    for (const entry of idle) {
      if (used <= options.disk.quotaBytes) return;
      used -= await options.disk.usage([entry.dir]);
      rmSync(entry.dir, { recursive: true, force: true });
    }
    if (used > options.disk.quotaBytes) throw new EnvironmentError(409, `The workspace is out of disk space (${Math.round(used / 2 ** 30)} GB of ${Math.round(options.disk.quotaBytes / 2 ** 30)} GB). Remove worktrees or environments that are no longer needed (Workspaces), then try again.`);
  }

  return {
    /** Installs what the spec asks for, starts its services and runs its setup. Asking again with another spec replaces it. */
    async up(owner: Owner, worktree: string, input: unknown): Promise<EnvironmentView & { setup: ExecResult[] }> {
      const parsed = environmentSpec.safeParse(input);
      if (!parsed.success) throw new EnvironmentError(400, `Invalid environment: ${parsed.error.issues.map((issue) => `${issue.path.join('.') || 'spec'}: ${issue.message}`).join('; ')}`);
      const spec = parsed.data;
      const where = locate(owner, worktree);
      return serial(where.key, async () => {
        stopAll(where.key);
        await makeRoom(where.key);
        for (const folder of ['home', 'tmp']) mkdirSync(join(where.dir, folder), { recursive: true });
        writeFileSync(join(where.dir, 'environment.json'), JSON.stringify({ worktree: where.path, spec }, null, 2));
        if (spec.packages.length) {
          writeFileSync(join(where.dir, 'pixi.toml'), manifest(spec, options.platform));
          const installed = await options.run(options.pixi, ['install', '--manifest-path', join(where.dir, 'pixi.toml')]);
          if (!installed) throw new EnvironmentError(503, 'The package installer is not available in the workspace.');
          if (installed.code !== 0) throw new EnvironmentError(409, `Installing the packages failed:\n${`${installed.stderr ?? ''}\n${installed.stdout}`.trim().slice(-4000)}`);
        }
        let isolation: Isolation | undefined;
        try { isolation = await options.isolate?.(where); }
        catch (error) { throw new EnvironmentError(503, `The environment's sandbox could not start: ${(error as Error).message}`); }
        const state = { services: new Map<string, { port: number; stop: () => void; running: boolean }>(), lastUsed: now().getTime(), spec, worktree: where.path, isolation };
        live.set(where.key, state);
        const ports = new Map<string, number>();
        for (const service of spec.services) ports.set(service.name, await options.freePort());
        const shared = { ...Object.fromEntries([...ports].map(([name, port]) => [`PORT_${variable(name)}`, String(port)])), ...spec.env };
        try {
          for (const service of spec.services) state.services.set(service.name, await startService(where, service, baseEnv(where.dir, shared), ports.get(service.name)!, isolation));
        } catch (error) { stopAll(where.key); throw error; }
        const setup: ExecResult[] = [];
        for (const command of spec.setup) {
          const result = await finish(where, command, baseEnv(where.dir, shared), MAX_COMMAND_MS, isolation);
          setup.push(result);
          if (result.exitCode !== 0) break;
        }
        return { ...view(where, state), setup };
      });
    },

    /** One command in the worktree, with the environment's packages and services; the end of its output comes back. */
    /** `onOutput` receives what the command prints as it prints it. */
    async exec(owner: Owner, worktree: string, command: string, timeoutMs = MAX_COMMAND_MS, onOutput?: (text: string) => void): Promise<ExecResult> {
      const where = locate(owner, worktree);
      if (!command.trim() || command.length > 4000) throw new EnvironmentError(400, 'Give a command of up to 4000 characters.');
      const state = live.get(where.key);
      if (!state) throw new EnvironmentError(409, 'Prepare the environment first (env_up).');
      return serial(where.key, async () => {
        state.lastUsed = now().getTime();
        return finish(where, command, baseEnv(where.dir, { ...portsOf(state), ...state.spec.env }), Math.min(Math.max(1000, timeoutMs), MAX_COMMAND_MS), state.isolation, onOutput);
      });
    },

    /** The person's environments in this organization, prepared ones and those only remembered on disk. */
    list(owner: Owner): EnvironmentView[] {
      const base = join(personal(owner), '.environments');
      const ids = existsSync(base) ? readdirSync(base).filter((id) => WORKTREE_ID.test(id)) : [];
      return ids.flatMap((id) => {
        const key = `${owner.organization}/${owner.person}/${id}`;
        const state = live.get(key);
        if (state) return [view({ path: state.worktree, id }, state)];
        try {
          const saved = JSON.parse(readFileSync(join(base, id, 'environment.json'), 'utf8')) as { worktree: string; spec: EnvironmentSpec };
          return [{ worktree: saved.worktree, id, packages: saved.spec.packages, services: saved.spec.services.map((service) => ({ name: service.name, port: 0, running: false })), env: saved.spec.env, lastUsedAt: '' }];
        } catch { return []; }
      });
    },

    /** Stops the services; with `remove`, also deletes the environment (its installed packages and service data). */
    async down(owner: Owner, worktree: string, removeAll = false): Promise<{ stopped: boolean; removed: boolean }> {
      const path = resolve(worktree);
      const base = personal(owner);
      const id = basename(path);
      if (!path.startsWith(base + sep) || !WORKTREE_ID.test(id)) throw new EnvironmentError(400, 'That is not one of your worktrees.');
      const key = `${owner.organization}/${owner.person}/${id}`;
      return serial(key, async () => {
        const stopped = live.has(key);
        stopAll(key);
        live.delete(key);
        const dir = join(base, '.environments', id);
        if (removeAll && existsSync(dir)) rmSync(dir, { recursive: true, force: true });
        return { stopped, removed: removeAll };
      });
    },

    /** Stops the services of environments nobody used for a while; they come back with the next env_up. */
    sweep(): string[] {
      const stale = [...live].filter(([, state]) => now().getTime() - state.lastUsed > idleMs).map(([key]) => key);
      for (const key of stale) { stopAll(key); live.delete(key); }
      return stale;
    },
  };
}
export type Environments = ReturnType<typeof createEnvironments>;
