import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Assignee-Passw0rd-2026!';

describe('a task has at most one person responsible, so work is not duplicated', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let admin: string;
  let ada: string;
  let grace: string;
  let ids: Record<string, string>;
  const settings = () => ({ databasePath: join(directory, 'app.sqlite'), baseUrl: origin, authSecret: 'synthetic-assignee-not-real-credentials', bootstrapOrganization: { key: 'ARZ', name: 'Arzov' }, bootstrapEmail: 'admin@arzov.local', bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
  const call = (cookie: string, method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object) => app.inject({ method, url, headers: { origin, cookie }, ...payload ? { payload } : {} });
  const login = async (email: string, secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } })).cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  const join_ = async (email: string, name: string) => {
    const invitation = (await call(admin, 'POST', '/api/invitations', { email, name })).json().invitationToken;
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation, password } });
    return login(email, password);
  };
  const me = async (cookie: string) => (await call(cookie, 'GET', '/api/session')).json().user.id as string;
  const task = async (cookie: string, extra: object = {}) => (await call(cookie, 'POST', '/api/tasks', { title: 'Shared work', projectKey: 'STG', ...extra })).json().task;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'arz-assignee-'));
    app = await createApp(settings());
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    admin = await login('admin@arzov.local', initial);
    await call(admin, 'POST', '/api/account/password', { currentPassword: initial, newPassword: password });
    admin = await login('admin@arzov.local', password);
    ada = await join_('ada@example.com', 'Ada Lovelace');
    grace = await join_('grace@example.com', 'Grace Hopper');
    ids = { admin: await me(admin), ada: await me(ada), grace: await me(grace) };
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('starts unassigned, lets a person take it for themselves, and shows who is responsible', async () => {
    const created = await task(ada);
    expect(created).toMatchObject({ assigneeId: null, assignee: null });
    const taken = await call(ada, 'PATCH', `/api/tasks/${created.id}`, { version: 1, assigneeId: ids.ada });
    expect(taken.statusCode).toBe(200);
    expect(taken.json().task).toMatchObject({ version: 2, assigneeId: ids.ada, assignee: { id: ids.ada, name: 'Ada Lovelace' } });
    expect((await call(admin, 'GET', `/api/tasks/${created.id}`)).json().task.assignee).toEqual({ id: ids.ada, name: 'Ada Lovelace' });
    const events = (await call(ada, 'GET', `/api/tasks/${created.id}/events`)).json().events;
    expect(events.at(-1)).toMatchObject({ action: 'updated', note: 'Assigned to Ada Lovelace' });
    // Assigning the same person again changes nothing.
    expect((await call(ada, 'PATCH', `/api/tasks/${created.id}`, { version: 2, assigneeId: ids.ada })).statusCode).toBe(400);
  });

  it('keeps one person responsible: nobody takes a task someone else holds, and only that person (or an admin) lets go', async () => {
    const created = await task(ada, { assigneeId: ids.ada });
    expect(created.assignee.name).toBe('Ada Lovelace');
    const taken = await call(grace, 'PATCH', `/api/tasks/${created.id}`, { version: 1, assigneeId: ids.grace });
    expect(taken.statusCode).toBe(409);
    expect(taken.json().error).toBe('This task is already assigned to Ada Lovelace. Ask them or an admin to hand it over.');
    expect((await call(grace, 'PATCH', `/api/tasks/${created.id}`, { version: 1, assigneeId: null })).statusCode).toBe(403);
    expect((await call(ada, 'PATCH', `/api/tasks/${created.id}`, { version: 1, assigneeId: ids.grace })).statusCode).toBe(403);
    const released = await call(ada, 'PATCH', `/api/tasks/${created.id}`, { version: 1, assigneeId: null });
    expect(released.json().task).toMatchObject({ assigneeId: null, assignee: null, version: 2 });
    expect((await call(ada, 'GET', `/api/tasks/${created.id}/events`)).json().events.at(-1).note).toBe('Unassigned');
    // Now it is free for someone else.
    expect((await call(grace, 'PATCH', `/api/tasks/${created.id}`, { version: 2, assigneeId: ids.grace })).json().task.assignee.name).toBe('Grace Hopper');
  });

  it('lets admins assign or hand over to any member, but only to members of the organization', async () => {
    const created = await task(ada, { assigneeId: ids.ada });
    const handed = await call(admin, 'PATCH', `/api/tasks/${created.id}`, { version: 1, assigneeId: ids.grace });
    expect(handed.json().task.assignee.name).toBe('Grace Hopper');
    expect((await call(admin, 'GET', `/api/tasks/${created.id}/events`)).json().events.at(-1).note).toBe('Assigned to Grace Hopper');
    const stranger = await call(admin, 'PATCH', `/api/tasks/${created.id}`, { version: 2, assigneeId: 'not-a-member' });
    expect(stranger.statusCode).toBe(400);
    expect(stranger.json().error).toBe('Only members of this organization can be responsible for a task.');
  });

  it('refuses to create a task already assigned to someone else for a collaborator, and filters tasks by who is responsible', async () => {
    const refused = await call(ada, 'POST', '/api/tasks', { title: 'For Grace', projectKey: 'STG', assigneeId: ids.grace });
    expect(refused.statusCode).toBe(403);
    const mine = await task(ada, { title: 'Mine', assigneeId: ids.ada });
    const hers = await task(admin, { title: 'Hers', assigneeId: ids.grace });
    const free = await task(admin, { title: 'Free' });
    const titles = async (query: string) => (await call(ada, 'GET', `/api/tasks?${query}`)).json().tasks.map((entry: { title: string }) => entry.title).sort();
    expect(await titles(`assigneeId=${ids.ada}`)).toEqual(['Mine']);
    expect(await titles(`assigneeId=${ids.grace}`)).toEqual(['Hers']);
    expect(await titles('assigneeId=none')).toEqual(['Free']);
    expect(await titles('')).toEqual(['Free', 'Hers', 'Mine']);
    expect([mine.id, hers.id, free.id]).toHaveLength(3);
  });

  it('frees the task when its person is removed from the organization', async () => {
    const created = await task(admin, { assigneeId: ids.grace });
    const removal = await app.inject({ method: 'DELETE', url: `/api/organization/members/${ids.grace}`, headers: { origin, cookie: admin } });
    expect(removal.statusCode).toBe(200);
    expect((await call(admin, 'GET', `/api/tasks/${created.id}`)).json().task).toMatchObject({ assigneeId: null, assignee: null });
  });
});
