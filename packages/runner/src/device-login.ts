import { spawn as nodeSpawn } from 'node:child_process';
import { runnerEnvironment, type SpawnProcess } from './claude.ts';
import { createCommandRunner, type CommandRunner } from './command.ts';

export interface ConnectionStatus { installed: boolean; connected: boolean; account: string | null; loginPending: boolean }
export interface DeviceLogin {
  status(): Promise<ConnectionStatus>;
  /** Starts (or reuses) a device-code login; the user opens `url` and enters `code`. */
  start(): Promise<{ url: string; code: string }>;
  cancel(): void;
  logout(): Promise<ConnectionStatus>;
}
export class ConnectionError extends Error {
  constructor(public readonly statusCode: 400 | 404 | 409 | 503, message: string) { super(message); }
}

interface Spec {
  command: string;
  loginArgs: string[];
  logoutArgs: string[];
  /** Some CLIs wait for Enter before printing the code. */
  pressEnter?: boolean;
  check: (run: CommandRunner) => Promise<Omit<ConnectionStatus, 'loginPending'>>;
}
type Options = { spawn?: SpawnProcess; env?: NodeJS.ProcessEnv; timeoutMs?: number };

const ANSI = /\u001b\[[0-9;?]*[A-Za-z]/g;
const URL_PATTERN = /https:\/\/[^\s]+/;
const CODE_PATTERN = /\b[A-Z0-9]{4}-[A-Z0-9]{4,5}\b/;

function createDeviceLogin(spec: Spec, options: Options): DeviceLogin {
  const spawn = options.spawn ?? (nodeSpawn as unknown as SpawnProcess);
  const env = runnerEnvironment(options.env ?? process.env);
  const run = createCommandRunner({ spawn, env });
  const timeoutMs = options.timeoutMs ?? 15 * 60 * 1000;
  let pending: { kill: () => void; url: string; code: string; timer: NodeJS.Timeout } | undefined;

  function stop() {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending.kill();
    pending = undefined;
  }
  const status = async (): Promise<ConnectionStatus> => ({ ...await spec.check(run), loginPending: !!pending });

  return {
    status,
    start() {
      if (pending) return Promise.resolve({ url: pending.url, code: pending.code });
      return new Promise((resolve, reject) => {
        let output = '';
        let started = false;
        const child = spawn(spec.command, spec.loginArgs, { cwd: env.HOME ?? '/', env, stdio: ['pipe', 'pipe', 'pipe'] });
        // Writing to a CLI that already exited fails (EPIPE); unhandled, that would crash the whole server.
        child.stdin.on('error', () => undefined);
        const fail = () => { if (!started) reject(new ConnectionError(503, 'Login could not start')); };
        const read = (chunk: string) => {
          output += chunk;
          const clean = output.replace(ANSI, '');
          const url = URL_PATTERN.exec(clean)?.[0];
          const code = CODE_PATTERN.exec(clean.replace(URL_PATTERN, ''))?.[0];
          if (started || !url || !code) return;
          started = true;
          pending = { url, code, kill: () => child.kill('SIGTERM'), timer: setTimeout(stop, timeoutMs) };
          resolve({ url, code });
        };
        for (const stream of [child.stdout, child.stderr]) { stream.setEncoding('utf8'); stream.on('data', read); }
        child.on('error', fail);
        child.on('close', () => {
          if (pending && started) { clearTimeout(pending.timer); pending = undefined; }
          fail();
        });
        if (spec.pressEnter) child.stdin.write('\n');
      });
    },
    cancel: stop,
    async logout() {
      stop();
      await run(spec.command, spec.logoutArgs);
      return status();
    },
  };
}

/** `codex login --device-auth` (ChatGPT plan); the CLI stores the login in CODEX_HOME. */
export const codexLogin = (options: Options = {}) => createDeviceLogin({
  command: 'codex', loginArgs: ['login', '--device-auth'], logoutArgs: ['logout'],
  async check(run) {
    const result = await run('codex', ['login', 'status']);
    if (!result) return { installed: false, connected: false, account: null };
    // codex prints "Logged in using ChatGPT" on stderr and exits 0 only when signed in.
    const text = `${result.stdout}\n${result.stderr ?? ''}`;
    const connected = result.code === 0 && !/not logged in/i.test(text);
    return { installed: true, connected, account: connected ? /using\s+(.+)/i.exec(text)?.[1]?.trim() ?? null : null };
  },
}, options);

/** `gh auth login --web` device flow; the token stays in the CLI's private config. */
export const githubLogin = (options: Options = {}) => createDeviceLogin({
  command: 'gh', pressEnter: true,
  // user:email lets the person's Git identity use their primary email (see git-identity.ts).
  loginArgs: ['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--web', '--skip-ssh-key', '--scopes', 'user:email'],
  logoutArgs: ['auth', 'logout', '--hostname', 'github.com'],
  async check(run) {
    const result = await run('gh', ['api', 'user', '--jq', '.login']);
    if (!result) return { installed: false, connected: false, account: null };
    const account = result.code === 0 ? result.stdout.trim() || null : null;
    return { installed: true, connected: !!account, account };
  },
}, options);
