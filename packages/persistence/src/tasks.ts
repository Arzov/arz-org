import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { and, asc, count, desc, eq, or, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type { SeedConfiguration } from '../../configuration/src/index.ts';
import {
  TaskError, validateTransition,
  type CreateTaskInput, type PatchTaskInput, type Task, type TaskActor, type TaskEvent, type TaskQuery,
} from '../../domain/src/tasks.ts';
import * as schema from './schema.ts';

const taskDTO = (row: typeof schema.task.$inferSelect): Task => ({
  ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
});
const eventDTO = (row: typeof schema.taskEvent.$inferSelect): TaskEvent => ({ ...row, createdAt: row.createdAt.toISOString() });

export function createTaskStore(sqlite: Database.Database, db: BetterSQLite3Database<typeof schema>, catalog: () => SeedConfiguration) {
  function references(projectKey?: string, assigneeAgentKey?: string | null, allowHistorical = false) {
    const current = catalog();
    if (projectKey !== undefined && !current.projects.some((project) => project.key === projectKey)) {
      throw new TaskError(400, 'Unknown project');
    }
    if (assigneeAgentKey != null && !current.agents.some((agent) => agent.key === assigneeAgentKey)
      && !(allowHistorical && db.select({ key: schema.taskAgent.key }).from(schema.taskAgent)
        .where(eq(schema.taskAgent.key, assigneeAgentKey)).get())) {
      throw new TaskError(400, 'Unknown agent');
    }
  }

  function find(id: string) {
    const row = db.select().from(schema.task).where(eq(schema.task.id, id)).get();
    if (!row) throw new TaskError(404, 'Task not found');
    return row;
  }

  return {
    initializeCatalog() {
      sqlite.transaction(() => {
        const current = catalog();
        for (const project of current.projects) {
          db.insert(schema.taskProject).values({ key: project.key, acronym: project.acronym }).onConflictDoNothing().run();
        }
        for (const agent of current.agents) db.insert(schema.taskAgent).values({ key: agent.key }).onConflictDoNothing().run();
      }).immediate();
    },
    get(id: string): Task { return taskDTO(find(id)); },
    list(input: TaskQuery): { tasks: Task[]; total: number } {
      // Retired references remain queryable, but create/patch still require active agents.
      references(input.projectKey, input.assigneeAgentKey, true);
      // Escape the escape character as well as SQL wildcard characters: search is literal.
      const pattern = `%${(input.search ?? '').replace(/[\\%_]/g, '\\$&')}%`;
      const where = and(
        input.projectKey === undefined ? undefined : eq(schema.task.projectKey, input.projectKey),
        input.status === undefined ? undefined : eq(schema.task.status, input.status),
        input.assigneeAgentKey === undefined ? undefined : eq(schema.task.assigneeAgentKey, input.assigneeAgentKey),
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
        references(input.projectKey, input.assigneeAgentKey);
        const project = db.update(schema.taskProject).set({ counter: sql`${schema.taskProject.counter} + 1` })
          .where(eq(schema.taskProject.key, input.projectKey)).returning().get();
        if (!project) throw new TaskError(400, 'Unknown project');
        const row = db.insert(schema.task).values({
          id: randomUUID(), identifier: `${project.acronym}-${project.counter}`, title: input.title,
          description: input.description ?? '', projectKey: input.projectKey, assigneeAgentKey: input.assigneeAgentKey ?? null,
          priority: input.priority ?? 'medium', status: 'backlog', version: 1, createdBy: actor.id, createdAt: now, updatedAt: now,
        }).returning().get()!;
        db.insert(schema.taskEvent).values({
          id: randomUUID(), taskId: row.id, actorId: actor.id, action: 'created', fromStatus: null,
          toStatus: row.status, version: row.version, createdAt: now,
        }).run();
        return taskDTO(row);
      }).immediate();
    },
    patch(id: string, input: PatchTaskInput, actor: TaskActor, now: Date): Task {
      return sqlite.transaction(() => {
        const current = find(id);
        if (current.version !== input.version) throw new TaskError(409, 'Task version conflict');
        if (input.status !== undefined) {
          validateTransition({ from: current.status, to: input.status, role: actor.role, confirmation: input.confirmation });
        }
        const hasChanges = (['title', 'description', 'assigneeAgentKey', 'priority', 'status'] as const)
          .some((field) => input[field] !== undefined && input[field] !== current[field]);
        if (!hasChanges) throw new TaskError(400, 'Task patch has no effective changes');
        if (actor.role !== 'admin' && (current.status === 'done' || current.status === 'cancelled')) {
          throw new TaskError(403, 'Administrator required to edit terminal work');
        }
        references(undefined, input.assigneeAgentKey);
        const { version, confirmation: _confirmation, ...changes } = input;
        const row = db.update(schema.task).set({ ...changes, version: version + 1, updatedAt: now })
          .where(and(eq(schema.task.id, id), eq(schema.task.version, version))).returning().get();
        if (!row) throw new TaskError(409, 'Task version conflict');
        db.insert(schema.taskEvent).values({
          id: randomUUID(), taskId: id, actorId: actor.id, action: input.status === undefined ? 'updated' : 'transitioned',
          fromStatus: current.status, toStatus: row.status, version: row.version, createdAt: now,
        }).run();
        return taskDTO(row);
      }).immediate();
    },
    events(id: string): TaskEvent[] {
      find(id);
      // Version is the committed chronological order, even if the wall clock moves backwards.
      return db.select().from(schema.taskEvent).where(eq(schema.taskEvent.taskId, id)).orderBy(asc(schema.taskEvent.version)).all().map(eventDTO);
    },
  };
}
