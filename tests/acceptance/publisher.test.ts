import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPublisher } from '../../packages/runner/src/publisher.ts';

let directory: string;
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'arz-publisher-')); });
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

const child = () => Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() });
function setup(probe: (url: string) => Promise<string | null> = async () => null) {
  const children: { command: string; args: string[]; child: ReturnType<typeof child> }[] = [];
  const spawn = vi.fn((command: string, args: string[]) => { const entry = child(); children.push({ command, args, child: entry }); return entry; });
  const publisher = createPublisher({ dataDirectory: directory, port: 3000, spawn: spawn as never, readyTimeoutMs: 50, probe, probeTimeoutMs: 80, probeIntervalMs: 5 });
  const launched = async () => { await vi.waitFor(() => expect(children.length).toBeGreaterThan(0)); return children.at(-1)!; };
  return { publisher, children, launched };
}
const registered = 'INF Registered tunnel connection connIndex=0\n';
const quickUrl = 'INF |  https://synthetic-words-here.trycloudflare.com  |\n';

it('opens a quick tunnel with no account or domain and reports the address Cloudflare prints, once it is connected', async () => {
  const { publisher, launched } = setup();
  const pending = publisher.apply({ mode: 'cloudflare-quick', hostname: null });
  const tunnel = await launched();
  expect(tunnel.command).toBe('cloudflared');
  expect(tunnel.args).toEqual(['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:3000']);
  tunnel.child.stderr.write(quickUrl);
  expect(publisher.status().state).toBe('starting');
  tunnel.child.stderr.write(registered);
  expect(await pending).toEqual({ state: 'running', url: 'https://synthetic-words-here.trycloudflare.com', error: null });
  // A quick tunnel needs no secret at all.
  expect(await publisher.hasSecret('cloudflare')).toBe(false);
});

it('reports a quick tunnel that never produces an address, or is not installed', async () => {
  const silent = setup();
  expect((await silent.publisher.apply({ mode: 'cloudflare-quick', hostname: null })).error).toMatch(/did not connect/);
  const half = setup();
  const pending = half.publisher.apply({ mode: 'cloudflare-quick', hostname: null });
  (await half.launched()).child.stderr.write(registered);
  expect((await pending).error).toMatch(/did not connect/);
  const absent = setup();
  const missing = absent.publisher.apply({ mode: 'cloudflare-quick', hostname: null });
  (await absent.launched()).child.emit('error', Object.assign(new Error('spawn'), { code: 'ENOENT' }));
  expect((await missing).error).toMatch(/not installed/);
});

it('runs a named tunnel with the token read from a file and your own hostname', async () => {
  const { publisher, launched } = setup();
  await publisher.saveSecret('cloudflare', 'cf-token-synthetic');
  expect((await stat(join(directory, 'publication', 'cloudflare-token'))).mode & 0o777).toBe(0o600);
  const pending = publisher.apply({ mode: 'cloudflare', hostname: 'org.example.com' });
  const tunnel = await launched();
  expect(tunnel.args.join(' ')).toContain(`--token-file ${join(directory, 'publication', 'cloudflare-token')}`);
  expect(tunnel.args.join(' ')).not.toContain('cf-token-synthetic');
  tunnel.child.stderr.write(registered);
  expect(await pending).toEqual({ state: 'running', url: 'https://org.example.com', error: null });
  expect(await readFile(join(directory, 'publication', 'cloudflare-token'), 'utf8')).toBe('cf-token-synthetic\n');
  expect(await publisher.hasSecret('cloudflare')).toBe(true);
});

it('reports named-tunnel failures: no hostname or token, never registering, exiting later, or a token that does not look right', async () => {
  const noHost = setup();
  await noHost.publisher.saveSecret('cloudflare', 'cf-token-synthetic');
  expect((await noHost.publisher.apply({ mode: 'cloudflare', hostname: null })).error).toMatch(/hostname/i);
  expect((await noHost.publisher.apply({ mode: 'cloudflare', hostname: 'bad host!' })).error).toMatch(/hostname/i);
  expect((await setup().publisher.apply({ mode: 'cloudflare', hostname: 'org.example.com' })).error).toMatch(/token/i);
  const silent = setup();
  await silent.publisher.saveSecret('cloudflare', 'cf-token-synthetic');
  expect((await silent.publisher.apply({ mode: 'cloudflare', hostname: 'org.example.com' })).error).toMatch(/did not connect/);
  const dying = setup();
  await dying.publisher.saveSecret('cloudflare', 'cf-token-synthetic');
  const pending = dying.publisher.apply({ mode: 'cloudflare', hostname: 'org.example.com' });
  const tunnel = await dying.launched();
  tunnel.child.stderr.write(registered);
  await pending;
  tunnel.child.emit('close', 1);
  expect(dying.publisher.status()).toMatchObject({ state: 'error', error: expect.stringMatching(/stopped unexpectedly/) });
  await expect(dying.publisher.saveSecret('cloudflare', 'short')).rejects.toThrow(/does not look right/);
});

it('replaces what was published before, stops everything it started, and ignores output it does not need', async () => {
  const { publisher, children, launched } = setup();
  const first = publisher.apply({ mode: 'cloudflare-quick', hostname: null });
  const tunnel = await launched();
  tunnel.child.stdout.write('some unrelated line\n');
  tunnel.child.stderr.write(quickUrl + registered);
  await first;
  expect(await publisher.apply({ mode: 'off', hostname: null })).toEqual({ state: 'stopped', url: null, error: null });
  expect(tunnel.child.kill).toHaveBeenCalled();
  expect(children).toHaveLength(1);
  await publisher.stop();
});

const ngrokToken = '2abcDEFghiJKLmnoPQRstuVWXyz_0123456789abcdef';
const ngrokStarted = 't=2026-10-27T22:00:00Z lvl=info msg="started tunnel" obj=tunnels name=command_line addr=http://localhost:3000 url=https://fixed-name.ngrok-free.dev\n';

it('serves the app on your fixed ngrok address, with the authtoken in a private config file and never in arguments', async () => {
  const { publisher, launched } = setup();
  await publisher.saveSecret('ngrok', ngrokToken);
  const file = join(directory, 'publication', 'ngrok.yml');
  expect((await stat(file)).mode & 0o777).toBe(0o600);
  // The local inspection web interface (which would show request data, cookies included) is switched off.
  expect(await readFile(file, 'utf8')).toBe(`version: "3"\nagent:\n  authtoken: ${ngrokToken}\n  web_addr: false\n`);
  const pending = publisher.apply({ mode: 'ngrok', hostname: 'fixed-name.ngrok-free.dev' });
  const tunnel = await launched();
  expect(tunnel.command).toBe('ngrok');
  expect(tunnel.args).toEqual(['http', '3000', '--url', 'https://fixed-name.ngrok-free.dev', '--config', file, '--log', 'stdout', '--log-format', 'logfmt']);
  expect(tunnel.args.join(' ')).not.toContain(ngrokToken);
  tunnel.child.stdout.write(ngrokStarted);
  expect(await pending).toEqual({ state: 'running', url: 'https://fixed-name.ngrok-free.dev', error: null });
  expect(await publisher.hasSecret('ngrok')).toBe(true);
  expect(await publisher.hasSecret('cloudflare')).toBe(false);
});

it('explains ngrok failures: missing hostname or token, a malformed token, a refused token or domain, never starting, or not installed', async () => {
  const noHost = setup();
  await noHost.publisher.saveSecret('ngrok', ngrokToken);
  expect((await noHost.publisher.apply({ mode: 'ngrok', hostname: null })).error).toMatch(/ngrok domain/i);
  expect((await setup().publisher.apply({ mode: 'ngrok', hostname: 'fixed-name.ngrok-free.dev' })).error).toMatch(/authtoken/i);
  await expect(noHost.publisher.saveSecret('ngrok', 'bad token: "x"')).rejects.toThrow(/does not look right/);
  const refused = setup();
  await refused.publisher.saveSecret('ngrok', ngrokToken);
  const pending = refused.publisher.apply({ mode: 'ngrok', hostname: 'fixed-name.ngrok-free.dev' });
  (await refused.launched()).child.stdout.write('t=2026 lvl=eror msg="failed to auth" err="authentication failed: The authtoken you specified is invalid. ERR_NGROK_105"\n');
  const failure = await pending;
  expect(failure.error).toMatch(/ERR_NGROK_105/);
  expect(failure.error).toMatch(/ngrok\.com\/docs\/errors\/err_ngrok_105/i);
  const malformed = setup();
  await malformed.publisher.saveSecret('ngrok', ngrokToken);
  const rejected = malformed.publisher.apply({ mode: 'ngrok', hostname: 'fixed-name.ngrok-free.dev' });
  (await malformed.launched()).child.stdout.write('t=2026 lvl=crit msg="command failed" err="authentication failed: The authtoken you specified does not look like a proper ngrok authtoken.\\nInstructions are on your dashboard"\n');
  expect((await rejected).error).toMatch(/ngrok refused to start: authentication failed: The authtoken you specified does not look like a proper ngrok authtoken\./);
  const silent = setup();
  await silent.publisher.saveSecret('ngrok', ngrokToken);
  expect((await silent.publisher.apply({ mode: 'ngrok', hostname: 'fixed-name.ngrok-free.dev' })).error).toMatch(/ngrok did not start/);
  const absent = setup();
  await absent.publisher.saveSecret('ngrok', ngrokToken);
  const missing = absent.publisher.apply({ mode: 'ngrok', hostname: 'fixed-name.ngrok-free.dev' });
  (await absent.launched()).child.emit('error', Object.assign(new Error('spawn'), { code: 'ENOENT' }));
  expect((await missing).error).toMatch(/ngrok is not installed/);
});

it('works with the default process, environment and timeouts when nothing is injected', async () => {
  const publisher = createPublisher({ dataDirectory: directory, port: 3000 });
  expect(await publisher.apply({ mode: 'off', hostname: null })).toEqual({ state: 'stopped', url: null, error: null });
  expect(await publisher.hasSecret('cloudflare')).toBe(false);
});

it('only reports the address once it answers from outside, retrying while DNS catches up', async () => {
  const answers = ['getaddrinfo ENOTFOUND', 'HTTP 530', null];
  const probe = vi.fn(async (_url: string) => answers.shift() ?? null);
  const { publisher, launched } = setup(probe);
  const pending = publisher.apply({ mode: 'cloudflare-quick', hostname: null });
  (await launched()).child.stderr.write(quickUrl + registered);
  expect(await pending).toEqual({ state: 'running', url: 'https://synthetic-words-here.trycloudflare.com', error: null });
  expect(probe).toHaveBeenCalledTimes(3);
  expect(probe).toHaveBeenCalledWith('https://synthetic-words-here.trycloudflare.com');
});

it('says what the public address answers when it never works, and leaves nothing running', async () => {
  const quick = setup(async () => 'HTTP 530');
  const pending = quick.publisher.apply({ mode: 'cloudflare-quick', hostname: null });
  const tunnel = await quick.launched();
  tunnel.child.stderr.write(quickUrl + registered);
  const result = await pending;
  expect(result).toMatchObject({ state: 'error', url: null });
  expect(result.error).toMatch(/does not answer.*HTTP 530/);
  expect(tunnel.child.kill).toHaveBeenCalled();
  const named = setup(async () => 'HTTP 404');
  await named.publisher.saveSecret('cloudflare', 'cf-token-synthetic');
  const namedPending = named.publisher.apply({ mode: 'cloudflare', hostname: 'org.example.com' });
  (await named.launched()).child.stderr.write(registered);
  expect((await namedPending).error).toMatch(/org\.example\.com.*HTTP 404.*route/s);
});

it('checks the public address with a real request to /api/health, naming DNS failures and bad answers', async () => {
  const fetchMock = vi.fn()
    .mockRejectedValueOnce(Object.assign(new Error('fetch failed'), { cause: { code: 'ENOTFOUND' } }))
    .mockRejectedValueOnce(new TypeError('boom'))
    .mockRejectedValueOnce('odd')
    .mockResolvedValueOnce(new Response('', { status: 530 }))
    .mockResolvedValueOnce(new Response('{"status":"ok"}', { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  try {
    const children: ReturnType<typeof child>[] = [];
    const spawn = vi.fn(() => { const entry = child(); children.push(entry); return entry; });
    const publisher = createPublisher({ dataDirectory: directory, port: 3000, spawn: spawn as never, readyTimeoutMs: 50, probeTimeoutMs: 2000, probeIntervalMs: 5 });
    const pending = publisher.apply({ mode: 'cloudflare-quick', hostname: null });
    await vi.waitFor(() => expect(children).toHaveLength(1));
    children[0]!.stderr.write(quickUrl + registered);
    expect((await pending).state).toBe('running');
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(fetchMock.mock.calls[0]![0]).toBe('https://synthetic-words-here.trycloudflare.com/api/health');
  } finally { vi.unstubAllGlobals(); }
});
