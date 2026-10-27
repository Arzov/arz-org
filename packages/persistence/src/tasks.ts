import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { and, asc, count, desc, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import {
  TaskError, closesTask, normalizeTaskLabels, resolveTaskRepository, validateTransition,
  type CreateTaskInput, type PatchTaskInput, type Task, type TaskActor, type TaskEvent, type TaskPullRequest, type TaskQuery,
} from '../../domain/src/tasks.ts';
import * as schema from './schema.ts';

// `assignee_agent_key` is a retired column kept only as history; tasks are not assigned to agents.
const taskDTO = ({ assigneeAgentKey: _retired, organizationId: _organization, ...row }: typeof schema.task.$inferSelect): Task => ({
  ...row, archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
});
const eventDTO = (row: typeof schema.taskEvent.$inferSelect): TaskEvent => ({ ...row, createdAt: row.createdAt.toISOString() });

/** The reserved system scope: tasks about the organization and the app itself (skills, agents, connectors, publishing). */
export const SYSTEM_PROJECT = { key: 'ORG', prefix: 'ORG' } as const;

export function createTaskStore(sqlite: Database.Database, db: BetterSQLite3Database<typeof schema>) {
  /** Every organization has the reserved system scope. */
  function initializeCatalog(organizationId?: string) {
    sqlite.transaction(() => {
      const organizations = organizationId ? [organizationId] : db.select({ id: schema.organization.id }).from(schema.organization).all().map((row) => row.id);
      for (const id of organizations) {
        db.insert(schema.taskProject).values({ organizationId: id, key: SYSTEM_PROJECT.key, prefix: SYSTEM_PROJECT.prefix, system: true, name: 'Organization', description: 'Changes to the organization and the app itself.' }).onConflictDoNothing().run();
      }
    }).immediate();
  }
  /** Notified inside the closing transaction (skill publications are decided by closing their task). */
  let onClosed: (organizationId: string, taskId: string, status: 'done' | 'cancelled', now: Date) => void = () => undefined;

  /** The task store for one organization: every read and write stays inside it. */
  function scoped(organizationId: string) {
  const inOrganization = eq(schema.task.organizationId, organizationId);
  function references(projectKey?: string) {
    if (projectKey === undefined) return;
    const project = db.select().from(schema.taskProject)
      .where(and(eq(schema.taskProject.organizationId, organizationId), eq(schema.taskProject.key, projectKey))).get();
    if (!project) throw new TaskError(400, 'Unknown project');
  }

  function registeredFor(projectKey: string) {
    return db.select({ github: schema.repository.github }).from(schema.repository)
      .where(and(eq(schema.repository.organizationId, organizationId),
        projectKey === SYSTEM_PROJECT.key ? undefined : eq(schema.repository.projectKey, projectKey))).all().map((row) => row.github);
  }

  /** Canonical project identities (organization union for ORG), preserving verbatim stranded references. */
  function repositoriesFor(projectKey: string, names: string[] | undefined, historical: string[] = []) {
    if (names === undefined) return undefined;
    if (!Array.isArray(names) || names.length > 20) throw new TaskError(400, 'At most 20 repositories are allowed');
    const registered = registeredFor(projectKey);
    const result: string[] = [];
    for (const name of names) {
      const old = typeof name === 'string' ? historical.find((entry) => entry.toLowerCase() === name.toLowerCase()) : undefined;
      const canonical = resolveTaskRepository(name, registered) ?? old;
      if (!canonical) throw new TaskError(400, 'Repository is not registered or is ambiguous for this project');
      if (!result.some((old) => old.toLowerCase() === canonical.toLowerCase())) result.push(canonical);
    }
    return result;
  }

  function pullRequestsFor(projectKey: string, refs: TaskPullRequest[], repositories: string[], historical: TaskPullRequest[] = [], previousRepositories: string[] = []) {
    if (!Array.isArray(refs) || refs.length > 20) throw new TaskError(400, 'At most 20 pull requests are allowed');
    const registered = registeredFor(projectKey);
    const identity = (name: string) => (resolveTaskRepository(name, registered) ?? name).toLowerCase();
    const result: TaskPullRequest[] = [];
    for (const ref of refs) {
      if (!ref || typeof ref.repository !== 'string' || !ref.repository.includes('/') || !Number.isSafeInteger(ref.number) || ref.number < 1) {
        throw new TaskError(400, 'Pull requests require a full repository identity and a positive safe integer');
      }
      const existing = historical.find((old) => old.repository.toLowerCase() === ref.repository.toLowerCase() && old.number === ref.number);
      const repository = resolveTaskRepository(ref.repository, registered) ?? existing?.repository;
      if (!repository) throw new TaskError(400, 'Pull request repository is not registered for this project');
      const attached = repositories.some((name) => identity(name) === identity(repository));
      const wasAttached = previousRepositories.some((name) => identity(name) === identity(repository));
      if (!attached && (!existing || wasAttached)) throw new TaskError(400, 'Attach the pull request repository or remove its dependent references');
      if (!result.some((old) => old.repository.toLowerCase() === repository.toLowerCase() && old.number === ref.number)) result.push({ repository, number: ref.number });
    }
    return result;
  }

  function find(id: string) {
    const row = db.select().from(schema.task).where(and(eq(schema.task.id, id), inOrganization)).get();
    if (!row) throw new TaskError(404, 'Task not found');
    return row;
  }

  return {
    get(id: string): Task { return taskDTO(find(id)); },
    byIdentifier(identifier: string): Task {
      const row = db.select().from(schema.task).where(and(eq(schema.task.identifier, identifier), inOrganization)).get();
      if (!row) throw new TaskError(404, 'Task not found');
      return taskDTO(row);
    },
    list(input: TaskQuery): { tasks: Task[]; total: number } {
      // Retired references remain queryable, but create/patch still require active agents.
      references(input.projectKey);
      // Escape the escape character as well as SQL wildcard characters: search is literal.
      const pattern = `%${(input.search ?? '').replace(/[\\%_]/g, '\\$&')}%`;
      const label = input.label === undefined ? undefined : normalizeTaskLabels([input.label])[0]!;
      const where = and(
        inOrganization,
        input.projectKey === undefined ? undefined : eq(schema.task.projectKey, input.projectKey),
        input.status === undefined ? undefined : eq(schema.task.status, input.status),
        input.archived ? isNotNull(schema.task.archivedAt) : isNull(schema.task.archivedAt),
        input.type === undefined ? undefined : eq(schema.task.type, input.type),
        input.department === undefined ? undefined : eq(schema.task.department, input.department),
        label === undefined ? undefined : sql`EXISTS (SELECT 1 FROM json_each(${schema.task.labels}) WHERE json_each.value = ${label})`,
        input.search === undefined ? undefined : or(
          sql`${schema.task.title} LIKE ${pattern} ESCAPE ${'\\'}`,
          sql`${schema.task.description} LIKE ${pattern} ESCAPE ${'\\'}`,
          sql`${schema.task.identifier} LIKE ${pattern} ESCAPE ${'\\'}`,
        ),
      );
      return sqlite.transaction(() => ({
        tasks: db.select().from(schema.task).where(where)
          .orderBy(desc(schema.task.createdAt), sql`task.rowid DESC`).limit(input.limit).offset(input.offset).all().map(taskDTO),
        total: db.select({ total: count() }).from(schema.task).where(where).get()!.total,
      }))();
    },
    create(input: CreateTaskInput, actor: TaskActor, now: Date): Task {
      return sqlite.transaction(() => {
        references(input.projectKey);
        const repositories = repositoriesFor(input.projectKey, input.repositories) ?? [];
        const labels = normalizeTaskLabels(input.labels === undefined ? [] : input.labels);
        const pullRequests = pullRequestsFor(input.projectKey, input.pullRequests === undefined ? [] : input.pullRequests, repositories);
        const project = db.update(schema.taskProject).set({ counter: sql`${schema.taskProject.counter} + 1` })
          .where(and(eq(schema.taskProject.organizationId, organizationId), eq(schema.taskProject.key, input.projectKey))).returning().get();
        if (!project) throw new TaskError(400, 'Unknown project');
        const row = db.insert(schema.task).values({
          id: randomUUID(), organizationId, identifier: `${project.prefix}-${project.counter}`, title: input.title,
          description: input.description ?? '', projectKey: input.projectKey,
          priority: input.priority ?? 'medium', type: input.type ?? 'task', department: input.department ?? null,
          targetDate: input.targetDate ?? null, repositories, labels, pullRequests, status: input.status ?? 'backlog',
          resolution: input.status === 'done' ? input.resolution ?? null : null, version: 1, createdBy: actor.id, createdAt: now, updatedAt: now,
        }).returning().get()!;
        db.insert(schema.taskEvent).values({
          id: randomUUID(), taskId: row.id, actorId: actor.id, agentKey: actor.agentKey ?? null, action: 'created', fromStatus: null,
          toStatus: row.status, version: row.version, createdAt: now,
        }).run();
        return taskDTO(row);
      }).immediate();
    },
    patch(id: string, input: PatchTaskInput, actor: TaskActor, now: Date): Task {
      return sqlite.transaction(() => {
        const current = find(id);
        if (current.version !== input.version) throw new TaskError(409, 'Task version conflict');
        if (current.archivedAt) throw new TaskError(409, 'Restore the task before editing it');
        if (input.status !== undefined) {
          validateTransition({ from: current.status, to: input.status, role: actor.role, confirmation: input.confirmation, resolution: input.resolution });
        }
        const closing = input.status !== undefined && input.status !== current.status && closesTask(input.status);
        if (input.resolution !== undefined && !closing) throw new TaskError(400, 'A resolution is only recorded when closing or cancelling');
        const repositories = repositoriesFor(current.projectKey, input.repositories, current.repositories);
        const labels = input.labels === undefined ? undefined : normalizeTaskLabels(input.labels);
        const pullRequests = input.pullRequests === undefined && repositories === undefined ? undefined
          : pullRequestsFor(current.projectKey, input.pullRequests === undefined ? current.pullRequests : input.pullRequests, repositories ?? current.repositories, current.pullRequests, current.repositories);
        const hasChanges = (['title', 'description', 'priority', 'type', 'department', 'targetDate', 'status'] as const)
          .some((field) => input[field] !== undefined && input[field] !== current[field])
          || (repositories !== undefined && JSON.stringify(repositories) !== JSON.stringify(current.repositories))
          || (labels !== undefined && JSON.stringify(labels) !== JSON.stringify(current.labels))
          || (pullRequests !== undefined && JSON.stringify(pullRequests) !== JSON.stringify(current.pullRequests));
        if (!hasChanges) throw new TaskError(400, 'Task patch has no effective changes');
        if (actor.role !== 'admin' && (current.status === 'done' || current.status === 'cancelled')) {
          throw new TaskError(403, 'Administrator required to edit terminal work');
        }
        const { version, confirmation: _confirmation, resolution, ...changes } = input;
        const reopening = input.status !== undefined && closesTask(current.status) && !closesTask(input.status);
        const outcome = closing ? { resolution: resolution!.trim() } : reopening ? { resolution: null } : {};
        const row = db.update(schema.task).set({ ...changes,
          ...repositories !== undefined ? { repositories } : {}, ...labels !== undefined ? { labels } : {},
          ...pullRequests !== undefined ? { pullRequests } : {}, ...outcome, version: version + 1, updatedAt: now })
          .where(and(eq(schema.task.id, id), eq(schema.task.version, version))).returning().get();
        if (!row) throw new TaskError(409, 'Task version conflict');
        db.insert(schema.taskEvent).values({
          id: randomUUID(), taskId: id, actorId: actor.id, agentKey: actor.agentKey ?? null, action: input.status === undefined ? 'updated' : 'transitioned',
          fromStatus: current.status, toStatus: row.status, version: row.version, note: closing ? row.resolution : null, createdAt: now,
        }).run();
        if (closing) onClosed(organizationId, id, row.status as 'done' | 'cancelled', now);
        return taskDTO(row);
      }).immediate();
    },
    /** Archive (or restore) with an audited event; the task keeps its identifier and history. */
    setArchived(id: string, archived: boolean, version: number, actor: TaskActor, now: Date): Task {
      return sqlite.transaction(() => {
        const current = find(id);
        if (current.version !== version) throw new TaskError(409, 'Task version conflict');
        if (!!current.archivedAt === archived) throw new TaskError(409, archived ? 'Task is already archived' : 'Task is not archived');
        const row = db.update(schema.task).set({ archivedAt: archived ? now : null, version: version + 1, updatedAt: now })
          .where(and(eq(schema.task.id, id), eq(schema.task.version, version))).returning().get()!;
        db.insert(schema.taskEvent).values({
          id: randomUUID(), taskId: id, actorId: actor.id, agentKey: actor.agentKey ?? null, action: 'updated',
          fromStatus: current.status, toStatus: row.status, version: row.version, note: archived ? 'Archived' : 'Restored', createdAt: now,
        }).run();
        return taskDTO(row);
      }).immediate();
    },
    /** Permanent deletion of the task and its activity; identifiers are never reused. */
    remove(id: string) {
      sqlite.transaction(() => {
        find(id);
        if (db.select({ id: schema.skillPublication.id }).from(schema.skillPublication).where(and(
          eq(schema.skillPublication.organizationId, organizationId), eq(schema.skillPublication.taskId, id), eq(schema.skillPublication.status, 'pending'),
        )).get()) throw new TaskError(409, 'Cancel or approve the pending publication before deleting its task');
        db.delete(schema.taskEvent).where(eq(schema.taskEvent.taskId, id)).run();
        db.delete(schema.task).where(eq(schema.task.id, id)).run();
      }).immediate();
    },
    events(id: string): TaskEvent[] {
      find(id);
      // Version is the committed chronological order, even if the wall clock moves backwards.
      return db.select().from(schema.taskEvent).where(eq(schema.taskEvent.taskId, id)).orderBy(asc(schema.taskEvent.version)).all().map(eventDTO);
    },
  };
  }

  return { initializeCatalog, in: scoped, onClosed(listener: typeof onClosed) { onClosed = listener; } };
}
