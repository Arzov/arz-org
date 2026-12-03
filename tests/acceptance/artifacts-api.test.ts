import * as filesystem from 'node:fs/promises';
import { mkdtemp, mkdir, readFile, readdir, writeFile, symlink, link, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp, connectionFor } from '../app-fixture.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import { createArtifactActions } from '../../apps/api/src/artifacts.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

vi.mock('node:fs/promises', async importOriginal => {
  const original = await importOriginal<typeof import('node:fs/promises')>();
  return { ...original, open: vi.fn(original.open), rename: vi.fn(original.rename) };
});

let directory: string;
let app: Awaited<ReturnType<typeof createApp>>;
let cookie: string;
const origin = 'http://localhost:3000';
const password = 'Synthetic-Artifacts-Password-2026!';
const settings = () => ({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-artifacts-auth-not-real-credentials', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapEmail: 'admin@aurora.local', bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
const call = (method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object, auth = cookie) => app.inject({ method, url, headers: { origin, cookie: auth }, ...(payload ? { payload } : {}) });
const login = async (email: string, secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } })).cookies.map(entry => `${entry.name}=${entry.value}`).join('; ');
const session = async () => (await call('POST', '/api/chat/sessions', { agentKey: 'ceo', harness: 'claude', model: 'sonnet' })).json().session.id as string;
const upload = (name = 'notes.txt', text = 'Supporting facts') => call('POST', '/api/artifacts', { name, base64: Buffer.from(text).toString('base64') });
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'aur-artifacts-'));
  app = await createApp(settings());
  const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
  cookie = await login('admin@aurora.local', initial);
  await call('POST', '/api/account/password', { currentPassword: initial, newPassword: password });
  cookie = await login('admin@aurora.local', password);
});
afterEach(async () => { vi.restoreAllMocks(); await app?.close(); await rm(directory, { recursive: true, force: true }); });

it('keeps uploaded bytes durable and independently owner-scoped', async () => {
  const created = await upload();
  expect(created.statusCode).toBe(201);
  const artifact = created.json().artifact;
  expect(artifact).toMatchObject({ name: 'notes.txt', source: 'upload', size: 16 });
  expect(artifact.sha256).toMatch(/^[a-f0-9]{64}$/);
  expect(artifact).not.toHaveProperty('storagePath');
  expect((await call('GET', '/api/artifacts')).json().artifacts).toHaveLength(1);
  const downloaded = await call('GET', `/api/artifacts/${artifact.id}/download`);
  expect(downloaded.body).toBe('Supporting facts');
  expect(downloaded.headers['content-disposition']).toMatch(/^attachment;/);
  expect(downloaded.headers['cache-control']).toContain('no-store');
  expect((await call('GET', '/api/artifacts', undefined, '')).statusCode).toBe(401);
  await app.close(); app = await createApp(settings());
  expect((await call('GET', `/api/artifacts/${artifact.id}/download`)).body).toBe('Supporting facts');
});

it('renders only HTML artifacts, under a policy that allows no network, frames or scripts unless asked', async () => {
  const html = (await upload('page.html', '<style>p{color:red}</style><p>Hi</p>')).json().artifact;
  const frame = await call('GET', `/api/artifacts/${html.id}/render`);
  expect(frame.statusCode).toBe(200);
  expect(frame.headers['content-type']).toContain('text/html');
  expect(frame.body).toBe('<style>p{color:red}</style><p>Hi</p>');
  const policy = String(frame.headers['content-security-policy']);
  expect(policy).toContain("default-src 'none'");
  // Passive resources load over https only, so fonts, stylesheets and images look as authored; nothing else leaves the frame.
  expect(policy).toContain("style-src 'unsafe-inline' https:");
  expect(policy).toContain('font-src data: https:');
  expect(policy).toContain('img-src data: blob: https:');
  expect(policy).toMatch(/(^|; )sandbox allow-popups allow-popups-to-escape-sandbox$/);
  expect(policy).not.toContain('script-src');
  expect(policy).not.toContain('connect-src');
  expect(policy).toContain("form-action 'none'");
  expect(frame.headers['x-frame-options']).toBe('SAMEORIGIN');
  expect(frame.headers['cache-control']).toContain('no-store');
  const live = await call('GET', `/api/artifacts/${html.id}/render?scripts=1`);
  expect(String(live.headers['content-security-policy'])).toContain("script-src 'unsafe-inline' 'unsafe-eval' data: blob: https:");
  expect(String(live.headers['content-security-policy'])).toContain('sandbox allow-scripts allow-popups');
  expect(String(live.headers['content-security-policy'])).toContain("default-src 'none'");
  expect((await call('GET', `/api/artifacts/${html.id}/render?scripts=2`)).statusCode).toBe(400);
  const text = (await upload('notes.txt')).json().artifact;
  expect((await call('GET', `/api/artifacts/${text.id}/render`)).statusCode).toBe(409);
  // The 512 KB limit belongs to the source viewer: a large page still renders, and only its code preview is refused.
  const large = (await upload('large.html', `<p>${'x'.repeat(600 * 1024)}</p>`)).json().artifact;
  expect((await call('GET', `/api/artifacts/${large.id}/preview`)).statusCode).toBe(409);
  const rendered = await call('GET', `/api/artifacts/${large.id}/render`);
  expect(rendered.statusCode).toBe(200);
  expect(rendered.body.length).toBeGreaterThan(600 * 1024);
  expect((await call('GET', `/api/artifacts/${html.id}/render`, undefined, '')).statusCode).toBe(401);
  // A frame cannot send the organization header: the query names it, and an organization the person is not in is refused.
  expect((await call('GET', `/api/artifacts/${html.id}/render?org=not-my-organization`)).statusCode).toBe(403);
  // The app itself still refuses to be framed by anyone else, and now only frames itself.
  const page = await call('GET', '/api/artifacts');
  expect(String(page.headers['content-security-policy'])).toContain("frame-src 'self'");
  expect(String(page.headers['content-security-policy'])).toContain("frame-ancestors 'none'");
  expect(page.headers['x-frame-options']).toBe('DENY');
});

it('pins an artifact for its owner and lists pinned ones first', async () => {
  const older = (await upload('older.txt')).json().artifact;
  await upload('newer.txt');
  expect(older.pinnedAt).toBeNull();
  const pinned = await app.inject({ method: 'PUT', url: `/api/artifacts/${older.id}/pin`, headers: { origin, cookie }, payload: { pinned: true } });
  expect(pinned.json().artifact.pinnedAt).toEqual(expect.any(String));
  expect((await call('GET', '/api/artifacts')).json().artifacts.map((entry: { name: string }) => entry.name)).toEqual(['older.txt', 'newer.txt']);
  const unpinned = await app.inject({ method: 'PUT', url: `/api/artifacts/${older.id}/pin`, headers: { origin, cookie }, payload: { pinned: false } });
  expect(unpinned.json().artifact.pinnedAt).toBeNull();
  expect((await app.inject({ method: 'PUT', url: `/api/artifacts/${older.id}/pin`, headers: { origin, cookie }, payload: { pinned: 'yes' } })).statusCode).toBe(400);
});

it('rejects unsafe names, forged generated attribution and invalid encodings', async () => {
  expect((await upload('../escape')).statusCode).toBe(400);
  expect((await call('POST', '/api/artifacts', { name: 'x', base64: 'not base64' })).statusCode).toBe(400);
  expect((await call('POST', '/api/artifacts', { name: 'x', base64: 'eA==', source: 'generated' })).statusCode).toBe(400);
  expect((await upload('large.txt', 'x'.repeat(10 * 1024 * 1024 + 1))).statusCode).toBe(400);
});

it('denies other users access, including the artifact download', async () => {
  const artifact = (await upload()).json().artifact;
  const invitation = (await call('POST', '/api/invitations', { email: 'ada@example.com', name: 'Ada' })).json().invitationToken;
  await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation, password } });
  const ada = await login('ada@example.com', password);
  expect((await call('GET', '/api/artifacts', undefined, ada)).json().artifacts).toHaveLength(0);
  expect((await call('GET', `/api/artifacts/${artifact.id}/download`, undefined, ada)).statusCode).toBe(404);
});

it.runIf(process.platform === 'linux')('materializes inputs and retains safe output before cleanup without duplicating it', async () => {
  const id = await session(); const input = (await upload()).json().artifact;
  const user = (await call('GET', '/api/session')).json().user;
  const connection = await connectionFor(join(directory, 'app.db'));
  try {
    const persistence = await openPersistence(connection);
    const actions = createArtifactActions({ persistence, root: join(directory, 'artifacts'), now: () => new Date() });
    const owner = { id: user.id, organizationId: user.organization.id };
    const cwd = join(directory, 'run');
    const manifest = await actions.prepare(owner, null, cwd);
    expect(manifest).toContain('untrusted');
    expect(await readFile(join(cwd, 'artifacts', 'input', input.id, 'notes.txt'), 'utf8')).toBe('Supporting facts');
    await writeFile(join(cwd, 'artifacts/output', 'mockup.html'), '<h1>Mockup</h1>');
    await symlink(join(directory, 'initial'), join(cwd, 'artifacts/output', 'unsafe'));
    await link(join(directory, 'initial'), join(cwd, 'artifacts/output', 'hardlink'));
    await symlink(directory, join(cwd, 'artifacts/output', 'escape-directory'));
    await persistence.artifacts.recordRunContext(owner, { sessionId: id, runId: 'test-run', projectKey: null }, new Date());
    await actions.collect(owner, null, cwd, { sessionId: id, runId: 'test-run' });
    await actions.collect(owner, null, cwd, { sessionId: id, runId: 'test-run' });
    const artifacts = await actions.list(owner, null);
    expect(artifacts.filter(entry => entry.source === 'generated')).toMatchObject([{ name: 'mockup.html', runId: 'test-run' }]);
    expect(artifacts.some(entry => entry.name === 'unsafe')).toBe(false);
    expect(artifacts.some(entry => entry.name === 'hardlink')).toBe(false);
  } finally { await connection.close(); }
});

it.runIf(process.platform === 'linux')('saves a file the chat already made, under the same name, as a new version of that artifact', async () => {
  const id = await session(); const other = await session();
  const user = (await call('GET', '/api/session')).json().user;
  const connection = await connectionFor(join(directory, 'app.db'));
  try {
    const persistence = await openPersistence(connection);
    const actions = createArtifactActions({ persistence, root: join(directory, 'artifacts'), now: () => new Date() });
    const owner = { id: user.id, organizationId: user.organization.id };
    const run = async (sessionId: string, runId: string, files: Record<string, string>) => {
      const cwd = join(directory, runId);
      await actions.prepare(owner, null, cwd);
      for (const [path, text] of Object.entries(files)) {
        await mkdir(join(cwd, 'artifacts/output', path, '..'), { recursive: true });
        await writeFile(join(cwd, 'artifacts/output', path), text);
      }
      await persistence.artifacts.recordRunContext(owner, { sessionId, runId, projectKey: null }, new Date());
      return actions.collect(owner, null, cwd, { sessionId, runId });
    };
    const [first] = await run(id, 'run-1', { 'landing.html': '<h1>One</h1>' });
    const [second] = await run(id, 'run-2', { 'landing.html': '<h1>Two</h1>' });
    expect(second).toMatchObject({ id: first!.id, runId: 'run-2' });
    expect((await actions.read(owner, first!.id)).bytes.toString()).toBe('<h1>Two</h1>');
    expect(await actions.versions(owner, first!.id)).toHaveLength(1);
    expect((await actions.readVersion(owner, first!.id, 1)).bytes.toString()).toBe('<h1>One</h1>');
    // The earlier version opens in the viewer, as source and as a sandboxed page.
    expect((await call('GET', `/api/artifacts/${first!.id}/versions/1/preview`)).json()).toMatchObject({ kind: 'text', text: '<h1>One</h1>' });
    const page = await call('GET', `/api/artifacts/${first!.id}/versions/1/render`);
    expect(page.body).toBe('<h1>One</h1>');
    expect(String(page.headers['content-security-policy'])).toContain("default-src 'none'");
    expect((await call('GET', `/api/artifacts/${first!.id}/versions/2/preview`)).statusCode).toBe(404);
    // Saving the same content again adds no version.
    await run(id, 'run-3', { 'landing.html': '<h1>Two</h1>' });
    expect(await actions.versions(owner, first!.id)).toHaveLength(1);
    // create_artifact goes through the same path.
    await actions.upload(owner, null, { name: 'landing.html', base64: Buffer.from('<h1>Three</h1>').toString('base64') }, 'generated', { sessionId: id, runId: 'run-3' });
    expect((await actions.read(owner, first!.id)).bytes.toString()).toBe('<h1>Three</h1>');
    // Another chat's file of the same name, and two same-named files of one turn, stay separate artifacts.
    const [foreign] = await run(other, 'run-4', { 'landing.html': '<h1>Other</h1>' });
    expect(foreign!.id).not.toBe(first!.id);
    expect(await run(id, 'run-5', { 'a/notes.md': 'A', 'b/notes.md': 'B' })).toHaveLength(2);
    expect((await actions.list(owner, null)).filter(entry => entry.name === 'landing.html')).toHaveLength(2);
    expect((await actions.list(owner, null)).filter(entry => entry.name === 'notes.md')).toHaveLength(2);
  } finally { await connection.close(); }
});

it('enforces file-count quotas and rejects the same user in another organization', async () => {
  for (let index = 0; index < 50; index++) expect((await upload(`note-${index}.txt`, '')).statusCode).toBe(201);
  expect((await upload()).statusCode).toBe(400);
  const user = (await call('GET', '/api/session')).json().user;
  const connection = await connectionFor(join(directory, 'app.db'));
  const persistence = await openPersistence(connection);
  const org = await persistence.organizations.create({ key: 'OTH', name: 'Other', createdBy: user.id }, new Date());
  const response = await app.inject({ method: 'GET', url: '/api/artifacts', headers: { origin, cookie, 'x-zorg-organization': org.id } });
  expect(response.statusCode).toBe(200); expect(response.json().artifacts).toHaveLength(0);
});

it.runIf(process.platform === 'linux')('retains generated output on runtime failure and after its origin chat is deleted', async () => {
  const id = await session(); await upload();
  await app.close();
  app = await createApp({ ...settings(), agentRunner: { run: async ({ invocation }) => {
    expect(await readFile(join(invocation.cwd!, 'artifacts/input'), 'utf8').catch(() => 'directory')).toBe('directory');
    const prompt = invocation.args.join(' ');
    expect(prompt).toContain('artifacts/output/');
    await writeFile(join(invocation.cwd!, 'artifacts/output', 'report.html'), '<h1>Draft</h1>');
    return { exitCode: 1, failure: 'Synthetic runtime failed' };
  } } });
  expect((await call('POST', `/api/chat/sessions/${id}/messages`, { body: 'Make a report', model: 'sonnet' })).statusCode).toBe(202);
  await vi.waitFor(async () => {
    const thread = (await call('GET', `/api/chat/sessions/${id}`)).json();
    expect(thread.runs[0].status).not.toBe('running');
  });
  const artifacts = (await call('GET', '/api/artifacts')).json().artifacts;
  const report = artifacts.find((entry: { source: string }) => entry.source === 'generated');
  expect(report).toMatchObject({ name: 'report.html', source: 'generated' });
  expect((await call('GET', `/api/artifacts/${report.id}/download`)).body).toBe('<h1>Draft</h1>');
  expect((await call('DELETE', `/api/chat/sessions/${id}`)).statusCode).toBe(200);
  expect((await call('GET', `/api/artifacts/${report.id}/download`)).body).toBe('<h1>Draft</h1>');
  expect((await call('GET', '/api/artifacts')).json().artifacts.find((entry: { id: string }) => entry.id === report.id).originSessionId).toBeNull();
});

it('keeps live bytes when deletion rolls back and detects byte corruption', async () => {
  const id = await session(); const artifact = (await upload()).json().artifact;
  const user = (await call('GET', '/api/session')).json().user;
  const persistence = await openPersistence(await connectionFor(join(directory, 'app.db')));
  const owner = { id: user.id, organizationId: user.organization.id };
  await expect(persistence.chat.remove(id, owner, async () => {
    throw new Error('Synthetic rollback');
  })).rejects.toThrow('Synthetic rollback');
  expect((await call('GET', `/api/artifacts/${artifact.id}/download`)).body).toBe('Supporting facts');
  await writeFile(join(directory, 'artifacts', artifact.id), 'Tampered');
  expect((await call('GET', `/api/artifacts/${artifact.id}/download`)).statusCode).toBe(409);
});

it.runIf(process.platform === 'linux')('recovers interrupted output before deleting ephemeral run folders at startup', async () => {
  const id = await session();
  const user = (await call('GET', '/api/session')).json().user;
  const persistence = await openPersistence(await connectionFor(join(directory, 'app.db')));
  const owner = { id: user.id, organizationId: user.organization.id };
  const begun = await persistence.chat.begin({ id, actor: owner, agentKey: 'ceo', harness: 'claude', presetSession: false, model: 'sonnet', effort: null, body: 'Make a report', now: new Date() });
  await persistence.artifacts.recordRunContext(owner, { sessionId: id, runId: begun.runId, projectKey: null }, new Date());
  await mkdir(join(directory, 'runs', id, 'artifacts/output'), { recursive: true });
  await writeFile(join(directory, 'runs', id, 'artifacts/output', 'recovered.html'), '<p>Recovered</p>');
  await app.close(); app = await createApp(settings());
  const artifacts = (await call('GET', '/api/artifacts')).json().artifacts;
  expect(artifacts).toMatchObject([{ name: 'recovered.html', source: 'generated' }]);
  expect((await call('GET', `/api/artifacts/${artifacts[0].id}/download`)).body).toBe('<p>Recovered</p>');
});

it.runIf(process.platform === 'linux')('pins output directories against replacement and retains safe files beside oversized outputs', async () => {
  const id = await session();
  const user = (await call('GET', '/api/session')).json().user;
  const persistence = await openPersistence(await connectionFor(join(directory, 'app.db')));
  const actions = createArtifactActions({ persistence, root: join(directory, 'artifacts'), now: () => new Date() });
  const owner = { id: user.id, organizationId: user.organization.id };
  const cwd = join(directory, 'pinned-run');
  await actions.prepare(owner, null, cwd);
  await persistence.artifacts.recordRunContext(owner, { sessionId: id, runId: 'test-run', projectKey: null }, new Date());
  const output = join(cwd, 'artifacts/output');
  await writeFile(join(output, 'safe.txt'), 'Safe output');
  await writeFile(join(output, 'huge.bin'), Buffer.alloc(10 * 1024 * 1024 + 1));
  const external = join(directory, 'external');
  await mkdir(external); await writeFile(join(external, 'safe.txt'), 'Private external data');
  const { open: originalOpen } = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
  let swapped = false;
  vi.spyOn(filesystem, 'open').mockImplementation(async (...args: Parameters<typeof filesystem.open>) => {
    if (!swapped && String(args[0]).startsWith('/proc/self/fd/') && String(args[0]).endsWith('/safe.txt')) {
      swapped = true;
      await rename(output, `${output}-moved`);
      await symlink(external, output);
    }
    return originalOpen(...args);
  });
  await expect(actions.collect(owner, null, cwd, { sessionId: id, runId: 'test-run' })).rejects.toThrow(/incomplete/);
  expect(swapped).toBe(true);
  const [artifact] = await actions.list(owner, null);
  expect((await actions.read(owner, artifact!.id)).bytes.toString()).toBe('Safe output');
});

it.runIf(process.platform === 'linux')('preserves pending deliverables and recovers them even after origin chat deletion', async () => {
  const id = await session();
  await app.close();
  app = await createApp({ ...settings(), agentRunner: { run: async ({ invocation }) => {
    await writeFile(join(invocation.cwd!, 'artifacts/output', 'valid.txt'), 'Retain me');
    await writeFile(join(invocation.cwd!, 'artifacts/output', 'too-large.bin'), Buffer.alloc(10 * 1024 * 1024 + 1));
    throw new Error('Synthetic exception');
  } } });
  await call('POST', `/api/chat/sessions/${id}/messages`, { body: 'Make files', model: 'sonnet' });
  await vi.waitFor(async () => expect((await call('GET', `/api/chat/sessions/${id}`)).json().runs[0].status).toBe('failed'));
  const recovery = (await readdir(join(directory, 'artifact-recovery'))).find(name => name.startsWith(`${id}.`));
  expect(recovery).toBeTruthy();
  const artifacts = (await call('GET', '/api/artifacts')).json().artifacts;
  expect(artifacts).toMatchObject([{ name: 'valid.txt' }]);
  await writeFile(join(directory, 'artifact-recovery', recovery!, 'artifacts/output', 'late.txt'), 'Independent pending output');
  expect((await call('DELETE', `/api/chat/sessions/${id}`)).statusCode).toBe(200);
  expect(await readdir(join(directory, 'artifact-recovery'))).toContain(recovery);
  await rm(join(directory, 'artifact-recovery', recovery!, 'artifacts/output', 'too-large.bin'));
  await app.close(); app = await createApp(settings());
  const retained = (await call('GET', '/api/artifacts')).json().artifacts;
  expect(retained).toHaveLength(2);
  expect(retained.find((entry: { name: string }) => entry.name === 'late.txt')).toMatchObject({ originSessionId: null, source: 'generated', projectKey: null });
});

it.runIf(process.platform === 'linux')('blocks reuse if quarantine fails after a collection error', async () => {
  const id = await session(); let runs = 0;
  await app.close();
  app = await createApp({ ...settings(), agentRunner: { run: async ({ invocation }) => {
    runs++;
    await writeFile(join(invocation.cwd!, 'artifacts/output', 'too-large.bin'), Buffer.alloc(10 * 1024 * 1024 + 1));
    return { exitCode: 0, failure: null };
  } } });
  const { rename: originalRename } = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
  vi.spyOn(filesystem, 'rename').mockImplementation(async (...args: Parameters<typeof filesystem.rename>) => {
    if (String(args[1]).includes('artifact-recovery')) throw Object.assign(new Error('Synthetic rename failure'), { code: 'EACCES' });
    return originalRename(...args);
  });
  await call('POST', `/api/chat/sessions/${id}/messages`, { body: 'Make files', model: 'sonnet' });
  await vi.waitFor(async () => expect((await call('GET', `/api/chat/sessions/${id}`)).json().runs[0].status).toBe('failed'));
  await call('POST', `/api/chat/sessions/${id}/messages`, { body: 'Try again', model: 'sonnet' });
  await vi.waitFor(async () => {
    const current = (await call('GET', `/api/chat/sessions/${id}`)).json();
    expect(current.runs.at(-1).status).toBe('failed');
    expect(current.runs.at(-1).error).toMatch(/recovery/);
  });
  expect(runs).toBe(1);
});

it('replaces an artifact only after the person approves the proposed change, and never a stale or foreign one', async () => {
  const id = await session();
  const artifact = (await upload('plan.md', 'one\ntwo\nthree')).json().artifact;
  const binary = (await call('POST', '/api/artifacts', { name: 'logo.bin', base64: Buffer.from([0, 1, 2, 3]).toString('base64') })).json().artifact;
  const user = (await call('GET', '/api/session')).json().user;
  const persistence = await openPersistence(await connectionFor(join(directory, 'app.db')));
  let clock = new Date();
  const actions = createArtifactActions({ persistence, root: join(directory, 'artifacts'), now: () => clock });
  const owner = { id: user.id, organizationId: user.organization.id };

  await expect(actions.proposeChange(owner, id, binary.id, 'text')).rejects.toThrow(/text/i);
  await expect(actions.proposeChange(owner, id, artifact.id, 'one\ntwo\nthree')).rejects.toThrow(/identical/i);
  // Proposing writes nothing.
  const proposal = await actions.proposeChange(owner, id, artifact.id, 'one\nTWO\nthree');
  expect((await call('GET', `/api/artifacts/${artifact.id}/download`)).body).toBe('one\ntwo\nthree');
  expect(await actions.pendingChanges(owner, id)).toEqual([{ id: proposal.id, artifactId: artifact.id, name: 'plan.md', current: 'one\ntwo\nthree', proposed: 'one\nTWO\nthree' }]);
  // A newer proposal for the same artifact replaces the older one.
  const newer = await actions.proposeChange(owner, id, artifact.id, 'one\ntwo\nthree\nfour');
  expect((await actions.pendingChanges(owner, id)).map(entry => entry.id)).toEqual([newer.id]);
  await expect(actions.approveChange({ ...owner, id: 'someone-else' }, newer.id)).rejects.toMatchObject({ statusCode: 404 });
  const approved = await actions.approveChange(owner, newer.id);
  expect(approved).toMatchObject({ id: artifact.id, name: 'plan.md', size: 18 });
  expect((await call('GET', `/api/artifacts/${artifact.id}/download`)).body).toBe('one\ntwo\nthree\nfour');
  expect(await actions.pendingChanges(owner, id)).toEqual([]);
  await expect(actions.approveChange(owner, newer.id)).rejects.toMatchObject({ statusCode: 404 });

  // Rejecting keeps the artifact; a change that outlived an edit or an hour is refused.
  const rejected = await actions.proposeChange(owner, id, artifact.id, 'rejected');
  await actions.rejectChange(owner, rejected.id);
  await expect(actions.approveChange(owner, rejected.id)).rejects.toMatchObject({ statusCode: 404 });
  // Two chats propose against the same content: whichever is approved first makes the other one stale.
  const stale = await actions.proposeChange(owner, id, artifact.id, 'stale');
  await actions.approveChange(owner, (await actions.proposeChange(owner, await session(), artifact.id, 'newer content')).id);
  await expect(actions.approveChange(owner, stale.id)).rejects.toMatchObject({ statusCode: 409 });
  const expiring = await actions.proposeChange(owner, id, artifact.id, 'expiring');
  clock = new Date(clock.getTime() + 61 * 60 * 1000);
  await expect(actions.approveChange(owner, expiring.id)).rejects.toMatchObject({ statusCode: 404 });
  expect((await call('GET', `/api/artifacts/${artifact.id}/download`)).body).toBe('newer content');
});

it('lists pending changes of a chat and answers unknown ones with 404', async () => {
  const id = await session();
  expect((await call('GET', `/api/chat/sessions/${id}/artifact-changes`)).json()).toEqual({ changes: [] });
  expect((await call('POST', '/api/artifact-changes/missing/approve', {})).statusCode).toBe(404);
  expect((await call('POST', '/api/artifact-changes/missing/reject', {})).statusCode).toBe(404);
  expect((await call('GET', `/api/chat/sessions/${id}/artifact-changes`, undefined, '')).statusCode).toBe(401);
});
