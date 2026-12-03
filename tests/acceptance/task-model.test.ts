import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app-fixture.ts';
import { validateTransition } from '../../packages/domain/src/tasks.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

describe('task model: markdown description, target date and a closing resolution', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  const origin = 'http://localhost:3000';
  const password = 'Synthetic-Model-Password-2026!';
  const settings = () => ({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-model-key-not-real-credentials-only', bootstrapEmail: 'admin@aurora.local', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
  const headers = () => ({ origin, cookie });
  const create = (payload: object) => app.inject({ method: 'POST', url: '/api/tasks', headers: headers(), payload: { title: 'Launch website', projectKey: 'AUR', ...payload } });
  const patch = (id: string, payload: object) => app.inject({ method: 'PATCH', url: `/api/tasks/${id}`, headers: headers(), payload });

  async function login(secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@aurora.local', password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'aur-model-test-'));
    app = await createApp(settings());
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login(initial);
    await app.inject({ method: 'POST', url: '/api/account/password', headers: headers(), payload: { currentPassword: initial, newPassword: password } });
    cookie = await login(password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('creates tasks with an optional target date and a markdown body, and rejects bad dates', async () => {
    const description = '## Objective\nShip the site\n\n## Tasks\n- [ ] Draft copy\n- [x] Pick domain';
    const created = await create({ targetDate: '2026-11-30', description });
    expect(created.statusCode).toBe(201);
    expect(created.json().task).toMatchObject({ identifier: 'AUR-1', targetDate: '2026-11-30', description, resolution: null, labels: [] });
    expect((await create({})).json().task).toMatchObject({ targetDate: null });
    for (const invalid of [{ targetDate: '30-11-2026' }, { targetDate: '2026-02-30' }]) {
      expect((await create(invalid)).statusCode).toBe(400);
    }
  });

  it('edits a task and can clear its target date', async () => {
    const task = (await create({ targetDate: '2026-11-30' })).json().task;
    const updated = await patch(task.id, { version: 1, targetDate: null, priority: 'high' });
    expect(updated.json().task).toMatchObject({ targetDate: null, priority: 'high', version: 2 });
  });

  it('requires a resolution comment to close or cancel, records it, and clears it on reopen', async () => {
    let task = (await create({})).json().task;
    for (const status of ['todo', 'in_progress', 'in_review'] as const) task = (await patch(task.id, { version: task.version, status })).json().task;
    const missing = await patch(task.id, { version: task.version, status: 'done', confirmation: 'accept' });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error).toBe('A resolution comment is required to close or cancel a task');
    expect((await patch(task.id, { version: task.version, status: 'done', confirmation: 'accept', resolution: '   ' })).statusCode).toBe(400);
    expect((await patch(task.id, { version: task.version, title: 'x', resolution: 'Not closing' })).statusCode).toBe(400);
    const done = await patch(task.id, { version: task.version, status: 'done', confirmation: 'accept', resolution: 'Site live at aurora.example; checklist complete.' });
    expect(done.json().task).toMatchObject({ status: 'done', resolution: 'Site live at aurora.example; checklist complete.' });
    const events = (await app.inject({ url: `/api/tasks/${task.id}/events`, headers: headers() })).json().events;
    expect(events.at(-1)).toMatchObject({ toStatus: 'done', note: 'Site live at aurora.example; checklist complete.', agentKey: null });
    const reopened = await patch(task.id, { version: done.json().task.version, status: 'todo', confirmation: 'reopen' });
    expect(reopened.json().task.resolution).toBeNull();
    const cancelled = await patch(task.id, { version: reopened.json().task.version, status: 'cancelled', confirmation: 'cancel', resolution: 'Superseded by AUR-9.' });
    expect(cancelled.json().task).toMatchObject({ status: 'cancelled', resolution: 'Superseded by AUR-9.' });
  });

  it('lets anyone move a task through any status, closing included, and only asks for an explicit confirmation and a resolution', () => {
    // There is no role in the rules any more: admins and collaborators manage tasks the same way.
    expect(() => validateTransition({ from: 'in_review', to: 'done', confirmation: 'accept' })).toThrow('resolution');
    expect(() => validateTransition({ from: 'in_review', to: 'done', confirmation: 'accept', resolution: 'Shipped' })).not.toThrow();
    expect(() => validateTransition({ from: 'in_review', to: 'done', resolution: 'Shipped' })).toThrow('Explicit confirmation required');
    // Closing works from any open status.
    for (const from of ['backlog', 'todo', 'in_progress', 'blocked', 'in_review'] as const) {
      expect(() => validateTransition({ from, to: 'done', confirmation: 'accept', resolution: 'x' })).not.toThrow();
      expect(() => validateTransition({ from, to: 'cancelled', confirmation: 'cancel', resolution: 'x' })).not.toThrow();
    }
    expect(() => validateTransition({ from: 'cancelled', to: 'done', confirmation: 'accept', resolution: 'x' })).toThrow('Invalid status transition');
    expect(() => validateTransition({ from: 'done', to: 'todo', confirmation: 'reopen' })).not.toThrow();
    expect(() => validateTransition({ from: 'done', to: 'todo' })).toThrow('Explicit confirmation required');
    expect(() => validateTransition({ from: 'todo', to: 'cancelled', confirmation: 'cancel', resolution: 'Duplicate' })).not.toThrow();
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
    expect((await create({ title: 'Next' })).json().task.identifier).toBe('AUR-2');
  });
});
