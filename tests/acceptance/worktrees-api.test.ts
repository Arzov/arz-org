import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app-fixture.ts';
import type { Connections } from '../../apps/api/src/connections.ts';
import { CloneError } from '../../packages/runner/src/clones.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Worktrees-Passw0rd-2026!';

describe('parallel work: who works where, and a warning instead of a collision', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let admin: string;
  let ada: string;
  let grace: string;
  let adaId = '';
  let graceId = '';
  const added: { user: string; input: Record<string, unknown> }[] = [];
  const removed: { path: string; force?: boolean }[] = [];
  let failRemove: CloneError | undefined;
  let states: Record<string, string> = {};
  let counter = 0;
  const connections = (userId: string): Connections => ({
    worktrees: {
      add: vi.fn(async (input: { repository: string; branch: string }) => {
        added.push({ user: userId, input });
        const id = `wt${++counter}`;
        const path = join(directory, 'users', userId, 'work', input.repository, id);
        await mkdir(path, { recursive: true });
        return { id, repository: input.repository, branch: input.branch, base: 'origin/main', path, origin: 'new-branch', existsOnRemote: false };
      }),
      state: vi.fn(async (path: string) => { if (path.includes('broken')) throw new CloneError(400, 'nope'); return { dirty: path.endsWith('wt1'), unpushed: false }; }),
      status: vi.fn(async () => states),
      remove: vi.fn(async (path: string, options?: { force?: boolean }) => { if (failRemove) throw failRemove; removed.push({ path, force: options?.force }); await rm(path, { recursive: true, force: true }); }),
    } as never,
  });
  const settings = () => ({ databasePath: join(directory, 'app.db'), baseUrl: origin, connections, authSecret: 'synthetic-worktrees-not-real-credentials', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapEmail: 'admin@aurora.local', bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
  const call = (cookie: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) => app.inject({ method, url, headers: { origin, cookie }, ...payload ? { payload } : {} });
  const login = async (email: string, secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } })).cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  const member = async (email: string, name: string) => {
    const invitation = (await call(admin, 'POST', '/api/invitations', { email, name })).json().invitationToken;
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation, password } });
    const cookie = await login(email, password);
    return { cookie, id: (await call(cookie, 'GET', '/api/session')).json().user.id as string };
  };
  const open = (cookie: string, payload: object) => call(cookie, 'POST', '/api/worktrees', { repository: 'Aurora/stl-api', ...payload });

  beforeEach(async () => {
    added.length = 0; removed.length = 0; failRemove = undefined; states = {}; counter = 0;
    directory = await mkdtemp(join(tmpdir(), 'aur-worktrees-api-'));
    app = await createApp(settings());
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    admin = await login('admin@aurora.local', initial);
    await call(admin, 'POST', '/api/account/password', { currentPassword: initial, newPassword: password });
    admin = await login('admin@aurora.local', password);
    ({ cookie: ada, id: adaId } = await member('ada@example.com', 'Ada Lovelace'));
    ({ cookie: grace, id: graceId } = await member('grace@example.com', 'Grace Hopper'));
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('opens a worktree for the person, as them, for a registered repository, and lists it for the whole organization', async () => {
    const response = await open(ada, { branch: 'topic-a' });
    expect(response.statusCode).toBe(201);
    // Worktrees go to the organization's workspace folder: the service is told which organization.
    expect(added[0]).toMatchObject({ user: adaId, input: { organization: expect.stringMatching(/^[A-Z]+$/), repository: 'Aurora/stl-api', branch: 'topic-a' } });
    expect(response.json().worktree).toMatchObject({ repository: 'Aurora/stl-api', branch: 'topic-a', path: expect.stringMatching(/\/work\/Aurora\/stl-api\/wt1$/), person: { id: adaId, name: 'Ada Lovelace' }, mine: true, task: null });
    // Everyone sees who works on what; only the owner sees the folder.
    const seen = (await call(grace, 'GET', '/api/worktrees')).json().worktrees;
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ branch: 'topic-a', person: { name: 'Ada Lovelace' }, mine: false });
    expect(seen[0]).not.toHaveProperty('path');
    // A repository nobody registered is still workable: work without a project, as far as GitHub lets the person.
    const unregistered = await open(ada, { repository: 'Somebody/else', branch: 'x' });
    expect(unregistered.statusCode).toBe(201);
    expect(unregistered.json().worktree).toMatchObject({ repository: 'Somebody/else' });
    expect((await open(ada, { branch: '' })).statusCode).toBe(400);
    expect((await call(ada, 'POST', '/api/worktrees', { repository: 'Aurora/stl-api' })).statusCode).toBe(400);
  });

  it('warns instead of colliding when someone else already works on the branch, and goes ahead only when told to', async () => {
    await open(ada, { branch: 'shared-branch' });
    const blocked = await open(grace, { branch: 'shared-branch' });
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().conflicts).toEqual([expect.objectContaining({ kind: 'branch', person: 'Ada Lovelace' })]);
    expect(blocked.json().error).toMatch(/Ada Lovelace already has a worktree on branch shared-branch of Aurora\/stl-api.*Tell the person.*force/s);
    expect(added).toHaveLength(1);
    // The branch name is compared the way git does: case-sensitively; another branch is no conflict.
    expect((await open(grace, { branch: 'Shared-Branch' })).statusCode).toBe(201);
    const forced = await open(grace, { branch: 'shared-branch', force: true });
    expect(forced.statusCode).toBe(201);
    expect(added).toHaveLength(3);
    // The same person can have only one worktree on a branch.
    const again = await open(ada, { branch: 'shared-branch' });
    expect(again.statusCode).toBe(409);
    expect(again.json().error).toMatch(/You already have a worktree on branch shared-branch/);
  });

  it('warns when the task belongs to someone else or someone else already works on it, and links worktrees to tasks', async () => {
    const task = (await call(ada, 'POST', '/api/tasks', { title: 'Held by Ada', projectKey: 'STL', assigneeId: adaId })).json().task;
    const blocked = await open(grace, { branch: 'graces-try', task: task.identifier });
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().conflicts).toEqual([expect.objectContaining({ kind: 'task', person: 'Ada Lovelace' })]);
    expect(blocked.json().error).toMatch(new RegExp(`${task.identifier} is assigned to Ada Lovelace`));
    const linked = await open(ada, { branch: 'adas-work', task: task.identifier });
    expect(linked.json().worktree.task).toBe(task.identifier);
    const free = (await call(ada, 'POST', '/api/tasks', { title: 'Free', projectKey: 'STL' })).json().task;
    await open(ada, { branch: 'on-free-task', task: free.identifier });
    const other = await open(grace, { branch: 'also-on-free-task', task: free.identifier });
    expect(other.statusCode).toBe(409);
    expect(other.json().conflicts).toEqual([expect.objectContaining({ kind: 'task', person: 'Ada Lovelace' })]);
    expect((await open(grace, { branch: 'x', task: 'STL-999' })).statusCode).toBe(404);
  });

  it('removes only your own worktree, passing on why git refuses, and lets an admin release a stale entry', async () => {
    const id = (await open(ada, { branch: 'topic' })).json().worktree.id as string;
    expect((await call(grace, 'DELETE', `/api/worktrees/${id}`)).statusCode).toBe(403);
    failRemove = new CloneError(409, 'This worktree has uncommitted changes. Commit and push or discard them first.');
    const refused = await call(ada, 'DELETE', `/api/worktrees/${id}`);
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error).toMatch(/uncommitted changes/);
    failRemove = undefined;
    expect((await call(ada, 'DELETE', `/api/worktrees/${id}?force=true`)).json()).toEqual({ removed: true });
    expect(removed[0]).toMatchObject({ force: true });
    expect((await call(ada, 'GET', '/api/worktrees')).json().worktrees).toEqual([]);
    expect((await call(ada, 'DELETE', `/api/worktrees/${id}`)).statusCode).toBe(404);
    // An admin can free the entry of someone who is gone, without touching their files.
    const other = (await open(grace, { branch: 'graces' })).json().worktree.id as string;
    expect((await call(admin, 'DELETE', `/api/worktrees/${other}`)).json()).toEqual({ released: true });
    expect(removed).toHaveLength(1);
    expect(graceId).not.toBe(adaId);
  });

  it('forgets entries whose folder is gone, so a stale entry never blocks anyone', async () => {
    const worktree = (await open(ada, { branch: 'vanished' })).json().worktree;
    const path = join(directory, 'users', adaId, 'work', 'Aurora/stl-api', worktree.id);
    await rm(path, { recursive: true, force: true });
    expect((await call(grace, 'GET', '/api/worktrees')).json().worktrees).toEqual([]);
    expect((await open(grace, { branch: 'vanished' })).statusCode).toBe(201);
  });

  it('lists the person\'s own worktrees with whether they hold work not yet on GitHub', async () => {
    await open(ada, { branch: 'topic-a' });
    await open(ada, { branch: 'topic-b' });
    await open(grace, { branch: 'topic-c' });
    const mine = (await call(ada, 'GET', '/api/worktrees/mine')).json().worktrees;
    expect(mine.map((entry: { branch: string }) => entry.branch)).toEqual(['topic-a', 'topic-b']);
    expect(mine[0]).toMatchObject({ mine: true, changes: { uncommitted: true, unpushed: false }, path: expect.stringContaining('wt1') });
    expect(mine[1].changes).toEqual({ uncommitted: false, unpushed: false });
  });

  it('answers 503 when worktrees are not configured and needs a signed-in person', async () => {
    await app.close();
    app = await createApp({ ...settings(), connections: () => ({}) });
    expect((await open(ada, { branch: 'x' })).statusCode).toBe(503);
    expect((await app.inject({ method: 'GET', url: '/api/worktrees', headers: { origin } })).statusCode).toBe(401);
  });

  it('browses and reads only the owner\'s worktree files, including ignored secrets, and refuses escapes and binaries', async () => {
    const id = (await open(ada, { branch: 'explore' })).json().worktree.id as string;
    const root = join(directory, 'users', adaId, 'work', 'Aurora/stl-api', id);
    await mkdir(join(root, 'src')); await mkdir(join(root, '.git'));
    await writeFile(join(root, 'README.md'), '# Hello\n');
    await writeFile(join(root, '.env'), 'TOKEN=secret\n');
    await writeFile(join(root, 'src', 'main.ts'), 'export const value = 1;\n');
    await writeFile(join(root, '.git', 'config'), 'ignored\n');
    states = { 'README.md': 'modified', '.env': 'ignored', 'src/main.ts': 'untracked' };

    const tree = await call(ada, 'GET', `/api/worktrees/${id}/tree`);
    expect(tree.statusCode).toBe(200);
    expect(tree.json().entries.map((entry: { name: string }) => entry.name)).toEqual(['src', '.env', 'README.md']);
    expect(tree.json().entries.find((entry: { name: string }) => entry.name === 'src')).toMatchObject({ type: 'dir', size: null });
    expect(tree.json().entries.find((entry: { name: string }) => entry.name === '.env')).toMatchObject({ type: 'file', status: 'ignored', sensitive: true });
    expect(tree.json().entries.find((entry: { name: string }) => entry.name === 'README.md')).toMatchObject({ status: 'modified', sensitive: false });

    const folder = await call(ada, 'GET', `/api/worktrees/${id}/tree?path=src`);
    expect(folder.json()).toMatchObject({ path: 'src', entries: [expect.objectContaining({ name: 'main.ts', path: 'src/main.ts', status: 'untracked' })] });

    const file = await call(ada, 'GET', `/api/worktrees/${id}/file?path=src/main.ts`);
    expect(file.json()).toMatchObject({ path: 'src/main.ts', text: 'export const value = 1;\n', sensitive: false });
    const secret = await call(ada, 'GET', `/api/worktrees/${id}/file?path=.env`);
    expect(secret.json()).toMatchObject({ text: 'TOKEN=secret\n', sensitive: true });
    for (const name of ['index.html', 'notes.txt', 'data.unknown']) {
      await writeFile(join(root, name), '<p>Readable text</p>\n');
      const preview = await call(ada, 'GET', `/api/worktrees/${id}/file?path=${name}`);
      expect(preview.statusCode).toBe(200);
      expect(preview.json().text).toBe('<p>Readable text</p>\n');
    }

    expect((await call(ada, 'GET', `/api/worktrees/${id}/file?path=../escape`)).statusCode).toBe(400);
    expect((await call(ada, 'GET', `/api/worktrees/${id}/tree?path=../../etc`)).statusCode).toBe(400);
    expect((await call(ada, 'GET', `/api/worktrees/${id}/file?path=.git/config`)).statusCode).toBe(404);
    await symlink('/etc/passwd', join(root, 'link'));
    expect((await call(ada, 'GET', `/api/worktrees/${id}/file?path=link`)).statusCode).toBe(409);
    await writeFile(join(root, 'image.bin'), Buffer.from([1, 0, 2]));
    expect((await call(ada, 'GET', `/api/worktrees/${id}/file?path=image.bin`)).statusCode).toBe(409);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8V8AAAAASUVORK5CYII=', 'base64');
    await writeFile(join(root, 'image.png'), png);
    const image = await call(ada, 'GET', `/api/worktrees/${id}/file?path=image.png`);
    expect(image.statusCode).toBe(200);
    expect(image.json()).toMatchObject({ kind: 'image', mime: 'image/png', dataUrl: `data:image/png;base64,${png.toString('base64')}` });
    expect((await call(grace, 'GET', `/api/worktrees/${id}/file?path=image.png`)).statusCode).toBe(404);
    await writeFile(join(root, 'image.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect((await call(ada, 'GET', `/api/worktrees/${id}/file?path=image.svg`)).json()).toMatchObject({ kind: 'image', mime: 'image/svg+xml' });
    await writeFile(join(root, 'large.png'), Buffer.concat([png, Buffer.alloc(10 * 1024 * 1024)]));
    expect((await call(ada, 'GET', `/api/worktrees/${id}/file?path=large.png`)).statusCode).toBe(409);
    await writeFile(join(root, 'big.txt'), 'x'.repeat(512 * 1024 + 1));
    expect((await call(ada, 'GET', `/api/worktrees/${id}/file?path=big.txt`)).statusCode).toBe(409);

    // Another person can never read or list it, even knowing the id.
    expect((await call(grace, 'GET', `/api/worktrees/${id}/tree`)).statusCode).toBe(404);
    expect((await call(grace, 'GET', `/api/worktrees/${id}/file?path=README.md`)).statusCode).toBe(404);
    expect((await call(admin, 'GET', `/api/worktrees/${id}/file?path=README.md`)).statusCode).toBe(404);
  });
});
