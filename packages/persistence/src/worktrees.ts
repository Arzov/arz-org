import { and, eq } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.ts';

export interface WorktreeEntry {
  id: string; repository: string; branch: string; path: string; createdAt: string;
  person: { id: string; name: string }; task: { id: string; identifier: string } | null;
}

/** The organization's registry of worktrees: who works on which branch and task, so collisions are warned about. */
export function createWorktreeStore(db: BetterSQLite3Database<typeof schema>) {
  const view = (organizationId: string, id?: string) => db.select({
    id: schema.worktree.id, repository: schema.worktree.repository, branch: schema.worktree.branch, path: schema.worktree.path, createdAt: schema.worktree.createdAt,
    userId: schema.worktree.userId, userName: schema.user.name, taskId: schema.worktree.taskId, taskIdentifier: schema.task.identifier,
  }).from(schema.worktree).innerJoin(schema.user, eq(schema.user.id, schema.worktree.userId)).leftJoin(schema.task, eq(schema.task.id, schema.worktree.taskId))
    .where(id === undefined ? eq(schema.worktree.organizationId, organizationId) : and(eq(schema.worktree.organizationId, organizationId), eq(schema.worktree.id, id)));
  const entry = (row: ReturnType<ReturnType<typeof view>['all']>[number]): WorktreeEntry => ({
    id: row.id, repository: row.repository, branch: row.branch, path: row.path, createdAt: row.createdAt.toISOString(),
    person: { id: row.userId, name: row.userName }, task: row.taskId && row.taskIdentifier ? { id: row.taskId, identifier: row.taskIdentifier } : null,
  });
  return {
    in(organizationId: string) {
      return {
        list: (): WorktreeEntry[] => view(organizationId).orderBy(schema.worktree.createdAt).all().map(entry),
        get: (id: string): WorktreeEntry | undefined => { const row = view(organizationId, id).get(); return row && entry(row); },
        add(row: { id: string; userId: string; repository: string; branch: string; taskId: string | null; path: string }, now: Date) {
          db.insert(schema.worktree).values({ ...row, organizationId, createdAt: now }).run();
        },
        remove: (id: string) => db.delete(schema.worktree).where(and(eq(schema.worktree.organizationId, organizationId), eq(schema.worktree.id, id))).run().changes === 1,
      };
    },
  };
}
