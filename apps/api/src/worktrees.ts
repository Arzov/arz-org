import { existsSync } from 'node:fs';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { TaskError, type TaskActor } from '../../../packages/domain/src/tasks.ts';
import type { openPersistence } from '../../../packages/persistence/src/index.ts';
import { CloneError } from '../../../packages/runner/src/clones.ts';
import type { UserConnections } from './connections.ts';
import { captureWorktreeSnapshot } from './local-worktree-snapshot.ts';

type Persistence = Awaited<ReturnType<typeof openPersistence>>;
export interface Conflict { kind: 'branch' | 'task'; person: string; message: string }
/** Raised with the conflicts, so the caller (an agent) can tell the person and decide whether to go ahead. */
export class WorktreeConflict extends Error {
  readonly statusCode = 409;
  constructor(message: string, readonly conflicts: Conflict[]) { super(message); }
}

/**
 * Parallel work, without opinions: a worktree is a folder on a branch the caller names. The registry only tells people
 * who already works where (same branch, or a task someone else holds) so agents warn instead of colliding.
 */
export function createWorktreeActions(options: {
  persistence: Persistence; connections?: UserConnections; now: () => Date;
  /** The registered spelling of a repository the person may use in their organization, or why not. */
  target: (actor: { id: string; organizationId: string }, repository: string) => Promise<{ repository: string } | { error: string }>;
  /** After a worktree is removed: its build environment goes too. */
  onRemoved?: (actor: TaskActor, path: string) => unknown;
}) {
  const { persistence, connections, now } = options;
  // `remove` takes its own options; the hook is the factory's.
  const { onRemoved } = options;

  /** Entries whose folder is gone (reset, deleted by hand) are forgotten, so a stale entry never blocks anyone. */
  async function registry(organizationId: string) {
    const store = persistence.worktrees.in(organizationId);
    for (const entry of await store.list()) if (!existsSync(entry.path)) await store.remove(entry.id);
    return store;
  }
  const shape = (entry: Awaited<ReturnType<Awaited<ReturnType<typeof registry>>['list']>>[number], actorId: string) => {
    const mine = entry.person.id === actorId;
    return {
      id: entry.id, repository: entry.repository, branch: entry.branch, person: entry.person, task: entry.task?.identifier ?? null, since: entry.createdAt, mine,
      // Only the owner sees where the folder is.
      ...mine ? { path: entry.path } : {},
    };
  };

  return {
    async list(actor: TaskActor) {
      return (await (await registry(actor.organizationId)).list()).map((entry) => shape(entry, actor.id));
    },
    /** The person's own worktrees, each with whether it holds work not yet on GitHub (so removing it can be decided knowingly). */
    async mine(actor: TaskActor) {
      const service = connections?.(actor.id).worktrees;
      const own = (await (await registry(actor.organizationId)).list()).filter((entry) => entry.person.id === actor.id);
      return Promise.all(own.map(async (entry) => {
        const state = await service?.state(entry.path).catch(() => undefined);
        const headSha = await service?.revision?.(entry.path).catch(() => undefined);
        return { ...shape(entry, actor.id), changes: state ? { uncommitted: state.dirty, unpushed: state.unpushed, ...(headSha ? { headSha } : {}) } : null };
      }));
    },
    /** Freeze one owned worktree without mutating, committing or publishing it. */
    async capture(actor: TaskActor, id: string) {
      const entry = await (await registry(actor.organizationId)).get(id);
      if (!entry || entry.person.id !== actor.id) throw new TaskError(404, 'Owned worktree not found');
      const service = connections?.(actor.id).worktrees;
      if (!service?.files || !service.revision) throw new CloneError(503, 'Worktree snapshot is unavailable');
      try {
        const headSha = await service.revision(entry.path);
        const paths = await service.files(entry.path);
        const snapshot = await captureWorktreeSnapshot(entry.path, paths);
        if (await service.revision(entry.path) !== headSha || JSON.stringify(await service.files(entry.path)) !== JSON.stringify(paths)) throw new CloneError(409, 'Worktree changed during snapshot capture');
        return { id, repository: entry.repository, branch: entry.branch, headSha, snapshot };
      } catch (error) {
        if (error instanceof CloneError) throw error;
        throw new CloneError(409, 'Worktree snapshot contains unsupported, sensitive or changing files');
      }
    },

    async create(actor: TaskActor, input: { repository: string; branch: string; base?: string; task?: string; force?: boolean }) {
      const service = connections?.(actor.id).worktrees;
      if (!service) throw new CloneError(503, 'Worktrees are not available on this server.');
      const target = await options.target(actor, input.repository);
      if ('error' in target) throw new CloneError(403, target.error);
      const repository = target.repository;
      const task = input.task ? await persistence.tasks.in(actor.organizationId).byIdentifier(input.task) : undefined;
      const store = await registry(actor.organizationId);
      const entries = await store.list();
      if (entries.some((entry) => entry.person.id === actor.id && entry.repository.toLowerCase() === repository.toLowerCase() && entry.branch === input.branch)) {
        throw new TaskError(409, `You already have a worktree on branch ${input.branch} of ${repository}. Use it instead of opening another.`);
      }
      const conflicts: Conflict[] = [];
      for (const entry of entries) {
        if (entry.person.id === actor.id) continue;
        if (entry.repository.toLowerCase() === repository.toLowerCase() && entry.branch === input.branch) {
          conflicts.push({ kind: 'branch', person: entry.person.name, message: `${entry.person.name} already has a worktree on branch ${input.branch} of ${repository} (since ${entry.createdAt}).` });
        } else if (task && entry.task?.id === task.id) {
          conflicts.push({ kind: 'task', person: entry.person.name, message: `${entry.person.name} already has a worktree for ${task.identifier} (branch ${entry.branch}).` });
        }
      }
      if (task?.assignee && task.assignee.id !== actor.id) {
        conflicts.unshift({ kind: 'task', person: task.assignee.name, message: `${task.identifier} is assigned to ${task.assignee.name}.` });
      }
      if (conflicts.length && !input.force) {
        throw new WorktreeConflict(`${conflicts.map((conflict) => conflict.message).join(' ')} Tell the person you act for and let them decide; open it anyway only with force once they confirm.`, conflicts);
      }
      const organization = (await persistence.organizations.get(actor.organizationId))!.key;
      const made = await service.add({ organization, repository, branch: input.branch, ...input.base ? { base: input.base } : {} });
      const id = made.id;
      await store.add({ id, userId: actor.id, repository: made.repository, branch: made.branch, taskId: task?.id ?? null, path: made.path }, now());
      const entry = (await store.get(id))!;
      return { ...shape(entry, actor.id), base: made.base, origin: made.origin, existsOnRemote: made.existsOnRemote };
    },

    async remove(actor: TaskActor, id: string, options: { force?: boolean } = {}) {
      const store = await registry(actor.organizationId);
      const entry = await store.get(id);
      if (!entry) throw new TaskError(404, 'Worktree not found');
      if (entry.person.id !== actor.id) {
        // An admin can free the entry of someone else (for example a person who left); their files are never touched.
        if (actor.role !== 'admin') throw new TaskError(403, 'Only the person who opened a worktree can remove it.');
        await store.remove(id);
        return { released: true as const };
      }
      const service = connections?.(actor.id).worktrees;
      if (!service) throw new CloneError(503, 'Worktrees are not available on this server.');
      await service.remove(entry.path, { force: options.force });
      await store.remove(id);
      await onRemoved?.(actor, entry.path);
      return { removed: true as const };
    },
  };
}
export type WorktreeActions = ReturnType<typeof createWorktreeActions>;

const openInput = z.strictObject({
  repository: z.string().min(1).max(200), branch: z.string().min(1).max(200), base: z.string().min(1).max(200).optional(),
  task: z.string().min(1).max(32).optional(), force: z.boolean().optional(),
});

export function registerWorktreeRoutes(server: FastifyInstance, options: {
  actions: WorktreeActions;
  authorize: (request: FastifyRequest, reply: FastifyReply) => Promise<TaskActor | undefined>;
}): void {
  const route = (operation: (request: FastifyRequest, reply: FastifyReply, actor: TaskActor) => unknown) => async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = await options.authorize(request, reply);
    if (!actor) return;
    try { return await operation(request, reply, actor); }
    catch (error) {
      if (error instanceof WorktreeConflict) return reply.code(409).send({ error: error.message, conflicts: error.conflicts });
      if (error instanceof TaskError || error instanceof CloneError) return reply.code(error.statusCode).send({ error: error.message });
      if (error instanceof z.ZodError) return reply.code(400).send({ error: 'Invalid request' });
      throw error;
    }
  };
  server.get('/api/worktrees', route(async (_request, _reply, actor) => ({ worktrees: await options.actions.list(actor) })));
  server.get('/api/worktrees/mine', route(async (_request, _reply, actor) => ({ worktrees: await options.actions.mine(actor) })));
  server.post('/api/worktrees', route(async (request, reply, actor) => reply.code(201).send({ worktree: await options.actions.create(actor, openInput.parse(request.body)) })));
  server.delete('/api/worktrees/:id', route((request, _reply, actor) => {
    const { id } = z.strictObject({ id: z.string().min(1).max(64) }).parse(request.params);
    const { force } = z.strictObject({ force: z.enum(['true', 'false']).optional() }).parse(request.query);
    return options.actions.remove(actor, id, { force: force === 'true' });
  }));
}
