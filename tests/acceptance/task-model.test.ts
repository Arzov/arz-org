import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.ts';
import { TASK_TYPES, DEPARTMENTS, validateTransition } from '../../packages/domain/src/tasks.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

describe('task model: markdown description, one type label, tags and a closing resolution', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  const origin = 'http://localhost:3000';
  const password = 'Synthetic-Model-Password-2026!';
  const settings = () => ({ databasePath: join(directory, 'app.sqlite'), baseUrl: origin, authSecret: 'synthetic-model-key-not-real-credentials-only', bootstrapEmail: 'admin@arzov.local', bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
  const headers = () => ({ origin, cookie });
  const create = (payload: object) => app.inject({ method: 'POST', url: '/api/tasks', headers: headers(), payload: { title: 'Launch website', projectKey: 'ARZ', ...payload } });
  const patch = (id: string, payload: object) => app.inject({ method: 'PATCH', url: `/api/tasks/${id}`, headers: headers(), payload });

  async function login(secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@arzov.local', password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'arz-model-test-'));
    app = await createApp(settings());
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login(initial);
    await app.inject({ method: 'POST', url: '/api/account/password', headers: headers(), payload: { currentPassword: initial, newPassword: password } });
    cookie = await login(password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('exposes the governed type labels and departments', () => {
    expect(TASK_TYPES).toEqual(['feature', 'task', 'bug', 'chore', 'campaign', 'decision', 'skill-candidate']);
    expect(DEPARTMENTS).toEqual(['str', 'tch', 'grw', 'dsn', 'lgl', 'fin']);
  });

  it('creates tasks with exactly one type, optional department and target date, and a markdown body', async () => {
    const description = '## Objective\nShip the site\n\n## Tasks\n- [ ] Draft copy\n- [x] Pick domain';
    const created = await create({ type: 'feature', department: 'grw', targetDate: '2026-11-30', description });
    expect(created.statusCode).toBe(201);
    expect(created.json().task).toMatchObject({ identifier: 'ARZ-1', type: 'feature', department: 'grw', targetDate: '2026-11-30', description, resolution: null });
    expect((await create({})).json().task).toMatchObject({ type: 'task', department: null, targetDate: null });
    for (const invalid of [{ type: 'initiative' }, { type: ['feature', 'bug'] }, { department: 'ops' }, { targetDate: '30-11-2026' }, { targetDate: '2026-02-30' }]) {
      expect((await create(invalid)).statusCode).toBe(400);
    }
  });

  it('edits and filters by type and department', async () => {
    const task = (await create({ type: 'bug', department: 'tch' })).json().task;
    await create({ type: 'campaign', department: 'grw' });
    const updated = await patch(task.id, { version: 1, type: 'chore', department: 'str', targetDate: null });
    expect(updated.json().task).toMatchObject({ type: 'chore', department: 'str', targetDate: null, version: 2 });
    const byType = await app.inject({ url: '/api/tasks?type=chore', headers: headers() });
    expect(byType.json().tasks.map((entry: { id: string }) => entry.id)).toEqual([task.id]);
    const byDepartment = await app.inject({ url: '/api/tasks?department=grw', headers: headers() });
    expect(byDepartment.json().total).toBe(1);
    expect((await app.inject({ url: '/api/tasks?type=nope', headers: headers() })).statusCode).toBe(400);
  });

  it('requires a resolution comment to close or cancel, records it, and clears it on reopen', async () => {
    let task = (await create({})).json().task;
    for (const status of ['todo', 'in_progress', 'in_review'] as const) task = (await patch(task.id, { version: task.version, status })).json().task;
    const missing = await patch(task.id, { version: task.version, status: 'done', confirmation: 'accept' });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error).toBe('A resolution comment is required to close or cancel a task');
    expect((await patch(task.id, { version: task.version, status: 'done', confirmation: 'accept', resolution: '   ' })).statusCode).toBe(400);
    expect((await patch(task.id, { version: task.version, title: 'x', resolution: 'Not closing' })).statusCode).toBe(400);
    const done = await patch(task.id, { version: task.version, status: 'done', confirmation: 'accept', resolution: 'Site live at arzov.com; checklist complete.' });
    expect(done.json().task).toMatchObject({ status: 'done', resolution: 'Site live at arzov.com; checklist complete.' });
    const events = (await app.inject({ url: `/api/tasks/${task.id}/events`, headers: headers() })).json().events;
    expect(events.at(-1)).toMatchObject({ toStatus: 'done', note: 'Site live at arzov.com; checklist complete.', agentKey: null });
    const reopened = await patch(task.id, { version: done.json().task.version, status: 'todo', confirmation: 'reopen' });
    expect(reopened.json().task.resolution).toBeNull();
    const cancelled = await patch(task.id, { version: reopened.json().task.version, status: 'cancelled', confirmation: 'cancel', resolution: 'Superseded by ARZ-9.' });
    expect(cancelled.json().task).toMatchObject({ status: 'cancelled', resolution: 'Superseded by ARZ-9.' });
  });

  it('checks the resolution only after transition and authority rules', () => {
    expect(() => validateTransition({ from: 'in_review', to: 'done', role: 'admin', confirmation: 'accept' })).toThrow('resolution');
    expect(() => validateTransition({ from: 'in_review', to: 'done', role: 'collaborator', confirmation: 'accept' })).toThrow('Administrator');
    // Administrators may close any open task directly; collaborators stop at review.
    for (const from of ['backlog', 'todo', 'in_progress', 'blocked'] as const) {
      expect(() => validateTransition({ from, to: 'done', role: 'admin', confirmation: 'accept', resolution: 'x' })).not.toThrow();
      expect(() => validateTransition({ from, to: 'done', role: 'collaborator', confirmation: 'accept', resolution: 'x' })).toThrow();
    }
    expect(() => validateTransition({ from: 'cancelled', to: 'done', role: 'admin', confirmation: 'accept', resolution: 'x' })).toThrow('Invalid status transition');
    expect(() => validateTransition({ from: 'todo', to: 'cancelled', role: 'admin', confirmation: 'cancel', resolution: 'Duplicate' })).not.toThrow();
  });

  it('archives and restores tasks, hiding archived work from the default list and from edits', async () => {
    const task = (await create({ title: 'Old idea' })).json().task;
    await create({ title: 'Current work' });
    const archive = (id: string, version: number) => app.inject({ method: 'POST', url: `/api/tasks/${id}/archive`, headers: headers(), payload: { version } });
    const archived = await archive(task.id, 1);
    expect(archived.statusCode).toBe(200);
    expect(archived.json().task).toMatchObject({ archivedAt: expect.any(String), version: 2 });
    expect((await archive(task.id, 2)).statusCode).toBe(409);
    const visible = (await app.inject({ url: '/api/tasks', headers: headers() })).json();
    expect(visible.tasks.map((entry: { title: string }) => entry.title)).toEqual(['Current work']);
    const hidden = (await app.inject({ url: '/api/tasks?archived=true', headers: headers() })).json();
    expect(hidden).toMatchObject({ total: 1, tasks: [{ id: task.id }] });
    const blocked = await patch(task.id, { version: 2, title: 'Edited' });
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().error).toBe('Restore the task before editing it');
    const restored = await app.inject({ method: 'POST', url: `/api/tasks/${task.id}/restore`, headers: headers(), payload: { version: 2 } });
    expect(restored.json().task).toMatchObject({ archivedAt: null, version: 3 });
    expect((await app.inject({ method: 'POST', url: `/api/tasks/${task.id}/restore`, headers: headers(), payload: { version: 3 } })).statusCode).toBe(409);
    const events = (await app.inject({ url: `/api/tasks/${task.id}/events`, headers: headers() })).json().events;
    expect(events.map((event: { action: string; note: string | null }) => [event.action, event.note])).toEqual([['created', null], ['updated', 'Archived'], ['updated', 'Restored']]);
    expect((await app.inject({ method: 'POST', url: `/api/tasks/${task.id}/archive`, headers: headers(), payload: { version: 1 } })).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: '/api/tasks/missing/archive', headers: headers(), payload: { version: 1 } })).statusCode).toBe(404);
  });

  it('lets only administrators permanently delete a task after typing delete, without reusing its identifier', async () => {
    const task = (await create({ title: 'Mistake' })).json().task;
    const remove = (payload: object) => app.inject({ method: 'DELETE', url: `/api/tasks/${task.id}`, headers: headers(), payload });
    expect((await remove({})).statusCode).toBe(400);
    expect((await remove({ confirmation: 'remove' })).statusCode).toBe(400);
    const invitation = await app.inject({ method: 'POST', url: '/api/invitations', headers: headers(), payload: { email: 'deleter@example.com', name: 'Collaborator' } });
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation.json().invitationToken, password } });
    const adminCookie = cookie;
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'deleter@example.com', password } });
    cookie = response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
    expect((await remove({ confirmation: 'delete' })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: `/api/tasks/${task.id}/archive`, headers: headers(), payload: { version: 1 } })).statusCode).toBe(200);
    cookie = adminCookie;
    expect((await remove({ confirmation: 'delete' })).json()).toEqual({ deleted: true });
    expect((await app.inject({ url: `/api/tasks/${task.id}`, headers: headers() })).statusCode).toBe(404);
    expect((await app.inject({ url: `/api/tasks/${task.id}/events`, headers: headers() })).statusCode).toBe(404);
    expect((await remove({ confirmation: 'delete' })).statusCode).toBe(404);
    expect((await create({ title: 'Next' })).json().task.identifier).toBe('ARZ-2');
  });
});
