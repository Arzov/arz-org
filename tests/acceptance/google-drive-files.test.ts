import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp } from '../app-fixture.ts';
import { createGoogleDriveFiles } from '../../apps/api/src/google-drive-files.ts';
import { GoogleDriveError } from '../../apps/api/src/google-drive.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

const actor = { id: 'ada', organizationId: 'org', role: 'collaborator' };
const raw = (extra: object = {}) => ({ id: 'file1', name: 'notes.txt', mimeType: 'text/plain', size: '12', modifiedTime: '2026-11-01T10:00:00Z', webViewLink: 'https://drive.google.com/file/d/file1', capabilities: { canRename: true, canTrash: true, canDownload: true, canAddChildren: false }, ...extra });

/** A pretend Drive: answers by URL and records every request. */
function drive(answer: (url: URL, init: RequestInit) => Response | undefined) {
  const requests: { url: URL; init: RequestInit }[] = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const parsed = new URL(url);
    requests.push({ url: parsed, init });
    return answer(parsed, init) ?? new Response(JSON.stringify({ error: { message: 'unexpected' } }), { status: 500 });
  });
  const tokens = { accessToken: vi.fn(async () => 'token-1'), forgetToken: vi.fn() };
  const artifacts = { upload: vi.fn(async (_owner: unknown, _project: unknown, value: { name: string }) => ({ id: 'artifact1', name: value.name })) };
  const files = createGoogleDriveFiles({ drive: tokens as never, artifacts: artifacts as never, fetch: fetchMock as never });
  return { files, requests, tokens, artifacts };
}
const ok = (value: unknown) => new Response(JSON.stringify(value), { status: 200 });

it('lists My Drive, what was shared with the person, shared drives, folders inside them and searches', async () => {
  const d = drive((url) => url.pathname === '/drive/v3/drives' ? ok({ drives: [{ id: 'zzz-team', name: 'Team' }, { id: 'aaa-ops', name: 'Ops' }] }) : url.pathname === '/drive/v3/files' ? ok({ files: [raw({ id: 'folder1', name: 'Plans', mimeType: 'application/vnd.google-apps.folder', size: undefined }), raw(), raw({ id: 'link1', name: 'Shortcut', mimeType: 'application/vnd.google-apps.shortcut', shortcutDetails: { targetId: 'target9', targetMimeType: 'application/vnd.google-apps.document' } })], nextPageToken: 'more' }) : undefined);
  expect((await d.files.drives(actor)).map(entry => entry.name)).toEqual(['Ops', 'Team']);
  expect(d.requests[0]!.init.headers).toMatchObject({ Authorization: 'Bearer token-1' });

  const mine = await d.files.list(actor, {});
  expect(mine.nextPageToken).toBe('more');
  expect(mine.files.map(entry => [entry.name, entry.kind, entry.google])).toEqual([['Plans', 'folder', false], ['notes.txt', 'file', false], ['Shortcut', 'file', true]]);
  // A shortcut stands for what it points at.
  expect(mine.files[2]).toMatchObject({ id: 'target9', mimeType: 'application/vnd.google-apps.document' });
  expect(mine.files[1]).toMatchObject({ size: 12, can: { rename: true, trash: true, download: true, addChildren: false } });
  const own = d.requests.at(-1)!.url.searchParams;
  expect(own.get('q')).toBe("'root' in parents and trashed = false");
  expect(own.get('supportsAllDrives')).toBe('true');
  expect(own.get('orderBy')).toBe('folder,name_natural');

  await d.files.list(actor, { parent: 'shared' });
  expect(d.requests.at(-1)!.url.searchParams.get('q')).toBe('sharedWithMe = true and trashed = false');
  await d.files.list(actor, { parent: 'folder1', driveId: 'aaa-ops', pageToken: 'next' });
  expect(Object.fromEntries(['q', 'corpora', 'driveId', 'pageToken'].map(key => [key, d.requests.at(-1)!.url.searchParams.get(key)]))).toEqual({ q: "'folder1' in parents and trashed = false", corpora: 'drive', driveId: 'aaa-ops', pageToken: 'next' });
  await d.files.list(actor, { search: "o'brien \\ plan" });
  expect(d.requests.at(-1)!.url.searchParams.get('q')).toBe("name contains 'o\\'brien \\\\ plan' and trashed = false");
  expect(d.requests.at(-1)!.url.searchParams.get('corpora')).toBe('allDrives');
  await expect(d.files.list(actor, { parent: "x' or 'a' in parents" })).rejects.toMatchObject({ statusCode: 400 });
});

it('reads files as text, images or a page, exports Google files, and refuses what is too large or not allowed', async () => {
  const d = drive((url) => {
    if (url.pathname === '/drive/v3/files/doc1') return ok(raw({ id: 'doc1', name: 'Plan', mimeType: 'application/vnd.google-apps.document', size: undefined }));
    if (url.pathname === '/drive/v3/files/doc1/export') return new Response(url.searchParams.get('mimeType') === 'text/html' ? '<h1>Plan</h1>' : 'DOCX-BYTES');
    if (url.pathname === '/drive/v3/files/txt1') return url.searchParams.get('alt') === 'media' ? new Response('hello') : ok(raw({ id: 'txt1' }));
    if (url.pathname === '/drive/v3/files/big1') return ok(raw({ id: 'big1', size: String(20 * 1024 * 1024) }));
    if (url.pathname === '/drive/v3/files/locked1') return ok(raw({ id: 'locked1', capabilities: { canDownload: false } }));
    if (url.pathname === '/drive/v3/files/folder1') return ok(raw({ id: 'folder1', mimeType: 'application/vnd.google-apps.folder' }));
    return undefined;
  });
  expect(await d.files.preview(actor, 'txt1')).toMatchObject({ kind: 'text', path: 'notes.txt', text: 'hello' });
  // A Google Doc is read as a page, named so the previewer can render it.
  expect(await d.files.preview(actor, 'doc1')).toMatchObject({ kind: 'text', path: 'Plan.html', text: '<h1>Plan</h1>' });
  expect(await d.files.html(actor, 'doc1')).toBe('<h1>Plan</h1>');
  await expect(d.files.html(actor, 'txt1')).rejects.toMatchObject({ statusCode: 409 });
  const download = await d.files.download(actor, 'doc1');
  expect(download).toMatchObject({ name: 'Plan.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  expect(download.bytes.toString()).toBe('DOCX-BYTES');
  await expect(d.files.preview(actor, 'big1')).rejects.toMatchObject({ statusCode: 409 });
  await expect(d.files.download(actor, 'locked1')).rejects.toMatchObject({ statusCode: 403 });
  await expect(d.files.preview(actor, 'folder1')).rejects.toMatchObject({ statusCode: 409 });
  await expect(d.files.preview(actor, 'bad id!')).rejects.toMatchObject({ statusCode: 400 });
});

it('keeps a copy in the artifacts, with Google files as readable exports', async () => {
  const d = drive((url) => url.pathname === '/drive/v3/files/sheet1' ? ok(raw({ id: 'sheet1', name: 'Budget', mimeType: 'application/vnd.google-apps.spreadsheet', size: undefined })) : url.pathname === '/drive/v3/files/sheet1/export' ? new Response('a,b\n1,2\n') : undefined);
  expect(await d.files.importToArtifacts(actor, 'sheet1')).toEqual({ id: 'artifact1', name: 'Budget.csv' });
  expect(d.artifacts.upload).toHaveBeenCalledWith({ id: 'ada', organizationId: 'org' }, null, { name: 'Budget.csv', base64: Buffer.from('a,b\n1,2\n').toString('base64') }, 'upload');
});

it('creates folders, uploads, renames and moves to the trash with the person\'s own account', async () => {
  const d = drive((url, init) => {
    if (url.pathname === '/drive/v3/files' && init.method === 'POST') return ok(raw({ id: 'new1', name: 'Plans', mimeType: 'application/vnd.google-apps.folder' }));
    if (url.pathname === '/upload/drive/v3/files') return ok(raw({ id: 'up1', name: 'a.txt' }));
    if (url.pathname === '/drive/v3/files/file1' && init.method === 'PATCH') return ok(raw({ name: JSON.parse(String(init.body)).name ?? 'x' }));
    return undefined;
  });
  expect((await d.files.createFolder(actor, { parent: 'root', name: 'Plans' })).kind).toBe('folder');
  expect(JSON.parse(String(d.requests.at(-1)!.init.body))).toEqual({ name: 'Plans', mimeType: 'application/vnd.google-apps.folder', parents: ['root'] });
  await d.files.upload(actor, { parent: 'folder1', name: 'a.txt', bytes: Buffer.from('content'), mimeType: 'text/plain' });
  const upload = d.requests.at(-1)!;
  expect(upload.url.searchParams.get('uploadType')).toBe('multipart');
  expect(String((upload.init.headers as Record<string, string>)['Content-Type'])).toMatch(/^multipart\/related; boundary=zorg-/);
  expect(Buffer.from(upload.init.body as Buffer).toString()).toContain('"parents":["folder1"]');
  expect(Buffer.from(upload.init.body as Buffer).toString()).toContain('content');
  expect((await d.files.rename(actor, 'file1', 'renamed.txt')).name).toBe('renamed.txt');
  expect(await d.files.trash(actor, 'file1')).toEqual({ trashed: true });
  // Trashed, never deleted for good.
  expect(JSON.parse(String(d.requests.at(-1)!.init.body))).toEqual({ trashed: true });
  expect(d.requests.at(-1)!.init.method).toBe('PATCH');
  expect(d.requests.some(request => request.init.method === 'DELETE')).toBe(false);
  for (const name of ['', 'a/b', 'a\nb', 'x'.repeat(256)]) await expect(d.files.rename(actor, 'file1', name)).rejects.toMatchObject({ statusCode: 400 });
  await expect(d.files.createFolder(actor, { parent: 'bad id', name: 'ok' })).rejects.toMatchObject({ statusCode: 400 });
});

it('retries once with a fresh token on 401 and says what went wrong otherwise', async () => {
  let calls = 0;
  const d = drive((url) => { if (url.pathname.endsWith('/files/file1')) { calls++; return calls === 1 ? new Response('{}', { status: 401 }) : ok(raw()); } return undefined; });
  expect((await d.files.get(actor, 'file1')).name).toBe('notes.txt');
  expect(d.tokens.forgetToken).toHaveBeenCalledTimes(1);
  for (const [status, reason, expected] of [[404, '', 404], [403, 'forbidden', 403], [403, 'userRateLimitExceeded', 429], [429, '', 429], [500, '', 502]] as const) {
    const failing = drive(() => new Response(JSON.stringify({ error: { errors: [{ reason }] } }), { status }));
    await expect(failing.files.get(actor, 'file1')).rejects.toMatchObject({ statusCode: expected });
  }
  const stuck = drive(() => new Response('{}', { status: 401 }));
  await expect(stuck.files.get(actor, 'file1')).rejects.toBeInstanceOf(GoogleDriveError);
});

// Over HTTP: only signed-in people, and Drive must be connected.
let directory: string;
let app: Awaited<ReturnType<typeof createApp>>;
let cookie: string;
const origin = 'http://localhost:3000';
const password = 'Synthetic-DriveFiles-Password-2026!';
const call = (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object, auth = cookie) => app.inject({ method, url, headers: { origin, cookie: auth }, ...(payload ? { payload } : {}) });
const login = async (email: string, secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } })).cookies.map(entry => `${entry.name}=${entry.value}`).join('; ');
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'zorg-drivefiles-'));
  app = await createApp({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-drivefiles-auth-not-real-credentials-1', bootstrapEmail: 'admin@aurora.local', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
  const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
  cookie = await login('admin@aurora.local', initial);
  await call('POST', '/api/account/password', { currentPassword: initial, newPassword: password });
  cookie = await login('admin@aurora.local', password);
});
afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

it('serves Drive only to signed-in people with Drive connected, and validates what it is given', async () => {
  for (const [method, url] of [['GET', '/api/google-drive/files'], ['GET', '/api/google-drive/drives'], ['GET', '/api/google-drive/files/abcde/preview'], ['POST', '/api/google-drive/files/abcde/trash']] as const) {
    expect((await call(method, url, undefined, '')).statusCode).toBe(401);
    expect((await call(method, url)).statusCode).toBe(409);
  }
  expect((await call('GET', "/api/google-drive/files?parent=x'y")).statusCode).toBe(400);
  expect((await call('POST', '/api/google-drive/folders', { parent: 'root' })).statusCode).toBe(400);
  expect((await call('PATCH', '/api/google-drive/files/abcde', { name: '' })).statusCode).toBe(400);
});
