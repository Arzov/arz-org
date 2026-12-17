import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app-fixture.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

const origin = 'http://localhost:3000';
const password = 'Synthetic-Definitions-2026!';
const skillFiles = (body = 'Do the thing.') => ({ 'SKILL.md': `---\nname: x\ndescription: Example\n---\n\n${body}`, 'references/notes.md': 'Notes' });
const agentBody = (extra: object = {}) => ({ name: 'Designer', description: 'Reviews screens.', reportsTo: 'ceo', skills: [], instructions: '# Designer\n\nReview UI.', ...extra });

describe('organization definitions in the database', () => {
  let directory: string;
  let app: Awaited<ReturnType<typeof createApp>>;
  let admin: string;
  let member: string;
  const call = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, cookie: string, payload?: object, organization?: string) =>
    app.inject({ method, url, headers: { origin, cookie, ...organization ? { 'x-zorg-organization': organization } : {} }, ...payload ? { payload: { ...(method === 'PUT' && /^\/api\/(agents|skills)\//.test(url) ? { version: 1 } : {}), ...payload } } : {} });
  async function login(email: string, secret = password) {
    const response = await app.inject({ method: 'POST', url: '/api/auth/sign-in/email', headers: { origin }, payload: { email, password: secret } });
    return response.cookies.map((entry) => `${entry.name}=${entry.value}`).join('; ');
  }

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'aur-definitions-'));
    app = await createApp({ databasePath: join(directory, 'app.db'), baseUrl: origin, authSecret: 'synthetic-definitions-key-not-real-credentials', bootstrapEmail: 'admin@aurora.local', bootstrapOrganization: { key: 'AUR', name: 'Aurora' }, bootstrapPasswordFile: join(directory, 'initial'), bootstrapImport: DEFINITIONS });
    const initial = (await readFile(join(directory, 'initial'), 'utf8')).trim();
    admin = await login('admin@aurora.local', initial);
    await call('POST', '/api/account/password', admin, { currentPassword: initial, newPassword: password });
    admin = await login('admin@aurora.local');
    const token = (await call('POST', '/api/invitations', admin, { email: 'member@example.com', name: 'Member' })).json().invitationToken;
    await app.inject({ method: 'POST', url: '/api/invitations/accept', headers: { origin }, payload: { token, password } });
    member = await login('member@example.com');
  });
  afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

  it('serves the catalog: projects with the ORG scope, agents, built-in, organization and own personal skills', async () => {
    const catalog = (await call('GET', '/api/catalog', member)).json();
    expect(catalog.organization).toMatchObject({ key: 'AUR', name: 'Aurora' });
    expect(catalog.projects.map((project: { key: string; acronym: string; system: boolean }) => [project.key, project.acronym, project.system])).toEqual([['AUR', 'AUR', false], ['STL', 'STL', false], ['ORG', 'ORG', true]]);
    expect(catalog.projects[1].repositories.map((repository: { github: string }) => repository.github)).toEqual(['Aurora/stl-api', 'Aurora/stl-app', 'Aurora/stl-infra']);
    expect(catalog.agents.map((agent: { key: string; reportsTo: string | null }) => [agent.key, agent.reportsTo])).toEqual([['ceo', null], ['worker', 'ceo']]);
    expect(catalog.skills.filter((skill: { scope: string }) => skill.scope === 'builtin').map((skill: { name: string }) => skill.name)).toEqual(['org-definitions', 'org-delegation', 'org-gcloud', 'org-google-drive', 'org-local-runner', 'org-tasks']);
    expect(catalog.skills.filter((skill: { scope: string }) => skill.scope === 'organization')).toHaveLength(18);
    const builtin = (await call('GET', '/api/skills/builtin:org-tasks', member)).json();
    expect(builtin.files['SKILL.md']).toContain('# Tasks in Zorg');
    expect((await call('GET', '/api/agents/worker', member)).json()).toMatchObject({ agent: { key: 'worker', version: 1 }, instructions: expect.stringContaining('# Worker'), versions: [{ number: 1, note: 'Imported', task: null }] });
    expect((await call('GET', '/api/agents/missing', member)).statusCode).toBe(404);
  });

  it('shares the chosen avatar with members and preserves it across edits from older clients', async () => {
    const created = await call('POST', '/api/agents', admin, { key: 'designer', ...agentBody({ avatar: 'bloom' }) });
    expect(created.statusCode).toBe(201);
    expect(created.json().agent.avatar).toBe('bloom');
    const url = '/api/agents/designer';
    expect((await call('PUT', url, member, agentBody({ avatar: 'orbit' }))).statusCode).toBe(403);
    expect((await call('PUT', url, admin, agentBody({ avatar: 'invalid' }))).statusCode).toBe(400);
    expect((await call('PUT', url, admin, agentBody({ avatar: 'fox-3' }))).statusCode).toBe(400);
    expect((await call('PUT', url, admin, agentBody())).json().agent.avatar).toBe('bloom');
    expect((await call('PUT', url, admin, agentBody({ version: 2, avatar: 'orbit-4' }))).statusCode).toBe(200);
    expect((await call('GET', url, member)).json().agent).toMatchObject({ avatar: 'orbit-4', version: 3 });
    expect((await call('GET', '/api/catalog', member)).json().agents).toContainEqual(expect.objectContaining({ key: 'designer', avatar: 'orbit-4' }));
  });

  it('lets only admins manage agents, records each change as a closed ORG task, and keeps the organization staffed', async () => {
    expect((await call('POST', '/api/agents', member, { key: 'designer', ...agentBody() })).statusCode).toBe(403);
    const created = await call('POST', '/api/agents', admin, { key: 'designer', ...agentBody({ skills: ['aur-dsn-impeccable'], note: 'UI reviews' }) });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ agent: { key: 'designer', reportsTo: 'ceo', skills: ['aur-dsn-impeccable'], version: 1 }, task: { identifier: 'ORG-1' } });
    const task = (await call('GET', '/api/tasks?projectKey=ORG', admin)).json().tasks[0];
    expect(task).toMatchObject({ identifier: 'ORG-1', status: 'done', resolution: 'Applied directly by an administrator.', title: 'Create agent Designer' });
    expect((await call('POST', '/api/agents', admin, { key: 'designer', ...agentBody() })).statusCode).toBe(409);
    expect((await call('POST', '/api/agents', admin, { key: 'Bad Key', ...agentBody() })).statusCode).toBe(400);
    expect((await call('POST', '/api/agents', admin, { key: 'ghost', ...agentBody({ reportsTo: 'nobody' }) })).json().error).toBe('Unknown manager: nobody');
    expect((await call('POST', '/api/agents', admin, { key: 'other', ...agentBody({ skills: ['unknown-skill'] }) })).statusCode).toBe(400);
    expect((await call('POST', '/api/agents', admin, { key: 'other', ...agentBody({ skills: ['aur-str-sdd', 'aur-str-sdd'] }) })).statusCode).toBe(400);
    expect((await call('POST', '/api/agents', admin, { key: 'other', ...agentBody({ name: ' ' }) })).statusCode).toBe(400);
    // Cycles: ceo → designer → ceo.
    const ceoVersion = (await call('GET', '/api/agents/ceo', admin)).json().agent.version;
    expect((await call('PUT', '/api/agents/ceo', admin, agentBody({ name: 'CEO', reportsTo: 'designer', version: ceoVersion }))).json().error).toBe('The organization needs at least one primary agent.');
    const updated = await call('PUT', '/api/agents/designer', admin, agentBody({ description: 'Reviews screens and flows.', note: 'Broader' }));
    expect(updated.json()).toMatchObject({ agent: { version: 2, description: 'Reviews screens and flows.' }, task: { identifier: 'ORG-2' } });
    expect((await call('GET', '/api/agents/designer', member)).json().versions.map((version: { number: number; task: string; authorName: string }) => [version.number, version.task, version.authorName])).toEqual([[2, 'ORG-2', 'Administrator'], [1, 'ORG-1', 'Administrator']]);
    expect((await call('PUT', '/api/agents/designer', member, agentBody())).statusCode).toBe(403);
    expect((await call('PUT', '/api/agents/missing', admin, agentBody())).statusCode).toBe(404);
    // Removal guards.
    expect((await call('DELETE', '/api/agents/ceo', admin)).json().error).toBe('Reassign its subagents first.');
    expect((await call('DELETE', '/api/agents/designer', member)).statusCode).toBe(403);
    expect((await call('DELETE', '/api/agents/designer', admin)).json()).toEqual({ removed: true, task: { identifier: 'ORG-3' } });
    expect((await call('DELETE', '/api/agents/worker', admin)).json()).toMatchObject({ removed: true });
    expect((await call('DELETE', '/api/agents/ceo', admin)).json().error).toBe('The organization needs at least one agent.');
    expect((await call('GET', '/api/catalog', admin)).json().agents.map((agent: { key: string }) => agent.key)).toEqual(['ceo']);
    // A removed key can be used again: the new agent continues its version history.
    expect((await call('POST', '/api/agents', admin, { key: 'designer', ...agentBody() })).statusCode).toBe(409);
  });

  const pending = async (name: string) => ((await call('GET', '/api/publications', admin)).json().publications as { id: string; name: string; task: string }[]).find((entry) => entry.name === name);
  const decide = (id: string, decision: 'approve' | 'reject', who = admin) => call('POST', `/api/publications/${id}/decision`, who, { decision });

  it('keeps personal skills private and publishes them: directly for admins, with an admin\'s approval for collaborators, never through a task', async () => {
    const mine = await call('POST', '/api/skills', member, { name: 'ux-review', description: 'How I review UX.', files: skillFiles() });
    expect(mine.statusCode).toBe(201);
    const skill = mine.json().skill;
    expect(skill).toMatchObject({ name: 'ux-review', scope: 'personal', version: 1 });
    expect(mine.json().task).toBeUndefined();
    expect((await call('GET', `/api/skills/${skill.id}`, admin)).statusCode).toBe(404);
    expect((await call('GET', '/api/catalog', admin)).json().skills.some((entry: { name: string }) => entry.name === 'ux-review')).toBe(false);
    expect((await call('PUT', `/api/skills/${skill.id}`, member, { description: 'How I review UX, v2.', files: skillFiles('Better.'), note: 'Clearer' })).json().skill.version).toBe(2);
    // Collaborator publication waits for an admin.
    const proposal = await call('POST', `/api/skills/${skill.id}/publish`, member);
    expect(proposal.statusCode).toBe(202);
    const identifier = proposal.json().task.identifier as string;
    expect((await call('POST', `/api/skills/${skill.id}/publish`, member)).statusCode).toBe(409);
    expect((await call('GET', '/api/catalog', member)).json().skills.find((entry: { id: string }) => entry.id === skill.id).pendingTask).toBe(identifier);
    const task = (await call('GET', '/api/tasks?projectKey=ORG', admin)).json().tasks.find((entry: { identifier: string }) => entry.identifier === identifier);
    expect(task).toMatchObject({ status: 'in_review', title: 'Publish skill ux-review' });
    // The task only tracks. Anyone may close it, and that publishes nothing.
    const closedByHand = await call('PATCH', `/api/tasks/${task.id}`, member, { version: 1, status: 'done', confirmation: 'accept', resolution: 'Just tidying the board.' });
    expect(closedByHand.statusCode).toBe(200);
    expect((await call('GET', '/api/catalog', member)).json().skills.find((entry: { id: string }) => entry.id === skill.id).pendingTask).toBe(identifier);
    expect((await call('GET', '/api/catalog', member)).json().skills.filter((entry: { name: string }) => entry.name === 'ux-review')).toHaveLength(1);
    // Approval is its own step, an admin's: collaborators see their own proposal but cannot decide it.
    expect((await call('GET', '/api/publications', member)).json().publications).toHaveLength(1);
    const waiting = await pending('ux-review');
    expect(waiting).toMatchObject({ name: 'ux-review', task: identifier });
    expect((await decide(waiting!.id, 'approve', member)).statusCode).toBe(403);
    expect((await decide(waiting!.id, 'approve')).json()).toEqual({ status: 'published', task: identifier });
    expect((await decide(waiting!.id, 'approve')).statusCode).toBe(404);
    const published = (await call('GET', '/api/catalog', member)).json().skills.filter((entry: { name: string }) => entry.name === 'ux-review');
    expect(published.map((entry: { scope: string }) => entry.scope).sort()).toEqual(['organization', 'personal']);
    const organizationSkill = published.find((entry: { scope: string }) => entry.scope === 'organization');
    expect(organizationSkill).toMatchObject({ description: 'How I review UX, v2.', version: 1 });
    expect(published.find((entry: { scope: string }) => entry.scope === 'personal')).toMatchObject({ publishedTo: organizationSkill.id });
    expect((await call('GET', `/api/skills/${organizationSkill.id}`, admin)).json().versions[0]).toMatchObject({ authorName: 'Member', task: identifier });
    // A second proposal is cancelled: nothing changes.
    await call('PUT', `/api/skills/${skill.id}`, member, { version: 2, description: 'Rejected idea.', files: skillFiles('No.') });
    const rejected = (await call('POST', `/api/skills/${skill.id}/publish`, member)).json().task.identifier;
    const rejectedProposal = await pending('ux-review');
    expect((await decide(rejectedProposal!.id, 'reject')).json()).toEqual({ status: 'rejected', task: rejected });
    expect((await call('GET', '/api/tasks?projectKey=ORG', admin)).json().tasks.find((entry: { identifier: string }) => entry.identifier === rejected)).toMatchObject({ status: 'cancelled', resolution: expect.stringMatching(/^Rejected by /) });
    expect((await call('GET', `/api/skills/${organizationSkill.id}`, member)).json().skill).toMatchObject({ version: 1, description: 'How I review UX, v2.' });
    // An admin publishes their own personal skill directly.
    const own = (await call('POST', '/api/skills', admin, { name: 'release-notes', description: 'Release notes.', files: skillFiles() })).json().skill;
    const direct = await call('POST', `/api/skills/${own.id}/publish`, admin);
    expect(direct.json()).toMatchObject({ skill: { name: 'release-notes', scope: 'organization' }, task: { identifier: expect.stringMatching(/^ORG-/) } });
    expect((await call('POST', `/api/skills/${direct.json().skill.id}/publish`, admin)).statusCode).toBe(400);
  });

  it('forks organization skills to propose changes, validates files and names, and protects skills agents use', async () => {
    const organization = (await call('GET', '/api/catalog', member)).json().skills.find((entry: { name: string }) => entry.name === 'aur-dsn-impeccable');
    const fork = await call('POST', `/api/skills/${organization.id}/fork`, member);
    expect(fork.statusCode).toBe(201);
    expect(fork.json().skill).toMatchObject({ name: 'aur-dsn-impeccable', scope: 'personal', publishedTo: organization.id });
    expect((await call('POST', `/api/skills/${organization.id}/fork`, member)).statusCode).toBe(409);
    expect((await call('POST', `/api/skills/${fork.json().skill.id}/fork`, member)).statusCode).toBe(400);
    expect((await call('GET', `/api/skills/${fork.json().skill.id}`, member)).json().versions[0].note).toMatch(/^Forked from version 1/);
    for (const [body, status] of [
      [{ name: 'org-mine', description: 'x', files: skillFiles() }, 400],
      [{ name: 'Bad Name', description: 'x', files: skillFiles() }, 400],
      [{ name: 'empty', description: 'x', files: { 'notes.md': 'x' } }, 400],
      [{ name: 'escape', description: 'x', files: { 'SKILL.md': 'x', '../secret': 'x' } }, 400],
      [{ name: 'huge', description: 'x', files: { 'SKILL.md': 'x'.repeat(100_001) } }, 400],
      [{ name: 'blank', description: ' ', files: skillFiles() }, 400],
      [{ name: 'shared', description: 'x', files: skillFiles(), scope: 'organization' }, 403],
    ] as const) expect((await call('POST', '/api/skills', member, body)).statusCode).toBe(status);
    const shared = await call('POST', '/api/skills', admin, { name: 'shared', description: 'Shared.', files: skillFiles(), scope: 'organization' });
    expect(shared.json()).toMatchObject({ skill: { scope: 'organization' }, task: { identifier: expect.stringMatching(/^ORG-/) } });
    expect((await call('PUT', `/api/skills/${shared.json().skill.id}`, member, { description: 'x', files: skillFiles() })).statusCode).toBe(403);
    expect((await call('PUT', `/api/skills/${shared.json().skill.id}`, admin, { description: 'Shared v2.', files: skillFiles() })).json().task).toBeDefined();
    const used = (await call('GET', '/api/catalog', admin)).json().skills.find((entry: { name: string }) => entry.name === 'aur-str-sdd');
    expect((await call('DELETE', `/api/skills/${used.id}`, admin)).json().error).toBe('Remove it from agents first.');
    expect((await call('DELETE', `/api/skills/${shared.json().skill.id}`, member)).statusCode).toBe(403);
    expect((await call('DELETE', `/api/skills/${shared.json().skill.id}`, admin)).json()).toMatchObject({ removed: true, task: { identifier: expect.any(String) } });
    expect((await call('DELETE', `/api/skills/${fork.json().skill.id}`, member)).json()).toEqual({ removed: true });
    expect((await call('GET', '/api/skills/missing', member)).statusCode).toBe(404);
  });

  it('manages projects and repositories: prefixes scope new tasks only, ORG is reserved', async () => {
    expect((await call('POST', '/api/projects', member, { key: 'WEB', name: 'Website', prefix: 'WEB', description: '' })).statusCode).toBe(403);
    const created = await call('POST', '/api/projects', admin, { key: 'WEB', name: 'Website', prefix: 'WEB', description: 'Public site.' });
    expect(created.json()).toMatchObject({ project: { key: 'WEB', acronym: 'WEB', system: false, repositories: [] }, task: { identifier: expect.stringMatching(/^ORG-/) } });
    for (const [body, status] of [
      [{ key: 'WEB', name: 'Again', prefix: 'WEBB', description: '' }, 409],
      [{ key: 'OPS', name: 'Ops', prefix: 'OPS2', description: '' }, 400],
      [{ key: 'OPS', name: 'Ops', prefix: 'WEB', description: '' }, 409],
      [{ key: 'OPS', name: 'Ops', prefix: 'ORG', description: '' }, 400],
      [{ key: 'OPS', name: 'Ops', prefix: 'AUR', description: '' }, 409],
      [{ key: 'Ops', name: 'Ops', prefix: 'OPS', description: '' }, 400],
      [{ key: 'OPS', name: ' ', prefix: 'OPS', description: '' }, 400],
    ] as const) expect((await call('POST', '/api/projects', admin, body)).statusCode).toBe(status);
    const first = (await app.inject({ method: 'POST', url: '/api/tasks', headers: { origin, cookie: member }, payload: { title: 'Home page', projectKey: 'WEB' } })).json().task;
    expect(first.identifier).toBe('WEB-1');
    expect((await call('PUT', '/api/projects/WEB', admin, { name: 'Website', prefix: 'SIT', description: 'Public site.' })).json().project.acronym).toBe('SIT');
    expect((await app.inject({ method: 'POST', url: '/api/tasks', headers: { origin, cookie: member }, payload: { title: 'Blog', projectKey: 'WEB' } })).json().task.identifier).toBe('SIT-2');
    expect((await app.inject({ url: `/api/tasks/${first.id}`, headers: { origin, cookie: member } })).json().task.identifier).toBe('WEB-1');
    expect((await call('PUT', '/api/projects/ORG', admin, { name: 'X', prefix: 'XX', description: '' })).statusCode).toBe(400);
    expect((await call('PUT', '/api/projects/missing', admin, { name: 'X', prefix: 'XX', description: '' })).statusCode).toBe(404);
    // Repositories.
    const model = { description: 'Trunk only.', branches: [{ pattern: 'main', purpose: 'Everything' }], mergeStrategy: 'squash', neverDelete: ['main'] };
    const repository = await call('POST', '/api/projects/WEB/repositories', admin, { github: 'Aurora/aur-web', purpose: 'Marketing site.', branchModel: model });
    expect(repository.json()).toMatchObject({ repository: { github: 'Aurora/aur-web', branchModel: model }, task: { identifier: expect.any(String) } });
    const id = repository.json().repository.id;
    for (const [body, status] of [
      [{ github: 'no-owner', purpose: 'x' }, 400],
      [{ github: 'Aurora/stl-api', purpose: 'x' }, 409],
      [{ github: 'Aurora/other', purpose: 'x', branchModel: { ...model, description: ' ' } }, 400],
    ] as const) expect((await call('POST', '/api/projects/WEB/repositories', admin, body)).statusCode).toBe(status);
    expect((await call('POST', '/api/projects/ORG/repositories', admin, { github: 'Aurora/x', purpose: 'x' })).statusCode).toBe(201);
    // The add form asks only for the repository and its purpose; an edit without a branch model keeps the one it had.
    const plain = await call('POST', '/api/projects/WEB/repositories', admin, { github: 'Aurora/aur-docs', purpose: 'Documentation.' });
    expect(plain.statusCode, plain.body).toBe(201);
    expect(plain.json().repository).toEqual({ id: expect.any(String), github: 'Aurora/aur-docs', purpose: 'Documentation.' });
    const modelled = (await call('PUT', `/api/projects/WEB/repositories/${plain.json().repository.id}`, admin, { github: 'Aurora/aur-docs', purpose: 'Docs.', branchModel: model })).json().repository;
    expect((await call('PUT', `/api/projects/WEB/repositories/${modelled.id}`, admin, { github: 'Aurora/aur-docs', purpose: 'Docs and guides.' })).json().repository).toMatchObject({ purpose: 'Docs and guides.', branchModel: model });
    await call('DELETE', `/api/projects/WEB/repositories/${modelled.id}`, admin);
    expect((await call('POST', '/api/projects/WEB/repositories', member, { github: 'Aurora/y', purpose: 'x' })).statusCode).toBe(403);
    expect((await call('PUT', `/api/projects/WEB/repositories/${id}`, admin, { github: 'Aurora/aur-web', purpose: 'Site and blog.', branchModel: null })).json().repository).toEqual({ id, github: 'Aurora/aur-web', purpose: 'Site and blog.' });
    expect((await call('PUT', `/api/projects/AUR/repositories/${id}`, admin, { github: 'Aurora/aur-web', purpose: 'x' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: '/api/tasks', headers: { origin, cookie: member }, payload: { title: 'Tagged', projectKey: 'WEB', repositories: ['aur-web'] } })).json().task.repositories).toEqual(['Aurora/aur-web']);
    expect((await call('DELETE', `/api/projects/WEB/repositories/${id}`, admin)).json()).toMatchObject({ removed: true });
    expect((await call('GET', '/api/catalog', admin)).json().projects.find((project: { key: string }) => project.key === 'WEB').repositories).toEqual([]);
  });

  it('rejects missing and stale definition versions without phantom tasks or history', async () => {
    const before = (await call('GET', '/api/tasks?projectKey=ORG', admin)).json().total;
    const loaded = (await call('GET', '/api/agents/worker', admin)).json();
    const body = agentBody({ name: 'Worker', version: loaded.agent.version, description: 'First editor wins.' });
    expect((await call('PUT', '/api/agents/worker', admin, body)).statusCode).toBe(200);
    expect((await call('PUT', '/api/agents/worker', admin, { ...body, description: 'Stale editor.' })).statusCode).toBe(409);
    const missing = await app.inject({ method: 'PUT', url: '/api/agents/worker', headers: { origin, cookie: admin }, payload: agentBody() });
    expect(missing.statusCode).toBe(400);
    expect((await call('GET', '/api/agents/worker', admin)).json()).toMatchObject({ agent: { version: 2, description: 'First editor wins.' }, versions: [{ number: 2 }, { number: 1 }] });
    expect((await call('GET', '/api/tasks?projectKey=ORG', admin)).json().total).toBe(before + 1);
    const skill = (await call('POST', '/api/skills', member, { name: 'concurrent', description: 'One.', files: skillFiles() })).json().skill;
    expect((await call('PUT', `/api/skills/${skill.id}`, member, { version: 1, description: 'Two.', files: skillFiles('Fresh') })).statusCode).toBe(200);
    expect((await call('PUT', `/api/skills/${skill.id}`, member, { version: 1, description: 'Stale.', files: skillFiles('Stale') })).statusCode).toBe(409);
    expect((await app.inject({ method: 'PUT', url: `/api/skills/${skill.id}`, headers: { origin, cookie: member }, payload: { description: 'Missing version', files: skillFiles() } })).statusCode).toBe(400);
    expect((await call('GET', `/api/skills/${skill.id}`, member)).json()).toMatchObject({ skill: { version: 2, description: 'Two.' }, files: skillFiles('Fresh'), versions: [{ number: 2 }, { number: 1 }] });
  });

  it('rejects unsupported nested delegation instead of saving unreachable agents', async () => {
    const response = await call('POST', '/api/agents', admin, { key: 'nested', ...agentBody({ reportsTo: 'worker' }) });
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toMatch(/direct|depth|primary/i);
    expect((await call('GET', '/api/agents/nested', admin)).statusCode).toBe(404);
  });

  it('exposes the immutable submitted publication snapshot to its administrator and proposer', async () => {
    const skill = (await call('POST', '/api/skills', member, { name: 'reviewable', description: 'Submitted description.', files: skillFiles('Submitted content') })).json().skill;
    const proposal = (await call('POST', `/api/skills/${skill.id}/publish`, member)).json();
    const task = (await call('GET', '/api/tasks?projectKey=ORG', admin)).json().tasks.find((entry: { identifier: string }) => entry.identifier === proposal.task.identifier);
    await call('PUT', `/api/skills/${skill.id}`, member, { version: 1, description: 'Later draft.', files: skillFiles('Not submitted') });
    for (const cookie of [admin, member]) {
      expect((await call('GET', `/api/tasks/${task.id}`, cookie)).json().publication).toMatchObject({ name: 'reviewable', description: 'Submitted description.', files: skillFiles('Submitted content'), sourceVersion: 1, targetVersion: null, status: 'pending' });
    }
    expect((await call('GET', `/api/skills/${skill.id}`, admin)).statusCode).toBe(404);
    expect((await call('GET', `/api/tasks/${task.id}`, admin)).json().task.version).toBe(1);
    expect((await decide((await pending('reviewable'))!.id, 'approve')).statusCode).toBe(200);
    expect((await call('GET', `/api/tasks/${task.id}`, admin)).json().task).toMatchObject({ status: 'done', resolution: expect.stringMatching(/^Approved by /) });
    const published = (await call('GET', '/api/catalog', admin)).json().skills.find((entry: { name: string }) => entry.name === 'reviewable');
    expect((await call('GET', `/api/skills/${published.id}`, admin)).json().files).toEqual(skillFiles('Submitted content'));
    const ordinary = (await call('POST', '/api/tasks', admin, { title: 'Ordinary task', projectKey: 'ORG' })).json().task;
    expect((await call('GET', `/api/tasks/${ordinary.id}`, admin)).json().publication).toBeNull();
  });

  it('treats the task that tracks a proposal like any other: deleting it leaves the proposal waiting, and an admin can still decide it', async () => {
    const skill = (await call('POST', '/api/skills', member, { name: 'tracked-only', description: 'Mine.', files: skillFiles('Mine') })).json().skill;
    const proposal = (await call('POST', `/api/skills/${skill.id}/publish`, member)).json();
    const task = (await call('GET', '/api/tasks?projectKey=ORG', admin)).json().tasks.find((entry: { identifier: string }) => entry.identifier === proposal.task.identifier);
    expect((await call('DELETE', `/api/tasks/${task.id}`, admin, { confirmation: 'delete' })).statusCode).toBe(200);
    const waiting = await pending('tracked-only');
    expect(waiting).toMatchObject({ name: 'tracked-only', task: null });
    expect((await decide(waiting!.id, 'approve')).json()).toEqual({ status: 'published', task: null });
    expect((await call('GET', '/api/catalog', admin)).json().skills.some((entry: { name: string; scope: string }) => entry.name === 'tracked-only' && entry.scope === 'organization')).toBe(true);
  });

  it('does not approve a publication over an organization skill changed after submission', async () => {
    const shared = (await call('POST', '/api/skills', admin, { name: 'publication-race', scope: 'organization', description: 'Original.', files: skillFiles('Original') })).json().skill;
    const fork = (await call('POST', `/api/skills/${shared.id}/fork`, member)).json().skill;
    const proposal = (await call('POST', `/api/skills/${fork.id}/publish`, member)).json();
    const task = (await call('GET', '/api/tasks?projectKey=ORG', admin)).json().tasks.find((entry: { identifier: string }) => entry.identifier === proposal.task.identifier);
    await call('PUT', `/api/skills/${shared.id}`, admin, { version: 1, description: 'Concurrent admin edit.', files: skillFiles('Keep admin edit') });
    expect((await call('GET', `/api/tasks/${task.id}`, admin)).json().publication.targetVersion).toBe(1);
    const stale = await decide((await pending('publication-race'))!.id, 'approve');
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error).toMatch(/changed after this was proposed/);
    expect((await call('GET', `/api/tasks/${task.id}`, admin)).json()).toMatchObject({ task: { status: 'in_review', version: 1 }, publication: { status: 'pending' } });
    expect((await call('GET', `/api/skills/${shared.id}`, admin)).json()).toMatchObject({ skill: { version: 2 }, files: skillFiles('Keep admin edit') });
    expect((await decide((await pending('publication-race'))!.id, 'reject')).statusCode).toBe(200);
  });

  it('returns a controlled conflict for archived skill names and forks', async () => {
    const skill = (await call('POST', '/api/skills', member, { name: 'reserved-history', description: 'Mine.', files: skillFiles() })).json().skill;
    await call('DELETE', `/api/skills/${skill.id}`, member);
    expect((await call('POST', '/api/skills', member, { name: 'reserved-history', description: 'Again.', files: skillFiles() })).statusCode).toBe(409);
    const shared = (await call('POST', '/api/skills', admin, { name: 'reserved-history', scope: 'organization', description: 'Shared.', files: skillFiles() })).json().skill;
    expect((await call('POST', `/api/skills/${shared.id}/fork`, member)).statusCode).toBe(409);
    await call('DELETE', `/api/skills/${shared.id}`, admin);
    const personal = (await call('POST', '/api/skills', member, { name: 'archived-target', description: 'Personal.', files: skillFiles() })).json().skill;
    const target = (await call('POST', '/api/skills', admin, { name: 'archived-target', scope: 'organization', description: 'Shared.', files: skillFiles() })).json().skill;
    await call('DELETE', `/api/skills/${target.id}`, admin);
    expect((await call('POST', `/api/skills/${personal.id}/publish`, member)).statusCode).toBe(409);
  });

  it('does not let a newly created target replace a publication that originally targeted a new skill', async () => {
    const personal = (await call('POST', '/api/skills', member, { name: 'new-target-race', description: 'Proposed.', files: skillFiles('Proposed') })).json().skill;
    const proposal = (await call('POST', `/api/skills/${personal.id}/publish`, member)).json();
    const task = (await call('GET', '/api/tasks?projectKey=ORG', admin)).json().tasks.find((entry: { identifier: string }) => entry.identifier === proposal.task.identifier);
    await call('POST', '/api/skills', admin, { name: 'new-target-race', scope: 'organization', description: 'Created concurrently.', files: skillFiles('Existing organization content') });
    expect((await decide((await pending('new-target-race'))!.id, 'approve')).statusCode).toBe(409);
    expect((await call('GET', `/api/tasks/${task.id}/events`, admin)).json().events).toHaveLength(1);
    expect((await decide((await pending('new-target-race'))!.id, 'reject')).statusCode).toBe(200);
    expect((await call('DELETE', `/api/tasks/${task.id}`, admin, { confirmation: 'delete' })).statusCode).toBe(200);
  });

  it('accepts valid large and JSON-escaped definitions while retaining bounded validation', async () => {
    const instructions = '# Long instructions\n' + 'x'.repeat(19_900);
    expect((await call('POST', '/api/agents', admin, { key: 'long-guide', ...agentBody({ instructions }) })).statusCode).toBe(201);
    const files = Object.fromEntries(Array.from({ length: 10 }, (_, index) => [index ? `references/${index}.md` : 'SKILL.md', '"'.repeat(100_000)]));
    expect((await call('POST', '/api/skills', member, { name: 'large-guide', description: 'Escaped JSON, exactly one million content bytes.', files })).statusCode).toBe(201);
    expect((await call('POST', '/api/skills', member, { name: 'too-large', description: 'Over the file limit.', files: { 'SKILL.md': 'x'.repeat(100_001) } })).statusCode).toBe(400);
    expect((await call('POST', '/api/tasks', member, { title: 'Bounded task', projectKey: 'ORG', description: 'x'.repeat(20_000) })).statusCode).toBe(400);
  });

  it('has no route to create another organization: an instance is one organization', async () => {
    expect((await call('POST', '/api/organizations', admin, { name: 'Acme', key: 'ACM' })).statusCode).toBe(404);
    expect((await call('POST', '/api/organizations', member, { name: 'Acme', key: 'ACM' })).statusCode).toBe(404);
  });

  it('deletes an empty project and refuses one that still has tasks', async () => {
    expect((await call('POST', '/api/projects', admin, { key: 'DEL', name: 'Deletable', prefix: 'DEL', description: '' })).statusCode).toBe(201);
    expect((await call('DELETE', '/api/projects/ORG', admin)).statusCode).toBe(400);
    expect((await call('DELETE', '/api/projects/missing', admin)).statusCode).toBe(404);
    expect((await call('DELETE', '/api/projects/DEL', member)).statusCode).toBe(403);
    await call('POST', '/api/projects/DEL/repositories', admin, { github: 'Aurora/aur-del', purpose: 'Deletion fixture.' });
    const deleted = await call('DELETE', '/api/projects/DEL', admin);
    expect(deleted.json()).toMatchObject({ deleted: true, task: { identifier: expect.stringMatching(/^ORG-/) } });
    expect((await call('GET', '/api/catalog', admin)).json().projects.some((project: { key: string }) => project.key === 'DEL')).toBe(false);
    await call('POST', '/api/projects', admin, { key: 'BSY', name: 'Busy', prefix: 'BSY', description: '' });
    await app.inject({ method: 'POST', url: '/api/tasks', headers: { origin, cookie: member }, payload: { title: 'Work', projectKey: 'BSY' } });
    const refused = await call('DELETE', '/api/projects/BSY', admin);
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error).toMatch(/tasks/i);
  });
});
