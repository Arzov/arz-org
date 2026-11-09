import { spawn as nodeSpawn } from 'node:child_process';
import { runnerEnvironment, type SpawnProcess } from './claude.ts';
import { createCommandRunner, type CommandRunner } from './command.ts';

export interface GcloudStatus {
  installed: boolean;
  connected: boolean;
  account: string | null;
  /** The project `gcloud` commands use unless told otherwise. */
  project: string | null;
  loginPending: boolean;
  /** Google ended the sign-in (revoked, or a Workspace session policy asks to sign in again). */
  needsReconnect: boolean;
}
export interface GcloudProject { id: string; name: string }

export interface GcloudAuth {
  status(): Promise<GcloudStatus>;
  /** Starts (or reuses) a sign-in; the person opens `url`, signs in with Google and pastes the code it shows. */
  startLogin(): Promise<{ url: string }>;
  submitCode(code: string): Promise<GcloudStatus>;
  cancel(): void;
  logout(): Promise<GcloudStatus>;
  projects(): Promise<GcloudProject[]>;
  setProject(project: string): Promise<GcloudStatus>;
}

export class GcloudError extends Error {
  constructor(public readonly statusCode: 400 | 409 | 503, message: string) { super(message); }
}

const AUTHORIZE_URL = /https:\/\/accounts\.google\.com\/o\/oauth2\/auth\?\S+/;
// Verification codes are opaque printable tokens (`4/0A…`); gcloud keeps waiting on anything else.
const CODE = /^[\x21-\x7e]{8,2048}$/;
const PROJECT = /^[a-z][a-z0-9.:-]{4,60}$/;
const REAUTH = /reauth|invalid_grant|expired or revoked|gcloud auth login/i;

type Pending = { process: ReturnType<SpawnProcess>; url: string; closed: Promise<number | null>; timer: NodeJS.Timeout };

/**
 * The person's own `gcloud` sign-in, the same way their GitHub and Claude ones work: credentials live in their private home, and
 * Google's IAM decides what they (and the agents acting for them) can do. The sign-in is gcloud's own, so nobody has to register
 * an OAuth client: the person opens a Google link and pastes the verification code. `--update-adc` also stores application
 * default credentials, so Terraform and the client libraries run as the same person.
 */
export function createGcloudAuth(options: { spawn?: SpawnProcess; env?: NodeJS.ProcessEnv; timeoutMs?: number; now?: () => number } = {}): GcloudAuth {
  const spawn = options.spawn ?? (nodeSpawn as unknown as SpawnProcess);
  const base = runnerEnvironment(options.env ?? process.env);
  // Agent runs never wait on a question; the sign-in itself asks for the code.
  const env: Record<string, string> = { ...base, CLOUDSDK_CORE_DISABLE_PROMPTS: 'false' };
  const run: CommandRunner = createCommandRunner({ spawn, env, timeoutMs: 60_000 });
  const timeoutMs = options.timeoutMs ?? 10 * 60 * 1000;
  const now = options.now ?? Date.now;
  let pending: Pending | undefined;
  let reauth: { at: number; needed: boolean } | undefined;

  function stop() {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending.process.kill('SIGTERM');
    pending = undefined;
  }
  /** Whether Google still honours the stored sign-in; checked at most once a minute because it goes to the network. */
  async function needsReconnect() {
    if (reauth && now() - reauth.at < 60_000) return reauth.needed;
    const result = await run('gcloud', ['auth', 'print-access-token', '--quiet']);
    const needed = !!result && result.code !== 0 && REAUTH.test(result.stderr ?? '');
    reauth = { at: now(), needed };
    return needed;
  }
  async function status(): Promise<GcloudStatus> {
    const listed = await run('gcloud', ['auth', 'list', '--filter=status:ACTIVE', '--format=value(account)', '--quiet']);
    if (!listed) return { installed: false, connected: false, account: null, project: null, loginPending: !!pending, needsReconnect: false };
    const account = listed.code === 0 ? listed.stdout.trim().split('\n')[0]?.trim() || null : null;
    if (!account) return { installed: true, connected: false, account: null, project: null, loginPending: !!pending, needsReconnect: false };
    const project = (await run('gcloud', ['config', 'get-value', 'project', '--quiet']))?.stdout.trim() || null;
    const lost = await needsReconnect();
    return { installed: true, connected: !lost, account, project, loginPending: !!pending, needsReconnect: lost };
  }

  return {
    status,
    startLogin() {
      if (pending) return Promise.resolve({ url: pending.url });
      return new Promise((resolve, reject) => {
        let output = '';
        let started = false;
        const child = spawn('gcloud', ['auth', 'login', '--no-launch-browser', '--update-adc', '--quiet'], { cwd: env.HOME ?? '/', env, stdio: ['pipe', 'pipe', 'pipe'] });
        // Writing to a CLI that already exited fails (EPIPE); unhandled, that would crash the whole server.
        child.stdin.on('error', () => undefined);
        const failed = () => { if (!started) reject(new GcloudError(503, 'Google Cloud login could not start')); };
        const closed = new Promise<number | null>((settle) => child.on('close', (code) => {
          if (pending?.process === child) { clearTimeout(pending.timer); pending = undefined; }
          failed();
          settle(code);
        }));
        child.on('error', failed);
        const read = (chunk: string) => {
          output += chunk;
          const url = AUTHORIZE_URL.exec(output)?.[0];
          if (started || !url) return;
          started = true;
          pending = { process: child, url, closed, timer: setTimeout(stop, timeoutMs) };
          resolve({ url });
        };
        for (const stream of [child.stdout, child.stderr]) { stream.setEncoding('utf8'); stream.on('data', read); }
      });
    },
    async submitCode(raw) {
      const login = pending;
      if (!login) throw new GcloudError(409, 'No Google Cloud login is in progress');
      const code = raw.trim();
      if (!CODE.test(code)) throw new GcloudError(400, 'Invalid verification code');
      login.process.stdin.write(`${code}\n`);
      if (await login.closed !== 0) throw new GcloudError(400, 'Google Cloud login failed. Start again and paste the new code.');
      reauth = undefined;
      return status();
    },
    cancel: stop,
    async logout() {
      stop();
      await run('gcloud', ['auth', 'revoke', '--all', '--quiet']);
      await run('gcloud', ['auth', 'application-default', 'revoke', '--quiet']);
      reauth = undefined;
      return status();
    },
    async projects() {
      const result = await run('gcloud', ['projects', 'list', '--format=json(projectId,name)', '--sort-by=name', '--limit=300', '--quiet']);
      if (!result) throw new GcloudError(503, 'The Google Cloud CLI is not installed');
      if (result.code !== 0) throw new GcloudError(REAUTH.test(result.stderr ?? '') ? 409 : 503, 'Unable to list your Google Cloud projects. Check that you are connected.');
      try {
        return (JSON.parse(result.stdout) as { projectId?: unknown; name?: unknown }[]).flatMap((entry) => typeof entry.projectId === 'string' ? [{ id: entry.projectId, name: typeof entry.name === 'string' ? entry.name : entry.projectId }] : []);
      } catch { throw new GcloudError(503, 'Unreadable Google Cloud project list'); }
    },
    async setProject(project) {
      if (!PROJECT.test(project)) throw new GcloudError(400, 'Invalid project id');
      const result = await run('gcloud', ['config', 'set', 'project', project, '--quiet']);
      if (!result) throw new GcloudError(503, 'The Google Cloud CLI is not installed');
      if (result.code !== 0) throw new GcloudError(400, 'Unable to use that project');
      return status();
    },
  };
}
