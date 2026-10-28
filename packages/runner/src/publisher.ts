import { spawn as nodeSpawn } from 'node:child_process';
import { chmod, mkdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runnerEnvironment, type SpawnProcess } from './claude.ts';

export type PublishMode = 'off' | 'cloudflare-quick' | 'cloudflare' | 'ngrok';
export type Provider = 'cloudflare' | 'ngrok';
export interface PublishStatus { state: 'stopped' | 'starting' | 'running' | 'error'; url: string | null; error: string | null }
const HOSTNAME = /^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/i;
const SECRET = /^[\x21-\x7e]{8,512}$/;
const QUICK_URL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i;
const REGISTERED = /Registered tunnel connection/;
const NGROK_STARTED = /msg="?started tunnel/;
const NGROK_ERROR = /ERR_NGROK_\d+/;
const NGROK_FAILED = /msg="command failed" err="([^"\\]+)/;
/** ngrok authtokens are plain letters, digits and underscores; the check also keeps the generated YAML safe. */
const NGROK_TOKEN = /^[A-Za-z0-9_]{20,120}$/;

class PublishError extends Error {}

/**
 * Publishes the app. Cloudflare: a quick tunnel needs no account or domain and gets a random `trycloudflare.com` address that
 * changes on every start; a named tunnel uses the person's own domain and a tunnel token. ngrok: a free account's fixed domain
 * and authtoken. The agents run inside the container with no extra privileges; tokens live in private files, never in arguments.
 */
export function createPublisher(options: {
  dataDirectory: string; port: number; spawn?: SpawnProcess; env?: NodeJS.ProcessEnv; readyTimeoutMs?: number;
  /** Asks the public address whether it answers: `null` when it does, otherwise what went wrong. */
  probe?: (url: string) => Promise<string | null>; probeTimeoutMs?: number; probeIntervalMs?: number;
}) {
  const directory = join(options.dataDirectory, 'publication');
  const secretFile = { cloudflare: join(directory, 'cloudflare-token'), ngrok: join(directory, 'ngrok.yml') } as const;
  const spawn = options.spawn ?? (nodeSpawn as unknown as SpawnProcess);
  const env = runnerEnvironment(options.env ?? process.env);
  const readyTimeoutMs = options.readyTimeoutMs ?? 20_000;
  const probeTimeoutMs = options.probeTimeoutMs ?? 60_000;
  const probeIntervalMs = options.probeIntervalMs ?? 2_000;
  const probe = options.probe ?? (async (url: string) => {
    try {
      const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(5_000), redirect: 'manual' });
      return response.ok ? null : `HTTP ${response.status}`;
    } catch (error) {
      const cause = (error as { cause?: { code?: string } }).cause?.code;
      return cause ?? (error instanceof Error ? error.name : 'no answer');
    }
  });
  let current: PublishStatus = { state: 'stopped', url: null, error: null };
  let running: { stop(): void } | undefined;
  let queue: Promise<unknown> = Promise.resolve();
  const set = (next: PublishStatus) => { current = next; return next; };

  /** Starts an agent; `lost` rejects if it is missing, and a later exit by itself shows as an error. */
  function launch(command: 'cloudflared' | 'ngrok', args: string[], onOutput: (text: string) => void) {
    const child = spawn(command, args, { cwd: directory, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let stopping = false;
    for (const stream of [child.stdout, child.stderr]) { stream.setEncoding('utf8'); stream.on('data', onOutput); }
    const lost = new Promise<never>((_resolve, reject) => child.on('error', () => reject(new PublishError(`${command} is not installed in this image.`))));
    lost.catch(() => {});
    child.on('close', () => { if (!stopping) set({ state: 'error', url: null, error: `${command} stopped unexpectedly.` }); });
    running = { stop: () => { stopping = true; child.kill('SIGTERM'); } };
    return lost;
  }
  async function until(ready: Promise<unknown>, lost: Promise<never>, timeoutMessage = 'The Cloudflare tunnel did not connect. Check the token and the tunnel in Cloudflare.', ...refusals: Promise<never>[]) {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([ready, lost, ...refusals, new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new PublishError(timeoutMessage)), readyTimeoutMs); })]);
    } finally { clearTimeout(timer); }
  }

  /** A tunnel that is connected is not yet an address that works: wait until the public URL answers (DNS can lag), or say why not. */
  async function answers(url: string, hint: string) {
    const deadline = Date.now() + probeTimeoutMs;
    let problem: string | null;
    while ((problem = await probe(url)) !== null) {
      if (Date.now() >= deadline) throw new PublishError(`${url} does not answer (${problem}). ${hint}`);
      await new Promise((resolve) => setTimeout(resolve, probeIntervalMs));
    }
  }

  async function startQuick(): Promise<PublishStatus> {
    let url = '';
    let connected = false;
    let done!: () => void;
    const ready = new Promise<void>((resolve) => { done = resolve; });
    const lost = launch('cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${options.port}`], (text) => {
      url ||= QUICK_URL.exec(text)?.[0] ?? '';
      connected ||= REGISTERED.test(text);
      if (url && connected) done();
    });
    await until(ready, lost);
    await answers(url, 'Cloudflare may still be publishing the address (DNS can take a minute); press Apply to try again.');
    return { state: 'running', url, error: null };
  }

  async function startNamed(hostname: string | null): Promise<PublishStatus> {
    if (!hostname || !HOSTNAME.test(hostname)) throw new PublishError('Enter the hostname you routed to the tunnel, for example org.example.com.');
    try { await stat(secretFile.cloudflare); } catch { throw new PublishError('Save a Cloudflare tunnel token first.'); }
    let done!: () => void;
    const ready = new Promise<void>((resolve) => { done = resolve; });
    const lost = launch('cloudflared', ['tunnel', '--no-autoupdate', 'run', '--token-file', secretFile.cloudflare], (text) => { if (REGISTERED.test(text)) done(); });
    await until(ready, lost);
    const url = `https://${hostname}`;
    await answers(url, 'Check that the tunnel has a route for this hostname (Routes → Add route → HTTP 127.0.0.1:3000) and that its DNS is on Cloudflare.');
    return { state: 'running', url, error: null };
  }

  async function startNgrok(hostname: string | null): Promise<PublishStatus> {
    if (!hostname || !HOSTNAME.test(hostname)) throw new PublishError('Enter your ngrok domain, for example your-name.ngrok-free.dev (ngrok dashboard → Domains).');
    try { await stat(secretFile.ngrok); } catch { throw new PublishError('Save your ngrok authtoken first.'); }
    let done!: () => void;
    let refuse!: (error: PublishError) => void;
    const ready = new Promise<void>((resolve) => { done = resolve; });
    const refused = new Promise<never>((_resolve, reject) => { refuse = reject; });
    refused.catch(() => {});
    const lost = launch('ngrok', ['http', String(options.port), '--url', `https://${hostname}`, '--config', secretFile.ngrok, '--log', 'stdout', '--log-format', 'logfmt'], (text) => {
      const code = NGROK_ERROR.exec(text)?.[0];
      const failure = NGROK_FAILED.exec(text)?.[1];
      if (code) refuse(new PublishError(`ngrok refused to start (${code}): https://ngrok.com/docs/errors/${code.toLowerCase()}`));
      else if (failure) refuse(new PublishError(`ngrok refused to start: ${failure}`));
      else if (NGROK_STARTED.test(text)) done();
    });
    await until(ready, lost, 'ngrok did not start. Check your authtoken and domain in the ngrok dashboard.', refused);
    const url = `https://${hostname}`;
    await answers(url, 'Check that this domain belongs to your ngrok account (dashboard → Domains) and is not used by another running agent.');
    return { state: 'running', url, error: null };
  }

  function stopRunning() {
    const previous = running;
    running = undefined;
    previous?.stop();
  }

  return {
    status: () => current,
    /** Replaces whatever is published with the requested mode; a failure leaves nothing running. */
    apply(setting: { mode: PublishMode; hostname: string | null }): Promise<PublishStatus> {
      const next = queue.then(async () => {
        stopRunning();
        if (setting.mode === 'off') return set({ state: 'stopped', url: null, error: null });
        set({ state: 'starting', url: null, error: null });
        try {
          await mkdir(directory, { recursive: true, mode: 0o700 });
          return set(setting.mode === 'cloudflare-quick' ? await startQuick() : setting.mode === 'ngrok' ? await startNgrok(setting.hostname) : await startNamed(setting.hostname));
        } catch (error) {
          stopRunning();
          return set({ state: 'error', url: null, error: error instanceof PublishError ? error.message : 'Publishing failed.' });
        }
      });
      queue = next.catch(() => {});
      return next;
    },
    async hasSecret(provider: Provider) {
      try { await stat(secretFile[provider]); return true; } catch { return false; }
    },
    /** Tokens are write-only: stored privately and never read back. */
    async saveSecret(provider: Provider, value: string) {
      if (!(provider === 'ngrok' ? NGROK_TOKEN : SECRET).test(value)) throw new PublishError('That token does not look right.');
      await mkdir(directory, { recursive: true, mode: 0o700 });
      // ngrok reads its authtoken from a config file; Cloudflare reads the raw token from a file.
      await writeFile(secretFile[provider], provider === 'ngrok' ? `version: "3"\nagent:\n  authtoken: ${value}\n  web_addr: false\n` : `${value}\n`, { mode: 0o600 });
      await chmod(secretFile[provider], 0o600);
    },
    stop: () => queue.then(stopRunning),
  };
}
export { PublishError };
