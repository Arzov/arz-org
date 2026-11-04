import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { TASK_STATUSES, TaskError, isCalendarDate, resolveTaskRepository, type Task, type TaskActor, type TaskPullRequest } from '../../../packages/domain/src/tasks.ts';
import { DefinitionError, type openPersistence } from '../../../packages/persistence/src/index.ts';
import { GitHubError, type createGitHub, type LinkedPullRequest } from '../../../packages/runner/src/github.ts';

const title = z.string().trim().min(1).max(180);
const description = z.string().max(8000);
const reference = z.string().min(1);
const priority = z.enum(['low', 'medium', 'high', 'urgent']);
const assigneeId = z.string().min(1).max(128).nullable();
const targetDate = z.string().refine(isCalendarDate, 'Invalid date').nullable();
const repositories = z.array(z.string().min(1).max(140)).max(20);
const labels = z.array(z.string()).max(20);
const pullRequests = z.array(z.strictObject({ repository: z.string().min(1).max(140), number: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER) })).max(20);
const createInput = z.strictObject({
  title, projectKey: reference, description: description.optional(),
  priority: priority.optional(), assigneeId: assigneeId.optional(),
  targetDate: targetDate.optional(), repositories: repositories.optional(),
  labels: labels.optional(), pullRequests: pullRequests.optional(),
});
const patchInput = z.strictObject({
  version: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER - 1), title: title.optional(), description: description.optional(),
  priority: priority.optional(), status: z.enum(TASK_STATUSES).optional(), assigneeId: assigneeId.optional(),
  targetDate: targetDate.optional(), repositories: repositories.optional(),
  labels: labels.optional(), pullRequests: pullRequests.optional(),
  confirmation: z.enum(['accept', 'cancel', 'reopen']).optional(), resolution: description.optional(),
}).refine((input) => ['title', 'description', 'priority', 'assigneeId', 'targetDate', 'repositories', 'labels', 'pullRequests', 'status'].some((key) => key in input), 'Empty patch')
  .refine((input) => input.confirmation === undefined || input.status !== undefined, 'Confirmation requires status');
const reviewInput = z.strictObject({ version: patchInput.shape.version });
const queryInteger = (min: number, max: number) => z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max));
const listInput = z.strictObject({
  projectKey: reference.optional(), search: z.string().optional(), status: z.enum(TASK_STATUSES).optional(), assigneeId: z.string().min(1).max(128).optional(),
  archived: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
  label: z.string().optional(),
  limit: queryInteger(1, 100).default(100),
  offset: queryInteger(0, Number.MAX_SAFE_INTEGER).default(0),
});
const idInput = z.strictObject({ id: z.string().min(1).max(128) });
const pullRequestsInput = z.strictObject({ ids: z.string().max(20_000).transform((value) => [...new Set(value.split(',').filter(Boolean))]).pipe(z.array(z.string().max(128)).min(1).max(100)) });
const commentInput = z.strictObject({ body: z.string() });
const commentParams = z.strictObject({ id: z.string().min(1).max(128), commentId: z.string().min(1).max(128) });
const deleteInput = z.strictObject({ confirmation: z.literal('delete') });
const labelInput = z.strictObject({ name: z.string().max(200) });
const labelParams = z.strictObject({ name: z.string().min(1).max(200) });

export function registerTaskRoutes(server: FastifyInstance, options: {
  tasks: Awaited<ReturnType<typeof openPersistence>>['tasks'];
  authorize: (request: FastifyRequest, reply: FastifyReply) => Promise<TaskActor | undefined>;
  now: () => Date;
  publication?: (taskId: string, actor: TaskActor) => ReturnType<ReturnType<Awaited<ReturnType<typeof openPersistence>>['definitions']['in']>['publication']>;
  /** Each project's full registered identities; ORG includes the organization's union. */
  projects?: (organizationId: string) => Promise<{ key: string; repositories: string[] }[]>;
  /** The viewer's own GitHub access: pull requests appear only where that person can read. */
  github?: (userId: string) => Pick<ReturnType<typeof createGitHub>, 'linkedPullRequests'> | undefined;
}): void {
  // One company: every authenticated, rotated collaborator shares both projects.
  // There is deliberately no per-project membership or agent execution in this slice.
  const route = (operation: (request: FastifyRequest, reply: FastifyReply, actor: TaskActor) => unknown) =>
    async (request: FastifyRequest, reply: FastifyReply) => {
      const actor = await options.authorize(request, reply);
      if (!actor) return;
      try { return await operation(request, reply, actor); }
      catch (error) {
        // The existing auth error handler intentionally normalizes thrown 4xx errors.
        // Send known task errors locally so genuine 403/404/409 retain their contract.
        if (error instanceof TaskError || error instanceof DefinitionError) return reply.code(error.statusCode).send({ error: error.message });
        if (error instanceof z.ZodError) return reply.code(400).send({ error: 'Invalid request' });
        throw error;
      }
    };

  // Pull requests that mention each task's identifier, searched in its project's registered repositories.
  server.get('/api/tasks/pull-requests', async (request, reply) => {
    const actor = await options.authorize(request, reply);
    if (!actor) return;
    const parsed = pullRequestsInput.safeParse(request.query);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid request' });
    const github = options.github?.(actor.id);
    if (!github || !options.projects) return reply.code(503).send({ error: 'GitHub is not available' });
    const tasks: Task[] = [];
    for (const id of new Set(parsed.data.ids)) {
      try { tasks.push(await options.tasks.in(actor.organizationId).get(id)); }
      catch { /* Missing or inaccessible tasks do not appear in the results. */ }
    }
    const pullRequests: Record<string, LinkedPullRequest[]> = {};
    const inaccessible: string[] = [];
    const limited: string[] = [];
    const unavailable: string[] = [];
    // Request-wide distinct identities: reused repositories/references do not spend the budget twice.
    const selectedRepositories = new Set<string>();
    const selectedPullRequests = new Set<string>();
    try {
      for (const project of await options.projects(actor.organizationId)) {
        const scoped = tasks.filter((task) => task.projectKey === project.key);
        const groups = new Map<string, { names: string[]; tasks: Task[]; manual: Record<string, TaskPullRequest[]> }>();
        for (const task of scoped) {
          pullRequests[task.id] = [];
          const eligible = task.repositories.length ? task.repositories.flatMap((name) => {
            const canonical = resolveTaskRepository(name, project.repositories);
            if (!canonical) unavailable.push(name);
            return canonical ? [canonical] : [];
          }) : project.repositories;
          const names = [...new Map(eligible.map((name) => [name.toLowerCase(), name])).values()].filter((name) => {
            const key = name.toLowerCase();
            if (!selectedRepositories.has(key) && selectedRepositories.size >= 100) {
              unavailable.push(name);
              return false;
            }
            selectedRepositories.add(key);
            return true;
          });
          const manual = (task.pullRequests ?? []).flatMap((ref) => {
            const repository = resolveTaskRepository(ref.repository, project.repositories);
            if (!repository || !names.includes(repository)) { unavailable.push(`${ref.repository}#${ref.number}`); return []; }
            const key = `${repository.toLowerCase()}#${ref.number}`;
            if (!selectedPullRequests.has(key) && selectedPullRequests.size >= 100) {
              unavailable.push(`${repository}#${ref.number}`);
              return [];
            }
            selectedPullRequests.add(key);
            return [{ repository, number: ref.number }];
          });
          if (!names.length) continue;
          const key = JSON.stringify([...names].sort());
          const group = groups.get(key) ?? { names, tasks: [], manual: {} };
          group.tasks.push(task);
          if (manual.length) group.manual[task.identifier] = manual;
          groups.set(key, group);
        }
        for (const { names, tasks: grouped, manual } of groups.values()) {
          const identifiers = grouped.map((task) => task.identifier);
          const result = Object.keys(manual).length ? await github.linkedPullRequests(names, identifiers, manual)
            : await github.linkedPullRequests(names, identifiers);
          inaccessible.push(...result.inaccessible);
          limited.push(...result.limited ?? []);
          unavailable.push(...result.unavailable ?? []);
          for (const task of grouped) pullRequests[task.id] = result.linked[task.identifier] ?? [];
        }
      }
    } catch (error) {
      if (error instanceof GitHubError) return reply.code(error.statusCode).send({ error: error.message });
      throw error;
    }
    return { pullRequests, inaccessible: [...new Set(inaccessible)],
      ...limited.length ? { limited: [...new Set(limited)] } : {}, ...unavailable.length ? { unavailable: [...new Set(unavailable)] } : {} };
  });
  // The label vocabulary: everyone reads it; only administrators add or remove labels.
  const administrators = (operation: (request: FastifyRequest, reply: FastifyReply, actor: TaskActor) => unknown) =>
    route((request, reply, actor) => actor.role === 'admin' ? operation(request, reply, actor) : reply.code(403).send({ error: 'Administrator required to manage labels' }));
  server.get('/api/labels', route(async (_request, _reply, actor) => ({ labels: await options.tasks.in(actor.organizationId).labels.list() })));
  server.post('/api/labels', administrators(async (request, reply, actor) => {
    const tasks = options.tasks.in(actor.organizationId);
    const { name } = labelInput.parse(request.body);
    const before = (await tasks.labels.list()).length;
    const labels = await tasks.labels.add(name, actor.id, options.now());
    return reply.code(labels.length > before ? 201 : 200).send({ labels });
  }));
  server.delete('/api/labels/:name', administrators(async (request, _reply, actor) => ({ labels: await options.tasks.in(actor.organizationId).labels.remove(labelParams.parse(request.params).name) })));

  server.get('/api/tasks', route((request, _reply, actor) => options.tasks.in(actor.organizationId).list(listInput.parse(request.query))));
  server.post('/api/tasks', { bodyLimit: 128 * 1024 }, route(async (request, reply, actor) => {
    const task = await options.tasks.in(actor.organizationId).create(createInput.parse(request.body), actor, options.now());
    return reply.code(201).send({ task });
  }));
  server.get('/api/tasks/:id', route(async (request, _reply, actor) => {
    const task = await options.tasks.in(actor.organizationId).get(idInput.parse(request.params).id);
    return { task, publication: await options.publication?.(task.id, actor) ?? null };
  }));
  server.patch('/api/tasks/:id', { bodyLimit: 128 * 1024 }, route(async (request, _reply, actor) => ({
    task: await options.tasks.in(actor.organizationId).patch(idInput.parse(request.params).id, patchInput.parse(request.body), actor, options.now()),
  })));
  server.post('/api/tasks/:id/archive', route(async (request, _reply, actor) => ({
    task: await options.tasks.in(actor.organizationId).setArchived(idInput.parse(request.params).id, true, reviewInput.parse(request.body).version, actor, options.now()),
  })));
  server.post('/api/tasks/:id/restore', route(async (request, _reply, actor) => ({
    task: await options.tasks.in(actor.organizationId).setArchived(idInput.parse(request.params).id, false, reviewInput.parse(request.body).version, actor, options.now()),
  })));
  // Permanent deletion is an administrator action with an exact typed confirmation.
  server.delete('/api/tasks/:id', route(async (request, _reply, actor) => {
    const { id } = idInput.parse(request.params);
    deleteInput.parse(request.body ?? {});
    if (actor.role !== 'admin') throw new TaskError(403, 'Administrator required to delete tasks');
    await options.tasks.in(actor.organizationId).remove(id);
    return { deleted: true };
  }));
  // Observations on a task: anyone in the organization writes them; only the author edits, the author or an admin deletes.
  server.get('/api/tasks/:id/comments', route(async (request, _reply, actor) => ({ comments: await options.tasks.in(actor.organizationId).comments(idInput.parse(request.params).id) })));
  server.post('/api/tasks/:id/comments', { bodyLimit: 64 * 1024 }, route(async (request, reply, actor) => reply.code(201).send({
    comment: await options.tasks.in(actor.organizationId).comment(idInput.parse(request.params).id, commentInput.parse(request.body).body, actor, options.now()),
  })));
  server.patch('/api/tasks/:id/comments/:commentId', { bodyLimit: 64 * 1024 }, route(async (request, _reply, actor) => {
    const { id, commentId } = commentParams.parse(request.params);
    return { comment: await options.tasks.in(actor.organizationId).editComment(id, commentId, commentInput.parse(request.body).body, actor, options.now()) };
  }));
  server.delete('/api/tasks/:id/comments/:commentId', route(async (request, _reply, actor) => {
    const { id, commentId } = commentParams.parse(request.params);
    await options.tasks.in(actor.organizationId).removeComment(id, commentId, actor);
    return { deleted: true };
  }));
  server.get('/api/tasks/:id/events', route(async (request, _reply, actor) => ({ events: await options.tasks.in(actor.organizationId).events(idInput.parse(request.params).id) })));
}
