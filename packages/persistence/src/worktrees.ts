import { and, eq } from 'drizzle-orm';
import type { Transactions } from './database.ts';
import * as schema from './schema.ts';

export interface WorktreeEntry {
  id: string; repository: string; branch: string; path: string; createdAt: string;
  person: { id: string; name: string }; task: { id: string; identifier: string } | null;
}

/** The organization's registry of worktrees: who works on which branch and task, so collisions are warned about. */
export function createWorktreeStore(transactions: Transactions) {
  const db = transactions.use;
  const view = (organizationId: string, id?: string) => db().select({
    id: schema.worktree.id, repository: schema.worktree.repository, branch: schema.worktree.branch, path: schema.worktree.path, createdAt: schema.worktree.createdAt,
    userId: schema.worktree.userId, userName: schema.user.name, taskId: schema.worktree.taskId, taskIdentifier: schema.task.identifier,
  }).from(schema.worktree).innerJoin(schema.user, eq(schema.user.id, schema.worktree.userId)).leftJoin(schema.task, eq(schema.task.id, schema.worktree.taskId))
    .where(id === undefined ? eq(schema.worktree.organizationId, organizationId) : and(eq(schema.worktree.organizationId, organizationId), eq(schema.worktree.id, id)));
  const entry = (row: Awaited<ReturnType<typeof view>>[number]): WorktreeEntry => ({
    id: row.id, repository: row.repository, branch: row.branch, path: row.path, createdAt: row.createdAt.toISOString(),
    person: { id: row.userId, name: row.userName }, task: row.taskId && row.taskIdentifier ? { id: row.taskId, identifier: row.taskIdentifier } : null,
  });
  return {
    in(organizationId: string) {
      return {
        list: async (): Promise<WorktreeEntry[]> => (await view(organizationId).orderBy(schema.worktree.createdAt)).map(entry),
        get: async (id: string): Promise<WorktreeEntry | undefined> => { const [row] = await view(organizationId, id); return row && entry(row); },
        async add(row: { id: string; userId: string; repository: string; branch: string; taskId: string | null; path: string }, now: Date) {
          await db().insert(schema.worktree).values({ ...row, organizationId, createdAt: now });
        },
        remove: async (id: string) => (await db().delete(schema.worktree).where(and(eq(schema.worktree.organizationId, organizationId), eq(schema.worktree.id, id))).returning({ id: schema.worktree.id })).length === 1,
      };
    },
  };
}
