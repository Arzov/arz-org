import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app-fixture.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

const origin = 'http://localhost:3000';
const password = 'Correct-Horse-Battery-2026!';
const authSecret = 'synthetic-test-secret-not-used-in-any-real-installation';

describe('first-slice authenticated application', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let temporaryPassword: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'aur-test-'));
    app = await createApp({
      databasePath: ':memory:', baseUrl: origin,
      authSecret, bootstrapEmail: 'admin@aurora.local',
      bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'initial-password'), bootstrapImport: DEFINITIONS,
    });
    await app.ready();
    temporaryPassword = (await readFile(join(directory, 'initial-password'), 'utf8')).trim();
  });

  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  async function login(email: string, userPassword: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: userPassword } });
    expect(response.statusCode).toBe(200);
    return response.cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
  }

  async function activateAdmin() {
    const cookie = await login('admin@aurora.local', temporaryPassword);
    const response = await app.inject({ method: 'POST', url: '/api/account/password', headers: { origin, cookie }, payload: { currentPassword: temporaryPassword, newPassword: password } });
    expect(response.statusCode).toBe(200);
    return login('admin@aurora.local', password);
  }

  it('requires authentication, disables public registration and offers no way to create organizations', async () => {
    expect((await app.inject('/api/catalog')).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/auth/sign-up/email', headers: { origin }, payload: { name: 'Intruder', email: 'outsider@example.com', password } })).statusCode).toBe(403);
    const cookie = await activateAdmin();
    expect((await app.inject({ method: 'POST', url: '/api/organizations', headers: { origin, cookie }, payload: { name: 'Other', key: 'OTH' } })).statusCode).toBe(404);
  });

  it('uses a random initial password and gates every privileged resource until rotation', async () => {
    expect(temporaryPassword.length).toBeGreaterThanOrEqual(24);
    expect(temporaryPassword).not.toBe('admin');
    const cookie = await login('admin@aurora.local', temporaryPassword);
    expect((await app.inject({ url: '/api/session', headers: { cookie } })).json().user).toMatchObject({ role: 'admin', mustChangePassword: true });
    expect((await app.inject({ url: '/api/catalog', headers: { cookie } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/api/invitations', headers: { origin, cookie }, payload: { email: 'friend@example.com', name: 'Friend' } })).statusCode).toBe(403);
    const activeCookie = await activateAdmin();
    const catalog = await app.inject({ url: '/api/catalog', headers: { cookie: activeCookie } });
    expect(catalog.statusCode).toBe(200);
    expect(catalog.json().organization.key).toBe('AUR');
    // The two projects plus the reserved ORG scope; built-in skills plus the 18 imported ones.
    expect(catalog.json().projects.map((project: { key: string }) => project.key)).toEqual(['AUR', 'STL', 'ORG']);
    expect(catalog.json().agents).toHaveLength(2);
    expect(catalog.json().skills.filter((skill: { scope: string }) => skill.scope === 'organization')).toHaveLength(18);
    const oldLogin = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@aurora.local', password: temporaryPassword } });
    expect(oldLogin.statusCode).toBe(401);
  });

  it('requires same-origin mutation and rejects client-assigned admin privileges', async () => {
    const cookie = await activateAdmin();
    const missingOrigin = await app.inject({ method: 'POST', url: '/api/invitations', headers: { cookie }, payload: { email: 'friend@example.com', name: 'Friend' } });
    expect(missingOrigin.statusCode).toBe(403);
    const foreignOrigin = await app.inject({ method: 'POST', url: '/api/invitations', headers: { cookie, origin: 'https://evil.invalid' }, payload: { email: 'friend@example.com', name: 'Friend' } });
    expect(foreignOrigin.statusCode).toBe(403);
    const escalation = await app.inject({ method: 'POST', url: '/api/invitations', headers: { cookie, origin }, payload: { email: 'friend@example.com', name: 'Friend', role: 'admin' } });
    expect(escalation.statusCode).toBe(400);
  });

  it('accepts a single-use invitation and forbids collaborator administration', async () => {
    const cookie = await activateAdmin();
    const invitation = await app.inject({ method: 'POST', url: '/api/invitations', headers: { origin, cookie }, payload: { email: 'friend@example.com', name: 'Friend' } });
    expect(invitation.statusCode).toBe(201);
    expect(invitation.headers['cache-control']).toContain('no-store');
    const token = invitation.json().invitationToken;
    expect(token.length).toBeGreaterThanOrEqual(32);
    const accept = () => app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token, password } });
    expect((await accept()).statusCode).toBe(201);
    expect((await accept()).statusCode).toBe(400);
    const collaborator = await login('friend@example.com', password);
    expect((await app.inject({ url: '/api/session', headers: { cookie: collaborator } })).json().user).toMatchObject({ role: 'collaborator', mustChangePassword: false });
    expect((await app.inject({ method: 'POST', url: '/api/invitations', headers: { origin, cookie: collaborator }, payload: { name: 'Another', email: 'another@example.com' } })).statusCode).toBe(403);
    expect((await app.inject({ url: '/api/catalog', headers: { cookie: collaborator } })).statusCode).toBe(200);
  });

  it('consumes an invitation atomically when accepted concurrently', async () => {
    const cookie = await activateAdmin();
    const invitation = await app.inject({ method: 'POST', url: '/api/invitations', headers: { origin, cookie }, payload: { email: 'race@example.com', name: 'Race' } });
    const token = invitation.json().invitationToken;
    const responses = await Promise.all([1, 2].map(() => app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token, password } })));
    expect(responses.map((response) => response.statusCode).sort()).toEqual([201, 400]);
  });

  it('rejects weak passwords without consuming a usable invitation', async () => {
    const cookie = await activateAdmin();
    const invitation = await app.inject({ method: 'POST', url: '/api/invitations', headers: { origin, cookie }, payload: { email: 'weak@example.com', name: 'Weak' } });
    const token = invitation.json().invitationToken;
    expect((await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token, password: 'short' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token, password: 'seven77' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token, password: 'eight888' } })).statusCode).toBe(201);
    expect((await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: 'invented', password } })).statusCode).toBe(400);
  });

  it('invalidates the previous invitation when an admin reissues it', async () => {
    const cookie = await activateAdmin();
    const invite = () => app.inject({ method: 'POST', url: '/api/invitations', headers: { origin, cookie }, payload: { email: 'reissue@example.com', name: 'Reissue' } });
    const old = (await invite()).json().invitationToken;
    const latest = (await invite()).json().invitationToken;
    expect(latest).not.toBe(old);
    expect((await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: old, password } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: latest, password } })).statusCode).toBe(201);
  });

  it('expires invitation links after 24 hours', async () => {
    await app.close();
    let time = Date.now();
    app = await createApp({ databasePath: ':memory:', baseUrl: origin, authSecret, bootstrapEmail: 'admin@aurora.local', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'expiry-password'), now: () => new Date(time) });
    await app.ready();
    temporaryPassword = (await readFile(join(directory, 'expiry-password'), 'utf8')).trim();
    const cookie = await activateAdmin();
    const invitation = await app.inject({ method: 'POST', url: '/api/invitations', headers: { origin, cookie }, payload: { email: 'expiry@example.com', name: 'Expiry' } });
    time += 24 * 60 * 60 * 1000 + 1;
    expect((await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation.json().invitationToken, password } })).statusCode).toBe(400);
  });

  it('uses revocable HttpOnly same-site sessions and does not leak credentials from API responses', async () => {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@aurora.local', password: temporaryPassword } });
    expect(response.cookies.some((cookie) => cookie.httpOnly && String(cookie.sameSite).toLowerCase() === 'lax')).toBe(true);
    const cookie = response.cookies.map((item) => `${item.name}=${item.value}`).join('; ');
    const session = await app.inject({ url: '/api/session', headers: { cookie } });
    expect(session.body).not.toContain(temporaryPassword);
    expect(session.json()).not.toHaveProperty('token');
    expect((await app.inject({ method: 'POST', url: '/api/auth/sign-out', headers: { origin, cookie } })).statusCode).toBe(200);
    expect((await app.inject({ url: '/api/session', headers: { cookie } })).statusCode).toBe(401);
  });

  it('restarts without recreating the admin password or losing the initialized catalog', async () => {
    await app.close();
    const settings = { databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret, bootstrapEmail: 'admin@aurora.local', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'persistent-password'), bootstrapImport: DEFINITIONS };
    app = await createApp(settings);
    await app.ready();
    temporaryPassword = (await readFile(settings.bootstrapPasswordFile, 'utf8')).trim();
    await activateAdmin();
    await app.close();
    await rm(settings.bootstrapPasswordFile, { force: true });
    app = await createApp(settings);
    await app.ready();
    await expect(readFile(settings.bootstrapPasswordFile)).rejects.toMatchObject({ code: 'ENOENT' });
    const cookie = await login('admin@aurora.local', password);
    const catalog = await app.inject({ url: '/api/catalog', headers: { cookie } });
    expect(catalog.json().projects).toHaveLength(3);
    expect((await app.inject({ url: '/api/session', headers: { cookie } })).json().user.mustChangePassword).toBe(false);
  });

  it('rejects normalization-equivalent replacements for the initial credential', async () => {
    const cookie = await login('admin@aurora.local', temporaryPassword);
    const equivalent = Array.from(temporaryPassword, (character) => String.fromCharCode(character.charCodeAt(0) + 0xfee0)).join('');
    expect(equivalent.normalize('NFKC')).toBe(temporaryPassword);
    const rotate = await app.inject({ method: 'POST', url: '/api/account/password', headers: { origin, cookie }, payload: { currentPassword: temporaryPassword, newPassword: equivalent } });
    expect(rotate.statusCode).toBe(400);
    expect((await app.inject({ url: '/api/session', headers: { cookie } })).json().user.mustChangePassword).toBe(true);
    expect((await app.inject({ url: '/api/catalog', headers: { cookie } })).statusCode).toBe(403);
  });

  it('revokes previously issued sessions and any overlapping login with an old credential', async () => {
    const cookie = await login('admin@aurora.local', temporaryPassword);
    const [overlapping, rotated] = await Promise.all([
      app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'ADMIN@AURORA.LOCAL', password: temporaryPassword } }),
      app.inject({ method: 'POST', url: '/api/account/password', headers: { origin, cookie }, payload: { currentPassword: temporaryPassword, newPassword: password } }),
    ]);
    expect(rotated.statusCode).toBe(200);
    if (overlapping.statusCode === 200) {
      const oldCookie = overlapping.cookies.map((item) => `${item.name}=${item.value}`).join('; ');
      expect((await app.inject({ url: '/api/session', headers: { cookie: oldCookie } })).statusCode).toBe(401);
    } else expect(overlapping.statusCode).toBe(401);
    expect((await app.inject({ url: '/api/session', headers: { cookie } })).statusCode).toBe(401);
  });
});
