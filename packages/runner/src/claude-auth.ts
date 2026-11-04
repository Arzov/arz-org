import { spawn as nodeSpawn } from 'node:child_process';
import { runnerEnvironment, type SpawnProcess } from './claude.ts';

export interface ClaudeStatus {
  available: boolean;
  loggedIn: boolean;
  authMethod: string;
  email: string | null;
  subscriptionType: string | null;
  loginPending: boolean;
}

export interface ClaudeAuth {
  status(): Promise<ClaudeStatus>;
  startLogin(): Promise<{ url: string }>;
  submitCode(code: string): Promise<ClaudeStatus>;
  cancel(): void;
  logout(): Promise<ClaudeStatus>;
}

export class ClaudeAuthError extends Error {
  constructor(public readonly statusCode: 400 | 409 | 503, message: string) { super(message); }
}

const AUTHORIZE_URL = /https:\/\/\S+\/oauth\/authorize\?\S+/;
// OAuth codes are opaque `code#state` tokens: one printable line, no whitespace. Without `#` the CLI
// keeps waiting instead of failing, so the separator is required.
const CODE = /^(?=.{3,2048}$)[\x21-\x22\x24-\x7e]+#[\x21-\x22\x24-\x7e]+$/;

type Pending = { process: ReturnType<SpawnProcess>; url: string; closed: Promise<number | null>; timer: NodeJS.Timeout };

export function createClaudeAuth(options: { spawn?: SpawnProcess; env?: NodeJS.ProcessEnv; timeoutMs?: number } = {}): ClaudeAuth {
  const spawn = options.spawn ?? (nodeSpawn as unknown as SpawnProcess);
  const env = runnerEnvironment(options.env ?? process.env);
  const timeoutMs = options.timeoutMs ?? 10 * 60 * 1000;
  let pending: Pending | undefined;

  const launch = (args: string[]) => {
    const child = spawn('claude', args, { cwd: env.HOME ?? '/', env, stdio: ['pipe', 'pipe', 'pipe'] });
    // Writing to a CLI that already exited fails (EPIPE); unhandled, that would crash the whole server.
    child.stdin.on('error', () => undefined);
    return child;
  };

  /** Runs a short CLI command; resolves stdout regardless of exit code, or null when the CLI is missing. */
  function capture(args: string[]): Promise<string | null> {
    return new Promise((resolve) => {
      let output = '';
      const child = launch(args);
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => { output += chunk; });
      child.stderr.resume();
      child.on('error', () => resolve(null));
      child.on('close', () => resolve(output));
      child.stdin.end();
    });
  }

  function stop() {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending.process.kill('SIGTERM');
    pending = undefined;
  }

  async function status(): Promise<ClaudeStatus> {
    const output = await capture(['auth', 'status', '--json']);
    const base = { email: null, subscriptionType: null, loginPending: !!pending };
    if (output === null) return { available: false, loggedIn: false, authMethod: 'none', ...base };
    let data: Record<string, unknown>;
    try { data = JSON.parse(output) as Record<string, unknown>; } catch { throw new Error('Unreadable Claude Code status'); }
    const text = (value: unknown) => typeof value === 'string' ? value : null;
    return {
      ...base, available: true, loggedIn: data.loggedIn === true, authMethod: text(data.authMethod) ?? 'none',
      email: text(data.email), subscriptionType: text(data.subscriptionType),
    };
  }

  return {
    status,
    startLogin() {
      if (pending) return Promise.resolve({ url: pending.url });
      return new Promise((resolve, reject) => {
        let output = '';
        let started = false;
        const child = launch(['auth', 'login', '--claudeai']);
        const failed = () => { if (!started) reject(new ClaudeAuthError(503, 'Claude login could not start')); };
        const closed = new Promise<number | null>((settle) => child.on('close', (code) => {
          if (pending?.process === child) { clearTimeout(pending.timer); pending = undefined; }
          failed();
          settle(code);
        }));
        child.on('error', failed);
        child.stderr.resume();
        child.stdout.setEncoding('utf8');
        child.stdout.on('data', (chunk: string) => {
          output += chunk;
          const url = AUTHORIZE_URL.exec(output)?.[0];
          if (started || !url) return;
          started = true;
          pending = { process: child, url, closed, timer: setTimeout(stop, timeoutMs) };
          resolve({ url });
        });
      });
    },
    async submitCode(raw) {
      const login = pending;
      if (!login) throw new ClaudeAuthError(409, 'No Claude login is in progress');
      const code = raw.trim();
      if (!CODE.test(code)) throw new ClaudeAuthError(400, 'Invalid authorization code');
      login.process.stdin.write(`${code}\n`);
      if (await login.closed !== 0) throw new ClaudeAuthError(400, 'Claude login failed');
      return status();
    },
    cancel: stop,
    async logout() {
      await capture(['auth', 'logout']);
      return status();
    },
  };
}
