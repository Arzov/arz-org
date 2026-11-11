import { existsSync } from 'node:fs';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { TaskError, type TaskActor } from '../../../packages/domain/src/tasks.ts';
import type { openPersistence } from '../../../packages/persistence/src/index.ts';
import { CloneError } from '../../../packages/runner/src/clones.ts';
import type { UserConnections } from './connections.ts';
import { captureWorktreeSnapshot } from './local-worktree-snapshot.ts';
import { MAX_PREVIEW_BYTES, MAX_IMAGE_BYTES, imageExtension, SECRET_NAME, previewBytes } from './file-preview.ts';
import { decorateGitTree, type GitTreeEntry } from '../../../packages/domain/src/file-changes.ts';

type Persistence = Awaited<ReturnType<typeof openPersistence>>;
export interface Conflict { kind: 'branch' | 'task'; person: string; message: string }

const MAX_TREE_ENTRIES = 2000;

/** Resolve a relative path inside one worktree and refuse anything that escapes it. */
function inside(root: string, relative: string): string {
  if (typeof relative !== 'string' || relative.includes('\0')) throw new TaskError(400, 'Invalid path');
  const base = resolve(root);
  if (relative.split(/[\\/]/).includes('.git')) throw new TaskError(404, 'Not found');
  const target = resolve(base, relative || '.');
  if (target !== base && !target.startsWith(base + sep)) throw new TaskError(400, 'Invalid path');
  return target;
}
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

  async function ownedEntry(actor: TaskActor, id: string) {
    const store = await registry(actor.organizationId);
    const entry = await store.get(id);
    if (!entry || entry.person.id !== actor.id) throw new TaskError(404, 'Owned worktree not found');
    return entry;
  }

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
    /** One directory of an owned worktree, with Git state per entry, for the Chat file explorer. */
    async tree(actor: TaskActor, id: string, relative = '') {
      const entry = await ownedEntry(actor, id);
      const target = inside(entry.path, relative);
      const service = connections?.(actor.id).worktrees;
      let changesError: string | null = null;
      const changes = await service?.browserChanges?.(entry.path).catch(() => { changesError = 'Branch comparison unavailable. Showing pending Git changes only.'; return undefined; });
      const statuses: Record<string, string> = changes?.statuses ?? await service?.status(entry.path) ?? {};
      const prefix = relative.replace(/^\/+|\/+$/g, '');
      const info = await lstat(target).catch(() => undefined);
      const removedFolder = !info && Object.entries(statuses).some(([path, state]) => state === 'deleted' && path.startsWith(prefix + '/'));
      if ((!info || !info.isDirectory()) && !removedFolder) throw new TaskError(404, 'Folder not found');
      const dirents = removedFolder ? [] : await readdir(target, { withFileTypes: true });
      const entries: GitTreeEntry[] = [];
      for (const dirent of dirents) {
        if (dirent.name === '.git') continue;
        if (entries.length >= MAX_TREE_ENTRIES) break;
        const child = prefix ? prefix + '/' + dirent.name : dirent.name;
        const stats = await lstat(inside(entry.path, child)).catch(() => undefined);
        const type = stats?.isDirectory() ? 'dir' : stats?.isSymbolicLink() ? 'symlink' : stats?.isFile() ? 'file' : 'other';
        entries.push({ name: dirent.name, path: child, type, size: type === 'file' ? stats?.size ?? 0 : null,
          status: statuses[child] ?? null, sensitive: type === 'file' && SECRET_NAME.test(dirent.name) });
      }
      const decorated = decorateGitTree(entries, statuses, prefix).map(child => ({ ...child, sensitive: child.sensitive || SECRET_NAME.test(child.name) }));
      return { path: prefix, entries: decorated.slice(0, MAX_TREE_ENTRIES), truncated: dirents.length > MAX_TREE_ENTRIES || decorated.length > MAX_TREE_ENTRIES,
        comparison: changes ? { base: changes.base, reference: changes.reference } : null, changesError };
    },
    async diff(actor: TaskActor, id: string, relative: string) {
      const entry = await ownedEntry(actor, id);
      inside(entry.path, relative);
      // No symlink traversal, including through a parent of a new/untracked file.
      const parts = relative.split('/');
      for (let index = 1; index <= parts.length; index++) {
        const info = await lstat(inside(entry.path, parts.slice(0, index).join('/'))).catch(() => undefined);
        if (info?.isSymbolicLink()) throw new TaskError(409, 'Symbolic links cannot be previewed');
        if (index === parts.length && info && !info.isFile()) throw new TaskError(409, 'That path is not a file');
      }
      const service = connections?.(actor.id).worktrees;
      if (!service?.diff) throw new CloneError(503, 'Git diffs are unavailable');
      return { ...await service.diff(entry.path, relative), sensitive: SECRET_NAME.test(parts.at(-1) ?? '') };
    },
    /** Read owned text or bounded images; SVG is embedded only in the browser's inert image context. */
    async file(actor: TaskActor, id: string, relative: string) {
      const entry = await ownedEntry(actor, id);
      if (!relative) throw new TaskError(400, 'A file path is required');
      const target = inside(entry.path, relative);
      const info = await lstat(target).catch(() => undefined);
      if (!info) throw new TaskError(404, 'File not found');
      if (info.isSymbolicLink()) throw new TaskError(409, 'Symbolic links cannot be previewed');
      if (!info.isFile()) throw new TaskError(409, 'That path is not a file');
      const image = imageExtension.test(relative);
      if (info.size > (image ? MAX_IMAGE_BYTES : MAX_PREVIEW_BYTES)) throw new TaskError(409, image ? 'Image is larger than 10 MB to preview' : 'File is larger than 512 KB to preview');
      const bytes = await readFile(target);
      if (bytes.length > (image ? MAX_IMAGE_BYTES : MAX_PREVIEW_BYTES)) throw new TaskError(409, 'File changed or exceeds preview limit');
      const preview = previewBytes(bytes, relative, info.size);
      if (preview.kind === 'image') return preview;
      const { kind: _kind, ...text } = preview;
      return text;
    },
    /** Freeze one owned worktree without mutating, committing or publishing it. */
    async capture(actor: TaskActor, id: string) {
      const entry = await (await registry(actor.organizationId)).get(id);
      if (!entry || entry.person.id !== actor.id) throw new TaskError(404, 'Owned worktree not found');
      const service = connections?.(actor.id).worktrees;
      if (!service?.files || !service.revision) throw new CloneError(503, 'Worktree snapshot is unavailable');
      try {
        const headSha = await service.revision(entry.path);
        // Only what changed since the published commit travels; the person's computer clones that commit and applies it.
        // A service that cannot list changes falls back to the whole tree, within the same file limits.
        const listed = service.changes ? await service.changes(entry.path) : undefined;
        const paths = listed?.files ?? await service.files(entry.path);
        const snapshot = await captureWorktreeSnapshot(entry.path, paths, listed ? { base: listed.base, deleted: listed.deleted } : undefined);
        const again = service.changes ? await service.changes(entry.path) : undefined;
        if (await service.revision(entry.path) !== headSha || JSON.stringify(again ? [again.base, again.files, again.deleted] : await service.files(entry.path)) !== JSON.stringify(listed ? [listed.base, listed.files, listed.deleted] : paths)) throw new CloneError(409, 'Worktree changed during snapshot capture');
        return { id, repository: entry.repository, branch: entry.branch, headSha, snapshot };
      } catch (error) {
        if (error instanceof CloneError) throw error;
        // Say what was refused (a path, a size, a count): the person can fix it; the contents are never in the message.
        const reason = error instanceof Error && /^(Sensitive snapshot path|Snapshot )/.test(error.message) ? `: ${error.message}` : '';
        throw new CloneError(409, `Worktree snapshot contains unsupported, sensitive or changing files${reason}`);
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
  server.get('/api/worktrees/:id/tree', route((request, _reply, actor) => {
    const { id } = z.strictObject({ id: z.string().min(1).max(64) }).parse(request.params);
    const { path } = z.strictObject({ path: z.string().max(2048).optional() }).parse(request.query);
    return options.actions.tree(actor, id, path ?? '');
  }));
  server.get('/api/worktrees/:id/file', route((request, _reply, actor) => {
    const { id } = z.strictObject({ id: z.string().min(1).max(64) }).parse(request.params);
    const { path } = z.strictObject({ path: z.string().min(1).max(2048) }).parse(request.query);
    return options.actions.file(actor, id, path);
  }));
  server.get('/api/worktrees/:id/diff', route((request, _reply, actor) => {
    const { id } = z.strictObject({ id: z.string().min(1).max(64) }).parse(request.params);
    const { path } = z.strictObject({ path: z.string().min(1).max(2048) }).parse(request.query);
    return options.actions.diff(actor, id, path);
  }));
  server.post('/api/worktrees', route(async (request, reply, actor) => reply.code(201).send({ worktree: await options.actions.create(actor, openInput.parse(request.body)) })));
  server.delete('/api/worktrees/:id', route((request, _reply, actor) => {
    const { id } = z.strictObject({ id: z.string().min(1).max(64) }).parse(request.params);
    const { force } = z.strictObject({ force: z.enum(['true', 'false']).optional() }).parse(request.query);
    return options.actions.remove(actor, id, { force: force === 'true' });
  }));
}
