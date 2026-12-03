import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp } from '../app-fixture.ts';
import { GcloudError, type GcloudAuth, type GcloudStatus } from '../../packages/runner/src/gcloud-auth.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

const off: GcloudStatus = { installed: true, connected: false, account: null, project: null, loginPending: false, needsReconnect: false };
const on: GcloudStatus = { ...off, connected: true, account: 'ada@company.example', project: 'acme-prod' };
let directory: string;
let app: Awaited<ReturnType<typeof createApp>>;
let cookie: string;
const origin = 'http://localhost:3000';
const password = 'Synthetic-Gcloud-Password-2026!';
const gcloud = {
  status: vi.fn(async () => off),
  startLogin: vi.fn(async () => ({ url: 'https://accounts.google.com/o/oauth2/auth?state=synthetic' })),
  submitCode: vi.fn(async () => on),
  cancel: vi.fn(),
  logout: vi.fn(async () => off),
  projects: vi.fn(async () => [{ id: 'acme-prod', name: 'Acme Prod' }]),
  setProject: vi.fn(async () => on),
} satisfies GcloudAuth;
const call = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object, auth = cookie) => app.inject({ method, url, headers: { origin, cookie: auth }, ...(payload ? { payload } : {}) });
const login = async (email: string, secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } })).cookies.map(entry => `${entry.name}=${entry.value}`).join('; ');

beforeEach(async () => {
  vi.clearAllMocks();
  directory = await mkdtemp(join(tmpdir(), 'zorg-gcloud-'));
  app = await createApp({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-gcloud-key-not-real-credentials-0001', bootstrapEmail: 'admin@aurora.local', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, connections: () => ({ gcloud }) });
  const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
  cookie = await login('admin@aurora.local', initial);
  await call('POST', '/api/account/password', { currentPassword: initial, newPassword: password });
  cookie = await login('admin@aurora.local', password);
});
afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

it('serves the person\'s Google Cloud sign-in, projects and default project, and maps errors without echoing the code', async () => {
  expect((await call('GET', '/api/runtime/gcloud', undefined, '')).statusCode).toBe(401);
  expect((await call('GET', '/api/runtime/gcloud')).json()).toEqual({ status: off });
  expect((await call('POST', '/api/runtime/gcloud/login', {})).json()).toEqual({ url: 'https://accounts.google.com/o/oauth2/auth?state=synthetic' });
  expect((await call('POST', '/api/runtime/gcloud/login/code', { code: '4/0AGOODCODE123' })).json()).toEqual({ status: on });
  expect(gcloud.submitCode).toHaveBeenCalledWith('4/0AGOODCODE123');
  expect((await call('GET', '/api/runtime/gcloud/projects')).json()).toEqual({ projects: [{ id: 'acme-prod', name: 'Acme Prod' }] });
  expect((await call('PUT', '/api/runtime/gcloud/project', { project: 'acme-prod' })).json()).toEqual({ status: on });
  expect(gcloud.setProject).toHaveBeenCalledWith('acme-prod');
  expect((await call('PUT', '/api/runtime/gcloud/project', {})).statusCode).toBe(400);
  expect((await call('POST', '/api/runtime/gcloud/login/cancel', {})).json()).toEqual({ status: off });
  expect(gcloud.cancel).toHaveBeenCalled();
  expect((await call('POST', '/api/runtime/gcloud/logout', {})).json()).toEqual({ status: off });

  gcloud.submitCode.mockRejectedValueOnce(new GcloudError(400, 'Google Cloud login failed. Start again and paste the new code.'));
  const failed = await call('POST', '/api/runtime/gcloud/login/code', { code: 'secret-verification-code' });
  expect(failed.statusCode).toBe(400);
  expect(failed.body).not.toContain('secret-verification-code');
  gcloud.projects.mockRejectedValueOnce(new GcloudError(409, 'Unable to list your Google Cloud projects. Check that you are connected.'));
  expect((await call('GET', '/api/runtime/gcloud/projects')).statusCode).toBe(409);
});
