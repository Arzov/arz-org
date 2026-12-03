import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { connectionFor, createApp, type AppOptions } from '../app-fixture.ts';
import { openPersistence, schema } from '../../packages/persistence/src/index.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Organizations-2026!';

describe('organizations: first-run setup, memberships, roles and isolation', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  const settings = (extra: Partial<AppOptions> = {}): AppOptions => ({
    databasePath: join(directory, 'app.db'), baseUrl: origin,
    authSecret: 'synthetic-organizations-key-not-real-credentials', setupTokenFile: join(directory, 'setup-token'), ...extra,
  });
  const call = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, cookie?: string, payload?: object, organization?: string) =>
    app.inject({ method, url, headers: { origin, ...cookie ? { cookie } : {}, ...organization ? { 'x-zorg-organization': organization } : {} }, ...payload ? { payload } : {} });
  async function login(email: string, secret = password) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  async function setUp() {
    const token = (await readFile(join(directory, 'setup-token'), 'utf8')).trim();
    const response = await call('POST', '/api/setup', undefined, { token, name: 'Owner', email: 'owner@example.com', password, organization: { name: 'Aurora', key: 'AUR' } });
    return { response, owner: await login('owner@example.com') };
  }
  async function invite(cookie: string, email: string, organization?: string) {
    return (await call('POST', '/api/invitations', cookie, { email, name: 'Member' }, organization)).json().invitationToken as string;
  }

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'aur-organizations-'));
    app = await createApp(settings());
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('waits for first-run setup with a private one-time token, then creates the owner and the first organization', async () => {
    expect((await call('GET', '/api/setup')).json()).toEqual({ required: true });
    expect((await stat(join(directory, 'setup-token'))).mode & 0o777).toBe(0o600);
    expect((await call('POST', '/api/setup', undefined, { token: 'wrong', name: 'X', email: 'x@example.com', password, organization: { name: 'X', key: 'XOR' } })).statusCode).toBe(403);
    expect((await call('POST', '/api/setup', undefined, { token: 'x', name: 'X', email: 'x@example.com', password: 'short', organization: { name: 'X', key: 'Bad Key' } })).statusCode).toBe(400);
    const { response, owner } = await setUp();
    expect(response.statusCode).toBe(201);
    expect(response.json().organization).toMatchObject({ key: 'AUR', name: 'Aurora' });
    await expect(stat(join(directory, 'setup-token'))).rejects.toThrow();
    expect((await call('GET', '/api/setup')).json()).toEqual({ required: false });
    expect((await call('POST', '/api/setup', undefined, { token: 'any', name: 'X', email: 'x@example.com', password, organization: { name: 'X', key: 'XOR' } })).statusCode).toBe(409);
    const user = (await call('GET', '/api/session', owner)).json().user;
    expect(user).toMatchObject({ email: 'owner@example.com', name: 'Owner', instanceOwner: true, role: 'admin', mustChangePassword: false, organization: { key: 'AUR', name: 'Aurora' } });
    expect(user.organizations).toEqual([{ id: user.organization.id, key: 'AUR', name: 'Aurora', role: 'admin', logo: null }]);
    // A restart of a set-up server never recreates a token.
    await app.close();
    app = await createApp(settings());
    expect((await call('GET', '/api/setup')).json()).toEqual({ required: false });
    await expect(stat(join(directory, 'setup-token'))).rejects.toThrow();
  });

  it('keeps tasks and chats inside the active organization and refuses organizations the person is not in', async () => {
    const { owner } = await setUp();
    const aurora = (await call('GET', '/api/session', owner)).json().user.organization.id as string;
    const store = await openPersistence(await connectionFor(join(directory, 'app.db')));
    const ownerId = (await store.findUser('owner@example.com'))!.id;
    const acme = await store.organizations.create({ key: 'ACM', name: 'Acme', createdBy: ownerId }, new Date());
    const stranger = await store.organizations.create({ key: 'STR', name: 'Stranger', createdBy: ownerId }, new Date());
    // Another person administers `stranger`; the owner then leaves it.
    const now = new Date();
    await store.db.insert(schema.user).values({ id: 'stranger-admin', name: 'Stranger', email: 'stranger@example.com', createdAt: now, updatedAt: now });
    await store.organizations.join(stranger.id, 'stranger-admin', 'admin', now);
    await store.organizations.remove(stranger.id, ownerId);
    // The app owns this shared test connection and closes it at shutdown.
    // Tasks: identifiers come from each organization's own scopes and counters.
    const first = (await call('POST', '/api/tasks', owner, { title: 'Aurora work', projectKey: 'ORG' }, aurora)).json().task;
    const other = (await call('POST', '/api/tasks', owner, { title: 'Acme work', projectKey: 'ORG' }, acme.id)).json().task;
    expect([first.identifier, other.identifier]).toEqual(['ORG-1', 'ORG-1']);
    expect((await call('POST', '/api/tasks', owner, { title: 'Configure the app', projectKey: 'ORG' }, acme.id)).json().task.identifier).toBe('ORG-2');
    expect((await call('GET', '/api/tasks', owner, undefined, aurora)).json().tasks.map((task: { title: string }) => task.title)).toEqual(['Aurora work']);
    expect((await call('GET', `/api/tasks/${other.id}`, owner, undefined, aurora)).statusCode).toBe(404);
    expect((await call('GET', `/api/tasks/${other.id}`, owner, undefined, acme.id)).statusCode).toBe(200);
    // Chats.
    const session = (await call('POST', '/api/chat/sessions', owner, { agentKey: 'ceo', harness: 'claude', model: 'sonnet' }, acme.id)).json().session;
    expect((await call('GET', '/api/chat/sessions', owner, undefined, aurora)).json().sessions).toEqual([]);
    expect((await call('GET', `/api/chat/sessions/${session.id}`, owner, undefined, aurora)).statusCode).toBe(404);
    expect((await call('GET', '/api/chat/sessions', owner, undefined, acme.id)).json().sessions).toHaveLength(1);
    // Organizations the person does not belong to.
    expect((await call('GET', '/api/tasks', owner, undefined, stranger.id)).statusCode).toBe(403);
    expect((await call('GET', '/api/tasks', owner, undefined, 'missing')).statusCode).toBe(403);
    // Switching remembers the active organization for requests without the header.
    expect((await call('PUT', '/api/session/organization', owner, { organizationId: stranger.id })).statusCode).toBe(403);
    expect((await call('PUT', '/api/session/organization', owner, { nope: true })).statusCode).toBe(400);
    const switched = (await call('PUT', '/api/session/organization', owner, { organizationId: acme.id })).json().user;
    expect(switched).toMatchObject({ organization: { key: 'ACM' }, role: 'admin' });
    expect(switched.organizations.map((entry: { key: string }) => entry.key)).toEqual(['AUR', 'ACM']);
    expect((await call('GET', '/api/tasks', owner)).json().tasks.map((task: { title: string }) => task.title)).toEqual(['Configure the app', 'Acme work']);
    // A stale organization remembered by the browser falls back to the person's own active one.
    expect((await call('GET', '/api/session', owner, undefined, 'missing')).json().user.organization).toMatchObject({ key: 'ACM' });
  });

  it('invites as collaborator, manages roles, and never demotes or removes the instance owner', async () => {
    const { owner } = await setUp();
    const token = await invite(owner, 'member@example.com');
    expect((await call('GET', `/api/invitations/${token}`)).json()).toEqual({ organization: { name: 'Aurora' }, email: 'member@example.com', existingAccount: false });
    expect((await call('GET', `/api/invitations/${'x'.repeat(40)}`)).statusCode).toBe(404);
    expect((await call('POST', '/api/invitations/accept', undefined, { token, password })).statusCode).toBe(201);
    const member = await login('member@example.com');
    expect((await call('GET', '/api/session', member)).json().user).toMatchObject({ role: 'collaborator', organization: { key: 'AUR' }, instanceOwner: false });
    expect((await call('POST', '/api/invitations', owner, { email: 'member@example.com', name: 'Again' })).statusCode).toBe(409);
    const members = (await call('GET', '/api/organization/members', member)).json().members;
    expect(members.map((entry: { email: string; role: string; you: boolean }) => [entry.email, entry.role, entry.you])).toEqual([['owner@example.com', 'admin', false], ['member@example.com', 'collaborator', true]]);
    const memberId = members[1].userId as string;
    const ownerId = members[0].userId as string;
    // Collaborators cannot invite or manage roles.
    expect((await call('POST', '/api/invitations', member, { email: 'x@example.com', name: 'X' })).statusCode).toBe(403);
    expect((await call('PATCH', `/api/organization/members/${ownerId}`, member, { role: 'collaborator' })).statusCode).toBe(403);
    // The instance owner is listed as such and always stays an admin of the organization: nobody, not even they, demotes or removes them.
    expect(members[0]).toMatchObject({ instanceOwner: true });
    expect(members[1]).toMatchObject({ instanceOwner: false });
    expect((await call('PATCH', `/api/organization/members/${ownerId}`, owner, { role: 'collaborator' })).json()).toEqual({ error: 'The owner of this instance is always an admin.' });
    expect((await call('DELETE', `/api/organization/members/${ownerId}`, owner)).statusCode).toBe(409);
    expect((await call('PATCH', `/api/organization/members/${memberId}`, owner, { role: 'admin' })).json().member).toMatchObject({ role: 'admin', you: false });
    expect((await call('PATCH', `/api/organization/members/${ownerId}`, member, { role: 'collaborator' })).statusCode).toBe(409);
    expect((await call('DELETE', `/api/organization/members/${ownerId}`, member)).json()).toEqual({ error: 'The owner of this instance cannot be removed.' });
    expect((await call('PATCH', `/api/organization/members/${ownerId}`, member, { role: 'owner' })).statusCode).toBe(400);
    expect((await call('PATCH', '/api/organization/members/missing', member, { role: 'admin' })).statusCode).toBe(404);
    expect((await call('PATCH', `/api/organization/members/${memberId}`, owner, { role: 'collaborator' })).json().member).toMatchObject({ role: 'collaborator' });
    expect((await call('DELETE', `/api/organization/members/${memberId}`, owner)).json()).toEqual({ removed: true });
    expect((await call('DELETE', '/api/organization/members/missing', owner)).statusCode).toBe(404);
    // Without memberships the person is signed in but acts in no organization.
    expect((await call('GET', '/api/session', member)).json().user).toMatchObject({ organization: null, organizations: [] });
    expect((await call('GET', '/api/tasks', member)).statusCode).toBe(403);
  });

  it('lets an existing account join another organization only when signed in as the invited email', async () => {
    const { owner } = await setUp();
    const memberToken = await invite(owner, 'member@example.com');
    await call('POST', '/api/invitations/accept', undefined, { token: memberToken, password });
    const store = await openPersistence(await connectionFor(join(directory, 'app.db')));
    const acme = await store.organizations.create({ key: 'ACM', name: 'Acme', createdBy: (await store.findUser('owner@example.com'))!.id }, new Date());
    const token = await invite(owner, 'member@example.com', acme.id);
    expect((await call('GET', `/api/invitations/${token}`)).json()).toEqual({ organization: { name: 'Acme' }, email: 'member@example.com', existingAccount: true });
    expect((await call('POST', '/api/invitations/accept', undefined, { token, password })).statusCode).toBe(400);
    expect((await call('POST', '/api/invitations/join', undefined, { token })).statusCode).toBe(401);
    expect((await call('POST', '/api/invitations/join', owner, { token })).statusCode).toBe(403);
    const member = await login('member@example.com');
    expect((await call('POST', '/api/invitations/join', member, { nope: true })).statusCode).toBe(400);
    expect((await call('POST', '/api/invitations/join', member, { token })).json()).toEqual({ organization: { id: acme.id, key: 'ACM', name: 'Acme' } });
    expect((await call('POST', '/api/invitations/join', member, { token })).statusCode).toBe(400);
    const user = (await call('GET', '/api/session', member)).json().user;
    expect(user).toMatchObject({ organization: { key: 'ACM' }, role: 'collaborator' });
    expect(user.organizations.map((entry: { key: string; role: string }) => [entry.key, entry.role])).toEqual([['AUR', 'collaborator'], ['ACM', 'collaborator']]);
  });

  it('keeps the programmatic bootstrap admin for automation and never writes a setup token then', async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
    directory = await mkdtemp(join(tmpdir(), 'aur-organizations-'));
    app = await createApp(settings({ bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, bootstrapEmail: 'admin@aurora.local' }));
    expect((await call('GET', '/api/setup')).json()).toEqual({ required: false });
    await expect(stat(join(directory, 'setup-token'))).rejects.toThrow();
    const admin = await login('admin@aurora.local', (await readFile(join(directory, 'initial'), 'utf8')).trim());
    expect((await call('GET', '/api/session', admin)).json().user).toMatchObject({ instanceOwner: true, role: 'admin', mustChangePassword: true, organization: { key: 'AUR' } });
    expect((await call('GET', '/api/tasks', admin)).statusCode).toBe(403);
    expect((await call('POST', '/api/organizations', admin, { key: 'OTH', name: 'Other' })).statusCode).toBe(404);
  });
});
