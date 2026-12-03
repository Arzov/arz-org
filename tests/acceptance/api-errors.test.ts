import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app-fixture.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

describe('HTTP validation and security boundaries', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>> | undefined;
  const origin = 'https://control.example.test';
  beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'aur-http-test-')); });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });
  function options() { return { databasePath: ':memory:', baseUrl: origin, authSecret: 'synthetic-long-enough-key-only-for-tests', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapEmail: 'admin@aurora.local', bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS }; }

  it('rejects unsafe base URLs, short keys and inaccessible setup paths before serving', async () => {
    for (const baseUrl of ['file:///tmp', 'https://user:pass@example.test', 'https://example.test/path', 'https://example.test/?secret=x', 'https://example.test/#fragment']) {
      await expect(createApp({ ...options(), baseUrl })).rejects.toThrow('ZORG_BASE_URL');
    }
    await expect(createApp({ ...options(), authSecret: 'short' })).rejects.toThrow('persistent authentication secret');
    await expect(createApp({ ...options(), bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapEmail: 'admin@aurora.local', bootstrapPasswordFile: join(directory, 'missing', 'setup') })).rejects.toThrow('private setup file');
  });

  it('uses Secure cookies over HTTPS and refuses unauthorized password or invitation operations', async () => {
    app = await createApp(options());
    const anonymous = await app.inject({ method: 'POST', url: '/api/account/password', headers: { origin }, payload: {} });
    expect(anonymous.statusCode).toBe(401);
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    const login = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@aurora.local', password: initial } });
    expect(login.cookies.some((cookie) => cookie.secure && cookie.httpOnly)).toBe(true);
    const cookie = login.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
    const headers = { origin, cookie };
    expect((await app.inject({ method: 'POST', url: '/api/account/password', headers, payload: { currentPassword: initial, newPassword: initial } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/account/password', headers, payload: { currentPassword: 'wrong', newPassword: 'a-different-strong-password' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/account/password', headers, payload: { currentPassword: initial, newPassword: 'short' } })).statusCode).toBe(400);
    const response = await app.inject('/api/health');
    expect(response.json()).toEqual({ status: 'ok' });
    expect(response.headers['strict-transport-security']).toContain('max-age');
    expect(response.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect((await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'invalid', password: 'x' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/auth/sign-out', headers, payload: { unexpected: true } })).statusCode).toBe(400);
    expect((await app.inject({ url: '/api/auth/get-session', headers })).statusCode).toBe(200);
  });

  it('accepts a new password from 8 characters and refuses 7', async () => {
    app = await createApp(options());
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    const login = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@aurora.local', password: initial } });
    const headers = { origin, cookie: login.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ') };
    const seven = await app.inject({ method: 'POST', url: '/api/account/password', headers, payload: { currentPassword: initial, newPassword: 'seven77' } });
    expect(seven.statusCode).toBe(400);
    expect(seven.json().error).toContain('8–128');
    expect((await app.inject({ method: 'POST', url: '/api/account/password', headers, payload: { currentPassword: initial, newPassword: 'eight888' } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@aurora.local', password: 'eight888' } })).statusCode).toBe(200);
  });

  it('rejects unexpected payloads, an existing-user invitation, and oversized requests', async () => {
    app = await createApp(options());
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    const login = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@aurora.local', password: initial } });
    const cookie = login.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
    const headers = { origin, cookie };
    expect((await app.inject({ method: 'POST', url: '/api/account/password', headers, payload: { currentPassword: initial, newPassword: 'a-different-strong-password' } })).statusCode).toBe(200);
    const fresh = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@aurora.local', password: 'a-different-strong-password' } });
    headers.cookie = fresh.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
    expect((await app.inject({ method: 'POST', url: '/api/invitations', headers, payload: { email: 'admin@aurora.local', name: 'Duplicate' } })).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: '/api/invitations', headers, payload: { email: 'broken', name: '' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/invitations', headers, payload: { email: 'new@example.com', name: 'x'.repeat(17_000) } })).statusCode).toBe(400);
  });

  it('rate-limits repeated authentication attempts and uses no-store responses', async () => {
    app = await createApp(options());
    let status = 0;
    for (let attempt = 0; attempt < 31; attempt += 1) {
      const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'invalid', password: 'x' } });
      status = response.statusCode;
      expect(response.headers['cache-control']).toBe('no-store');
    }
    expect(status).toBe(429);
  });
});
