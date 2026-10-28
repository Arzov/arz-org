import Database from 'better-sqlite3';
import { cpSync, existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../apps/api/src/app.ts';
import type { Connections } from '../../apps/api/src/connections.ts';
import type { AgentRunner, RunInput } from '../../packages/runner/src/claude.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import { importFromHome } from '../../apps/api/src/import.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

describe('Arzov Org MCP management tools for agent runs', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let cookie: string;
  let duringRun: (input: RunInput) => Promise<void>;
  const runner: AgentRunner = { run: async (input) => { await duringRun(input); return { exitCode: 0, failure: null }; } };
  const origin = 'http://localhost:3000';
  const password = 'Synthetic-Mcp-Password-2026!';
  let repositories: Connections['repositories'];
  let worktrees: Connections['worktrees'];
  const settings = () => ({ connections: repositories || worktrees ? () => ({ repositories, worktrees }) : undefined,  databasePath: join(directory, 'app.sqlite'), baseUrl: origin, authSecret: 'synthetic-mcp-key-not-real-credentials-only', bootstrapEmail: 'admin@arzov.local', bootstrapOrganization: { key: 'ARZ', name: 'Arzov' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS, agentRunner: runner, environment: () => ({ env: { HOME: join(directory, 'home') }, deniedPaths: [] }), mcpUrl: 'http://127.0.0.1:3000/api/mcp' });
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

  /** Admins define the label vocabulary in the app; agents can only use it. */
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

  it('lists every management tool, with the same permissions as the person the agent acts for', async () => {
    await withRunToken(async (token) => {
      const listed = (await rpc(token, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).json().result.tools.map((tool: { name: string }) => tool.name);
      expect(listed).toEqual(expect.arrayContaining(['catalog_get', 'agent_create', 'agent_update', 'agent_remove', 'skill_create', 'skill_update', 'skill_remove', 'skill_fork', 'skill_publish', 'publication_list', 'publication_decide', 'project_create', 'project_update', 'repository_add', 'repository_update', 'repository_remove', 'definitions_import']));
    });
  });

  it('lets an agent acting for an admin create, change and remove skills, agents, projects and repositories', async () => {
    await withRunToken(async (token) => {
      const skill = await call(token, 'skill_create', { name: 'release-notes', scope: 'organization', description: 'Drafts release notes.', files: { 'SKILL.md': '# Release notes\n\nSummarize merged work.' } });
      expect(skill).toMatchObject({ isError: false, data: { skill: { name: 'release-notes', scope: 'organization' }, task: { identifier: expect.stringMatching(/^ORG-/) } } });
      const read = await call(token, 'skill_get', { id: skill.data.skill.id });
      expect(read.data.files['SKILL.md']).toContain('Summarize merged work');
      const updated = await call(token, 'skill_update', { id: skill.data.skill.id, version: read.data.skill.version, description: 'Drafts notes.', files: { 'SKILL.md': '# Notes' } });
      expect(updated).toMatchObject({ isError: false, data: { skill: { description: 'Drafts notes.' } } });
      const agent = await call(token, 'agent_create', { key: 'editor', name: 'Editor', description: 'Edits.', reportsTo: 'ceo', skills: ['release-notes'], instructions: 'Edit carefully.' });
      expect(agent).toMatchObject({ isError: false, data: { agent: { key: 'editor' } } });
      const renamed = await call(token, 'agent_update', { key: 'editor', version: agent.data.agent.version, name: 'Chief Editor', description: 'Edits.', reportsTo: 'ceo', skills: ['release-notes'], instructions: 'Edit carefully.' });
      expect(renamed.data.agent.name).toBe('Chief Editor');
      const project = await call(token, 'project_create', { key: 'WEB', name: 'Website', description: 'Public site.' });
      expect(project).toMatchObject({ isError: false, data: { project: { key: 'WEB' } } });
      expect((await call(token, 'project_update', { key: 'WEB', name: 'Website 2', prefix: 'WEB', description: 'Public site.' })).data.project.name).toBe('Website 2');
      const repository = await call(token, 'repository_add', { project: 'WEB', github: 'Arzov/web', layer: 'App', purpose: 'Frontend' });
      expect(repository.isError).toBe(false);
      const id = repository.data.repository.id;
      expect((await call(token, 'repository_update', { project: 'WEB', id, github: 'Arzov/web', layer: 'App', purpose: 'Site' })).data.repository.purpose).toBe('Site');
      const catalog = (await call(token, 'catalog_get')).data;
      expect(catalog.skills.map((entry: { name: string }) => entry.name)).toContain('release-notes');
      expect(catalog.agents.map((entry: { key: string }) => entry.key)).toContain('editor');
      expect(catalog.projects.map((entry: { key: string }) => entry.key)).toContain('WEB');
      expect((await call(token, 'repository_remove', { project: 'WEB', id })).data.removed).toBe(true);
      expect((await call(token, 'agent_remove', { key: 'editor' })).data.removed).toBe(true);
      expect((await call(token, 'skill_remove', { id: skill.data.skill.id })).data.removed).toBe(true);
      expect((await call(token, 'agent_get', { key: 'missing' })).isError).toBe(true);
      expect((await call(token, 'skill_create', { name: 'bad name' })).data).toEqual({ error: 'Invalid arguments' });
    });
  });

  it('imports a definitions folder from the person\'s own home and refuses anything outside it', async () => {
    const folder = join(directory, 'home', 'work', 'arz-ai');
    await mkdir(join(directory, 'home', 'work'), { recursive: true });
    cpSync(DEFINITIONS, folder, { recursive: true });
    await withRunToken(async (token) => {
      const imported = await call(token, 'definitions_import', { folder });
      expect(imported).toMatchObject({ isError: false, data: { projects: expect.any(Number), agents: expect.any(Number), skills: expect.any(Number), task: expect.stringMatching(/^ORG-/) } });
      expect(imported.data.skills).toBeGreaterThan(0);
      expect((await call(token, 'definitions_import', { folder: DEFINITIONS })).data).toEqual({ error: 'The folder must be inside your own home (for example a repository you cloned under ~/repos or ~/work).' });
      expect((await call(token, 'definitions_import', { folder: join(folder, '..', '..', '..') })).isError).toBe(true);
      expect((await call(token, 'definitions_import', { folder: join(directory, 'home', 'work', 'missing') })).isError).toBe(true);
      expect((await call(token, 'definitions_import', { folder: join(directory, 'home', 'work') })).isError).toBe(true);
    });
  });

  it('keeps a collaborator\'s agent at collaborator authority: personal skills and proposals only', async () => {
    const database = new Database(join(directory, 'app.sqlite'));
    database.exec("UPDATE membership SET role = 'collaborator'");
    database.close();
    await withRunToken(async (token) => {
      const files = { 'SKILL.md': '# Mine' };
      expect((await call(token, 'skill_create', { name: 'shared', scope: 'organization', description: 'x', files })).data).toEqual({ error: 'Administrator required' });
      const personal = await call(token, 'skill_create', { name: 'mine', description: 'My skill.', files });
      expect(personal.isError).toBe(false);
      const proposed = await call(token, 'skill_publish', { id: personal.data.skill.id });
      expect(proposed.isError).toBe(false);
      expect((await call(token, 'publication_list')).data.publications).toHaveLength(1);
      expect((await call(token, 'publication_decide', { id: 'whatever', decision: 'approve' })).data).toEqual({ error: 'Administrator required' });
      expect((await call(token, 'agent_create', { key: 'x', name: 'X', description: 'x', reportsTo: 'ceo', skills: [], instructions: 'x' })).data).toEqual({ error: 'Administrator required' });
      expect((await call(token, 'project_create', { key: 'ABC', name: 'Abc', description: '' })).data).toEqual({ error: 'Administrator required' });
      expect((await call(token, 'definitions_import', { folder: join(directory, 'home') })).data).toEqual({ error: 'Administrator required' });
      // Forking is for organization skills; a personal skill is already the person's own copy.
      expect((await call(token, 'skill_fork', { id: personal.data.skill.id })).isError).toBe(true);
    });
  });

  it('lets an agent for an admin approve or reject a pending publication, separately from its task', async () => {
    const database = new Database(join(directory, 'app.sqlite'));
    database.exec("UPDATE membership SET role = 'collaborator'");
    database.close();
    let pending = '';
    await withRunToken(async (token) => {
      const personal = await call(token, 'skill_create', { name: 'mine', description: 'My skill.', files: { 'SKILL.md': '# Mine' } });
      await call(token, 'skill_publish', { id: personal.data.skill.id });
      pending = (await call(token, 'publication_list')).data.publications[0].id;
    });
    const restore = new Database(join(directory, 'app.sqlite'));
    restore.exec("UPDATE membership SET role = 'admin'");
    restore.close();
    await withRunToken(async (token) => {
      expect((await call(token, 'publication_list')).data.publications).toHaveLength(1);
      expect(await call(token, 'publication_decide', { id: pending, decision: 'approve' })).toMatchObject({ isError: false, data: { status: 'published' } });
    });
  });

  it('refuses an agent import when the person has no home', async () => {
    const store = openPersistence(join(directory, 'app.sqlite'));
    const admin = store.findUser('admin@arzov.local')!;
    const actor = { id: admin.id, organizationId: store.organizations.of(admin.id)[0]!.id };
    await expect(importFromHome(store, actor, DEFINITIONS, undefined, new Date())).rejects.toThrow('inside your own home');
    store.close();
  });
});
