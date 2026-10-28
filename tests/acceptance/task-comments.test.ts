import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

describe('task comments', () => {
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
    directory = await mkdtemp(join(tmpdir(), 'arz-comment-test-'));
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
  const comments = (id: string) => app.inject({ url: `/api/tasks/${id}/comments`, headers: headers() });
  const say = (id: string, body: unknown) => app.inject({ method: 'POST', url: `/api/tasks/${id}/comments`, headers: headers(), payload: { body } });

  it('lets anyone write, read, edit and delete their own observations without touching the task version', async () => {
    const task = await create();
    expect((await comments(task.id)).json()).toEqual({ comments: [] });
    const first = await say(task.id, '  Needs a **design** review first.  ');
    expect(first.statusCode).toBe(201);
    expect(first.json().comment).toMatchObject({ body: 'Needs a **design** review first.', author: { name: expect.any(String) }, agentKey: null, editedAt: null });
    await say(task.id, 'Second note');
    const listed = (await comments(task.id)).json().comments;
    expect(listed.map((entry: { body: string }) => entry.body)).toEqual(['Needs a **design** review first.', 'Second note']);
    // A comment is not an edit: the task keeps its version, so nobody's open form goes stale.
    expect((await app.inject({ url: `/api/tasks/${task.id}`, headers: headers() })).json().task.version).toBe(task.version);
    const id = first.json().comment.id;
    const edited = await app.inject({ method: 'PATCH', url: `/api/tasks/${task.id}/comments/${id}`, headers: headers(), payload: { body: 'Design review done.' } });
    expect(edited.json().comment).toMatchObject({ body: 'Design review done.', editedAt: expect.any(String) });
    expect((await app.inject({ method: 'DELETE', url: `/api/tasks/${task.id}/comments/${id}`, headers: headers() })).json()).toEqual({ deleted: true });
    expect((await comments(task.id)).json().comments).toHaveLength(1);
    for (const bad of ['', '   ', 'x'.repeat(10_001), 42]) expect((await say(task.id, bad)).statusCode).toBe(400);
    expect((await say('missing', 'x')).statusCode).toBe(404);
    expect((await app.inject({ method: 'PATCH', url: `/api/tasks/${task.id}/comments/missing`, headers: headers(), payload: { body: 'x' } })).statusCode).toBe(404);
  });

  it('keeps each comment its author\'s: others cannot edit it, admins may delete it, and archived tasks take no comments', async () => {
    const task = await create();
    const mine = (await say(task.id, 'Admin note')).json().comment;
    const invitation = await app.inject({ method: 'POST', url: '/api/invitations', headers: headers(), payload: { email: 'collaborator@example.com', name: 'Collaborator' } });
    expect((await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation.json().invitationToken, password } })).statusCode).toBe(201);
    const admin = cookie;
    cookie = await login('collaborator@example.com', password);
    const theirs = (await say(task.id, 'Collaborator note')).json().comment;
    expect(theirs.author.name).toBe('Collaborator');
    expect((await app.inject({ method: 'PATCH', url: `/api/tasks/${task.id}/comments/${mine.id}`, headers: headers(), payload: { body: 'Hijack' } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'DELETE', url: `/api/tasks/${task.id}/comments/${mine.id}`, headers: headers() })).statusCode).toBe(403);
    cookie = admin;
    expect((await app.inject({ method: 'PATCH', url: `/api/tasks/${task.id}/comments/${theirs.id}`, headers: headers(), payload: { body: 'Edited by admin' } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'DELETE', url: `/api/tasks/${task.id}/comments/${theirs.id}`, headers: headers() })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: `/api/tasks/${task.id}/archive`, headers: headers(), payload: { version: task.version } })).statusCode).toBe(200);
    expect((await say(task.id, 'Too late')).statusCode).toBe(409);
    expect((await comments(task.id)).json().comments).toHaveLength(1);
    // Deleting the task deletes its comments with it.
    expect((await app.inject({ method: 'DELETE', url: `/api/tasks/${task.id}`, headers: headers(), payload: { confirmation: 'delete' } })).statusCode).toBe(200);
    expect((await comments(task.id)).statusCode).toBe(404);
  });
});
