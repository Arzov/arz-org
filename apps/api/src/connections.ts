import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { HARNESSES, type Harness, type RuntimeOption, type RuntimeUsage } from '../../../packages/domain/src/runtimes.ts';
import { ConnectionError, type DeviceLogin } from '../../../packages/runner/src/device-login.ts';
import { GitHubError, type createGitHub } from '../../../packages/runner/src/github.ts';
import type { createOpenCodeCredentials } from '../../../packages/runner/src/opencode-auth.ts';
import { CloneError, type createClones } from '../../../packages/runner/src/clones.ts';
import type { createWorktrees } from '../../../packages/runner/src/worktrees.ts';
import { ClaudeAuthError, type ClaudeAuth } from '../../../packages/runner/src/claude-auth.ts';
import { GcloudError, type GcloudAuth } from '../../../packages/runner/src/gcloud-auth.ts';
import { IdentityError, type createGitIdentity } from '../../../packages/runner/src/git-identity.ts';
import { previewBytes, SECRET_NAME } from './file-preview.ts';
import { TaskError } from '../../../packages/domain/src/tasks.ts';
import type { createRepositoryAccess } from '../../../packages/runner/src/repository-access.ts';
import { decorateGitTree } from '../../../packages/domain/src/file-changes.ts';

/** One person's runtime and connector services; each one is optional so tests and minimal installs can omit it. */
export interface Connections {
  claude?: ClaudeAuth;
  catalog?: { options(): Promise<RuntimeOption[]>; invalidate(): void };
  codex?: DeviceLogin;
  github?: DeviceLogin;
  /** The person's own Google Cloud CLI sign-in: Google's IAM decides what they and their agents can do. */
  gcloud?: GcloudAuth;
  /** The person's Git identity: their GitHub account's, then whatever they choose. */
  gitIdentity?: ReturnType<typeof createGitIdentity>;
  /** What the person may do in each repository, as GitHub tells them. */
  access?: ReturnType<typeof createRepositoryAccess>;
  clones?: ReturnType<typeof createClones>;
  worktrees?: ReturnType<typeof createWorktrees>;
  opencode?: Pick<ReturnType<typeof createOpenCodeCredentials>, 'list' | 'getApiKey' | 'getUnifiedStatus' | 'setUnifiedApiKey' | 'removeUnifiedApiKey'>;
  repositories?: Pick<ReturnType<typeof createGitHub>, 'repositories' | 'repository'> & Partial<Pick<ReturnType<typeof createGitHub>, 'branches' | 'contents' | 'branchChanges' | 'linkedPullRequests' | 'validationAccess' | 'validationBranch' | 'validationIdentity' | 'assertValidationIdentity' | 'readRevisionFile'>>;
  usage?: { usage(refresh?: boolean, harness?: Harness): Promise<RuntimeUsage[]> };
}
/** Connections are personal: every signed-in user connects and uses their own subscriptions and GitHub. */
export type UserConnections = (userId: string) => Connections;

const keyInput = z.strictObject({ apiKey: z.string().min(1).max(512) });
const repositoryParams = z.strictObject({ owner: z.string().min(1).max(100), name: z.string().min(1).max(100) });
const codeInput = z.strictObject({ code: z.string().max(4096) });
const browseQuery = z.object({ ref: z.string().min(1).max(255), path: z.string().max(512).default('') });
const usageQuery = z.object({ refresh: z.string().optional(), harness: z.enum(HARNESSES).optional() });
const projectInput = z.strictObject({ project: z.string().min(1).max(100) });
const identityInput = z.strictObject({ name: z.string().max(200), email: z.string().max(300) });
type Authorize = (request: FastifyRequest, reply: FastifyReply) => Promise<{ id: string; name?: string; organizationId?: string; role?: string } | undefined>;
type Service = keyof Connections;

export function registerConnectionRoutes(server: FastifyInstance, options: {
  connections?: UserConnections; authorize: Authorize;
  /** Every repository registered in the person's organization. */
  registered?: (actor: { id: string; organizationId?: string }) => Promise<string[]>;
  /** The registered spelling of a repository the person may copy in their organization, or why not. */
  cloneTarget?: (actor: { id: string; organizationId?: string }, repository: string) => Promise<{ repository: string } | { error: string }>;
}): void {
  // Everyone whose services were used, so shutdown can stop their pending logins.
  const used = new Set<Connections>();
  function route<K extends Service>(name: K, operation: (service: NonNullable<Connections[K]>, request: FastifyRequest, mine: Connections) => Promise<unknown>) {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      const user = await options.authorize(request, reply);
      if (!user) return;
      const mine = options.connections?.(user.id);
      const service = mine?.[name];
      if (!mine || !service) return reply.code(503).send({ error: 'Runtime connection unavailable' });
      used.add(mine);
      try { return await operation(service as NonNullable<Connections[K]>, request, mine); }
      catch (error) {
        if (error instanceof ConnectionError || error instanceof GitHubError || error instanceof ClaudeAuthError || error instanceof CloneError || error instanceof IdentityError || error instanceof GcloudError) return reply.code(error.statusCode).send({ error: error.message });
        if (error instanceof z.ZodError) return reply.code(400).send({ error: 'Invalid request' });
        if (error instanceof Error && error.message === 'Invalid provider or API key') return reply.code(400).send({ error: error.message });
        throw error;
      }
    };
  }
  const changed = (mine: Connections) => mine.catalog?.invalidate();

  server.addHook('onClose', async () => { for (const mine of used) { mine.claude?.cancel(); mine.codex?.cancel(); mine.github?.cancel(); mine.gcloud?.cancel(); } });
  server.get('/api/runtime/claude', route('claude', async (auth) => ({ status: await auth.status() })));
  server.post('/api/runtime/claude/login', route('claude', (auth) => auth.startLogin()));
  server.post('/api/runtime/claude/login/code', route('claude', async (auth, request, mine) => { const status = await auth.submitCode(codeInput.parse(request.body).code); changed(mine); return { status }; }));
  server.post('/api/runtime/claude/login/cancel', route('claude', async (auth) => { auth.cancel(); return { status: await auth.status() }; }));
  server.post('/api/runtime/claude/logout', route('claude', async (auth, _request, mine) => { const status = await auth.logout(); changed(mine); return { status }; }));
  // One provider at a time (`?harness=`), so a slow one never holds back the others.
  server.get('/api/runtime/usage', route('usage', async (reader, request) => {
    const { refresh, harness } = usageQuery.parse(request.query);
    return { usage: await reader.usage(refresh === 'true', harness) };
  }));
  server.get('/api/runtime/options', route('catalog', async (catalog) => ({ runtimes: await catalog.options() })));
  for (const name of ['codex', 'github'] as const) {
    server.get(`/api/runtime/${name}`, route(name, async (service) => ({ status: await service.status() })));
    // `upgrade` extends the current GitHub sign-in with the permissions it lacks instead of starting over.
    server.post(`/api/runtime/${name}/login`, route(name, (service, request) => service.start({ upgrade: (request.body as { upgrade?: unknown } | null | undefined)?.upgrade === true })));
    server.post(`/api/runtime/${name}/login/cancel`, route(name, async (service, _request, mine) => { service.cancel(); changed(mine); return { status: await service.status() }; }));
    server.post(`/api/runtime/${name}/logout`, route(name, async (service, _request, mine) => { const status = await service.logout(); changed(mine); return { status }; }));
  }
  server.get('/api/runtime/gcloud', route('gcloud', async (auth) => ({ status: await auth.status() })));
  server.post('/api/runtime/gcloud/login', route('gcloud', (auth) => auth.startLogin()));
  server.post('/api/runtime/gcloud/login/code', route('gcloud', async (auth, request) => ({ status: await auth.submitCode(codeInput.parse(request.body).code) })));
  server.post('/api/runtime/gcloud/login/cancel', route('gcloud', async (auth) => { auth.cancel(); return { status: await auth.status() }; }));
  server.post('/api/runtime/gcloud/logout', route('gcloud', async (auth) => ({ status: await auth.logout() })));
  server.get('/api/runtime/gcloud/projects', route('gcloud', async (auth) => ({ projects: await auth.projects() })));
  server.put('/api/runtime/gcloud/project', route('gcloud', async (auth, request) => ({ status: await auth.setProject(projectInput.parse(request.body).project) })));
  // Taken from the GitHub account once it is connected (never over the person's own choice), and editable by them.
  server.get('/api/runtime/github/identity', route('gitIdentity', async (identity, _request, mine) => {
    const connected = (await mine.github?.status().catch(() => null))?.connected;
    return { identity: connected ? await identity.adopt().catch(() => identity.get()) : await identity.get() };
  }));
  server.put('/api/runtime/github/identity', route('gitIdentity', async (identity, request) => ({ identity: await identity.set(identityInput.parse(request.body)) })));
  server.get('/api/runtime/opencode', route('opencode', async (credentials) => ({ status: await credentials.getUnifiedStatus() })));
  server.put('/api/runtime/opencode/key', route('opencode', async (credentials, request, mine) => {
    const status = await credentials.setUnifiedApiKey(keyInput.parse(request.body).apiKey);
    changed(mine);
    return { status };
  }));
  server.delete('/api/runtime/opencode/key', route('opencode', async (credentials, _request, mine) => {
    const status = await credentials.removeUnifiedApiKey();
    changed(mine);
    return { status };
  }));
  // Local copies of any repository the person reaches on GitHub, in their own folder (shown relative to it).
  const shown = <T extends { repository: string; path: string }>(clone: T): T => ({ ...clone, path: `~/repos/${clone.repository}` });
  const cloneBody = z.strictObject({ repository: z.string().min(1).max(200) });
  const cloneParams = z.strictObject({ owner: z.string().min(1).max(100), name: z.string().min(1).max(100) });
  server.get('/api/clones', route('clones', async (clones) => ({ clones: (await clones.list()).map(shown) })));
  server.post('/api/clones', async (request, reply) => {
    const user = await options.authorize(request, reply);
    if (!user) return;
    const input = cloneBody.safeParse(request.body);
    if (!input.success) return reply.code(400).send({ error: 'Invalid request' });
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}\/[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(input.data.repository)) return reply.code(400).send({ error: 'Use owner/name, for example acme/api.' });
    // Registered repositories are matched case-insensitively and copied under their registered spelling.
    const target = await options.cloneTarget?.(user, input.data.repository) ?? { repository: input.data.repository };
    if ('error' in target) return reply.code(403).send({ error: target.error });
    return route('clones', async (clones) => reply.code(201).send({ clone: shown(await clones.ensure(target.repository)) }))(request, reply);
  });
  server.delete('/api/clones/:owner/:name', route('clones', async (clones, request) => {
    const { owner, name } = cloneParams.parse(request.params);
    await clones.remove(`${owner}/${name}`);
    return { removed: true };
  }));
  // Per person: registering a repository never grants access; GitHub decides, and the app shows it.
  server.get('/api/projects/access', async (request, reply) => {
    const user = await options.authorize(request, reply);
    if (!user) return;
    return route('access', async (access) => ({ access: await access.check(await options.registered?.(user) ?? [], (request.query as { refresh?: unknown }).refresh === 'true') }))(request, reply);
  });
  // Repository discovery always uses the requesting person's own GitHub authorization.
  server.get('/api/repositories', async (request, reply) => {
    const user = await options.authorize(request, reply);
    if (!user) return;
    return route('repositories', async (github) => ({ repositories: await github.repositories() }))(request, reply);
  });
  // Browsing a branch without a worktree reads GitHub with the person's own login; nothing is cloned.
  server.get('/api/repositories/:owner/:name/branches', route('repositories', async (github, request) => {
    const { owner, name } = repositoryParams.parse(request.params);
    if (!github.branches) throw new GitHubError(503, 'GitHub branches are unavailable');
    return { branches: await github.branches(`${owner}/${name}`) };
  }));
  server.get('/api/repositories/:owner/:name/tree', route('repositories', async (github, request) => {
    const { owner, name } = repositoryParams.parse(request.params);
    const { ref, path } = browseQuery.parse(request.query);
    if (!github.contents) throw new GitHubError(503, 'GitHub contents are unavailable');
    let changesError: string | null = null;
    const changes = await github.branchChanges?.(`${owner}/${name}`, ref).catch(() => { changesError = 'Branch comparison unavailable. Git decorations could not be loaded.'; return undefined; });
    const statuses = Object.fromEntries(changes?.files.flatMap(file => [[file.path, file.status], ...(file.previousPath ? [[file.previousPath, 'deleted']] : [])]) ?? []);
    const result = await github.contents(`${owner}/${name}`, ref, path).catch(error => {
      if (error instanceof GitHubError && error.statusCode === 404 && Object.entries(statuses).some(([file, state]) => state === 'deleted' && file.startsWith(path + '/'))) return { type: 'dir' as const, entries: [] };
      throw error;
    });
    if (result.type !== 'dir') throw new GitHubError(409, 'Not a folder');
    return { entries: decorateGitTree(result.entries.map(entry => ({ ...entry, sensitive: SECRET_NAME.test(entry.name) })), statuses, path).map(entry => ({ ...entry, sensitive: SECRET_NAME.test(entry.name) })),
      truncated: false, changesTruncated: changes?.truncated ?? false, comparison: changes ? { base: changes.base, reference: changes.reference } : null, changesError };
  }));
  server.get('/api/repositories/:owner/:name/diff', route('repositories', async (github, request) => {
    const { owner, name } = repositoryParams.parse(request.params);
    const { ref, path } = browseQuery.parse(request.query);
    if (!path || path.split('/').some(part => !part || part === '.' || part === '..' || part === '.git') || /[\p{Cc}\p{Cf}]/u.test(path)) throw new GitHubError(400, 'Invalid path');
    if (!github.branchChanges) throw new GitHubError(503, 'GitHub diffs are unavailable');
    const changes = await github.branchChanges(`${owner}/${name}`, ref);
    const file = changes.files.find(file => file.path === path || file.previousPath === path);
    if (!file && changes.truncated) throw new GitHubError(409, 'GitHub limits this comparison to 300 files; use a worktree to see this file diff.');
    const patch = file?.patch ?? '';
    return { path, base: changes.base, reference: changes.reference, patch: patch.slice(0, 512 * 1024), truncated: patch.length > 512 * 1024,
      omitted: !!file && file.patch === undefined, sensitive: SECRET_NAME.test(path.split('/').at(-1) ?? '') };
  }));
  server.get('/api/repositories/:owner/:name/file', route('repositories', async (github, request) => {
    const { owner, name } = repositoryParams.parse(request.params);
    const { ref, path } = browseQuery.parse(request.query);
    if (!path) throw new GitHubError(400, 'Choose a file');
    if (!github.contents) throw new GitHubError(503, 'GitHub contents are unavailable');
    const result = await github.contents(`${owner}/${name}`, ref, path);
    if (result.type !== 'file') throw new GitHubError(409, 'Not a file');
    try { return previewBytes(result.bytes, path); }
    catch (error) { if (error instanceof TaskError) throw new GitHubError(error.statusCode, error.message); throw error; }
  }));
  server.get('/api/repositories/:owner/:name', route('repositories', (github, request) => {
    const { owner, name } = repositoryParams.parse(request.params);
    return github.repository(`${owner}/${name}`);
  }));
}
