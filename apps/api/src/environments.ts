import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { TaskError, type TaskActor } from '../../../packages/domain/src/tasks.ts';
import type { openPersistence } from '../../../packages/persistence/src/index.ts';
import { WorkspaceUnavailable, type WorkspaceClient } from '../../../packages/workspace/src/client.ts';

type Persistence = Awaited<ReturnType<typeof openPersistence>>;

/**
 * What an agent does with a worktree's environment, through the workspace: the worktree must be one the person opened in
 * this organization, and the workspace double-checks it is theirs. The app installs nothing itself.
 */
export function createEnvironmentActions(options: { persistence: Persistence; workspace?: WorkspaceClient; workspacesRoot?: string }) {
  const { persistence } = options;
  function client() {
    if (!options.workspace) throw new WorkspaceUnavailable(503, 'The workspace is not running on this server.');
    return options.workspace;
  }
  const owner = async (actor: TaskActor) => ({ organization: (await persistence.organizations.get(actor.organizationId))!.key, person: actor.id });
  /** One of the person's own worktrees in the organization's workspace folder. */
  async function worktree(actor: TaskActor, id: string) {
    const entry = await persistence.worktrees.in(actor.organizationId).get(id);
    if (!entry || entry.person.id !== actor.id) throw new TaskError(404, 'Worktree not found');
    if (!options.workspacesRoot || !entry.path.startsWith(`${options.workspacesRoot}/`)) throw new TaskError(409, 'This worktree was opened before workspaces existed. Open a new one with worktree_create to build and test it.');
    return entry.path;
  }
  return {
    up: async (actor: TaskActor, id: string, spec: unknown) => client().up(await owner(actor), await worktree(actor, id), spec),
    exec: async (actor: TaskActor, id: string, command: string, timeoutSeconds?: number, onOutput?: (text: string) => void) => client().exec(await owner(actor), await worktree(actor, id), command, timeoutSeconds ? timeoutSeconds * 1000 : undefined, onOutput),
    list: async (actor: TaskActor) => client().list(await owner(actor)),
    down: async (actor: TaskActor, id: string, remove = false) => client().down(await owner(actor), await worktree(actor, id), remove),
    /** A removed worktree takes its environment with it; a workspace that is not running has nothing to remove. */
    forget: async (actor: TaskActor, path: string) => { await options.workspace?.down(await owner(actor), path, true).catch(() => undefined); },
  };
}
export type EnvironmentActions = ReturnType<typeof createEnvironmentActions>;

/** The person's environments, and stopping one, for the Workspaces page. Starting and running stay with the agent. */
export function registerEnvironmentRoutes(server: FastifyInstance, options: {
  actions: EnvironmentActions;
  authorize: (request: FastifyRequest, reply: FastifyReply) => Promise<TaskActor | undefined>;
}): void {
  const route = (operation: (request: FastifyRequest, actor: TaskActor) => Promise<unknown>) => async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = await options.authorize(request, reply);
    if (!actor) return;
    try { return await operation(request, actor); }
    catch (error) {
      if (error instanceof TaskError || error instanceof WorkspaceUnavailable) return reply.code(error.statusCode).send({ error: error.message });
      if (error instanceof z.ZodError) return reply.code(400).send({ error: 'Invalid request' });
      throw error;
    }
  };
  server.get('/api/environments', route((_request, actor) => options.actions.list(actor)));
  server.post('/api/environments/:id/down', route((request, actor) => {
    const { id } = z.strictObject({ id: z.string().min(1).max(64) }).parse(request.params);
    const { remove } = z.strictObject({ remove: z.boolean().optional() }).parse(request.body ?? {});
    return options.actions.down(actor, id, remove);
  }));
}
