import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app-fixture.ts';
import { totp } from '../totp.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Mfa-Passw0rd-2026!';

describe('two-step verification: enrollment, sign-in with a code, backup codes', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let clock = new Date('2026-10-27T12:00:00Z');
  const call = (method: 'GET' | 'POST' | 'DELETE', url: string, cookie?: string, payload?: object) =>
    app.inject({ method, url, headers: { origin, ...cookie ? { cookie } : {} }, ...payload ? { payload } : {} });
  const signIn = (payload: object) => app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload });
  const cookieOf = (response: Awaited<ReturnType<typeof signIn>>) => response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');

  async function enroll(cookie: string) {
    const started = (await call('POST', '/api/account/mfa/start', cookie, { password })).json() as { secret: string; uri: string };
    const confirmed = await call('POST', '/api/account/mfa/confirm', cookie, { code: totp(started.secret, clock) });
    return { secret: started.secret, backupCodes: confirmed.json().backupCodes as string[], confirmed };
  }

  let owner: string;
  beforeEach(async () => {
    clock = new Date('2026-10-27T12:00:00Z');
    directory = await mkdtemp(join(tmpdir(), 'arz-mfa-'));
    app = await createApp({ databasePath: join(directory, 'app.sqlite'), baseUrl: origin, authSecret: 'synthetic-mfa-key-not-real-credentials-0001', setupTokenFile: join(directory, 'setup-token'), now: () => clock });
    const token = (await readFile(join(directory, 'setup-token'), 'utf8')).trim();
    await call('POST', '/api/setup', undefined, { token, name: 'Owner', email: 'owner@example.com', password, organization: { name: 'Arzov', key: 'ARZ' } });
    owner = cookieOf(await signIn({ email: 'owner@example.com', password }));
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('enrolls with the password and a first code, shows backup codes once, and reports the state in the session', async () => {
    expect((await call('GET', '/api/session', owner)).json().user).toMatchObject({ mfa: false });
    expect((await call('POST', '/api/account/mfa/start', owner, { password: 'wrong-password-123' })).statusCode).toBe(403);
    const started = (await call('POST', '/api/account/mfa/start', owner, { password })).json();
    expect(started.secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(started.uri).toMatch(/^otpauth:\/\/totp\/Arzov%20Org:owner%40example\.com\?secret=[A-Z2-7]{32}&issuer=Arzov%20Org/);
    expect((await call('POST', '/api/account/mfa/confirm', owner, { code: '000000' })).statusCode).toBe(400);
    const { backupCodes, confirmed } = await enroll(owner);
    expect(confirmed.statusCode).toBe(200);
    expect(backupCodes).toHaveLength(8);
    expect((await call('GET', '/api/session', owner)).json().user).toMatchObject({ mfa: true });
    expect((await call('POST', '/api/account/mfa/start', owner, { password })).statusCode).toBe(409);
  });

  it('asks for the code after a correct password, and never starts a session without a valid one', async () => {
    const { secret } = await enroll(owner);
    clock = new Date(clock.getTime() + 120_000);
    const missing = await signIn({ email: 'owner@example.com', password });
    expect(missing.statusCode).toBe(401);
    expect(missing.json()).toEqual({ error: 'Authentication failed', mfaRequired: true });
    expect(missing.cookies).toHaveLength(0);
    const wrongPassword = await signIn({ email: 'owner@example.com', password: 'wrong-password-123', code: totp(secret, clock) });
    expect(wrongPassword.json()).toEqual({ error: 'Authentication failed' });
    const wrongCode = await signIn({ email: 'owner@example.com', password, code: '123456' });
    expect(wrongCode.statusCode).toBe(401);
    // The password was right, so the person is told it is the code, and the code field stays.
    expect(wrongCode.json()).toEqual({ error: 'That code is not right.', mfaRequired: true });
    expect(wrongCode.cookies).toHaveLength(0);
    const ok = await signIn({ email: 'owner@example.com', password, code: totp(secret, clock) });
    expect(ok.statusCode).toBe(200);
    expect((await call('GET', '/api/session', cookieOf(ok))).statusCode).toBe(200);
    // The same code cannot be used twice.
    expect((await signIn({ email: 'owner@example.com', password, code: totp(secret, clock) })).statusCode).toBe(401);
    // The next step is accepted, and one step of clock drift is tolerated.
    expect((await signIn({ email: 'owner@example.com', password, code: totp(secret, clock, 1) })).statusCode).toBe(200);
  });

  it('confirms an enrollment once when the same code is submitted concurrently', async () => {
    const started = (await call('POST', '/api/account/mfa/start', owner, { password })).json();
    const results = await Promise.all([1, 2].map(() => call('POST', '/api/account/mfa/confirm', owner, { code: totp(started.secret, clock) })));
    expect(results.map((entry) => entry.statusCode).sort()).toEqual([200, 400]);
    expect(results.filter((entry) => entry.json().backupCodes)).toHaveLength(1);
  });

  it('accepts each backup code once and locks a person out after repeated wrong codes', async () => {
    const { backupCodes } = await enroll(owner);
    clock = new Date(clock.getTime() + 120_000);
    expect((await signIn({ email: 'owner@example.com', password, code: backupCodes[0] })).statusCode).toBe(200);
    expect((await signIn({ email: 'owner@example.com', password, code: backupCodes[0] })).statusCode).toBe(401);
    for (let attempt = 0; attempt < 5; attempt++) await signIn({ email: 'owner@example.com', password, code: '111111' });
    const locked = await signIn({ email: 'owner@example.com', password, code: backupCodes[1] });
    expect(locked.statusCode).toBe(429);
    expect(locked.json()).toEqual({ error: 'Too many wrong codes. Wait a few minutes and try again.' });
    expect(locked.cookies).toHaveLength(0);
    clock = new Date(clock.getTime() + 6 * 60_000);
    expect((await signIn({ email: 'owner@example.com', password, code: backupCodes[1] })).statusCode).toBe(200);
  });

  it('disables two-step verification only with the password and a valid code', async () => {
    const { secret } = await enroll(owner);
    expect((await call('DELETE', '/api/account/mfa', owner, { password, code: '000000' })).statusCode).toBe(403);
    clock = new Date(clock.getTime() + 60_000);
    expect((await call('DELETE', '/api/account/mfa', owner, { password, code: totp(secret, clock) })).statusCode).toBe(200);
    expect((await signIn({ email: 'owner@example.com', password })).statusCode).toBe(200);
  });

  it('rejects malformed requests, signed-out callers and people who never enrolled, without revealing accounts', async () => {
    expect((await call('POST', '/api/account/mfa/start', undefined, { password })).statusCode).toBe(401);
    expect((await call('POST', '/api/account/mfa/confirm', undefined, { code: '123456' })).statusCode).toBe(401);
    expect((await call('DELETE', '/api/account/mfa', undefined, { password, code: '123456' })).statusCode).toBe(401);
    expect((await call('POST', '/api/account/mfa/start', owner, {})).statusCode).toBe(400);
    expect((await call('POST', '/api/account/mfa/confirm', owner, { code: '1' })).statusCode).toBe(400);
    expect((await call('DELETE', '/api/account/mfa', owner, { password })).statusCode).toBe(400);
    // No pending enrollment, or never enrolled: nothing to confirm or disable.
    expect((await call('POST', '/api/account/mfa/confirm', owner, { code: '123456' })).statusCode).toBe(400);
    expect((await call('DELETE', '/api/account/mfa', owner, { password, code: '123456' })).statusCode).toBe(403);
    // A code sent by someone without two-step verification, or for an unknown email, changes nothing.
    expect((await signIn({ email: 'owner@example.com', password, code: '123456' })).statusCode).toBe(200);
    expect((await signIn({ email: 'nobody@example.com', password, code: '123456' })).statusCode).toBe(401);
    // A restarted enrollment replaces the pending secret.
    const first = (await call('POST', '/api/account/mfa/start', owner, { password })).json().secret;
    const second = (await call('POST', '/api/account/mfa/start', owner, { password })).json().secret;
    expect(second).not.toBe(first);
    expect((await call('POST', '/api/account/mfa/confirm', owner, { code: totp(first, clock) })).statusCode).toBe(400);
  });

  it('accepts a code typed the way authenticator apps show it, with spaces, and backup codes with or without the dash', async () => {
    const { secret, backupCodes } = await enroll(owner);
    clock = new Date(clock.getTime() + 120_000);
    const code = totp(secret, clock);
    expect((await signIn({ email: 'owner@example.com', password, code: `${code.slice(0, 3)} ${code.slice(3)}` })).statusCode).toBe(200);
    expect((await signIn({ email: 'owner@example.com', password, code: ` ${backupCodes[0]!.replace('-', '')} ` })).statusCode).toBe(200);
  });
});
