import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { DEPARTMENTS, TASK_STATUSES, TASK_TYPES, TaskError, isCalendarDate, type TaskActor } from '../../../packages/domain/src/tasks.ts';
import type { openPersistence } from '../../../packages/persistence/src/index.ts';

const title = z.string().trim().min(1).max(180);
const description = z.string().max(8000);
const reference = z.string().min(1);
const priority = z.enum(['low', 'medium', 'high', 'urgent']);
const type = z.enum(TASK_TYPES);
const department = z.enum(DEPARTMENTS);
const targetDate = z.string().refine(isCalendarDate, 'Invalid date').nullable();
const createInput = z.strictObject({
  title, projectKey: reference, description: description.optional(),
  priority: priority.optional(),
  type: type.optional(), department: department.nullable().optional(), targetDate: targetDate.optional(),
});
const patchInput = z.strictObject({
  version: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER - 1), title: title.optional(), description: description.optional(),
  priority: priority.optional(), status: z.enum(TASK_STATUSES).optional(),
  type: type.optional(), department: department.nullable().optional(), targetDate: targetDate.optional(),
  confirmation: z.enum(['accept', 'cancel', 'reopen']).optional(), resolution: description.optional(),
}).refine((input) => ['title', 'description', 'priority', 'type', 'department', 'targetDate', 'status'].some((key) => key in input), 'Empty patch')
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
const deleteInput = z.strictObject({ confirmation: z.literal('delete') });

export function registerTaskRoutes(server: FastifyInstance, options: {
  tasks: ReturnType<typeof openPersistence>['tasks'];
  authorize: (request: FastifyRequest, reply: FastifyReply) => Promise<TaskActor | undefined>;
  now: () => Date;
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
        if (error instanceof TaskError) return reply.code(error.statusCode).send({ error: error.message });
        if (error instanceof z.ZodError) return reply.code(400).send({ error: 'Invalid request' });
        throw error;
      }
    };

  server.get('/api/tasks', route((request) => options.tasks.list(listInput.parse(request.query))));
  server.post('/api/tasks', route((request, reply, actor) => {
    const task = options.tasks.create(createInput.parse(request.body), actor, options.now());
    return reply.code(201).send({ task });
  }));
  server.get('/api/tasks/:id', route((request) => ({ task: options.tasks.get(idInput.parse(request.params).id) })));
  server.patch('/api/tasks/:id', route((request, _reply, actor) => ({
    task: options.tasks.patch(idInput.parse(request.params).id, patchInput.parse(request.body), actor, options.now()),
  })));
  server.post('/api/tasks/:id/request-review', route((request, _reply, actor) => ({
    task: options.tasks.patch(idInput.parse(request.params).id,
      { ...reviewInput.parse(request.body), status: 'in_review' }, actor, options.now()),
  })));
  server.post('/api/tasks/:id/archive', route((request, _reply, actor) => ({
    task: options.tasks.setArchived(idInput.parse(request.params).id, true, reviewInput.parse(request.body).version, actor, options.now()),
  })));
  server.post('/api/tasks/:id/restore', route((request, _reply, actor) => ({
    task: options.tasks.setArchived(idInput.parse(request.params).id, false, reviewInput.parse(request.body).version, actor, options.now()),
  })));
  // Permanent deletion is an administrator action with an exact typed confirmation.
  server.delete('/api/tasks/:id', route((request, _reply, actor) => {
    const { id } = idInput.parse(request.params);
    deleteInput.parse(request.body ?? {});
    if (actor.role !== 'admin') throw new TaskError(403, 'Administrator required to delete tasks');
    options.tasks.remove(id);
    return { deleted: true };
  }));
  server.get('/api/tasks/:id/events', route((request) => ({ events: options.tasks.events(idInput.parse(request.params).id) })));
}
