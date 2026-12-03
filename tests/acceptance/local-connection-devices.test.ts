import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app-fixture.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Local-Devices-Password-2026!';
const tool = { available: true, version: null };
const capabilities = (root?: string) => ({ platform: 'darwin', arch: 'arm64', git: tool, githubCli: tool, docker: tool, ...(root ? { worktreesRoot: root } : {}) });

describe('remembered local computers', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  const headers = () => ({ origin, cookie, host: 'localhost:3000' });
  const call = (method: 'GET' | 'POST' | 'DELETE', path: string, body?: object) => app.inject({ method, url: path, headers: headers(), ...body ? { payload: body } : {} });
  const options = () => ({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-local-devices-auth-secret-only', bootstrapEmail: 'owner@example.com', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, now: () => new Date('2026-11-01T12:00:00Z') });
  const login = async (secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'owner@example.com', password: secret } })).cookies.map(entry => `${entry.name}=${entry.value}`).join('; ');
  const pair = async (offerId: string, computer: ReturnType<typeof capabilities>, deviceId?: string) => {
    const requested = await app.inject({ method: 'POST', url: '/api/local-review/pairings/request', payload: { offerId, capabilities: computer, ...(deviceId ? { deviceId } : {}) } });
    expect(requested.statusCode, requested.body).toBe(201);
    const { code, secret } = requested.json() as { code: string; secret: string };
    expect((await call('POST', `/api/local-review/pairings/${code}/authorize`)).statusCode).toBe(200);
    const claimed = await app.inject({ method: 'POST', url: '/api/local-review/pairings/claim', payload: { code, secret, capabilities: computer } });
    expect(claimed.statusCode, claimed.body).toBe(201);
    return claimed.json() as { token: string; device: { id: string; profileId: string } };
  };
  const offerId = async () => (await call('POST', '/api/local-review/connections', {})).json().offer.id as string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'aur-local-devices-'));
    app = await createApp(options());
    cookie = await login((await readFile(join(directory, 'initial'), 'utf8')).trim());
    await app.inject({ method: 'POST', url: '/api/account/password', headers: { origin, cookie }, payload: { currentPassword: (await readFile(join(directory, 'initial'), 'utf8')).trim(), newPassword: password } });
    cookie = await login(password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('remembers the computer and its work folder across a server restart', async () => {
    const id = await offerId();
    const claimed = await pair(id, capabilities('/Users/ana/Zorg'));
    const before = (await call('GET', '/api/local-review')).json();
    expect(before.devices).toHaveLength(1);
    expect(before.devices[0]).toMatchObject({ id: claimed.device.profileId, worktreesRoot: '/Users/ana/Zorg', connected: true });

    await app.close();
    app = await createApp(options());
    cookie = await login(password);
    await offerId();
    const after = (await call('GET', '/api/local-review')).json();
    expect(after.devices).toHaveLength(1);
    expect(after.devices[0]).toMatchObject({ id: claimed.device.profileId, worktreesRoot: '/Users/ana/Zorg', connected: false });
    expect(after.devices[0].lastConnectedAt).toEqual(expect.any(String));
  });

  it('keeps a profile without a work folder and treats an unknown id as a new computer', async () => {
    const id = await offerId();
    const first = await pair(id, capabilities());
    expect((await call('GET', '/api/local-review')).json().devices[0]).toMatchObject({ id: first.device.profileId });
    expect((await call('GET', '/api/local-review')).json().devices[0].worktreesRoot).toBeUndefined();

    const unknown = '11111111-1111-4111-8111-111111111111';
    const second = await pair(id, capabilities(), unknown);
    expect(second.device.profileId).not.toBe(unknown);
    const view = (await call('GET', '/api/local-review')).json();
    expect(view.devices).toHaveLength(2);
  });

  it('cancels a replacement without disconnecting the current computer', async () => {
    const id = await offerId();
    const current = await pair(id, capabilities('/Users/ana/Zorg'));
    await call('POST', '/api/local-review/connections', {});
    const requested = await app.inject({ method: 'POST', url: '/api/local-review/pairings/request', payload: { offerId: id, capabilities: capabilities('/Users/ana/Other') } });
    const { code, secret } = requested.json() as { code: string; secret: string };
    await call('POST', `/api/local-review/pairings/${code}/authorize`);
    expect((await call('POST', '/api/local-review/connections/cancel', {})).statusCode).toBe(200);
    const claimed = await app.inject({ method: 'POST', url: '/api/local-review/pairings/claim', payload: { code, secret, capabilities: capabilities('/Users/ana/Other') } });
    expect(claimed.statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: { authorization: `Bearer ${current.token}` }, payload: {} })).statusCode).toBe(200);
    expect((await call('GET', '/api/local-review')).json().devices[0]).toMatchObject({ id: current.device.profileId, connected: true });
  });

  it('cancels a pending connection when the person disconnects', async () => {
    const id = await offerId();
    const requested = await app.inject({ method: 'POST', url: '/api/local-review/pairings/request', payload: { offerId: id, capabilities: capabilities('/Users/ana/Zorg') } });
    const { code, secret } = requested.json() as { code: string; secret: string };
    expect((await call('POST', `/api/local-review/pairings/${code}/authorize`)).statusCode).toBe(200);
    expect((await call('POST', '/api/local-review/disconnect', {})).statusCode).toBe(200);
    const claimed = await app.inject({ method: 'POST', url: '/api/local-review/pairings/claim', payload: { code, secret, capabilities: capabilities('/Users/ana/Zorg') } });
    expect(claimed.statusCode, claimed.body).toBe(401);
  });

  it('keeps the previous computer listed, disconnects it, and reuses it when chosen again', async () => {
    const id = await offerId();
    const first = await pair(id, capabilities('/Users/ana/Zorg'));
    const second = await pair(id, capabilities('/Users/ana/Other'));
    expect(second.device.id).not.toBe(first.device.id);
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: { authorization: `Bearer ${first.token}` }, payload: {} })).statusCode).toBe(401);

    const switched = (await call('GET', '/api/local-review')).json();
    expect(switched.devices).toHaveLength(2);
    expect(switched.devices.find((device: { id: string }) => device.id === first.device.profileId)).toMatchObject({ connected: false, worktreesRoot: '/Users/ana/Zorg' });
    expect(switched.devices.find((device: { id: string }) => device.id === second.device.profileId)).toMatchObject({ connected: true, worktreesRoot: '/Users/ana/Other' });
    expect(switched.services).toBeUndefined();

    const again = await pair(id, capabilities('/Users/ana/Zorg2'), first.device.profileId);
    expect(again.device.profileId).toBe(first.device.profileId);
    expect(again.device.id).not.toBe(first.device.id);
    expect((await app.inject({ method: 'POST', url: '/api/local-review/runner/next', headers: { authorization: `Bearer ${second.token}` }, payload: {} })).statusCode).toBe(401);
    const remembered = (await call('GET', '/api/local-review')).json();
    expect(remembered.devices).toHaveLength(2);
    expect(remembered.devices.find((device: { id: string }) => device.id === first.device.profileId)).toMatchObject({ connected: true, worktreesRoot: '/Users/ana/Zorg2' });

    // Reconnecting without a folder keeps the remembered preference.
    await pair(id, capabilities(), first.device.profileId);
    const kept = (await call('GET', '/api/local-review')).json();
    expect(kept.devices.find((device: { id: string }) => device.id === first.device.profileId)).toMatchObject({ worktreesRoot: '/Users/ana/Zorg2' });
  });
});
