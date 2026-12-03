import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, type AppOptions } from '../app-fixture.ts';
import type { PublishStatus } from '../../packages/runner/src/publisher.ts';
import { totp } from '../totp.ts';

const origin = 'http://localhost:3000';
const published = 'https://synthetic-words.ngrok-free.dev';
const onNgrok = { mode: 'ngrok', hostname: 'synthetic-words.ngrok-free.dev' };
const password = 'Synthetic-Publication-2026!';

describe('publication: owner-only settings, mandatory two-step verification, trusted published origin', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let status: PublishStatus;
  const secrets = new Set<string>();
  const publisher = {
    status: () => status,
    apply: vi.fn(async (setting: { mode: string; hostname: string | null }): Promise<PublishStatus> => status = setting.mode === 'off' ? { state: 'stopped', url: null, error: null }
      : { state: 'running', url: `https://${setting.hostname}`, error: null }),
    hasSecret: vi.fn(async (provider: string) => secrets.has(provider)),
    saveSecret: vi.fn(async (provider: string) => { secrets.add(provider); }),
    stop: vi.fn(async () => {}),
    origin: 'app:8080',
  };
  const settings = (): AppOptions => ({
    databasePath: join(directory, 'app.db'), baseUrl: origin, publisher: publisher as never,
    authSecret: 'synthetic-publication-key-not-real-credentials', setupTokenFile: join(directory, 'setup-token'),
  });
  const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, cookie: string, payload?: object, from = origin) =>
    app.inject({ method, url, headers: { origin: from, cookie }, ...payload ? { payload } : {} });
  const signIn = (email: string, extra: object = {}, from = origin) => app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin: from }, payload: { email, password, ...extra } });
  const cookieOf = (response: Awaited<ReturnType<typeof signIn>>) => response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  async function enroll(cookie: string) {
    const started = (await call('POST', '/api/account/mfa/start', cookie, { password })).json();
    const confirmed = await call('POST', '/api/account/mfa/confirm', cookie, { code: totp(started.secret, new Date()) });
    return { secret: started.secret as string, backupCodes: confirmed.json().backupCodes as string[] };
  }

  let owner: string;
  let member: string;
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'aur-publication-'));
    status = { state: 'stopped', url: null, error: null };
    secrets.clear();
    publisher.apply.mockClear(); publisher.saveSecret.mockClear();
    app = await createApp(settings());
    const token = (await readFile(join(directory, 'setup-token'), 'utf8')).trim();
    await app.inject({ method: 'POST', url: '/api/setup', headers: { origin }, payload: { token, name: 'Owner', email: 'owner@example.com', password, organization: { name: 'Aurora', key: 'AUR' } } });
    owner = cookieOf(await signIn('owner@example.com'));
    const invitation = (await call('POST', '/api/invitations', owner, { email: 'dev@example.com', name: 'Dev' })).json().invitationToken;
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation, password } });
    member = cookieOf(await signIn('dev@example.com'));
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('is private to the instance owner and starts switched off', async () => {
    expect((await call('GET', '/api/publication', member)).statusCode).toBe(403);
    expect((await call('PUT', '/api/publication', member, { mode: 'off' })).statusCode).toBe(403);
    expect((await call('GET', '/api/publication', owner)).json()).toEqual({ mode: 'off', hostname: null, status: { state: 'stopped', url: null, error: null }, secrets: { cloudflare: false, ngrok: false }, mfa: { you: false, missing: 2 }, origin: 'app:8080' });
    expect((await call('PUT', '/api/publication', owner, { mode: 'tailscale-private' })).statusCode).toBe(400);
    expect((await call('PUT', '/api/publication', owner, { mode: 'cloudflare', hostname: 'bad host!' })).statusCode).toBe(400);
  });

  it('points invitation links at the public address only while the app is published', async () => {
    const invite = async (email: string) => (await call('POST', '/api/invitations', owner, { email, name: 'Guest' })).json();
    expect(await invite('off@example.com')).toMatchObject({ origin: null });
    await call('PUT', '/api/publication', owner, onNgrok);
    expect(await invite('ngrok@example.com')).toMatchObject({ origin: published });
    await call('PUT', '/api/publication', owner, { mode: 'cloudflare', hostname: 'org.example.com', secret: 'cf-token-synthetic' });
    expect(await invite('cloudflare@example.com')).toMatchObject({ origin: 'https://org.example.com' });
    // A tunnel that dropped is no address for the invitee, even with a saved hostname.
    status = { state: 'error', url: null, error: 'The tunnel disconnected.' };
    expect(await invite('error@example.com')).toMatchObject({ origin: null });
    status = { state: 'starting', url: null, error: null };
    expect(await invite('starting@example.com')).toMatchObject({ origin: null });
    await call('PUT', '/api/publication', owner, { mode: 'off' });
    expect(await invite('stopped@example.com')).toMatchObject({ origin: null });
  });

  it('publishes without two-step verification, and only warns: who lacks it is reported, nobody is blocked', async () => {
    const before = await call('GET', '/api/publication', owner);
    expect(before.json().mfa).toEqual({ you: false, missing: 2 });
    const accepted = await call('PUT', '/api/publication', owner, onNgrok);
    expect(accepted.statusCode).toBe(200);
    expect(accepted.json()).toMatchObject({ mode: 'ngrok', hostname: 'synthetic-words.ngrok-free.dev', status: { state: 'running', url: published }, mfa: { you: false, missing: 2 } });
    // Members keep working exactly as before.
    expect((await call('GET', '/api/session', member)).json().user).toMatchObject({ mfa: false });
    expect((await call('GET', '/api/organization/members', member)).statusCode).toBe(200);
    await enroll(owner);
    expect((await call('GET', '/api/publication', owner)).json().mfa).toEqual({ you: true, missing: 1 });
    // Turning it off stays possible while the server is public.
    const { secret } = await enroll(member);
    expect((await call('DELETE', '/api/account/mfa', member, { password, code: totp(secret, new Date(Date.now() + 30_000)) })).statusCode).toBe(200);
  });

  it('publishes a named tunnel with a stored token that is never returned, refuses the retired quick link, and survives a restart', async () => {
    const response = await call('PUT', '/api/publication', owner, { mode: 'cloudflare', hostname: 'org.example.com', secret: 'cf-token-synthetic' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ mode: 'cloudflare', hostname: 'org.example.com', status: { state: 'running', url: 'https://org.example.com' }, secrets: { cloudflare: true, ngrok: false } });
    expect(JSON.stringify(response.json())).not.toContain('cf-token-synthetic');
    expect(publisher.saveSecret).toHaveBeenCalledWith('cloudflare', 'cf-token-synthetic');
    expect((await call('PUT', '/api/publication', owner, { mode: 'cloudflare-quick' })).statusCode).toBe(400);
    expect(publisher.saveSecret).toHaveBeenCalledTimes(1);
    await call('PUT', '/api/publication', owner, { mode: 'cloudflare', hostname: 'org.example.com' });
    publisher.apply.mockClear();
    await app.close();
    app = await createApp(settings());
    await app.ready();
    await vi.waitFor(() => expect(publisher.apply).toHaveBeenCalledWith({ mode: 'cloudflare', hostname: 'org.example.com' }));
  });

  it('publishes on a fixed ngrok address with its own stored token, kept apart from the Cloudflare one', async () => {
    const response = await call('PUT', '/api/publication', owner, { mode: 'ngrok', hostname: 'fixed-name.ngrok-free.dev', secret: '2abcDEFghiJKLmnoPQRstuVWXyz_0123456789abcdef' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ mode: 'ngrok', hostname: 'fixed-name.ngrok-free.dev', status: { state: 'running', url: 'https://fixed-name.ngrok-free.dev' }, secrets: { cloudflare: false, ngrok: true } });
    expect(publisher.saveSecret).toHaveBeenCalledWith('ngrok', '2abcDEFghiJKLmnoPQRstuVWXyz_0123456789abcdef');
    expect(JSON.stringify(response.json())).not.toContain('2abcDEF');
    expect(publisher.apply).toHaveBeenLastCalledWith({ mode: 'ngrok', hostname: 'fixed-name.ngrok-free.dev' });
  });

  it('turns publishing off, and falls back to off when publishing fails or the token is refused', async () => {
    await call('PUT', '/api/publication', owner, onNgrok);
    expect((await call('PUT', '/api/publication', owner, { mode: 'off' })).json()).toMatchObject({ mode: 'off', status: { state: 'stopped' } });
    // Off takes no token or hostname; a method without a hostname is passed on as none, for the publisher to refuse.
    expect((await call('PUT', '/api/publication', owner, { mode: 'off', hostname: 'x.example.com', secret: 'cf-token-ignored' })).json()).toMatchObject({ mode: 'off', hostname: null });
    expect(publisher.saveSecret).not.toHaveBeenCalledWith(expect.anything(), 'cf-token-ignored');
    await call('PUT', '/api/publication', owner, { mode: 'cloudflare' });
    expect(publisher.apply).toHaveBeenLastCalledWith({ mode: 'cloudflare', hostname: null });
    publisher.apply.mockImplementationOnce(async () => status = { state: 'error', url: null, error: 'The Cloudflare tunnel did not connect. Check the token and the tunnel in Cloudflare.' });
    const failed = await call('PUT', '/api/publication', owner, onNgrok);
    expect(failed.statusCode).toBe(502);
    expect(failed.json()).toMatchObject({ error: expect.stringMatching(/did not connect/), status: { state: 'error' } });
    expect((await call('GET', '/api/publication', owner)).json().mode).toBe('off');
    publisher.saveSecret.mockRejectedValueOnce(new Error('That token does not look right.'));
    expect((await call('PUT', '/api/publication', owner, { mode: 'cloudflare', hostname: 'org.example.com', secret: 'x' })).statusCode).toBe(400);
    publisher.saveSecret.mockRejectedValueOnce('odd');
    expect((await call('PUT', '/api/publication', owner, { mode: 'cloudflare', hostname: 'org.example.com', secret: 'y' })).json()).toMatchObject({ error: 'Invalid key or token' });
    publisher.apply.mockImplementationOnce(async () => status = { state: 'error', url: null, error: null });
    expect((await call('PUT', '/api/publication', owner, onNgrok)).json()).toMatchObject({ error: 'Publishing failed' });
  });

  it('accepts the published origin, marks cookies Secure over HTTPS, and sends HSTS only while published', async () => {
    const { backupCodes } = await enroll(owner);
    expect((await signIn('owner@example.com', { code: backupCodes[0] }, published)).statusCode).toBe(403);
    await call('PUT', '/api/publication', owner, onNgrok);
    const viaTunnel = await signIn('owner@example.com', { code: backupCodes[1] }, published);
    expect(viaTunnel.statusCode).toBe(200);
    expect(viaTunnel.headers['set-cookie']).toEqual(expect.arrayContaining([expect.stringMatching(/; Secure/i)]));
    expect(viaTunnel.headers['strict-transport-security']).toBeDefined();
    const local = await signIn('owner@example.com', { code: backupCodes[2] });
    expect(String(local.headers['set-cookie'])).not.toMatch(/; Secure/i);
    await call('PUT', '/api/publication', owner, { mode: 'off' });
    expect((await signIn('owner@example.com', { code: backupCodes[3] }, published)).statusCode).toBe(403);
  });

  it('reports that publishing is unavailable when the server has no publisher', async () => {
    await app.close();
    app = await createApp({ ...settings(), publisher: undefined });
    expect((await call('GET', '/api/publication', owner)).statusCode).toBe(503);
  });

  it('refuses malformed or signed-out requests', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/publication', headers: { origin } })).statusCode).toBe(401);
    expect((await call('PUT', '/api/publication', owner, { mode: 'off', extra: true })).statusCode).toBe(400);
  });
});
