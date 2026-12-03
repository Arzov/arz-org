import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectionFor, createApp } from '../app-fixture.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';
import type { AgentRunner, RunInput } from '../../packages/runner/src/claude.ts';
import { GitHubError } from '../../packages/runner/src/github.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Chat-Validation-2026!';
describe('server Chat task feedback and published validation revisions', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  let task: { id: string; identifier: string };
  let seedRevision: { id: string };
  let connected: boolean;
  let duringRun: (input: RunInput) => Promise<void>;
  const access = vi.fn(async (_repository: string) => undefined);
  const resolveBranch = vi.fn(async (repository: string, branch: string) => ({ repository, branch, commitSha: 'a'.repeat(40) }));
  const headers = () => ({ cookie, origin });
  const http = (method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) => app.inject({ method, url, headers: headers(), ...payload ? { payload } : {} });
  const rpc = (token: string, method: string, params?: object) => app.inject({ method: 'POST', url: '/api/mcp', headers: { authorization: `Bearer ${token}` }, payload: { jsonrpc: '2.0', id: 7, method, ...params ? { params } : {} } });
  const tool = async (token: string, name: string, args: object) => {
    const response = (await rpc(token, 'tools/call', { name, arguments: args })).json();
    if (response.error) return { protocolError: response.error };
    return { isError: !!response.result.isError, data: JSON.parse(response.result.content[0].text) };
  };
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'aur-chat-validation-'));
    connected = true;
    access.mockReset().mockResolvedValue(undefined);
    resolveBranch.mockReset().mockImplementation(async (repository, branch) => ({ repository, branch, commitSha: 'a'.repeat(40) }));
    duringRun = async () => undefined;
    const runner: AgentRunner = { run: async input => { await duringRun(input); return { exitCode: 0, failure: null }; } };
    app = await createApp({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-chat-validation-auth-secret-only', bootstrapEmail: 'owner@example.com', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, agentRunner: runner,
      connections: (() => ({ github: { status: async () => ({ connected }) }, repositories: { repositories: vi.fn(), repository: vi.fn(), validationAccess: access, validationBranch: resolveBranch, validationIdentity: async () => 0, assertValidationIdentity: async () => undefined } })) as never,
    });
    const login = async (value: string) => (await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'owner@example.com', password: value } })).cookies.map(value => `${value.name}=${value.value}`).join('; ');
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login(initial);
    await http('POST', '/api/account/password', { currentPassword: initial, newPassword: password });
    cookie = await login(password);
    task = (await http('POST', '/api/tasks', { title: 'Work on this task in Chat', projectKey: 'STL', repositories: ['Aurora/stl-app'] })).json().task;
    seedRevision = (await http('POST', `/api/tasks/${task.id}/local-validation/revisions`, { requestId: randomUUID(), repository: 'Aurora/stl-app', branch: 'feat/pilot', instructions: 'Inspect this revision locally.' })).json().revision;
    await http('POST', `/api/tasks/${task.id}/local-validation/revisions/${seedRevision.id}/reports`, { requestId: randomUUID(), outcome: 'changes_requested', feedback: 'Synthetic manual finding: the button overlaps the footer.', environment: 'Human-reported synthetic macOS browser check' });
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  async function withRun(test: (token: string) => Promise<void>) {
    const session = (await http('POST', '/api/chat/sessions', { agentKey: 'ceo', harness: 'claude', model: 'sonnet' })).json().session;
    let token = '';
    const finished = new Promise<void>((resolve, reject) => {
      duringRun = async input => {
        const file = input.invocation.args[input.invocation.args.indexOf('--mcp-config') + 1]!;
        token = JSON.parse(readFileSync(file, 'utf8')).mcpServers.zorg.headers.Authorization.replace('Bearer ', '');
        try { await test(token); resolve(); } catch (error) { reject(error); }
      };
    });
    expect((await http('POST', `/api/chat/sessions/${session.id}/messages`, { body: `Work on ${task.identifier}`, model: 'sonnet' })).statusCode).toBe(202);
    await finished;
    await vi.waitFor(async () => expect((await http('GET', `/api/chat/sessions/${session.id}`)).json().runs[0].status).toBe('succeeded'), { timeout: 5000 });
    expect((await rpc(token, 'tools/list')).statusCode).toBe(401);
  }

  it('reads human feedback, records a guarded new revision and leaves task state and reports unchanged', async () => {
    await withRun(async token => {
      const names = (await rpc(token, 'tools/list')).json().result.tools.map((entry: { name: string }) => entry.name);
      expect(names).toEqual(expect.arrayContaining(['list_task_validations', 'publish_task_validation']));
      expect(names).not.toContain('record_task_validation_report');
      const history = await tool(token, 'list_task_validations', { identifier: task.identifier });
      expect(history.isError).toBe(false);
      expect(history.data.revisions[0].reports[0]).toMatchObject({ outcome: 'changes_requested', feedback: expect.stringContaining('overlaps the footer') });
      resolveBranch.mockResolvedValue({ repository: 'Aurora/stl-app', branch: 'feat/pilot', commitSha: 'b'.repeat(40) });
      const input = { identifier: task.identifier, requestId: randomUUID(), repository: 'Aurora/stl-app', branch: 'feat/pilot', expectedCommit: 'b'.repeat(40), instructions: 'Check the corrected footer on this new revision.' };
      const published = await tool(token, 'publish_task_validation', input);
      expect(published).toMatchObject({ isError: false, data: { revision: { commitSha: 'b'.repeat(40), reports: [] } } });
      expect((await tool(token, 'publish_task_validation', input)).data.revision.id).toBe(published.data.revision.id);
      const refreshed = (await http('GET', `/api/tasks/${task.id}/local-validation`)).json();
      expect(refreshed.revisions).toHaveLength(2);
      expect(refreshed.revisions.find((entry: { id: string }) => entry.id === seedRevision.id).reports).toHaveLength(1);
      expect((await tool(token, 'record_task_validation_report', { identifier: task.identifier, outcome: 'passed' })).protocolError.code).toBe(-32602);
    });
    expect((await http('GET', `/api/tasks/${task.id}`)).json().task).toMatchObject({ status: 'backlog', version: 1, resolution: null });
    expect((await http('GET', `/api/tasks/${task.id}/events`)).json().events).toHaveLength(1);
  });

  it('rejects stale unpublished commits, invalid arguments and nonexistent tasks without inventing evidence', async () => {
    await withRun(async token => {
      const input = { identifier: task.identifier, requestId: randomUUID(), repository: 'Aurora/stl-app', branch: 'feat/pilot', expectedCommit: 'b'.repeat(40), instructions: 'Guard this exact server commit.' };
      expect(await tool(token, 'publish_task_validation', input)).toMatchObject({ isError: true, data: { statusCode: 409 } });
      expect((await tool(token, 'publish_task_validation', { ...input, expectedCommit: 'main' })).isError).toBe(true);
      expect((await tool(token, 'publish_task_validation', { ...input, commitSha: 'a'.repeat(40) })).isError).toBe(true);
      access.mockClear(); resolveBranch.mockClear();
      expect((await tool(token, 'list_task_validations', { identifier: 'STL-99999' })).isError).toBe(true);
      expect(access).not.toHaveBeenCalled();
      expect(resolveBranch).not.toHaveBeenCalled();
    });
    expect((await http('GET', `/api/tasks/${task.id}/local-validation`)).json().revisions).toHaveLength(1);
  });

  it('uses the same disconnected, denied and archived rules as the web for a live run token', async () => {
    await withRun(async token => {
      connected = false;
      expect(await tool(token, 'list_task_validations', { identifier: task.identifier })).toMatchObject({ isError: true, data: { reason: 'github_disconnected', statusCode: 503 } });
      connected = true;
      access.mockRejectedValue(new GitHubError(403, 'Denied repository'));
      expect(await tool(token, 'list_task_validations', { identifier: task.identifier })).toMatchObject({ isError: false, data: { revisions: [], restricted: true } });
      expect(await tool(token, 'publish_task_validation', { identifier: task.identifier, requestId: randomUUID(), repository: 'Aurora/stl-app', branch: 'feat/pilot', expectedCommit: 'a'.repeat(40), instructions: 'No provider access means no publication record.' })).toMatchObject({ isError: true, data: { statusCode: 403 } });
      access.mockResolvedValue(undefined);
      await http('POST', `/api/tasks/${task.id}/archive`, { version: 1 });
      expect(await tool(token, 'publish_task_validation', { identifier: task.identifier, requestId: randomUUID(), repository: 'Aurora/stl-app', branch: 'feat/pilot', expectedCommit: 'a'.repeat(40), instructions: 'Archived tasks stay read only.' })).toMatchObject({ isError: true, data: { statusCode: 409 } });
      expect((await tool(token, 'list_task_validations', { identifier: task.identifier })).data.revisions).toHaveLength(1);
    });
  });

  it('persists the task association when a linked chat is reopened, without starting a run', async () => {
    const wrongProject = await http('POST', '/api/chat/sessions', { agentKey: 'ceo', harness: 'claude', model: 'sonnet', projectKey: 'AUR', taskId: task.id });
    expect(wrongProject.statusCode).toBe(400);
    const created = await http('POST', '/api/chat/sessions', { agentKey: 'ceo', harness: 'claude', model: 'sonnet', taskId: task.id });
    expect(created.statusCode).toBe(201);
    const session = created.json().session;
    expect(session.taskId).toBe(task.id);
    const reopened = await http('GET', `/api/chat/sessions/${session.id}`);
    expect(reopened.json().session.taskId).toBe(task.id);
    expect(reopened.json().runs).toEqual([]);
    const listed = await http('GET', '/api/chat/sessions');
    expect(listed.json().sessions.find((entry: { id: string }) => entry.id === session.id)).toMatchObject({ taskId: task.id });
    expect((await http('GET', `/api/tasks/${task.id}`)).json().task).toMatchObject({ status: 'backlog', version: 1 });
  });

  it('refuses to attach a missing task or a task from another organization', async () => {
    const missing = await http('POST', '/api/chat/sessions', { agentKey: 'ceo', harness: 'claude', model: 'sonnet', taskId: 'missing-task' });
    expect(missing.statusCode).toBe(404);
    const store = await openPersistence(await connectionFor(join(directory, 'app.db')));
    const owner = (await store.findUser('owner@example.com'))!;
    const other = await store.organizations.create({ key: 'OTH', name: 'Other', createdBy: owner.id }, new Date(), { remember: false });
    const wrongOrg = await app.inject({ method: 'POST', url: '/api/chat/sessions', headers: { ...headers(), 'x-zorg-organization': other.id }, payload: { agentKey: 'ceo', harness: 'claude', model: 'sonnet', taskId: task.id } });
    expect(wrongOrg.statusCode).toBe(404);
  });

  it('does not associate an archived task with a new Chat session', async () => {
    expect((await http('POST', `/api/tasks/${task.id}/archive`, { version: 1 })).statusCode).toBe(200);
    const response = await http('POST', '/api/chat/sessions', { agentKey: 'ceo', harness: 'claude', model: 'sonnet', taskId: task.id });
    expect(response.statusCode).toBe(404);
    expect((await http('GET', '/api/chat/sessions')).json().sessions).toEqual([]);
  });

  it('starts a linked Chat from an ORG task without treating the reserved scope as a project', async () => {
    const createdTask = await http('POST', '/api/tasks', { title: 'Internal organization work', projectKey: 'ORG' });
    expect(createdTask.statusCode).toBe(201);
    const orgTask = createdTask.json().task;
    const createdChat = await http('POST', '/api/chat/sessions', { agentKey: 'ceo', harness: 'claude', model: 'sonnet', taskId: orgTask.id });
    expect(createdChat.statusCode).toBe(201);
    expect(createdChat.json().session).toMatchObject({ taskId: orgTask.id, projectKey: null });
    const message = await http('POST', `/api/chat/sessions/${createdChat.json().session.id}/messages`, {
      body: `Let's work on task ${orgTask.identifier}. Please review its current status and previous testing feedback before suggesting the next steps.`,
      agentKey: 'ceo', harness: 'claude', model: 'sonnet', effort: null,
    });
    expect(message.statusCode).toBe(202);
    await expect.poll(async () => (await http('GET', `/api/chat/sessions/${createdChat.json().session.id}`)).json().runs[0]?.status).toBe('succeeded');
  });

  it('unlinks but preserves the chat if the task is explicitly deleted', async () => {
    const session = (await http('POST', '/api/chat/sessions', { agentKey: 'ceo', harness: 'claude', model: 'sonnet', taskId: task.id })).json().session;
    expect((await http('POST', `/api/chat/sessions/${session.id}/messages`, { body: 'Keep this synthetic transcript.', agentKey: 'ceo', harness: 'claude', model: 'sonnet', effort: null })).statusCode).toBe(202);
    await expect.poll(async () => (await http('GET', `/api/chat/sessions/${session.id}`)).json().runs[0]?.status).toBe('succeeded');
    const removed = await http('DELETE', `/api/tasks/${task.id}`, { confirmation: 'delete' });
    expect(removed.statusCode).toBe(200);
    expect((await http('GET', `/api/chat/sessions/${session.id}`)).json()).toMatchObject({ session: { id: session.id, taskId: null }, messages: [expect.objectContaining({ body: 'Keep this synthetic transcript.' })], runs: [expect.objectContaining({ status: 'succeeded' })] });
  });
});
