import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { DEPARTMENTS, TASK_STATUSES, TASK_TYPES, TaskError, isCalendarDate, type TaskActor } from '../../../packages/domain/src/tasks.ts';
import { DefinitionError, type openPersistence } from '../../../packages/persistence/src/index.ts';
import { GitHubError, type createGitHub, type LinkedPullRequest } from '../../../packages/runner/src/github.ts';

const title = z.string().trim().min(1).max(180);
const description = z.string().max(8000);
const reference = z.string().min(1);
const priority = z.enum(['low', 'medium', 'high', 'urgent']);
const type = z.enum(TASK_TYPES);
const department = z.enum(DEPARTMENTS);
const targetDate = z.string().refine(isCalendarDate, 'Invalid date').nullable();
const repositories = z.array(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/)).max(20);
const createInput = z.strictObject({
  title, projectKey: reference, description: description.optional(),
  priority: priority.optional(),
  type: type.optional(), department: department.nullable().optional(), targetDate: targetDate.optional(), repositories: repositories.optional(),
});
const patchInput = z.strictObject({
  version: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER - 1), title: title.optional(), description: description.optional(),
  priority: priority.optional(), status: z.enum(TASK_STATUSES).optional(),
  type: type.optional(), department: department.nullable().optional(), targetDate: targetDate.optional(), repositories: repositories.optional(),
  confirmation: z.enum(['accept', 'cancel', 'reopen']).optional(), resolution: description.optional(),
}).refine((input) => ['title', 'description', 'priority', 'type', 'department', 'targetDate', 'repositories', 'status'].some((key) => key in input), 'Empty patch')
  .refine((input) => input.confirmation === undefined || input.status !== undefined, 'Confirmation requires status');
const reviewInput = z.strictObject({ version: patchInput.shape.version });
const queryInteger = (min: number, max: number) => z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max));
const listInput = z.strictObject({
  projectKey: reference.optional(), search: z.string().optional(), status: z.enum(TASK_STATUSES).optional(),
  type: type.optional(), department: department.optional(), archived: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
  limit: queryInteger(1, 100).default(100),
  offset: queryInteger(0, Number.MAX_SAFE_INTEGER).default(0),
});
const idInput = z.strictObject({ id: z.string().min(1).max(128) });
const pullRequestsInput = z.strictObject({ ids: z.string().max(20_000).transform((value) => value.split(',').filter(Boolean)).pipe(z.array(z.string().max(128)).min(1).max(100)) });
const deleteInput = z.strictObject({ confirmation: z.literal('delete') });

export function registerTaskRoutes(server: FastifyInstance, options: {
  tasks: ReturnType<typeof openPersistence>['tasks'];
  authorize: (request: FastifyRequest, reply: FastifyReply) => Promise<TaskActor | undefined>;
  now: () => Date;
  publication?: (taskId: string, actor: TaskActor) => ReturnType<ReturnType<ReturnType<typeof openPersistence>['definitions']['in']>['publication']>;
  /** Registered repositories per project and GitHub lookups; absent, linked pull requests answer 503. */
  /** Each project's registered repositories (short names) in an organization, for pull request lookups. */
  projects?: (organizationId: string) => { key: string; repositories: string[] }[];
  /** The viewer's own GitHub access: pull requests appear only where that person can read. */
  github?: (userId: string) => Pick<ReturnType<typeof createGitHub>, 'linkedPullRequests'> | undefined;
}): void {
  // One company: every authenticated, rotated collaborator shares both projects.
  // There is deliberately no per-project membership or agent execution in this slice.
  const route = (operation: (request: FastifyRequest, reply: FastifyReply, actor: TaskActor) => unknown) =>
    async (request: FastifyRequest, reply: FastifyReply) => {
      const actor = await options.authorize(request, reply);
      if (!actor) return;
      try { return operation(request, reply, actor); }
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
    const tasks = parsed.data.ids.flatMap((id) => { try { return [options.tasks.in(actor.organizationId).get(id)]; } catch { return []; } });
    const pullRequests: Record<string, LinkedPullRequest[]> = {};
    const inaccessible: string[] = [];
    try {
      for (const project of options.projects(actor.organizationId)) {
        const scoped = tasks.filter((task) => task.projectKey === project.key);
        const names = project.repositories;
        if (!scoped.length || !names.length) continue;
        const { linked, inaccessible: hidden } = await github.linkedPullRequests(names, scoped.map((task) => task.identifier));
        inaccessible.push(...hidden);
        for (const task of scoped) pullRequests[task.id] = linked[task.identifier] ?? [];
      }
    } catch (error) {
      if (error instanceof GitHubError) return reply.code(error.statusCode).send({ error: error.message });
      throw error;
    }
    return { pullRequests, inaccessible };
  });
  server.get('/api/tasks', route((request, _reply, actor) => options.tasks.in(actor.organizationId).list(listInput.parse(request.query))));
  server.post('/api/tasks', route((request, reply, actor) => {
    const task = options.tasks.in(actor.organizationId).create(createInput.parse(request.body), actor, options.now());
    return reply.code(201).send({ task });
  }));
  server.get('/api/tasks/:id', route((request, _reply, actor) => {
    const task = options.tasks.in(actor.organizationId).get(idInput.parse(request.params).id);
    return { task, publication: options.publication?.(task.id, actor) ?? null };
  }));
  server.patch('/api/tasks/:id', route((request, _reply, actor) => ({
    task: options.tasks.in(actor.organizationId).patch(idInput.parse(request.params).id, patchInput.parse(request.body), actor, options.now()),
  })));
  server.post('/api/tasks/:id/request-review', route((request, _reply, actor) => ({
    task: options.tasks.in(actor.organizationId).patch(idInput.parse(request.params).id,
      { ...reviewInput.parse(request.body), status: 'in_review' }, actor, options.now()),
  })));
  server.post('/api/tasks/:id/archive', route((request, _reply, actor) => ({
    task: options.tasks.in(actor.organizationId).setArchived(idInput.parse(request.params).id, true, reviewInput.parse(request.body).version, actor, options.now()),
  })));
  server.post('/api/tasks/:id/restore', route((request, _reply, actor) => ({
    task: options.tasks.in(actor.organizationId).setArchived(idInput.parse(request.params).id, false, reviewInput.parse(request.body).version, actor, options.now()),
  })));
  // Permanent deletion is an administrator action with an exact typed confirmation.
  server.delete('/api/tasks/:id', route((request, _reply, actor) => {
    const { id } = idInput.parse(request.params);
    deleteInput.parse(request.body ?? {});
    if (actor.role !== 'admin') throw new TaskError(403, 'Administrator required to delete tasks');
    options.tasks.in(actor.organizationId).remove(id);
    return { deleted: true };
  }));
  server.get('/api/tasks/:id/events', route((request, _reply, actor) => ({ events: options.tasks.in(actor.organizationId).events(idInput.parse(request.params).id) })));
}
