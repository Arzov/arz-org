import { sql } from 'drizzle-orm';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectionFor, createApp } from '../app-fixture.ts';
import type { Connections } from '../../apps/api/src/connections.ts';
import type { AgentRunner, RunInput } from '../../packages/runner/src/claude.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

describe('Arzov Org MCP task tools for agent runs', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  let duringRun: (input: RunInput) => Promise<void>;
  const runner: AgentRunner = { run: async (input) => { await duringRun(input); return { exitCode: 0, failure: null }; } };
  const origin = 'http://localhost:3000';
  const password = 'Synthetic-Mcp-Password-2026!';
  let repositories: Connections['repositories'];
  let worktrees: Connections['worktrees'];
  const settings = () => ({ connections: repositories || worktrees ? () => ({ repositories, worktrees }) : undefined,  databasePath: join(directory, 'app.sqlite'), baseUrl: origin, authSecret: 'synthetic-mcp-key-not-real-credentials-only', bootstrapEmail: 'admin@arzov.local', bootstrapOrganization: { key: 'ARZ', name: 'Arzov' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, agentRunner: runner, mcpUrl: 'http://127.0.0.1:3000/api/mcp' });
  let organization = '';
  const headers = () => ({ origin, cookie, ...organization ? { 'x-arzov-organization': organization } : {} });

  async function login(secret: string) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email: 'admin@arzov.local', password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }
  beforeEach(async () => {
    duringRun = async () => undefined;
    organization = '';
    repositories = undefined;
    worktrees = undefined;
    directory = await mkdtemp(join(tmpdir(), 'arz-mcp-test-'));
    app = await createApp(settings());
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    cookie = await login(initial);
    await app.inject({ method: 'POST', url: '/api/account/password', headers: headers(), payload: { currentPassword: initial, newPassword: password } });
    cookie = await login(password);
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  const rpc = (token: string | undefined, body: object, extra: Record<string, string> = {}) => app.inject({
    method: 'POST', url: '/api/mcp', payload: body,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json', ...extra },
  });
  const call = async (token: string, name: string, args: object = {}) => {
    const response = await rpc(token, { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name, arguments: args } });
    const result = response.json().result as { content: { text: string }[]; isError?: boolean };
    return { isError: !!result.isError, data: JSON.parse(result.content[0]!.text) };
  };

  /** HTTP and agent tools share the same organization vocabulary. */
  const defineLabels = async (...names: string[]) => { for (const name of names) await app.inject({ method: 'POST', url: '/api/labels', headers: headers(), payload: { name } }); };

  /** Runs one chat message and hands the test the per-run MCP token while the run is active. */
  async function withRunToken(test: (token: string, input: RunInput) => Promise<void>) {
    const session = (await app.inject({ method: 'POST', url: '/api/chat/sessions', headers: headers(), payload: { agentKey: 'ceo', harness: 'claude', model: 'sonnet' } })).json().session;
    let configPath = '';
    let token = '';
    const finished = new Promise<void>((resolve, reject) => {
      duringRun = async (input) => {
        configPath = input.invocation.args[input.invocation.args.indexOf('--mcp-config') + 1]!;
        expect(statSync(configPath).mode & 0o077).toBe(0);
        const config = JSON.parse(readFileSync(configPath, 'utf8'));
        expect(config.mcpServers.arzov).toMatchObject({ type: 'http', url: 'http://127.0.0.1:3000/api/mcp' });
        expect(input.invocation.args).toEqual(expect.arrayContaining(['--allowedTools', 'mcp__arzov']));
        token = config.mcpServers.arzov.headers.Authorization.replace('Bearer ', '');
        try { await test(token, input); resolve(); }
        catch (error) { reject(error); }
      };
    });
    await app.inject({ method: 'POST', url: `/api/chat/sessions/${session.id}/messages`, headers: headers(), payload: { body: 'Work the tasks', model: 'sonnet' } });
    await finished;
    await vi.waitFor(async () => expect((await app.inject({ url: `/api/chat/sessions/${session.id}`, headers: headers() })).json().runs[0].status).toBe('succeeded'));
    expect(existsSync(configPath)).toBe(false);
    expect((await rpc(token, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).statusCode).toBe(401);
  }

  it('speaks MCP over HTTP: initialize, notifications, ping, tools/list, unknown methods', async () => {
    await withRunToken(async (token) => {
      const init = await rpc(token, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'claude-code', version: '2' } } });
      expect(init.statusCode).toBe(200);
      expect(init.json()).toMatchObject({ jsonrpc: '2.0', id: 1, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'arzov-org' } } });
      expect((await rpc(token, { jsonrpc: '2.0', id: 11, method: 'initialize' })).json().result.protocolVersion).toBe('2025-06-18');
      const unfiltered = await rpc(token, { jsonrpc: '2.0', id: 12, method: 'tools/call', params: { name: 'list_tasks' } });
      expect(JSON.parse(unfiltered.json().result.content[0].text)).toEqual({ total: 0, tasks: [] });
      expect((await rpc(token, { jsonrpc: '2.0', method: 'notifications/initialized' })).statusCode).toBe(202);
      expect((await rpc(token, { jsonrpc: '2.0', id: 2, method: 'ping' })).json()).toEqual({ jsonrpc: '2.0', id: 2, result: {} });
      const tools = (await rpc(token, { jsonrpc: '2.0', id: 3, method: 'tools/list' })).json().result.tools;
      expect(tools.find((tool: { name: string }) => tool.name === 'create_task').description).toMatch(/Only when the person asks/);
      expect(tools.map((tool: { name: string }) => tool.name).slice(0, 10)).toEqual(['list_tasks', 'list_labels', 'worktree_create', 'worktree_list', 'worktree_remove', 'get_task', 'create_task', 'update_task', 'list_repositories', 'get_repository']);
      expect(await call(token, 'list_repositories')).toEqual({ isError: true, data: { error: 'GitHub is not configured' } });
      for (const tool of tools) expect(tool.inputSchema.type).toBe('object');
      expect((await rpc(token, { jsonrpc: '2.0', id: 4, method: 'resources/list' })).json().error.code).toBe(-32601);
      expect((await rpc(token, [{ jsonrpc: '2.0', id: 5, method: 'ping' }] as unknown as object)).json().error.code).toBe(-32600);
      expect((await rpc(token, { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'delete_everything', arguments: {} } })).json().error.code).toBe(-32602);
    });
  });

  it('round-trips organization labels and explicit PR attachments through the same versioned task rules', async () => {
    await defineLabels('ux', 'ready');
    await withRunToken(async token => {
      expect((await call(token, 'list_labels')).data).toEqual({ labels: ['ready', 'ux'] });
      const invented = await call(token, 'create_task', { title: 'Nope', projectKey: 'STG', labels: ['invented'] });
      expect(invented.isError).toBe(true);
      expect(invented.data.error).toMatch(/not an organization label.*Available: ready, ux/s);
      const created = await call(token, 'create_task', { title: 'Linked work', projectKey: 'STG', labels: [' UX ', 'ux'], repositories: ['Arzov/stg-api'], pullRequests: [{ repository: 'Arzov/stg-api', number: 1001 }] });
      expect(created).toMatchObject({ isError: false, data: { labels: ['ux'], repositories: ['Arzov/stg-api'], pullRequests: [{ repository: 'Arzov/stg-api', number: 1001 }] } });
      expect((await call(token, 'list_tasks', { label: 'UX' })).data.total).toBe(1);
      expect((await call(token, 'update_task', { identifier: created.data.identifier, version: 1, labels: ['ready'] })).data).toMatchObject({ version: 2, labels: ['ready'] });
      expect((await call(token, 'update_task', { identifier: created.data.identifier, version: 1, labels: ['stale'] })).isError).toBe(true);
      expect((await call(token, 'update_task', { identifier: created.data.identifier, version: 2, repositories: [] })).isError).toBe(true);
      expect((await call(token, 'update_task', { identifier: created.data.identifier, version: 2, repositories: [], pullRequests: [] })).data).toMatchObject({ version: 3, repositories: [], pullRequests: [] });
    });
  });

  it('lets an admin create normalized labels from Chat and use them on a task without manual UI steps', async () => {
    await withRunToken(async token => {
      expect((await call(token, 'create_label', { name: ' TYPE:Feature ' })).data.labels).toEqual(['type:feature']);
      expect((await call(token, 'create_label', { name: 'type:feature' })).data.labels).toEqual(['type:feature']);
      const created = await call(token, 'create_task', { title: 'Existing repository work', projectKey: 'STG', labels: ['type:feature'], repositories: ['Arzov/stg-api'], pullRequests: [{ repository: 'Arzov/stg-api', number: 47 }] });
      expect(created).toMatchObject({ isError: false, data: { labels: ['type:feature'], pullRequests: [{ number: 47 }] } });
      expect((await call(token, 'remove_label', { name: 'type:feature' })).isError).toBe(true);
      expect((await call(token, 'remove_label', { name: 'type:feature', confirmation: 'remove' })).data.labels).toEqual([]);
      expect((await call(token, 'get_task', { identifier: created.data.identifier })).data.labels).toEqual(['type:feature']);
    });
  });

  it('rechecks role and membership on every call instead of retaining the run-token admin snapshot', async () => {
    const store = await openPersistence(await connectionFor(join(directory, 'app.sqlite')));
    const person = (await store.findUser('admin@arzov.local'))!;
    const org = (await store.organizations.of(person.id))[0]!.id;
    await withRunToken(async token => {
      const administrative = ['create_label', 'remove_label', 'delete_task', 'project_create', 'project_update', 'agent_create', 'agent_update', 'agent_remove', 'repository_add', 'repository_update', 'repository_remove', 'definitions_import', 'publication_decide', 'member_set_role', 'member_remove', 'organization_create'];
      const names = async () => (await rpc(token, { jsonrpc: '2.0', id: 12, method: 'tools/list' })).json().result.tools.map((tool: { name: string }) => tool.name);
      expect(await names()).toEqual(expect.arrayContaining(administrative));
      expect((await names()).some((name: string) => name.startsWith('organization_github_'))).toBe(false);
      await store.db.execute(sql`UPDATE membership SET role = 'collaborator' WHERE user_id = ${person.id} AND organization_id = ${org}`);
      const collaboratorTools = await names();
      expect(collaboratorTools).toEqual(expect.arrayContaining(['list_tasks', 'create_task', 'update_task', 'list_labels', 'list_members', 'skill_create', 'skill_update', 'skill_remove']));
      for (const name of administrative) expect(collaboratorTools).not.toContain(name);
      expect((await call(token, 'create_label', { name: 'must-not-create' })).isError).toBe(true);
      expect((await call(token, 'agent_create', { key: 'forged-admin', name: 'Forged', description: '', reportsTo: 'ceo', instructions: '', skills: [] })).data.error).toMatch(/admin/i);
      expect((await call(token, 'list_labels')).isError).toBe(false);
      await store.db.execute(sql`UPDATE membership SET role = 'admin' WHERE user_id = ${person.id} AND organization_id = ${org}`);
      expect(await names()).toEqual(expect.arrayContaining(administrative));
      expect((await call(token, 'create_label', { name: 'restored' })).data.labels).toEqual(['restored']);
      await store.db.execute(sql`DELETE FROM membership WHERE user_id = ${person.id} AND organization_id = ${org}`);
      expect((await rpc(token, { jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'list_tasks', arguments: {} } })).statusCode).toBe(401);
      await store.organizations.join(org, person.id, 'admin', new Date());
    });
  });

  it('does not advertise another organization admin authority in a collaborator-scoped run', async () => {
    const store = await openPersistence(await connectionFor(join(directory, 'app.sqlite')));
    const person = (await store.findUser('admin@arzov.local'))!;
    const home = (await store.organizations.of(person.id))[0]!.id;
    const other = await store.organizations.create({ key: 'OTH', name: 'Other organization', createdBy: person.id }, new Date());
    await store.db.execute(sql`UPDATE membership SET role = 'collaborator' WHERE user_id = ${person.id} AND organization_id = ${other.id}`);
    organization = other.id;
    await withRunToken(async token => {
      const result = await rpc(token, { jsonrpc: '2.0', id: 12, method: 'tools/list' });
      const names = result.json().result.tools.map((tool: { name: string }) => tool.name);
      expect(names).not.toContain('create_label');
      expect(names).not.toContain('project_create');
      expect((await call(token, 'create_label', { name: 'forbidden' })).isError).toBe(true);
      expect((await call(token, 'project_create', { key: 'NEW', name: 'Forbidden project', description: '' })).isError).toBe(true);
      expect((await call(token, 'organization_get')).data.organization.id).toBe(other.id);
      expect(await store.organizations.role(home, person.id)).toBe('admin');
    });
  });

  it('supports task archive, archived pagination, member assignment and comment management through Chat', async () => {
    await withRunToken(async token => {
      const members = await call(token, 'list_members');
      const me = members.data.members.find((member: { you: boolean }) => member.you);
      expect(me.userId).toEqual(expect.any(String));
      expect((await call(token, 'member_set_role', { userId: me.userId, role: 'collaborator', confirmation: 'change-role' })).isError).toBe(true);
      expect((await call(token, 'member_remove', { userId: me.userId, confirmation: 'remove' })).isError).toBe(true);
      const created = await call(token, 'create_task', { title: 'Manage from Chat', projectKey: 'STG', assigneeId: me.userId });
      expect(created.data.assigneeId).toBe(me.userId);
      const note = await call(token, 'add_task_comment', { identifier: created.data.identifier, body: 'Original note' });
      expect((await call(token, 'edit_task_comment', { identifier: created.data.identifier, commentId: note.data.id, body: 'Updated note' })).data.body).toBe('Updated note');
      expect((await call(token, 'delete_task_comment', { identifier: created.data.identifier, commentId: note.data.id, confirmation: 'delete' })).isError).toBe(false);
      const archived = await call(token, 'archive_task', { identifier: created.data.identifier, version: 1 });
      expect(archived.isError).toBe(false);
      expect((await call(token, 'list_tasks', { archived: true, offset: 0, limit: 1 })).data.tasks).toHaveLength(1);
      expect((await call(token, 'restore_task', { identifier: created.data.identifier, version: archived.data.version })).isError).toBe(false);
      expect((await call(token, 'list_task_events', { identifier: created.data.identifier })).data.events.length).toBeGreaterThan(0);
      expect((await call(token, 'delete_task', { identifier: created.data.identifier, confirmation: 'delete' })).isError).toBe(false);
      expect((await call(token, 'get_task', { identifier: created.data.identifier })).isError).toBe(true);
    });
  });

  it('denies tools when password rotation becomes mandatory during an existing run', async () => {
    const store = await openPersistence(await connectionFor(join(directory, 'app.sqlite')));
    const person = (await store.findUser('admin@arzov.local'))!;
    await withRunToken(async token => {
      await store.db.execute(sql`UPDATE "user" SET must_change_password = true WHERE id = ${person.id}`);
      expect((await rpc(token, { jsonrpc: '2.0', id: 11, method: 'tools/list' })).statusCode).toBe(401);
      await store.db.execute(sql`UPDATE "user" SET must_change_password = false WHERE id = ${person.id}`);
    });
  });

  it('creates an organization without changing the remembered selection or the fixed run scope', async () => {
    const store = await openPersistence(await connectionFor(join(directory, 'app.sqlite')));
    const person = (await store.findUser('admin@arzov.local'))!;
    const original = person.lastOrganizationId;
    await withRunToken(async token => {
      const created = await call(token, 'organization_create', { key: 'NEW', name: 'New organization' });
      expect(created).toMatchObject({ isError: false, data: { organization: { key: 'NEW' }, activeOrganizationId: original } });
      expect((await store.findUserById(person.id))!.lastOrganizationId).toBe(original);
      expect((await call(token, 'organization_get')).data.organization.id).toBe(original);
      expect((await call(token, 'list_labels')).data.labels).toEqual([]);
    });
    const browser = await app.inject({ url: '/api/session', headers: headers() });
    expect(browser.json().user.organization.id).toBe(original);
  });

  it('lets an agent open, list and remove worktrees for parallel work, passing on conflicts for the person to decide', async () => {
    const path = join(directory, 'wt');
    worktrees = {
      add: vi.fn(async (input: { repository: string; branch: string }) => { await mkdir(path, { recursive: true }); return { id: 'wt1', repository: input.repository, branch: input.branch, base: 'origin/main', path, origin: 'new-branch', existsOnRemote: false }; }),
      remove: vi.fn(async () => { await rm(path, { recursive: true, force: true }); }),
    } as never;
    await app.close();
    app = await createApp(settings());
    cookie = await login(password);
    await withRunToken(async token => {
      const opened = await call(token, 'worktree_create', { repository: 'arzov/STG-api', branch: 'whatever/name-the-agent-picks' });
      expect(opened.isError).toBe(false);
      expect(opened.data).toMatchObject({ repository: 'Arzov/stg-api', branch: 'whatever/name-the-agent-picks', path: join(directory, 'wt'), mine: true, base: 'origin/main' });
      expect((await call(token, 'worktree_list')).data.worktrees).toHaveLength(1);
      const twice = await call(token, 'worktree_create', { repository: 'Arzov/stg-api', branch: 'whatever/name-the-agent-picks' });
      expect(twice).toMatchObject({ isError: true, data: { error: expect.stringMatching(/already have a worktree/) } });
      expect((await call(token, 'worktree_remove', { id: 'wt1' })).data).toEqual({ removed: true });
      expect((await call(token, 'worktree_list')).data.worktrees).toEqual([]);
      expect((await call(token, 'worktree_remove', { id: 'wt1' })).isError).toBe(true);
    });
  });

  it('lets an agent take a task for the person it acts for, release it, and list what is theirs or free', async () => {
    await withRunToken(async token => {
      const created = await call(token, 'create_task', { title: 'Claimed by the agent', projectKey: 'STG', assignee: 'me' });
      expect(created.data).toMatchObject({ assignee: { name: expect.any(String) } });
      const mine = created.data.assignee;
      expect((await call(token, 'list_tasks', { assignee: 'me' })).data.tasks.map((task: { title: string }) => task.title)).toEqual(['Claimed by the agent']);
      expect((await call(token, 'list_tasks', { assignee: 'none' })).data.total).toBe(0);
      expect((await call(token, 'update_task', { identifier: created.data.identifier, version: 1, assignee: null })).data).toMatchObject({ assigneeId: null, assignee: null, version: 2 });
      expect((await call(token, 'list_tasks', { assignee: 'none' })).data.total).toBe(1);
      expect(mine.id).toEqual(expect.any(String));
      // Agents are never assigned and cannot name other people: only "me" or nobody.
      expect((await call(token, 'update_task', { identifier: created.data.identifier, version: 2, assignee: 'someone-else' })).isError).toBe(true);
    });
  });

  it('lets the CEO create, read, list and update tasks as a collaborator acting for the human', async () => {
    await defineLabels('growth');
    await withRunToken(async (token) => {
      const created = await call(token, 'create_task', { title: 'Write launch plan', projectKey: 'ARZ', labels: ['growth'], description: '## Objective\nLaunch\n\n## Tasks\n- [ ] Plan' });
      expect(created).toMatchObject({ isError: false, data: { identifier: 'ARZ-1', labels: ['growth'], status: 'backlog' } });
      expect((await call(token, 'get_task', { identifier: 'ARZ-1' })).data.description).toContain('- [ ] Plan');
      expect((await call(token, 'list_tasks', { label: 'growth' })).data).toMatchObject({ total: 1, tasks: [{ identifier: 'ARZ-1', title: 'Write launch plan' }] });
      let version = created.data.version;
      for (const status of ['todo', 'in_progress', 'in_review']) {
        const updated = await call(token, 'update_task', { identifier: 'ARZ-1', version, status });
        expect(updated.isError).toBe(false);
        version = updated.data.version;
      }
      const checklist = await call(token, 'update_task', { identifier: 'ARZ-1', version, description: '## Tasks\n- [x] Plan' });
      expect(checklist.data.description).toBe('## Tasks\n- [x] Plan');
      // An agent acts with the permissions of the person: closing needs the confirmation and a resolution, like anyone.
      const unconfirmed = await call(token, 'update_task', { identifier: 'ARZ-1', version: checklist.data.version, status: 'done', resolution: 'Done by agent' });
      expect(unconfirmed).toMatchObject({ isError: true, data: { error: 'Explicit confirmation required' } });
      const closing = await call(token, 'update_task', { identifier: 'ARZ-1', version: checklist.data.version, status: 'done', confirmation: 'accept', resolution: 'Done by agent' });
      expect(closing).toMatchObject({ isError: false, data: { status: 'done', resolution: 'Done by agent' } });
      // Observations are written as the person, marked with the agent that wrote them.
      const note = await call(token, 'add_task_comment', { identifier: 'ARZ-1', body: 'Checked the plan with the team.' });
      expect(note).toMatchObject({ isError: false, data: { body: 'Checked the plan with the team.', agentKey: 'ceo' } });
      expect((await call(token, 'list_task_comments', { identifier: 'ARZ-1' })).data.comments).toHaveLength(1);
      expect((await call(token, 'add_task_comment', { identifier: 'ARZ-1', body: '' })).data).toEqual({ error: 'Invalid arguments' });
      expect((await call(token, 'get_task', { identifier: 'ARZ-404' })).data).toEqual({ error: 'Task not found' });
      expect((await call(token, 'create_task', { title: '' })).data).toEqual({ error: 'Invalid arguments' });
      const listed = (await app.inject({ url: '/api/tasks?search=launch', headers: headers() })).json().tasks;
      const history = (await app.inject({ url: `/api/tasks/${listed[0].id}/events`, headers: headers() })).json().events;
      expect(history.every((event: { agentKey: string | null }) => event.agentKey === 'ceo')).toBe(true);
      expect(new Set(history.map((event: { actorId: string }) => event.actorId)).size).toBe(1);
      const database = await connectionFor(join(directory, 'app.sqlite'));
      await database.db.execute(sql`DROP TABLE task_event`);
      const broken = await rpc(token, { jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: 'create_task', arguments: { title: 'x', projectKey: 'ARZ' } } });
      expect(broken.statusCode).toBe(500);
      expect(broken.body).not.toContain('task_event');
    });

  });

  it('scopes agent task tools to the organization the chat runs in', async () => {
    const store = await openPersistence(await connectionFor(join(directory, 'app.sqlite')));
    const admin = (await store.findUser('admin@arzov.local'))!;
    const home = (await store.organizations.of(admin.id))[0]!.id;
    const acme = await store.organizations.create({ key: 'ACM', name: 'Acme', createdBy: admin.id }, new Date());
    organization = home;
    await app.inject({ method: 'POST', url: '/api/tasks', headers: headers(), payload: { title: 'Home work', projectKey: 'ARZ' } });
    organization = acme.id;
    await withRunToken(async (token) => {
      expect((await call(token, 'list_tasks')).data).toEqual({ total: 0, tasks: [] });
      expect((await call(token, 'create_task', { title: 'Acme work', projectKey: 'ORG' })).data).toMatchObject({ identifier: 'ORG-1' });
      expect((await call(token, 'get_task', { identifier: 'ARZ-1' })).isError).toBe(true);
    });
    expect((await app.inject({ url: '/api/tasks', headers: headers() })).json().tasks.map((task: { title: string }) => task.title)).toEqual(['Acme work']);
    organization = home;
    expect((await app.inject({ url: '/api/tasks', headers: headers() })).json().tasks.map((task: { title: string }) => task.title)).toEqual(['Home work']);
  });

  it('reads GitHub repositories through MCP tools and reports GitHub errors as tool errors', async () => {
    const { GitHubError } = await import('../../packages/runner/src/github.ts');
    repositories = {
      repositories: async () => [{ fullName: 'acme/web', name: 'web' }] as never,
      repository: async (name: string) => { if (name === 'missing') throw new GitHubError(404, 'Repository not found'); return { repository: { name }, readme: '# Readme', branches: [], pullRequests: [] } as never; },
    };
    await app.close();
    app = await createApp(settings());
    cookie = await login(password);
    await withRunToken(async (token) => {
      expect(await call(token, 'list_repositories')).toEqual({ isError: false, data: [{ fullName: 'acme/web', name: 'web' }] });
      expect((await call(token, 'get_repository', { name: 'acme/web' })).data.readme).toBe('# Readme');
      expect(await call(token, 'get_repository', { name: 'missing' })).toEqual({ isError: true, data: { error: 'Repository not found' } });
    });
  });

  it('rejects missing, unknown or non-loopback callers and does not apply browser same-origin rules', async () => {
    expect((await rpc(undefined, { jsonrpc: '2.0', id: 1, method: 'ping' })).statusCode).toBe(401);
    expect((await rpc('forged-token', { jsonrpc: '2.0', id: 1, method: 'ping' })).statusCode).toBe(401);
    await withRunToken(async (token) => {
      const remote = await app.inject({ method: 'POST', url: '/api/mcp', remoteAddress: '172.17.0.1', headers: { authorization: `Bearer ${token}` }, payload: { jsonrpc: '2.0', id: 1, method: 'ping' } });
      expect(remote.statusCode).toBe(403);
      expect((await rpc(token, { jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'https://evil.example' })).statusCode).toBe(200);
      expect((await app.inject({ method: 'GET', url: '/api/mcp', headers: { authorization: `Bearer ${token}` } })).statusCode).toBe(405);
    });
  });

  it('exposes guided local review tools and returns scoped job errors to the agent', async () => {
    await withRunToken(async token => {
      const response = await rpc(token, { jsonrpc: '2.0', id: 10, method: 'tools/list' });
      const names = (response.json().result.tools as { name: string }[]).map(tool => tool.name);
      expect(names).toEqual(expect.arrayContaining(['list_local_review_jobs', 'read_local_review_file', 'read_local_snapshot_file', 'propose_local_action']));
      const id = '01234567-89ab-4cde-8fab-0123456789ab';
      expect(await call(token, 'read_local_review_file', { jobId: id, path: 'README.md' })).toMatchObject({ isError: true, data: { statusCode: 404 } });
    });
  });
});
