import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { createApp } from '../../apps/api/src/app.ts';
import { undoOrganizations } from '../migration-fixture.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

describe('persisted task board HTTP contract', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  const origin = 'http://localhost:3000';
  const password = 'Synthetic-Board-Password-2026!';
  const settings = () => ({ databasePath: join(directory, 'app.sqlite'), baseUrl: origin, authSecret: 'synthetic-board-key-not-real-credentials-only', bootstrapEmail: 'admin@arzov.local', bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
  const headers = () => ({ origin, cookie });

  async function login(email: string, secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } });
    expect(response.statusCode).toBe(200);
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'arz-task-test-'));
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
  async function patch(id: string, payload: object) {
    return app.inject({ method: 'PATCH', url: `/api/tasks/${id}`, headers: headers(), payload });
  }

  it('starts empty and creates a versioned backlog task without starting an agent', async () => {
    const empty = await app.inject({ url: '/api/tasks', headers: headers() });
    expect(empty.statusCode).toBe(200);
    expect(empty.json()).toEqual({ tasks: [], total: 0 });
    const task = await create();
    expect(task).toMatchObject({ identifier: 'STG-1', title: 'Implement match filters', projectKey: 'STG', status: 'backlog', priority: 'medium', version: 1 });
    expect(task).not.toHaveProperty('assigneeAgentKey');
    expect(task.id).toBeTruthy();
    expect(task.createdBy).toBeTruthy();
    expect(task).not.toHaveProperty('runId');
    const detail = await app.inject({ url: `/api/tasks/${task.id}`, headers: headers() });
    expect(detail.json().task).toEqual(task);
    const events = await app.inject({ url: `/api/tasks/${task.id}/events`, headers: headers() });
    expect(events.json().events).toHaveLength(1);
    expect(events.json().events[0]).toMatchObject({ action: 'created', toStatus: 'backlog', version: 1, actorId: task.createdBy });
  });

  it('filters, searches and paginates one collection without mixing project sequences', async () => {
    const first = await create('Match filters');
    const second = await create('Team invitation');
    const org = await create('Write governance documentation', 'ARZ');
    expect(second.identifier).toBe('STG-2');
    expect(org.identifier).toBe('ARZ-1');
    const selected = await app.inject({ url: '/api/tasks?projectKey=STG&search=match&status=backlog', headers: headers() });
    expect(selected.json()).toMatchObject({ total: 1, tasks: [{ id: first.id }] });
    const page = await app.inject({ url: '/api/tasks?projectKey=STG&limit=1&offset=0', headers: headers() });
    expect(page.json().total).toBe(2);
    expect(page.json().tasks).toHaveLength(1);
    expect((await app.inject({ url: '/api/tasks?search=%25', headers: headers() })).json().total).toBe(0);
  });

  it('applies explicit transitions and terminal acceptance with an audited version', async () => {
    let task = await create();
    expect((await patch(task.id, { version: task.version, status: 'done', confirmation: 'accept' })).statusCode).toBe(400);
    for (const status of ['todo', 'in_progress', 'in_review']) {
      const response = await patch(task.id, { version: task.version, status });
      expect(response.statusCode).toBe(200);
      task = response.json().task;
    }
    expect((await patch(task.id, { version: task.version, status: 'done' })).statusCode).toBe(403);
    const done = await patch(task.id, { version: task.version, status: 'done', confirmation: 'accept', resolution: 'Synthetic outcome recorded.' });
    expect(done.statusCode).toBe(200);
    task = done.json().task;
    expect(task.status).toBe('done');
    expect((await patch(task.id, { version: task.version, status: 'todo' })).statusCode).toBe(403);
    const reopened = await patch(task.id, { version: task.version, status: 'todo', confirmation: 'reopen' });
    expect(reopened.statusCode).toBe(200);
    const events = (await app.inject({ url: `/api/tasks/${task.id}/events`, headers: headers() })).json().events;
    expect(events).toHaveLength(6);
    expect(events.map((event: { version: number }) => event.version)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('rejects stale writes atomically with no phantom audit events', async () => {
    const task = await create();
    const responses = await Promise.all([
      patch(task.id, { version: 1, title: 'First edit' }),
      patch(task.id, { version: 1, title: 'Concurrent edit' }),
    ]);
    expect(responses.map((response) => response.statusCode).sort()).toEqual([200, 409]);
    const events = await app.inject({ url: `/api/tasks/${task.id}/events`, headers: headers() });
    expect(events.json().events).toHaveLength(2);
    expect((await patch(task.id, { title: 'No version' })).statusCode).toBe(400);
  });

  it('validates references, prevents forced fields and enforces same-origin authentication', async () => {
    expect((await app.inject('/api/tasks')).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/tasks', headers: { cookie }, payload: { title: 'No origin', projectKey: 'ARZ' } })).statusCode).toBe(403);
    for (const extra of [{ projectKey: 'unknown' }, { assigneeAgentKey: 'unknown' }, { status: 'done' }, { createdBy: 'another' }, { title: '' }]) {
      expect((await app.inject({ method: 'POST', url: '/api/tasks', headers: headers(), payload: { title: 'Invalid', projectKey: 'ARZ', ...extra } })).statusCode).toBe(400);
    }
    const task = await create();
    expect((await patch(task.id, { version: 1, projectKey: 'ARZ' })).statusCode).toBe(400);
    expect((await patch(task.id, { version: 1, assigneeAgentKey: 'unknown' })).statusCode).toBe(400);
    expect((await app.inject({ url: '/api/tasks?status=unknown', headers: headers() })).statusCode).toBe(400);
    expect((await app.inject({ url: '/api/tasks?limit=1000', headers: headers() })).statusCode).toBe(400);
    expect((await app.inject({ url: '/api/tasks/missing', headers: headers() })).statusCode).toBe(404);
    expect((await app.inject({ url: '/api/tasks/missing/events', headers: headers() })).statusCode).toBe(404);
    expect((await patch('missing', { version: 1, title: 'Missing' })).statusCode).toBe(404);
  });

  it('allows collaborators to create/edit tasks but not approve terminal states', async () => {
    const invitation = await app.inject({ method: 'POST', url: '/api/invitations', headers: headers(), payload: { email: 'collaborator@example.com', name: 'Collaborator' } });
    expect((await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation.json().invitationToken, password } })).statusCode).toBe(201);
    cookie = await login('collaborator@example.com', password);
    let task = await create();
    expect((await patch(task.id, { version: 1, status: 'cancelled', confirmation: 'cancel' })).statusCode).toBe(403);
    for (const status of ['todo', 'in_progress', 'in_review']) task = (await patch(task.id, { version: task.version, status })).json().task;
    expect((await patch(task.id, { version: task.version, status: 'done', confirmation: 'accept' })).statusCode).toBe(403);
    expect((await patch(task.id, { version: task.version, description: 'Edited by collaborator', priority: 'high' })).statusCode).toBe(200);
  });

  it('preserves tasks, events and existing authentication across restart', async () => {
    const task = await create();
    await app.close();
    app = await createApp(settings());
    const persisted = await app.inject({ url: `/api/tasks/${task.id}`, headers: headers() });
    expect(persisted.statusCode).toBe(200);
    expect(persisted.json().task).toEqual(task);
    expect((await app.inject({ url: `/api/tasks/${task.id}/events`, headers: headers() })).json().events).toHaveLength(1);
  });

  it('rejects unchanged saves without incrementing the version or audit history', async () => {
    const task = await create();
    const unchanged = await patch(task.id, { version: 1, title: task.title, description: task.description, priority: task.priority });
    expect(unchanged.statusCode).toBe(400);
    const detail = await app.inject({ url: `/api/tasks/${task.id}`, headers: headers() });
    expect(detail.json().task).toEqual(task);
    expect((await app.inject({ url: `/api/tasks/${task.id}/events`, headers: headers() })).json().events).toHaveLength(1);
    expect((await patch(task.id, { version: 999, title: task.title })).statusCode).toBe(409);
  });

  it('applies optional defaults, validates filter references and requires confirmation to accompany a transition', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/tasks', headers: headers(), payload: { title: 'Minimal', projectKey: 'ARZ' } });
    expect(created.statusCode).toBe(201);
    const task = created.json().task;
    expect(task).toMatchObject({ description: '', priority: 'medium' });
    expect((await app.inject({ url: '/api/tasks?projectKey=unknown', headers: headers() })).statusCode).toBe(400);
    expect((await app.inject({ url: '/api/tasks?assigneeAgentKey=unknown', headers: headers() })).statusCode).toBe(400);
    expect((await patch(task.id, { version: 1, title: 'Changed', confirmation: 'accept' })).statusCode).toBe(400);
    expect((await patch(task.id, { version: 1, status: 'backlog' })).statusCode).toBe(400);
    const cancelled = await patch(task.id, { version: 1, status: 'cancelled', confirmation: 'cancel', resolution: 'Synthetic cancellation rationale.' });
    expect(cancelled.statusCode).toBe(200);
    const reopened = await patch(task.id, { version: 2, status: 'todo', confirmation: 'reopen' });
    expect(reopened.statusCode).toBe(200);
  });

  it('migrates an auth-only schema while preserving the existing admin, session and configuration', async () => {
    await app.close();
    // Synthetic isolated fixture only: reconstruct the previously deployed 0000 schema.
    const database = new Database(settings().databasePath);
    undoOrganizations(database);
    database.exec('DROP TABLE chat_activity; DROP TABLE chat_runtime_session; DROP TABLE chat_message; DROP TABLE chat_run; DROP TABLE chat_session;');
    database.exec('DROP TABLE task_event; DROP TABLE task; DROP TABLE task_agent; DROP TABLE task_project;');
    database.exec('DROP TABLE IF EXISTS configuration_change;');
    database.prepare('DELETE FROM __drizzle_migrations WHERE created_at > (SELECT min(created_at) FROM __drizzle_migrations)').run();
    database.close();
    app = await createApp(settings());
    expect((await app.inject({ url: '/api/session', headers: headers() })).json().user).toMatchObject({ role: 'admin', mustChangePassword: false });
    expect((await app.inject({ url: '/api/catalog', headers: headers() })).json().agents.map((agent: { key: string }) => agent.key)).toContain('ceo');
    expect((await app.inject({ url: '/api/tasks', headers: headers() })).json()).toEqual({ tasks: [], total: 0 });
    expect((await create('Created after migration', 'ORG')).identifier).toBe('ORG-1');
  });

  it('sanitizes unexpected storage failures rather than leaking SQL details', async () => {
    const database = new Database(settings().databasePath);
    database.exec('DROP TABLE task_event; DROP TABLE task;');
    database.close();
    const result = await app.inject({ url: '/api/tasks', headers: headers() });
    expect(result.statusCode).toBe(500);
    expect(result.json()).toEqual({ error: 'Request failed' });
    expect(result.body).not.toContain('SQL');
  });

  it('submits collaborator completion for admin review instead of closing the task', async () => {
    const adminCookie = cookie;
    const invitation = await app.inject({ method: 'POST', url: '/api/invitations', headers: headers(), payload: { email: 'reviewer-request@example.com', name: 'Contributor' } });
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation.json().invitationToken, password } });
    cookie = await login('reviewer-request@example.com', password);
    let task = await create('Contributor change');
    for (const status of ['todo', 'in_progress']) task = (await patch(task.id, { version: task.version, status })).json().task;
    const submitted = await app.inject({ method: 'POST', url: `/api/tasks/${task.id}/request-review`, headers: headers(), payload: { version: task.version } });
    expect(submitted.statusCode).toBe(200);
    task = submitted.json().task;
    expect(task.status).toBe('in_review');
    expect((await patch(task.id, { version: task.version, status: 'done', confirmation: 'accept' })).statusCode).toBe(403);
    const events = (await app.inject({ url: `/api/tasks/${task.id}/events`, headers: headers() })).json().events;
    expect(events.at(-1)).toMatchObject({ toStatus: 'in_review', actorId: task.createdBy });
    expect((await app.inject({ method: 'POST', url: `/api/tasks/${task.id}/request-review`, headers: headers(), payload: { version: task.version - 1 } })).statusCode).toBe(409);
    cookie = adminCookie;
    expect((await patch(task.id, { version: task.version, status: 'done', confirmation: 'accept', resolution: 'Accepted after review.' })).statusCode).toBe(200);
  });
});
