import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp, connectionFor } from '../app-fixture.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import { createGoogleDrive, DRIVE_SCOPE, GoogleDriveError } from '../../apps/api/src/google-drive.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

let directory: string;
let app: Awaited<ReturnType<typeof createApp>>;
let cookie: string;
const origin = 'http://localhost:3000';
const password = 'Synthetic-Drive-Password-2026!';
const settings = () => ({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-drive-auth-not-real-credentials-01', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapEmail: 'admin@aurora.local', bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
const call = (method: 'GET' | 'PUT' | 'POST' | 'DELETE', url: string, payload?: object, auth = cookie) => app.inject({ method, url, headers: { origin, cookie: auth }, ...(payload ? { payload } : {}) });
const login = async (email: string, secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } })).cookies.map(entry => `${entry.name}=${entry.value}`).join('; ');
const CLIENT = '123456789012-abcdefghijklmnop.apps.googleusercontent.com';
const SECRET = 'GOCSPX-synthetic-secret-value';

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'zorg-drive-'));
  app = await createApp(settings());
  const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
  cookie = await login('admin@aurora.local', initial);
  await call('POST', '/api/account/password', { currentPassword: initial, newPassword: password });
  cookie = await login('admin@aurora.local', password);
});
afterEach(async () => { vi.unstubAllGlobals(); await app?.close(); await rm(directory, { recursive: true, force: true }); });

/** A pretend Google: what its token endpoint answers, and every request it received. */
function google(answers: (values: URLSearchParams, url: string) => { status?: number; body: object } | 'unreachable') {
  const requests: { url: string; values: URLSearchParams }[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const values = new URLSearchParams(String(init?.body ?? ''));
    requests.push({ url: String(url), values });
    const answer = answers(values, String(url));
    if (answer === 'unreachable') throw new TypeError('network down');
    return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200 });
  });
  return { fetchMock, requests };
}
const idToken = (email: string) => `x.${Buffer.from(JSON.stringify({ email })).toString('base64url')}.y`;

async function world(fake: ReturnType<typeof google>, instanceClient?: { clientId?: string; clientSecret?: string }) {
  const user = (await call('GET', '/api/session')).json().user;
  const persistence = await openPersistence(await connectionFor(join(directory, 'app.db')));
  let clock = new Date('2026-11-08T12:00:00Z');
  const drive = createGoogleDrive({ persistence, authSecret: settings().authSecret, baseUrl: origin, now: () => clock, fetch: fake.fetchMock as never, instanceClient });
  // The bootstrap account owns the instance: the only one who sets the Google OAuth client.
  const admin = { id: user.id as string, organizationId: user.organization.id as string, role: 'admin', instanceOwner: true };
  return { drive, persistence, admin, person: { ...admin, id: 'another-person', role: 'collaborator', instanceOwner: false }, otherAdmin: { ...admin, id: 'another-admin', instanceOwner: false }, advance: (ms: number) => { clock = new Date(clock.getTime() + ms); } };
}
const stateOf = (url: string) => new URL(url).searchParams.get('state')!;

it('lets only the instance owner set the organization client, refuses what Google rejects, and keeps the secret sealed', async () => {
  const bad = google(values => ({ status: 401, body: { error: 'invalid_client' } }));
  const { drive, persistence, admin, person, otherAdmin } = await world(bad);
  await expect(drive.saveClient(person, { clientId: CLIENT, clientSecret: SECRET })).rejects.toMatchObject({ statusCode: 403 });
  // An organization admin who does not own the instance can neither see nor change the client, like publishing.
  await expect(drive.saveClient(otherAdmin, { clientId: CLIENT, clientSecret: SECRET })).rejects.toMatchObject({ statusCode: 403 });
  await expect(drive.removeClient(otherAdmin)).rejects.toMatchObject({ statusCode: 403 });
  expect(await drive.status(otherAdmin)).not.toHaveProperty('admin');
  await expect(drive.saveClient(admin, { clientId: 'nope', clientSecret: SECRET })).rejects.toMatchObject({ statusCode: 400 });
  await expect(drive.saveClient(admin, { clientId: CLIENT, clientSecret: 'short' })).rejects.toMatchObject({ statusCode: 400 });
  await expect(drive.saveClient(admin, { clientId: CLIENT, clientSecret: SECRET })).rejects.toThrow(/did not accept/);
  expect((await drive.status(admin)).configured).toBe(false);

  // A client Google knows answers a made-up code with invalid_grant.
  const known = google(() => ({ status: 400, body: { error: 'invalid_grant' } }));
  const second = await world(known);
  expect(await second.drive.saveClient(second.admin, { clientId: CLIENT, clientSecret: SECRET })).toEqual({ validated: true });
  expect(known.requests[0]!.values.get('client_id')).toBe(CLIENT);
  const status = await second.drive.status(second.admin);
  expect(status).toMatchObject({ configured: true, connected: false, admin: { source: 'organization', clientId: CLIENT, redirectUri: `${origin}/api/connections/google-drive/callback` } });
  // The owner sees every redirect URI to register in Google Cloud, one per address this server answers on.
  expect(status.admin!.redirectUris).toContain(`${origin}/api/connections/google-drive/callback`);
  expect(JSON.stringify(status)).not.toContain(SECRET);
  // A collaborator sees whether Drive is set up, never how.
  expect(await second.drive.status(second.person)).toEqual({ configured: true, connected: false, needsReconnect: false, account: null });
  const stored = (await persistence.googleDrive.client(admin.organizationId))!;
  expect(stored.clientSecretSealed).not.toContain(SECRET);
  expect(JSON.stringify(await persistence.db.execute(sql`select * from google_drive_client`))).not.toContain(SECRET);

  // An unreachable Google does not stop the setup; it is reported as not validated.
  const offline = google(() => 'unreachable');
  const third = await world(offline);
  expect(await third.drive.saveClient(third.admin, { clientId: CLIENT, clientSecret: SECRET })).toEqual({ validated: false });
});

it('signs a person in with PKCE and a one-time state, and keeps only a sealed refresh token', async () => {
  const fake = google((values) => values.get('grant_type') === 'authorization_code' && values.get('code') === 'good'
    ? { body: { access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 3600, scope: `openid email ${DRIVE_SCOPE}`, id_token: idToken('ada@company.example') } }
    : { status: 400, body: { error: 'invalid_grant' } });
  const { drive, persistence, admin, person } = await world(fake);
  await expect(drive.startConnect(person)).rejects.toMatchObject({ statusCode: 409 });
  await drive.saveClient(admin, { clientId: CLIENT, clientSecret: SECRET });

  const { url } = await drive.startConnect(admin);
  const query = new URL(url).searchParams;
  expect(new URL(url).origin + new URL(url).pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
  expect(query.get('client_id')).toBe(CLIENT);
  expect(query.get('redirect_uri')).toBe(`${origin}/api/connections/google-drive/callback`);
  expect(query.get('scope')!.split(' ')).toEqual(['openid', 'email', DRIVE_SCOPE]);
  expect(query.get('access_type')).toBe('offline');
  // Google shows the account chooser every time, so the person can connect another account.
  expect(query.get('prompt')).toBe('select_account consent');
  expect(query.get('code_challenge_method')).toBe('S256');

  // Someone else cannot finish this sign-in, and a state works once.
  await expect(drive.complete({ state: stateOf(url), code: 'good' }, 'someone-else')).rejects.toMatchObject({ statusCode: 400 });
  await expect(drive.complete({ state: stateOf(url), code: 'good' }, admin.id)).rejects.toMatchObject({ statusCode: 400 });
  const fresh = (await drive.startConnect(admin)).url;
  const challenge = new URL(fresh).searchParams.get('code_challenge');
  expect(await drive.complete({ state: stateOf(fresh), code: 'good' }, admin.id)).toEqual({ account: 'ada@company.example' });
  const exchange = fake.requests.filter(request => request.values.get('code') === 'good').at(-1)!.values;
  expect(createHash('sha256').update(exchange.get('code_verifier')!).digest('base64url')).toBe(challenge);
  expect(exchange.get('client_secret')).toBe(SECRET);
  await expect(drive.complete({ state: stateOf(fresh), code: 'good' }, admin.id)).rejects.toBeInstanceOf(GoogleDriveError);

  expect(await drive.status(admin)).toMatchObject({ connected: true, needsReconnect: false, account: 'ada@company.example' });
  expect((await drive.status(person)).connected).toBe(false);
  expect((await persistence.googleDrive.connection(admin.organizationId, admin.id))!.refreshTokenSealed).not.toContain('refresh-1');
});

it('refuses a sign-in without Drive access or after the state expired', async () => {
  const fake = google(() => ({ body: { access_token: 'a', refresh_token: 'r', scope: 'openid email', id_token: idToken('x@y.z') } }));
  const { drive, admin, advance } = await world(fake);
  await drive.saveClient(admin, { clientId: CLIENT, clientSecret: SECRET });
  const declined = (await drive.startConnect(admin)).url;
  await expect(drive.complete({ state: stateOf(declined), code: 'c' }, admin.id)).rejects.toThrow(/Drive access was not allowed/);
  const stale = (await drive.startConnect(admin)).url;
  advance(11 * 60 * 1000);
  await expect(drive.complete({ state: stateOf(stale), code: 'c' }, admin.id)).rejects.toThrow(/expired/);
  expect((await drive.status(admin)).connected).toBe(false);
});

it('refreshes access tokens on demand, asks to reconnect when Google revokes the grant, and disconnects with a revocation', async () => {
  let revoked = false;
  const fake = google((values, url) => {
    if (url.includes('revoke')) return { body: {} };
    if (values.get('grant_type') === 'refresh_token') return revoked
      ? { status: 400, body: { error: 'invalid_grant' } }
      : { body: { access_token: `access-${fake.requests.length}`, expires_in: 3600 } };
    return { body: { access_token: 'first', refresh_token: 'refresh-1', expires_in: 3600, scope: DRIVE_SCOPE, id_token: idToken('ada@company.example') } };
  });
  const { drive, admin, advance } = await world(fake);
  await expect(drive.accessToken(admin)).rejects.toMatchObject({ statusCode: 409 });
  await drive.saveClient(admin, { clientId: CLIENT, clientSecret: SECRET });
  await drive.complete({ state: stateOf((await drive.startConnect(admin)).url), code: 'c' }, admin.id);
  // The token from sign-in is reused until it nearly expires; then it is refreshed with the sealed refresh token.
  expect(await drive.accessToken(admin)).toBe('first');
  advance(2 * 60 * 60 * 1000);
  const refreshed = await drive.accessToken(admin);
  expect(refreshed).toMatch(/^access-/);
  expect(fake.requests.at(-1)!.values.get('refresh_token')).toBe('refresh-1');
  expect(await drive.accessToken(admin)).toBe(refreshed);

  revoked = true; advance(2 * 60 * 60 * 1000);
  await expect(drive.accessToken(admin)).rejects.toThrow(/connected again/);
  expect(await drive.status(admin)).toMatchObject({ connected: false, needsReconnect: true });

  await drive.complete({ state: stateOf((await drive.startConnect(admin)).url), code: 'c' }, admin.id);
  expect((await drive.status(admin)).connected).toBe(true);
  await drive.disconnect(admin);
  expect(fake.requests.at(-1)).toMatchObject({ url: expect.stringContaining('revoke') });
  expect(fake.requests.at(-1)!.values.get('token')).toBe('refresh-1');
  expect(await drive.status(admin)).toMatchObject({ connected: false, account: null });
});

it('uses the instance client only when the organization has none, and drops connections when the client changes', async () => {
  const fake = google((values) => values.get('grant_type') === 'authorization_code' && values.get('code') === 'c'
    ? { body: { access_token: 'a', refresh_token: 'r', expires_in: 3600, scope: DRIVE_SCOPE, id_token: idToken('ada@company.example') } }
    : { status: 400, body: { error: 'invalid_grant' } });
  const { drive, admin, person } = await world(fake, { clientId: '999-instance.apps.googleusercontent.com', clientSecret: 'instance-secret-value' });
  expect(await drive.status(person)).toMatchObject({ configured: true });
  expect(await drive.status(admin)).toMatchObject({ admin: { source: 'instance', clientId: '999-instance.apps.googleusercontent.com' } });
  expect(new URL((await drive.startConnect(admin)).url).searchParams.get('client_id')).toBe('999-instance.apps.googleusercontent.com');

  await drive.saveClient(admin, { clientId: CLIENT, clientSecret: SECRET });
  expect(new URL((await drive.startConnect(admin)).url).searchParams.get('client_id')).toBe(CLIENT);
  await drive.complete({ state: stateOf((await drive.startConnect(admin)).url), code: 'c' }, admin.id);
  expect((await drive.status(admin)).connected).toBe(true);
  // The same client with a new secret keeps connections; another client cannot use the old tokens.
  await drive.saveClient(admin, { clientId: CLIENT, clientSecret: `${SECRET}-rotated` });
  expect((await drive.status(admin)).connected).toBe(true);
  await drive.saveClient(admin, { clientId: '555-other.apps.googleusercontent.com', clientSecret: SECRET });
  expect((await drive.status(admin)).connected).toBe(false);
  await drive.removeClient(admin);
  expect(await drive.status(admin)).toMatchObject({ admin: { source: 'instance' } });
});

it('serves Drive status, admin-only setup and the sign-in redirect over HTTP', async () => {
  expect((await call('GET', '/api/connections/google-drive', undefined, '')).statusCode).toBe(401);
  const status = (await call('GET', '/api/connections/google-drive')).json();
  expect(status).toMatchObject({ configured: false, connected: false, admin: { source: null, redirectUri: `${origin}/api/connections/google-drive/callback` } });
  expect((await call('PUT', '/api/connections/google-drive/client', { clientId: 'nope', clientSecret: SECRET })).statusCode).toBe(400);
  expect((await call('PUT', '/api/connections/google-drive/client', { clientId: CLIENT })).statusCode).toBe(400);
  expect((await call('POST', '/api/connections/google-drive/connect', {})).statusCode).toBe(409);
  expect((await call('DELETE', '/api/connections/google-drive/client')).statusCode).toBe(200);
  // Google's redirect: an unknown state goes back to Connectors with an error, never a page of details.
  const back = await call('GET', '/api/connections/google-drive/callback?state=unknown&code=abc');
  expect(back.statusCode).toBe(302);
  expect(back.headers.location).toBe(`${origin}/?google=error#connectors`);
  expect((await call('GET', '/api/connections/google-drive/callback?state=unknown&error=access_denied')).headers.location).toBe(`${origin}/?google=denied#connectors`);
  expect((await call('GET', '/api/connections/google-drive/callback?state=x&code=y', undefined, '')).statusCode).toBe(401);
});
