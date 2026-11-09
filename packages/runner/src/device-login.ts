import { spawn as nodeSpawn } from 'node:child_process';
import { runnerEnvironment, type SpawnProcess } from './claude.ts';
import { createCommandRunner, type CommandRunner } from './command.ts';

export interface ConnectionStatus {
  installed: boolean; connected: boolean; account: string | null; loginPending: boolean;
  /** Permissions the sign-in should have but this one lacks (GitHub only); signing in again with `upgrade` adds them. */
  missingScopes?: string[];
}
export interface DeviceLogin {
  status(): Promise<ConnectionStatus>;
  /** Starts (or reuses) a device-code login; the user opens `url` and enters `code`. */
  /** With `upgrade`, an existing sign-in is extended with the permissions it lacks instead of starting from scratch. */
  start(options?: { upgrade?: boolean }): Promise<{ url: string; code: string }>;
  cancel(): void;
  logout(): Promise<ConnectionStatus>;
}
export class ConnectionError extends Error {
  constructor(public readonly statusCode: 400 | 404 | 409 | 503, message: string) { super(message); }
}

interface Spec {
  command: string;
  loginArgs: string[];
  /** Extends the current sign-in with more permissions (`gh auth refresh`). */
  upgradeArgs?: string[];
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
    start(startOptions) {
      if (pending) return Promise.resolve({ url: pending.url, code: pending.code });
      return new Promise((resolve, reject) => {
        let output = '';
        let started = false;
        const child = spawn(spec.command, startOptions?.upgrade && spec.upgradeArgs ? spec.upgradeArgs : spec.loginArgs, { cwd: env.HOME ?? '/', env, stdio: ['pipe', 'pipe', 'pipe'] });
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

/**
 * What agents need from the person's GitHub login beyond the `repo`, `read:org` and `gist` that `gh` always asks for:
 * `user:email` (their Git identity, see git-identity.ts), `workflow` (GitHub refuses pushes that create or change
 * `.github/workflows/*` without it) and `project` (GitHub Projects). Deliberately not asked: `delete_repo`, `admin:org`.
 */
export const GITHUB_SCOPES = ['user:email', 'workflow', 'project'] as const;
/** Broader scopes that include one asked for (`user` includes `user:email`). */
const COVERS: Record<string, string> = { 'user:email': 'user' };

/** The permissions GitHub reports for the login (`X-OAuth-Scopes`) that are not among the ones wanted; null when it reports none. */
export function missingGithubScopes(headers: string): string[] | null {
  const line = /^x-oauth-scopes:(.*)$/im.exec(headers);
  if (!line) return null;
  const granted = new Set(line[1]!.split(',').map((scope) => scope.trim()).filter(Boolean));
  return GITHUB_SCOPES.filter((scope) => !granted.has(scope) && !(COVERS[scope] && granted.has(COVERS[scope]!)));
}

/** `gh auth login --web` device flow; the token stays in the CLI's private config. */
export const githubLogin = (options: Options = {}) => createDeviceLogin({
  command: 'gh', pressEnter: true,
  loginArgs: ['auth', 'login', '--hostname', 'github.com', '--git-protocol', 'https', '--web', '--skip-ssh-key', '--scopes', GITHUB_SCOPES.join(',')],
  upgradeArgs: ['auth', 'refresh', '--hostname', 'github.com', '--scopes', GITHUB_SCOPES.join(',')],
  logoutArgs: ['auth', 'logout', '--hostname', 'github.com'],
  async check(run) {
    // `-i` includes the response headers, which say what the login is allowed to do.
    const result = await run('gh', ['api', '-i', 'user']);
    if (!result) return { installed: false, connected: false, account: null };
    const account = result.code === 0 ? /"login"\s*:\s*"([^"]+)"/.exec(result.stdout)?.[1] ?? null : null;
    const missing = account ? missingGithubScopes(result.stdout.split(/\r?\n\r?\n/)[0] ?? '') : null;
    return { installed: true, connected: !!account, account, ...missing?.length ? { missingScopes: missing } : {} };
  },
}, options);
