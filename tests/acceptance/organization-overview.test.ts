import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

/** The smallest real PNG, and the same bytes declared as something else. */
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');
const dataUrl = (bytes: Buffer, type = 'image/png') => `data:${type};base64,${bytes.toString('base64')}`;

describe('organization overview and photo', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  const origin = 'http://localhost:3000';
  const password = 'Synthetic-Board-Password-2026!';
  const settings = () => ({ databasePath: join(directory, 'app.sqlite'), baseUrl: origin, authSecret: 'synthetic-board-key-not-real-credentials-only', bootstrapEmail: 'admin@arzov.local', bootstrapOrganization: { key: 'ARZ', name: 'Arzov' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
  const headers = () => ({ origin, cookie });

  async function login(email: string, secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } });
    expect(response.statusCode).toBe(200);
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'arz-overview-test-'));
    app = await createApp(settings());
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login('admin@arzov.local', initial);
    expect((await app.inject({ method: 'POST', url: '/api/account/password', headers: headers(), payload: { currentPassword: initial, newPassword: password } })).statusCode).toBe(200);
    cookie = await login('admin@arzov.local', password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  async function create(title = 'Implement match filters', projectKey = 'STG') {
    const response = await app.inject({ method: 'POST', url: '/api/tasks', headers: headers(), payload: { title, projectKey, description: 'Synthetic task description' } });
    expect(response.statusCode).toBe(201);
    return response.json().task;
  }
  const overview = () => app.inject({ url: '/api/organization/overview', headers: headers() });
  const putLogo = (image: unknown) => app.inject({ method: 'PUT', url: '/api/organization/logo', headers: headers(), payload: { image } });

  it('summarizes the organization: identity, people, projects, agents, skills and work', async () => {
    await create();
    const response = await overview();
    expect(response.statusCode).toBe(200);
    const data = response.json();
    expect(data.organization).toMatchObject({ key: 'ARZ', name: 'Arzov', logo: null, createdAt: expect.any(String) });
    expect(data.counts).toMatchObject({ members: 1, admins: 1, projects: expect.any(Number), repositories: expect.any(Number), agents: expect.any(Number), skills: expect.any(Number) });
    expect(data.counts.projects).toBeGreaterThan(0);
    expect(data.counts.tasks).toMatchObject({ total: 1, open: 1, done: 0, byStatus: { backlog: 1 } });
  });

  it('lets an admin set, replace and remove the photo; members see it and nobody else', async () => {
    expect((await putLogo(dataUrl(PNG))).json().organization.logo).toEqual(expect.stringMatching(/^\/api\/organizations\/[^/]+\/logo\?v=\d+$/));
    const logo = (await overview()).json().organization.logo as string;
    const image = await app.inject({ url: logo, headers: headers() });
    expect(image.statusCode).toBe(200);
    expect(image.headers['content-type']).toBe('image/png');
    expect(image.headers['x-content-type-options']).toBe('nosniff');
    expect(image.rawPayload.equals(PNG)).toBe(true);
    // The session shows it too, so the sidebar can draw it.
    expect((await app.inject({ url: '/api/session', headers: headers() })).json().user.organization.logo).toBe(logo);
    // Only real images: the bytes decide, not the declared type; no SVG (it can carry scripts); not too large.
    expect((await putLogo(dataUrl(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/svg+xml'))).statusCode).toBe(400);
    expect((await putLogo(dataUrl(Buffer.from('not an image at all'), 'image/png'))).statusCode).toBe(400);
    expect((await putLogo(dataUrl(Buffer.concat([PNG, Buffer.alloc(1_100_000)])))).statusCode).toBe(400);
    // JPEG, GIF and WebP are recognized by their own bytes too, and served with their real type.
    for (const [type, bytes] of [
      ['image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])],
      ['image/gif', Buffer.from('GIF89a\x01\x00\x01\x00', 'latin1')],
      ['image/webp', Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')])],
    ] as const) {
      const url = (await putLogo(dataUrl(bytes, 'application/octet-stream'))).json().organization.logo;
      expect((await app.inject({ url, headers: headers() })).headers['content-type']).toBe(type);
    }
    expect((await putLogo(dataUrl(Buffer.from('RIFF\0\0\0\0WAVEfmt ', 'latin1')))).statusCode).toBe(400);
    expect((await putLogo(dataUrl(Buffer.from([0xff, 0xd8, 0x00])))).statusCode).toBe(400);
    expect((await putLogo('nope')).statusCode).toBe(400);
    expect((await app.inject({ method: 'PUT', url: '/api/organization/logo', headers: headers() })).statusCode).toBe(400);
    expect((await putLogo(42)).statusCode).toBe(400);
    // Signed out, nothing.
    expect((await app.inject({ url: logo, headers: { origin } })).statusCode).toBe(401);
    expect((await app.inject({ url: '/api/organization/overview', headers: { origin } })).statusCode).toBe(401);
    expect((await app.inject({ method: 'DELETE', url: '/api/organization/logo', headers: { origin } })).statusCode).toBe(401);
    const invitation = await app.inject({ method: 'POST', url: '/api/invitations', headers: headers(), payload: { email: 'collaborator@example.com', name: 'Collaborator' } });
    expect((await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation.json().invitationToken, password } })).statusCode).toBe(201);
    const admin = cookie;
    cookie = await login('collaborator@example.com', password);
    expect((await app.inject({ url: logo, headers: headers() })).statusCode).toBe(200);
    expect((await overview()).json().counts).toMatchObject({ members: 2, admins: 1 });
    expect((await putLogo(dataUrl(PNG))).statusCode).toBe(403);
    expect((await app.inject({ method: 'DELETE', url: '/api/organization/logo', headers: headers() })).statusCode).toBe(403);
    cookie = admin;
    expect((await app.inject({ method: 'DELETE', url: '/api/organization/logo', headers: headers() })).json().organization.logo).toBeNull();
    expect((await app.inject({ url: logo, headers: headers() })).statusCode).toBe(404);
    expect((await app.inject({ url: '/api/organizations/unknown/logo', headers: headers() })).statusCode).toBe(404);
  });
});
