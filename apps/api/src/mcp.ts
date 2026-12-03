import { createHash, randomBytes } from 'node:crypto';
import { rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { COMMENT_MAX_LENGTH, TASK_STATUSES, TaskError, isCalendarDate, type Task, type TaskActor } from '../../../packages/domain/src/tasks.ts';
import { DefinitionError, OrganizationError } from '../../../packages/persistence/src/index.ts';
import { agentInput, newProjectInput, projectInput, repositoryInput, skillInput, skillPatchInput, slug, version } from './definitions.ts';
import { CloneError } from '../../../packages/runner/src/clones.ts';
import { IdentityError } from '../../../packages/runner/src/git-identity.ts';
import { WorkspaceUnavailable } from '../../../packages/workspace/src/client.ts';
import type { EnvironmentActions } from './environments.ts';
import { WorktreeConflict, type WorktreeActions } from './worktrees.ts';
import type { openPersistence } from '../../../packages/persistence/src/index.ts';
import { MCP_SERVER } from '../../../packages/runner/src/claude.ts';
import { GitHubError } from '../../../packages/runner/src/github.ts';
import type { Connections } from './connections.ts';
import type { RunContext } from './chat.ts';
import { LocalValidationError } from '../../../packages/domain/src/local-validation.ts';
import type { LocalValidationActions } from './local-validation.ts';
import type { ManagementTool } from './management-tools.ts';
import { LocalReviewError } from './local-review.ts';
import { ConnectionError } from '../../../packages/runner/src/device-login.ts';
import { GoogleDriveError } from './google-drive.ts';

type Tasks = Awaited<ReturnType<typeof openPersistence>>['tasks'];
type Definitions = Awaited<ReturnType<typeof openPersistence>>['definitions'];
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

/** Bearer tokens that exist only while one agent run is active. */
/** Who a run's token acts for, and where the live output of its workspace commands goes (the run's work log). */
export type RunActor = TaskActor & { progress?: (text: string) => void; sessionId?: string; runId?: string };
export function createRunTokens() {
  const active = new Map<string, RunActor>();
  return {
    issue(actor: RunActor) {
      const token = randomBytes(32).toString('base64url');
      active.set(digest(token), actor);
      return { token, revoke: () => { active.delete(digest(token)); } };
    },
    resolve: (token: string) => active.get(digest(token)),
  };
}
type RunTokens = ReturnType<typeof createRunTokens>;

/** Gives each run a private MCP config file pointing at this API with its own token. */
export function mcpRunContext(tokens: RunTokens, url: string): RunContext {
  return (run, actor, progress) => {
    // Agents act with exactly the authority of the person they work for: an admin's agent manages what an admin manages in the app.
    const { token, revoke } = tokens.issue({ id: actor.id, role: actor.role, organizationId: actor.organizationId, agentKey: run.agentKey, progress, sessionId: run.sessionId, runId: run.runId });
    // Claude Code reads MCP servers from a file; Codex and OpenCode receive the token through their run environment.
    const path = run.harness === 'claude' ? join(tmpdir(), `zorg-mcp-${run.runId}.json`) : undefined;
    if (path) writeFileSync(path, JSON.stringify({ mcpServers: { [MCP_SERVER]: { type: 'http', url, headers: { Authorization: `Bearer ${token}` } } } }), { mode: 0o600, flag: 'wx' });
    return { mcp: { url, token, claudeConfigPath: path }, release: () => { revoke(); if (path) rmSync(path, { force: true }); } };
  };
}

const text = (max: number) => z.string().trim().min(1).max(max);
const date = z.string().refine(isCalendarDate, 'Invalid date');
const editable = {
  description: z.string().max(8000).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(), targetDate: date.nullable().optional(),
  assignee: z.literal('me').nullable().optional().describe('"me" makes the person you act for responsible (only one person per task, and only if nobody else is); null releases it. Agents are never assigned.'),
  assigneeId: text(128).nullable().optional().describe('Member user id; assigning another person requires an administrator. Cannot be combined with assignee.'),
  repositories: z.array(z.string().min(1).max(140)).max(20).optional().describe('Registered owner/name identities, for example acme/api; unambiguous legacy short names are accepted'),
  labels: z.array(z.string()).max(20).optional().describe('Organization labels only (see list_labels); normalized and deduplicated. Admins can add labels with create_label.'),
  pullRequests: z.array(z.strictObject({ repository: z.string().min(1).max(140), number: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER) })).max(20).optional().describe('Explicit PR numbers in repositories attached to the task'),
};
const oneAssignee = (input: { assignee?: unknown; assigneeId?: unknown }) => input.assignee === undefined || input.assigneeId === undefined;
function assignment({ assignee, assigneeId }: { assignee?: 'me' | null; assigneeId?: string | null }, actor: TaskActor) {
  const id = assignee === 'me' ? actor.id : assignee === null ? null : assigneeId;
  if (id != null && id !== actor.id && actor.role !== 'admin') throw new TaskError(403, 'Administrator required');
  return id === undefined ? {} : { assigneeId: id };
}
/** What a workspace command prints, in the run's work log as it comes: gathered for a second at a time, without terminal colors. */
export function liveOutput(progress: (text: string) => void, everyMs = 1000) {
  let pending = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = undefined;
    const text = pending.replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '').replace(/\r(?!\n)/g, '\n').trimEnd();
    pending = '';
    if (text) progress(text.slice(-4000));
  };
  return {
    write: (chunk: string) => { pending += chunk; if (pending.length > 3500) flush(); else timer ??= setTimeout(flush, everyMs); },
    flush,
  };
}
const tools = {
  list_tasks: {
    description: 'List Zorg tasks, newest first. Filter by project key (three letters, e.g. WEB; ORG for organization and app changes), status, exact normalized label or text.',
    input: z.strictObject({
      projectKey: z.string().optional(), status: z.enum(TASK_STATUSES).optional(),
      label: z.string().optional(), assignee: z.enum(['me', 'none']).optional().describe('"me": tasks the person you act for is responsible for; "none": tasks nobody is responsible for'),
      search: z.string().max(200).optional(), limit: z.number().int().min(1).max(100).optional(),
      assigneeId: text(128).optional(), archived: z.boolean().optional(), offset: z.number().int().min(0).max(1_000_000).optional(),
    }).refine(oneAssignee, 'Provide only one assignee filter'),
  },
  list_labels: { description: 'List the organization labels a task may carry. Administrators can add labels with create_label.', input: z.strictObject({}) },
  worktree_create: {
    description: 'Open a folder (a git worktree) on a branch of a repository (registered or not: GitHub decides whether the person may). Every change to a repository happens in a worktree, even with nobody else working on it: the person\'s copies are bare (history only), so there is nothing to edit elsewhere. You choose the branch name: the product imposes no convention, so follow your organization\'s skills. Optionally link a task (task: "KEY-12"). If someone else already works on that branch or task you get a conflict: tell the person you act for and retry with force only once they confirm. Returns the folder to work in, under /workspaces/<organization>/<person>.',
    input: z.strictObject({ repository: z.string().min(1).max(200).describe('owner/name of a repository the person can reach on GitHub'), branch: z.string().min(1).max(200), base: z.string().min(1).max(200).optional().describe('Where a new branch starts; defaults to the repository\'s default branch'), task: text(32).optional(), force: z.boolean().optional() }),
  },
  worktree_list: { description: 'List every worktree in the organization: who works on which repository, branch and task. Use it to avoid colliding with someone else.', input: z.strictObject({}) },
  worktree_remove: { description: 'Remove one of the person\'s own worktrees once its work is pushed (refused otherwise unless force is true).', input: z.strictObject({ id: text(64), force: z.boolean().optional() }) },
  get_task: { description: 'Read one task by identifier (for example WEB-12), including its markdown description and checklist.', input: z.strictObject({ identifier: text(32) }) },
  create_task: {
    description: 'Create a task in Backlog. Only when the person asks you to create one or to work on something as a task; never for greetings, questions or conversation. Description is markdown with an Objective and a Tasks checklist.',
    input: z.strictObject({ title: text(180), projectKey: z.string(), ...editable }).refine(oneAssignee, 'Provide only one assignee'),
  },
  update_task: {
    description: 'Update a task (requires its current version), including its status: anyone, an agent acting for them too, may move a task through any status. Closing or cancelling needs confirmation ("accept" or "cancel") and a resolution comment, and reopening needs "reopen". Do it when the person asks.',
    input: z.strictObject({ identifier: text(32), version: z.number().int().min(1), title: text(180).optional(), status: z.enum(TASK_STATUSES).optional(), confirmation: z.enum(['accept', 'cancel', 'reopen']).optional().describe('Required to close ("accept"), cancel ("cancel") or reopen ("reopen") a task'), resolution: z.string().optional(), ...editable }).refine(oneAssignee, 'Provide only one assignee'),
  },
  list_repositories: { description: 'List repositories visible to the initiating person’s own GitHub account (read-only).', input: z.strictObject({}) },
  get_repository: { description: 'Read one GitHub repository by owner/name: metadata, README, branches and open pull requests (read-only).', input: z.strictObject({ name: text(201).describe('owner/name') }) },
  catalog_get: { description: 'Read the organization catalog the person sees in the app: agents, skills (organization, their personal and built-in) and projects with their repositories.', input: z.strictObject({}) },
  agent_get: { description: 'Read one agent: its instructions, skills, reporting line and current version.', input: z.strictObject({ key: slug }) },
  agent_create: { description: 'Create an agent (admin only). Skills must exist; one agent is the organization primary and the rest report to it.', input: agentInput.extend({ key: slug }) },
  agent_update: { description: 'Update an agent (admin only; requires its current version).', input: agentInput.extend({ key: slug, version }) },
  agent_remove: { description: 'Remove an agent (admin only).', input: z.strictObject({ key: slug }) },
  skill_get: { description: 'Read one skill with its files and version history. Use the id from catalog_get.', input: z.strictObject({ id: slug }) },
  skill_create: { description: 'Create a skill from its files (SKILL.md plus references). scope "personal" (default) is private to the person; "organization" is admin only.', input: skillInput.extend({ name: slug, scope: z.enum(['personal', 'organization']).default('personal') }) },
  skill_update: { description: 'Replace a skill\'s files and description (requires its current version). Organization and built-in changes follow the person\'s role.', input: skillInput.extend({ id: slug, version }) },
  skill_patch: { description: 'Change only part of a skill (requires its current version): `files` adds or replaces whole files, `edits` replaces an exact piece of text inside a file (the text must appear exactly once), `remove` deletes files, `description` changes the description. Every other file stays as it is, so prefer this over skill_update, which needs every file of the skill. Read the skill with skill_get first.', input: skillPatchInput.extend({ id: slug }) },
  skill_remove: { description: 'Remove a skill.', input: z.strictObject({ id: slug }) },
  skill_fork: { description: 'Copy an organization skill into a personal skill to edit it privately.', input: z.strictObject({ id: slug }) },
  skill_publish: { description: 'Publish a personal skill to the organization: an admin publishes directly, anyone else proposes it for an admin to approve.', input: z.strictObject({ id: slug }) },
  publication_list: { description: 'List skill publications waiting for approval (an admin sees all, others only their own).', input: z.strictObject({}) },
  publication_decide: { description: 'Approve or reject a pending skill publication (admin only). Independent of any task.', input: z.strictObject({ id: slug, decision: z.enum(['approve', 'reject']) }) },
  project_create: { description: 'Create a project (admin only). Its key and prefix are 3-5 letters.', input: newProjectInput },
  project_update: { description: 'Rename or re-describe a project (admin only).', input: projectInput.extend({ key: slug }) },
  repository_add: { description: 'Register a GitHub repository (owner/name) on a project (admin only).', input: repositoryInput.extend({ project: slug }) },
  repository_update: { description: 'Change a registered repository (admin only).', input: repositoryInput.extend({ project: slug, id: slug }) },
  repository_remove: { description: 'Unregister a repository from a project (admin only).', input: z.strictObject({ project: slug, id: slug }) },
  git_identity_get: { description: 'Read the Git name and email the person\'s commits use (from their GitHub account unless they changed it).', input: z.strictObject({}) },
  git_identity_set: { description: 'Change the Git name and email the person\'s commits use, in their own environment only. Only when the person asks or agrees; their organization\'s skills may say which email to use.', input: z.strictObject({ name: text(100), email: text(254) }) },
  env_up: {
    description: 'Prepare a worktree\'s build and test environment in the workspace (never in the app). Read the repository first (package.json, .nvmrc, pyproject.toml, go.mod, pom.xml, Gemfile, migrations, docker-compose files, README) and decide what it needs: packages from conda-forge with versions (nodejs, python, go, openjdk, maven, ruby, rust, php, postgresql, mysql-server, redis-server, mongodb, …; installed without root, nothing is preinstalled), background services such as a database (each gets $PORT and its own $SERVICE_DIR; other commands see PORT_<NAME>), setup commands (for example npm ci) and variables. If the repository uses Docker for its tests, install the equivalent services this way. Services should listen on TCP 127.0.0.1:$PORT (environment paths are long, so avoid Unix sockets there, for example postgres -k \"\"). Nothing is written into the repository. Calling it again with another spec replaces the environment.',
    input: z.strictObject({ worktree: text(64).describe('The worktree id from worktree_create or worktree_list'), spec: z.strictObject({
      packages: z.array(z.strictObject({ name: z.string(), version: z.string().optional() })).optional(),
      services: z.array(z.strictObject({ name: z.string(), setup: z.string().optional().describe('Runs once before it first starts, e.g. initdb -D "$SERVICE_DIR"'), start: z.string().describe('Runs in the foreground and listens on $PORT') })).optional(),
      setup: z.array(z.string()).optional().describe('Run in order every time the environment is prepared'),
      env: z.record(z.string(), z.string()).optional(),
    }) }),
  },
  env_exec: { description: 'Run a command (build, tests, migrations, a script) in a worktree\'s prepared environment, in the workspace. Returns the exit code and the end of its output. Prepare the environment first with env_up.', input: z.strictObject({ worktree: text(64), command: text(4000), timeoutSeconds: z.number().int().min(1).max(900).optional() }) },
  env_status: { description: 'List the person\'s environments in this organization: worktree, packages, services with their ports and whether they run.', input: z.strictObject({}) },
  env_down: { description: 'Stop a worktree\'s environment services; with remove, also delete its installed packages and service data. Removing the worktree does this too.', input: z.strictObject({ worktree: text(64), remove: z.boolean().optional() }) },
  list_task_comments: { description: 'Read the observations people (and agents) wrote on a task, oldest first.', input: z.strictObject({ identifier: text(32) }) },
  add_task_comment: { description: 'Write an observation on a task, as the person you act for (markdown). Use it for notes, findings or questions about the task; it does not change the task.', input: z.strictObject({ identifier: text(32), body: text(COMMENT_MAX_LENGTH) }) },
  definitions_import: { description: 'Load a definitions folder (config/instance.yaml, agents/, skills/, projects/) into the organization (admin only). The folder must be inside the person\'s own home, for example a repository cloned with the GitHub tools under ~/repos or ~/work. Existing definitions get a new version; the import is recorded as one closed ORG task.', input: z.strictObject({ folder: z.string().min(1).max(500) }) },
  list_task_validations: { description: 'Read published task revisions and human-reported local feedback, with the same permissions as the web. Read-only: no provider writes, Git push, code changes or task-state changes.', input: z.strictObject({ identifier: text(32) }) },
  publish_task_validation: {
    description: 'Record an already published branch revision for human local validation. The fresh GitHub commit must match expectedCommit. Does not write to the provider, push Git, change code or task state, or record human local results.',
    input: z.strictObject({ identifier: text(32), requestId: z.uuid(), repository: z.string(), branch: z.string(), expectedCommit: z.string().regex(/^[a-f0-9]{40}$/i), instructions: z.string() }),
  },
  worktrees_mine: { description: 'List the person’s own worktrees in this organization.', input: z.strictObject({}) },
} as const;
type ToolName = keyof typeof tools;
const summary = ({ id: _id, description: _description, createdBy: _by, ...task }: Task) => task;

export function registerMcpRoutes(server: FastifyInstance, options: { resolveActor: (actor: RunActor) => Promise<RunActor | undefined>; management?: Record<string, ManagementTool>; localValidation?: LocalValidationActions; environments?: EnvironmentActions; worktrees?: WorktreeActions; tasks: Tasks; definitions: Definitions; importFolder: (actor: TaskActor, folder: string) => Promise<{ task?: { identifier: string }; projects: number; agents: number; skills: number }>; repositories?: (userId: string) => Connections['repositories']; identity?: (userId: string) => Connections['gitIdentity']; tokens: RunTokens; now: () => Date }): void {
  const { tasks, now } = options;
  const needEnvironments = () => { if (!options.environments) throw new WorkspaceUnavailable(503, 'The workspace is not running on this server.'); return options.environments; };
  const needWorktrees = () => { if (!options.worktrees) throw new CloneError(503, 'Worktrees are not available on this server.'); return options.worktrees; };
  const needLocalValidation = () => { if (!options.localValidation) throw new LocalValidationError(503, 'Local validation unavailable'); return options.localValidation; };
  const handlers: { [name in ToolName]: (input: z.infer<typeof tools[name]['input']>, actor: TaskActor) => unknown } = {
    list_tasks: async ({ limit, offset, assignee, ...query }, actor) => {
      const result = await tasks.in(actor.organizationId).list({ ...query, ...assignee ? { assigneeId: assignee === 'me' ? actor.id : 'none' } : {}, limit: limit ?? 50, offset: offset ?? 0 });
      return { total: result.total, tasks: result.tasks.map(summary) };
    },
    worktree_create: (input, actor) => needWorktrees().create(actor, input),
    worktree_list: async (_input, actor) => ({ worktrees: await needWorktrees().list(actor) }),
    worktrees_mine: (_input, actor) => needWorktrees().mine(actor),
    worktree_remove: ({ id, force }, actor) => needWorktrees().remove(actor, id, { force }),
    list_labels: async (_input, actor) => ({ labels: await tasks.in(actor.organizationId).labels.list() }),
    get_task: ({ identifier }, actor) => tasks.in(actor.organizationId).byIdentifier(identifier),
    create_task: ({ assignee, assigneeId, ...input }, actor) => tasks.in(actor.organizationId).create({ ...input, ...assignment({ assignee, assigneeId }, actor) }, actor, now()),
    update_task: async ({ identifier, assignee, assigneeId, ...patch }, actor) => {
      const scope = tasks.in(actor.organizationId);
      return scope.patch((await scope.byIdentifier(identifier)).id, { ...patch, ...assignment({ assignee, assigneeId }, actor) }, actor, now());
    },
    catalog_get: (_input, actor) => definitions(actor).catalog(actor),
    agent_get: ({ key }, actor) => definitions(actor).agent(key),
    agent_create: async ({ key, ...input }, actor) => withTask(await definitions(actor).createAgent(key, input, actor, now()), 'agent'),
    agent_update: async ({ key, ...input }, actor) => withTask(await definitions(actor).updateAgent(key, input, actor, now()), 'agent'),
    agent_remove: async ({ key }, actor) => ({ removed: true, task: task((await definitions(actor).removeAgent(key, actor, now())).task) }),
    skill_get: ({ id }, actor) => definitions(actor).skill(id, actor),
    skill_create: async ({ name, scope, ...input }, actor) => withTask(await definitions(actor).createSkill(name, input, scope, actor, now()), 'skill'),
    skill_update: async ({ id, ...input }, actor) => withTask(await definitions(actor).updateSkill(id, input, actor, now()), 'skill'),
    skill_patch: async ({ id, version, description, files, edits, remove, note }, actor) => {
      if (description === undefined && !files && !edits?.length && !remove?.length) throw new DefinitionError(400, 'Nothing to change');
      const current = await definitions(actor).skill(id, actor);
      const next: Record<string, string> = { ...current.files, ...files };
      for (const { path, find, replace } of edits ?? []) {
        const text = next[path];
        if (text === undefined) throw new DefinitionError(404, `The skill has no file ${path}`);
        const matches = text.split(find).length - 1;
        if (matches !== 1) throw new DefinitionError(409, matches === 0 ? `The text to replace was not found in ${path}` : `The text to replace appears ${matches} times in ${path}; include more around it so it is unique`);
        next[path] = text.replace(find, () => replace);
      }
      for (const path of remove ?? []) {
        if (!(path in next)) throw new DefinitionError(404, `The skill has no file ${path}`);
        delete next[path];
      }
      return withTask(await definitions(actor).updateSkill(id, { description: description ?? current.skill.description, files: next, ...note ? { note } : {}, version }, actor, now()), 'skill');
    },
    skill_remove: async ({ id }, actor) => ({ removed: true, task: task((await definitions(actor).removeSkill(id, actor, now())).task) }),
    skill_fork: ({ id }, actor) => definitions(actor).forkSkill(id, actor, now()),
    skill_publish: async ({ id }, actor) => {
      const result = await definitions(actor).publishSkill(id, actor, now());
      return result.status === 'published' ? { status: 'published', skill: result.skill, task: task(result.task) } : { status: 'pending', task: task(result.task) };
    },
    publication_list: async (_input, actor) => ({ publications: await definitions(actor).pendingPublications(actor) }),
    publication_decide: ({ id, decision }, actor) => definitions(actor).decidePublication(id, decision, actor, now()),
    project_create: async ({ key, prefix, ...input }, actor) => withTask(await definitions(actor).createProject(key, { ...input, prefix: prefix ?? key }, actor, now()), 'project'),
    project_update: async ({ key, ...input }, actor) => withTask(await definitions(actor).updateProject(key, input, actor, now()), 'project'),
    repository_add: async ({ project, ...input }, actor) => withTask(await definitions(actor).addRepository(project, input, actor, now()), 'repository'),
    repository_update: async ({ project, id, ...input }, actor) => withTask(await definitions(actor).updateRepository(project, id, input, actor, now()), 'repository'),
    repository_remove: async ({ project, id }, actor) => ({ removed: true, task: task((await definitions(actor).removeRepository(project, id, actor, now())).task) }),
    git_identity_get: async (_input, actor) => {
      const identity = gitIdentity(actor);
      return { identity: await identity.adopt().catch(() => identity.get()) };
    },
    git_identity_set: async (input, actor) => ({ identity: await gitIdentity(actor).set(input) }),
    env_up: ({ worktree, spec }, actor) => needEnvironments().up(actor, worktree, spec),
    env_exec: async ({ worktree, command, timeoutSeconds }, actor) => {
      const progress = (actor as RunActor).progress;
      const live = progress && liveOutput(progress);
      try { return await needEnvironments().exec(actor, worktree, command, timeoutSeconds, live?.write); }
      finally { live?.flush(); }
    },
    env_status: (_input, actor) => needEnvironments().list(actor),
    env_down: ({ worktree, remove }, actor) => needEnvironments().down(actor, worktree, remove),
    list_task_comments: async ({ identifier }, actor) => {
      const scope = tasks.in(actor.organizationId);
      return { comments: await scope.comments((await scope.byIdentifier(identifier)).id) };
    },
    add_task_comment: async ({ identifier, body }, actor) => {
      const scope = tasks.in(actor.organizationId);
      return scope.comment((await scope.byIdentifier(identifier)).id, body, actor, now());
    },
    definitions_import: async ({ folder }, actor) => {
      if (actor.role !== 'admin') throw new DefinitionError(403, 'Administrator required');
      const result = await options.importFolder(actor, folder);
      return { projects: result.projects, agents: result.agents, skills: result.skills, task: result.task?.identifier ?? null };
    },
    list_repositories: async (_input, actor) => github(actor).repositories(),
    get_repository: ({ name }, actor) => github(actor).repository(name),
    list_task_validations: async ({ identifier }, actor) => {
      const actions = needLocalValidation();
      const task = await tasks.in(actor.organizationId).byIdentifier(identifier);
      return actions.history(actor, task.id);
    },
    publish_task_validation: async ({ identifier, expectedCommit, ...input }, actor) => {
      const actions = needLocalValidation();
      const task = await tasks.in(actor.organizationId).byIdentifier(identifier);
      return actions.publish(actor, task.id, input, expectedCommit);
    },
  };
  // Built-in names are reserved; optional registries cannot replace their schemas or handlers.
  const management = Object.fromEntries(Object.entries(options.management ?? {}).filter(([name]) => !Object.hasOwn(tools, name)));
  const registry = { ...tools, ...management };
  // Discovery and dispatch use the same role policy; mixed personal/organization tools retain store-level checks.
  const administrative = new Set<string>([
    'agent_create', 'agent_update', 'agent_remove', 'project_create', 'project_update',
    'repository_add', 'repository_update', 'repository_remove', 'publication_decide', 'definitions_import',
    ...Object.entries(management).filter(([, tool]) => tool.requiredRole === 'admin').map(([name]) => name),
  ]);
  const permitted = (name: string, actor: TaskActor) => actor.role === 'admin' || !administrative.has(name);
  // The same stores the app uses, scoped to the person's organization: every permission check is the app's own.
  const definitions = (actor: TaskActor) => options.definitions.in(actor.organizationId);
  const task = (value: { identifier: string } | undefined) => value && { identifier: value.identifier };
  const withTask = <Name extends string, Result extends { task?: { identifier: string } } & { [key in Name]?: unknown }>(result: Result, name: Name) => ({ [name]: result[name], ...result.task ? { task: task(result.task) } : {} });
  function gitIdentity(actor: TaskActor) {
    const identity = options.identity?.(actor.id);
    if (!identity) throw new IdentityError(503, 'Git is not available on this server.');
    return identity;
  }
  // Agents read GitHub with the person's own login, so they see exactly what that person may see.
  function github(actor: TaskActor) {
    const repositories = options.repositories?.(actor.id);
    if (!repositories) throw new GitHubError(503, 'GitHub is not configured');
    return repositories;
  }

  server.get('/api/mcp', async (_request, reply) => reply.code(405).send({ error: 'Streaming is not supported' }));
  server.post('/api/mcp', { bodyLimit: 128 * 1024, config: { rateLimit: { max: 600, timeWindow: '1 minute' } } }, async (request, reply) => {
    if (!LOOPBACK.has(request.ip)) return reply.code(403).send({ error: 'Loopback only' });
    const header = request.headers.authorization;
    const snapshot = header?.startsWith('Bearer ') ? options.tokens.resolve(header.slice(7)) : undefined;
    if (!snapshot) return reply.code(401).send({ error: 'Authentication required' });
    let actor: RunActor | undefined;
    try { actor = await options.resolveActor(snapshot); }
    catch { return reply.code(401).send({ error: 'Authentication required' }); }
    if (!actor) return reply.code(401).send({ error: 'Authentication required' });
    const message = request.body as { id?: string | number; method?: unknown; params?: { name?: string; arguments?: unknown; protocolVersion?: string } } | unknown[];
    if (!message || typeof message !== 'object' || Array.isArray(message)) {
      return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } };
    }
    if (message.id === undefined) return reply.code(202).send();
    const respond = (result: unknown) => ({ jsonrpc: '2.0', id: message.id, result });
    const fail = (code: number, text: string) => ({ jsonrpc: '2.0', id: message.id, error: { code, message: text } });
    switch (message.method) {
      case 'initialize':
        return respond({ protocolVersion: message.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'zorg', version: '0.1.0' } });
      case 'ping':
        return respond({});
      case 'tools/list':
        return respond({ tools: Object.entries(registry).filter(([name]) => permitted(name, actor)).map(([name, tool]) => ({ name, description: tool.description, inputSchema: z.toJSONSchema(tool.input) })) });
      case 'tools/call': {
        const name = message.params?.name as ToolName;
        if (!Object.hasOwn(registry, name)) return fail(-32602, 'Unknown tool');
        const output = (data: unknown, isError = false) => respond({ content: [{ type: 'text', text: JSON.stringify(data) }], ...(isError ? { isError } : {}) });
        if (!permitted(name, actor)) return output({ error: 'Administrator required' }, true);
        const input = registry[name].input.safeParse(message.params?.arguments ?? {});
        if (!input.success) return output({ error: 'Invalid arguments' }, true);
        try { return output(await (Object.hasOwn(tools, name) ? handlers[name](input.data as never, actor) : management[name]!.execute(input.data, actor))); }
        catch (error) {
          if (error instanceof z.ZodError) return output({ error: 'Invalid arguments' }, true);
          if (error instanceof LocalValidationError) return output({ error: error.message, statusCode: error.statusCode, ...(error.reason ? { reason: error.reason } : {}) }, true);
          if (error instanceof LocalReviewError) return output({ error: error.message, statusCode: error.statusCode }, true);
          if (error instanceof DefinitionError || error instanceof OrganizationError || error instanceof TaskError || error instanceof GitHubError || error instanceof CloneError || error instanceof IdentityError || error instanceof WorkspaceUnavailable || error instanceof ConnectionError || error instanceof GoogleDriveError) return output({ error: error.message }, true);
          if (error instanceof WorktreeConflict) return output({ error: error.message, conflicts: error.conflicts }, true);
          throw error;
        }
      }
      default:
        return fail(-32601, 'Method not found');
    }
  });
}
