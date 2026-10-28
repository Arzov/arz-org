import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import {
  COMMENT_MAX_LENGTH, TaskError, closesTask, normalizeTaskLabels, resolveTaskRepository, validateTransition,
  type CreateTaskInput, type PatchTaskInput, type Task, type TaskActor, type TaskComment, type TaskEvent, type TaskPullRequest, type TaskQuery,
} from '../../domain/src/tasks.ts';
import * as schema from './schema.ts';

// `assignee_agent_key` is a retired column kept only as history; tasks are not assigned to agents.
const taskDTO = ({ assigneeAgentKey: _retired, organizationId: _organization, ...row }: typeof schema.task.$inferSelect): Omit<Task, 'assignee'> => ({
  ...row, archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
});
const commentDTO = (row: typeof schema.taskComment.$inferSelect, name: string): TaskComment => ({
  id: row.id, taskId: row.taskId, author: { id: row.authorId, name }, agentKey: row.agentKey, body: row.body,
  createdAt: row.createdAt.toISOString(), editedAt: row.editedAt ? row.editedAt.toISOString() : null,
});
function commentBody(value: string) {
  const body = value.trim();
  if (!body || body.length > COMMENT_MAX_LENGTH) throw new TaskError(400, `A comment needs between 1 and ${COMMENT_MAX_LENGTH} characters`);
  return body;
}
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

  /** Tasks as people see them: with the name of whoever is responsible. */
  function presentAll(rows: (typeof schema.task.$inferSelect)[]): Task[] {
    const ids = [...new Set(rows.flatMap((row) => row.assigneeId ? [row.assigneeId] : []))];
    const names = new Map(ids.length ? db.select({ id: schema.user.id, name: schema.user.name }).from(schema.user).where(inArray(schema.user.id, ids)).all().map((row) => [row.id, row.name]) : []);
    return rows.map((row) => ({ ...taskDTO(row), assignee: row.assigneeId && names.has(row.assigneeId) ? { id: row.assigneeId, name: names.get(row.assigneeId)! } : null }));
  }
  const present = (row: typeof schema.task.$inferSelect): Task => presentAll([row])[0]!;
  const authorName = (userId: string) => db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, userId)).get()!.name;
  function ownComment(taskId: string, commentId: string) {
    find(taskId);
    const row = db.select().from(schema.taskComment).where(and(eq(schema.taskComment.id, commentId), eq(schema.taskComment.taskId, taskId))).get();
    if (!row) throw new TaskError(404, 'Comment not found');
    return row;
  }

  /**
   * Who may become responsible: a collaborator takes a free task for themselves or lets go of their own; admins assign any
   * member. Returns the audit note for a change.
   */
  function checkAssignee(next: string | null | undefined, current: string | null, actor: TaskActor): string | undefined {
    if (next === undefined || next === current) return undefined;
    const nameOf = (id: string) => db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, id)).get()?.name ?? 'someone';
    if (next === null) {
      if (actor.role !== 'admin' && current !== actor.id) throw new TaskError(403, 'Only the person responsible or an admin can unassign this task.');
      return 'Unassigned';
    }
    const member = db.select().from(schema.membership).where(and(eq(schema.membership.organizationId, organizationId), eq(schema.membership.userId, next))).get();
    if (!member) throw new TaskError(400, 'Only members of this organization can be responsible for a task.');
    if (actor.role !== 'admin') {
      if (next !== actor.id) throw new TaskError(403, 'You can only take a task for yourself. Ask an admin to assign it to someone else.');
      if (current !== null) throw new TaskError(409, `This task is already assigned to ${nameOf(current)}. Ask them or an admin to hand it over.`);
    }
    return `Assigned to ${nameOf(next)}`;
  }

  /** The organization's label vocabulary, alphabetical. */
  function vocabulary(): string[] {
    return db.select({ name: schema.taskLabel.name }).from(schema.taskLabel).where(eq(schema.taskLabel.organizationId, organizationId)).orderBy(schema.taskLabel.name).all().map((row) => row.name);
  }
  /** Tasks carry only organization labels; labels a task already has (even removed since) may stay. */
  function knownLabels(labels: string[], keep: string[] = []): string[] {
    const allowed = vocabulary();
    const unknown = labels.find((label) => !allowed.includes(label) && !keep.includes(label));
    if (unknown !== undefined) {
      throw new TaskError(400, `"${unknown}" is not an organization label. Ask an admin to add it (Tasks → Configuration). Available: ${allowed.length ? allowed.join(', ') : 'none yet'}`);
    }
    return labels;
  }

  function find(id: string) {
    const row = db.select().from(schema.task).where(and(eq(schema.task.id, id), inOrganization)).get();
    if (!row) throw new TaskError(404, 'Task not found');
    return row;
  }

  return {
    /** The label vocabulary: everyone reads it, administrators change it (the routes enforce that). */
    labels: {
      list: vocabulary,
      add(name: string, actorId: string, now: Date): string[] {
        const [label] = normalizeTaskLabels([name]);
        db.insert(schema.taskLabel).values({ organizationId, name: label!, createdBy: actorId, createdAt: now }).onConflictDoNothing().run();
        return vocabulary();
      },
      remove(name: string): string[] {
        const [label] = normalizeTaskLabels([name]);
        const removed = db.delete(schema.taskLabel).where(and(eq(schema.taskLabel.organizationId, organizationId), eq(schema.taskLabel.name, label!))).run().changes;
        if (!removed) throw new TaskError(404, 'Label not found');
        return vocabulary();
      },
    },
    get(id: string): Task { return present(find(id)); },
    byIdentifier(identifier: string): Task {
      const row = db.select().from(schema.task).where(and(eq(schema.task.identifier, identifier), inOrganization)).get();
      if (!row) throw new TaskError(404, 'Task not found');
      return present(row);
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
        input.assigneeId === undefined ? undefined : input.assigneeId === 'none' ? isNull(schema.task.assigneeId) : eq(schema.task.assigneeId, input.assigneeId),
        input.archived ? isNotNull(schema.task.archivedAt) : isNull(schema.task.archivedAt),
        label === undefined ? undefined : sql`EXISTS (SELECT 1 FROM json_each(${schema.task.labels}) WHERE json_each.value = ${label})`,
        input.search === undefined ? undefined : or(
          sql`${schema.task.title} LIKE ${pattern} ESCAPE ${'\\'}`,
          sql`${schema.task.description} LIKE ${pattern} ESCAPE ${'\\'}`,
          sql`${schema.task.identifier} LIKE ${pattern} ESCAPE ${'\\'}`,
        ),
      );
      return sqlite.transaction(() => ({
        tasks: presentAll(db.select().from(schema.task).where(where)
          .orderBy(desc(schema.task.createdAt), sql`task.rowid DESC`).limit(input.limit).offset(input.offset).all()),
        total: db.select({ total: count() }).from(schema.task).where(where).get()!.total,
      }))();
    },
    create(input: CreateTaskInput, actor: TaskActor, now: Date): Task {
      return sqlite.transaction(() => {
        references(input.projectKey);
        const repositories = repositoriesFor(input.projectKey, input.repositories) ?? [];
        const labels = knownLabels(normalizeTaskLabels(input.labels === undefined ? [] : input.labels));
        const pullRequests = pullRequestsFor(input.projectKey, input.pullRequests === undefined ? [] : input.pullRequests, repositories);
        checkAssignee(input.assigneeId, null, actor);
        const project = db.update(schema.taskProject).set({ counter: sql`${schema.taskProject.counter} + 1` })
          .where(and(eq(schema.taskProject.organizationId, organizationId), eq(schema.taskProject.key, input.projectKey))).returning().get();
        if (!project) throw new TaskError(400, 'Unknown project');
        const row = db.insert(schema.task).values({
          id: randomUUID(), organizationId, identifier: `${project.prefix}-${project.counter}`, title: input.title,
          description: input.description ?? '', projectKey: input.projectKey,
          priority: input.priority ?? 'medium', assigneeId: input.assigneeId ?? null,
          targetDate: input.targetDate ?? null, repositories, labels, pullRequests, status: input.status ?? 'backlog',
          resolution: input.status === 'done' ? input.resolution ?? null : null, version: 1, createdBy: actor.id, createdAt: now, updatedAt: now,
        }).returning().get()!;
        db.insert(schema.taskEvent).values({
          id: randomUUID(), taskId: row.id, actorId: actor.id, agentKey: actor.agentKey ?? null, action: 'created', fromStatus: null,
          toStatus: row.status, version: row.version, createdAt: now,
        }).run();
        return present(row);
      }).immediate();
    },
    patch(id: string, input: PatchTaskInput, actor: TaskActor, now: Date): Task {
      return sqlite.transaction(() => {
        const current = find(id);
        if (current.version !== input.version) throw new TaskError(409, 'Task version conflict');
        if (current.archivedAt) throw new TaskError(409, 'Restore the task before editing it');
        if (input.status !== undefined) {
          validateTransition({ from: current.status, to: input.status, confirmation: input.confirmation, resolution: input.resolution });
        }
        const closing = input.status !== undefined && input.status !== current.status && closesTask(input.status);
        if (input.resolution !== undefined && !closing) throw new TaskError(400, 'A resolution is only recorded when closing or cancelling');
        const repositories = repositoriesFor(current.projectKey, input.repositories, current.repositories);
        const labels = input.labels === undefined ? undefined : knownLabels(normalizeTaskLabels(input.labels), current.labels);
        const pullRequests = input.pullRequests === undefined && repositories === undefined ? undefined
          : pullRequestsFor(current.projectKey, input.pullRequests === undefined ? current.pullRequests : input.pullRequests, repositories ?? current.repositories, current.pullRequests, current.repositories);
        const assigneeNote = checkAssignee(input.assigneeId, current.assigneeId, actor);
        const hasChanges = (['title', 'description', 'priority', 'targetDate', 'status'] as const)
          .some((field) => input[field] !== undefined && input[field] !== current[field])
          || (repositories !== undefined && JSON.stringify(repositories) !== JSON.stringify(current.repositories))
          || (labels !== undefined && JSON.stringify(labels) !== JSON.stringify(current.labels))
          || assigneeNote !== undefined
          || (pullRequests !== undefined && JSON.stringify(pullRequests) !== JSON.stringify(current.pullRequests));
        if (!hasChanges) throw new TaskError(400, 'Task patch has no effective changes');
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
          fromStatus: current.status, toStatus: row.status, version: row.version, note: closing ? row.resolution : assigneeNote ?? null, createdAt: now,
        }).run();
        return present(row);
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
        return present(row);
      }).immediate();
    },
    /** Permanent deletion of the task and its activity; identifiers are never reused. */
    remove(id: string) {
      sqlite.transaction(() => {
        find(id);
        db.delete(schema.taskEvent).where(eq(schema.taskEvent.taskId, id)).run();
        db.delete(schema.taskComment).where(eq(schema.taskComment.taskId, id)).run();
        db.delete(schema.task).where(eq(schema.task.id, id)).run();
      }).immediate();
    },
    /** Observations on a task, oldest first. */
    comments(id: string): TaskComment[] {
      find(id);
      return db.select({ comment: schema.taskComment, name: schema.user.name }).from(schema.taskComment)
        .innerJoin(schema.user, eq(schema.user.id, schema.taskComment.authorId))
        .where(eq(schema.taskComment.taskId, id)).orderBy(asc(schema.taskComment.createdAt), asc(schema.taskComment.id)).all()
        .map(({ comment, name }) => commentDTO(comment, name));
    },
    comment(id: string, body: string, actor: TaskActor, now: Date): TaskComment {
      if (find(id).archivedAt) throw new TaskError(409, 'Restore the task before commenting on it');
      const row = db.insert(schema.taskComment).values({ id: randomUUID(), taskId: id, authorId: actor.id, agentKey: actor.agentKey ?? null, body: commentBody(body), createdAt: now }).returning().get();
      return commentDTO(row, authorName(actor.id));
    },
    /** Only the author rewrites their own words. */
    editComment(id: string, commentId: string, body: string, actor: TaskActor, now: Date): TaskComment {
      const current = ownComment(id, commentId);
      if (current.authorId !== actor.id) throw new TaskError(403, 'Only the author can edit a comment');
      const row = db.update(schema.taskComment).set({ body: commentBody(body), editedAt: now }).where(eq(schema.taskComment.id, commentId)).returning().get()!;
      return commentDTO(row, authorName(row.authorId));
    },
    /** The author, or an admin moderating, removes a comment. */
    removeComment(id: string, commentId: string, actor: TaskActor) {
      const current = ownComment(id, commentId);
      if (current.authorId !== actor.id && actor.role !== 'admin') throw new TaskError(403, 'Only the author or an admin can delete a comment');
      db.delete(schema.taskComment).where(eq(schema.taskComment.id, commentId)).run();
    },
    events(id: string): TaskEvent[] {
      find(id);
      // Version is the committed chronological order, even if the wall clock moves backwards.
      return db.select().from(schema.taskEvent).where(eq(schema.taskEvent.taskId, id)).orderBy(asc(schema.taskEvent.version)).all().map(eventDTO);
    },
  };
  }

  return { initializeCatalog, in: scoped };
}
