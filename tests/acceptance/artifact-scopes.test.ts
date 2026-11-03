import { mkdtemp, readFile, writeFile, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createApp, connectionFor } from '../app-fixture.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import { createArtifactActions } from '../../apps/api/src/artifacts.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

let directory: string;
let app: Awaited<ReturnType<typeof createApp>>;
let cookie: string;
const origin = 'http://localhost:3000';
const password = 'Synthetic-Artifact-Scopes-2026!';
const settings = () => ({ databasePath: join(directory, 'app.sqlite'), baseUrl: origin, authSecret: 'synthetic-scoped-artifacts-not-real-credentials', bootstrapOrganization: { key: 'ARZ', name: 'Arzov' }, bootstrapEmail: 'admin@arzov.local', bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object, auth = cookie) => app.inject({ method, url, headers: { origin, cookie: auth }, ...(payload ? { payload } : {}) });
const login = async (email: string, secret: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } })).cookies.map(entry => `${entry.name}=${entry.value}`).join('; ');
const upload = (name = 'brief.txt', text = 'Facts', projectKey: string | null = null) => call('POST', '/api/artifacts', { name, base64: Buffer.from(text).toString('base64'), projectKey });
const chat = async (projectKey: string | null = null) => (await call('POST', '/api/chat/sessions', { agentKey: 'ceo', harness: 'claude', model: 'sonnet', projectKey })).json().session.id as string;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'arz-artifact-scopes-'));
  app = await createApp(settings());
  const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
  cookie = await login('admin@arzov.local', initial);
  await call('POST', '/api/account/password', { currentPassword: initial, newPassword: password });
  cookie = await login('admin@arzov.local', password);
});
afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

it('uploads without a chat and separates global from project scope', async () => {
  const global = await upload(); const project = await upload('project.txt', 'Project facts', 'STG');
  expect(global.statusCode).toBe(201); expect(project.statusCode).toBe(201);
  expect(global.json().artifact).toMatchObject({ projectKey: null, originSessionId: null, source: 'upload' });
  expect(project.json().artifact).toMatchObject({ projectKey: 'STG', originSessionId: null });
  expect((await call('GET', '/api/chat/sessions')).json().sessions).toHaveLength(0);
  expect((await call('GET', '/api/artifacts')).json().artifacts.map((a: { id: string }) => a.id)).toEqual([global.json().artifact.id]);
  expect((await call('GET', '/api/artifacts?projectKey=STG')).json().artifacts.map((a: { id: string }) => a.id)).toEqual([project.json().artifact.id]);
  expect(new Set((await call('GET', '/api/artifacts?all=true')).json().artifacts.map((a: { id: string }) => a.id))).toEqual(new Set([global.json().artifact.id, project.json().artifact.id]));
  expect((await upload('x', 'x', 'UNKNOWN')).statusCode).toBe(404);
});

it('moves scope without changing bytes, ownership or provenance', async () => {
  const artifact = (await upload('mockup.html', '<h1>Mockup</h1>')).json().artifact;
  const moved = await call('PATCH', `/api/artifacts/${artifact.id}`, { projectKey: 'STG' });
  expect(moved.statusCode).toBe(200);
  expect(moved.json().artifact).toMatchObject({ id: artifact.id, sha256: artifact.sha256, projectKey: 'STG', originSessionId: null });
  expect((await call('GET', '/api/artifacts')).json().artifacts).toHaveLength(0);
  expect((await call('GET', `/api/artifacts/${artifact.id}/download`)).body).toBe('<h1>Mockup</h1>');
  expect((await call('PATCH', `/api/artifacts/${artifact.id}`, { projectKey: 'FOREIGN' })).statusCode).toBe(404);
  expect((await call('PATCH', `/api/artifacts/${artifact.id}`, { projectKey: null })).json().artifact.projectKey).toBeNull();
});

it('deletes an owned artifact only with explicit confirmation and unlinks its stored bytes', async () => {
  const artifact = (await upload()).json().artifact;
  expect((await call('DELETE', `/api/artifacts/${artifact.id}`)).statusCode).toBe(400);
  expect((await call('DELETE', `/api/artifacts/${artifact.id}`, { confirmation: 'delete' })).statusCode).toBe(200);
  expect((await call('GET', '/api/artifacts?all=true')).json().artifacts).toHaveLength(0);
  expect((await call('GET', `/api/artifacts/${artifact.id}/download`)).statusCode).toBe(404);
  await expect(readFile(join(directory, 'artifacts', artifact.id))).rejects.toMatchObject({ code: 'ENOENT' });
});

it('prevents project deletion until scoped artifacts are moved', async () => {
  await upload('project.txt', 'Project facts', 'STG');
  const user = (await call('GET', '/api/session')).json().user;
  const persistence = await openPersistence(await connectionFor(join(directory, 'app.sqlite')));
  await expect(persistence.definitions.in(user.organization.id).deleteProject('STG', { id: user.id, organizationId: user.organization.id, role: 'admin' }, new Date()))
    .rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/artifacts/) });
});

it('previews inert text and signature-checked images while leaving binary files downloadable', async () => {
  const html = (await upload('page.html', '<script>alert(1)</script>')).json().artifact;
  expect((await call('GET', `/api/artifacts/${html.id}/preview`)).json()).toMatchObject({ kind: 'text', path: 'page.html', text: '<script>alert(1)</script>' });
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8V8AAAAASUVORK5CYII=';
  const image = (await call('POST', '/api/artifacts', { name: 'image.png', base64: png, projectKey: null })).json().artifact;
  expect((await call('GET', `/api/artifacts/${image.id}/preview`)).json()).toMatchObject({ kind: 'image', mime: 'image/png', dataUrl: `data:image/png;base64,${png}` });
  const binary = (await call('POST', '/api/artifacts', { name: 'data.bin', base64: Buffer.from([0, 1, 2]).toString('base64') })).json().artifact;
  expect((await call('GET', `/api/artifacts/${binary.id}/preview`)).statusCode).toBe(409);
  expect((await call('GET', `/api/artifacts/${binary.id}/download`)).statusCode).toBe(200);
});

it('keeps global/project artifacts private to their owner', async () => {
  const artifact = (await upload()).json().artifact;
  const invitation = (await call('POST', '/api/invitations', { email: 'ada@example.com', name: 'Ada' })).json().invitationToken;
  await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token: invitation, password } });
  const ada = await login('ada@example.com', password);
  expect((await call('GET', '/api/artifacts', undefined, ada)).json().artifacts).toHaveLength(0);
  for (const suffix of ['preview', 'download']) expect((await call('GET', `/api/artifacts/${artifact.id}/${suffix}`, undefined, ada)).statusCode).toBe(404);
  expect((await call('PATCH', `/api/artifacts/${artifact.id}`, { projectKey: 'STG' }, ada)).statusCode).toBe(404);
  expect((await call('DELETE', `/api/artifacts/${artifact.id}`, { confirmation: 'delete' }, ada)).statusCode).toBe(404);
});

it('agent context sees globals plus its project, never another project', async () => {
  const global = (await upload()).json().artifact;
  const project = (await upload('project.txt', 'Facts', 'STG')).json().artifact;
  const projectless = await chat(); const stg = await chat('STG');
  const user = (await call('GET', '/api/session')).json().user;
  const persistence = await openPersistence(await connectionFor(join(directory, 'app.sqlite')));
  const actions = createArtifactActions({ persistence, root: join(directory, 'artifacts'), now: () => new Date() });
  const owner = { id: user.id, organizationId: user.organization.id };
  expect((await actions.listForChat(owner, projectless)).map(a => a.id)).toEqual([global.id]);
  expect(new Set((await actions.listForChat(owner, stg)).map(a => a.id))).toEqual(new Set([global.id, project.id]));
  await expect(actions.readForChat(owner, projectless, project.id)).rejects.toMatchObject({ statusCode: 404 });
  expect((await actions.readForChat(owner, stg, project.id)).bytes.toString()).toBe('Facts');
});

it.runIf(process.platform === 'linux')('generated project deliverables survive chat deletion and retain their independent scope', async () => {
  const id = await chat('STG');
  await app.close();
  app = await createApp({ ...settings(), agentRunner: { run: async ({ invocation }) => {
    await writeFile(join(invocation.cwd!, 'artifacts/output', 'report.html'), '<h1>Report</h1>');
    return { exitCode: 0, failure: null };
  } } });
  await call('POST', `/api/chat/sessions/${id}/messages`, { body: 'Make a report', model: 'sonnet' });
  await vi.waitFor(async () => expect((await call('GET', `/api/chat/sessions/${id}`)).json().runs[0].status).not.toBe('running'));
  const [artifact] = (await call('GET', '/api/artifacts?projectKey=STG')).json().artifacts;
  expect(artifact).toMatchObject({ projectKey: 'STG', originSessionId: id, source: 'generated' });
  expect((await call('DELETE', `/api/chat/sessions/${id}`)).statusCode).toBe(200);
  expect((await call('GET', '/api/artifacts?projectKey=STG')).json().artifacts[0]).toMatchObject({ id: artifact.id, projectKey: 'STG', originSessionId: null, runId: artifact.runId });
  expect((await call('GET', `/api/artifacts/${artifact.id}/download`)).body).toBe('<h1>Report</h1>');
});
