import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Transactions } from './database.ts';
import type { Owner } from './chat.ts';
import { chatArtifact, artifactRunContext, chatSession } from './schema.ts';
import { TaskError } from '../../domain/src/tasks.ts';

export type ArtifactRow = typeof chatArtifact.$inferSelect;
export function createArtifactStore(transactions: Transactions) {
  const owned = (owner: Owner) => and(eq(chatArtifact.ownerId, owner.id), eq(chatArtifact.organizationId, owner.organizationId));
  const list = (owner: Owner, projectKey: string | null = null) => transactions.use().select().from(chatArtifact).where(and(owned(owner), projectKey === null ? isNull(chatArtifact.projectKey) : eq(chatArtifact.projectKey, projectKey))).orderBy(sql`${chatArtifact.pinnedAt} IS NULL`, desc(chatArtifact.pinnedAt), desc(chatArtifact.createdAt), desc(chatArtifact.id));
  const all = (owner: Owner) => transactions.use().select().from(chatArtifact).where(owned(owner)).orderBy(sql`${chatArtifact.pinnedAt} IS NULL`, desc(chatArtifact.pinnedAt), desc(chatArtifact.createdAt), desc(chatArtifact.id));
  const get = async (owner: Owner, id: string) => {
    const [row] = await transactions.use().select().from(chatArtifact).where(and(owned(owner), eq(chatArtifact.id, id)));
    if (!row) throw new TaskError(404, 'Artifact not found');
    return row;
  };
  function quota(rows: ArtifactRow[], size: number, aggregate = false) {
    if (rows.length >= (aggregate ? 200 : 50) || rows.reduce((sum, row) => sum + row.size, 0) + size > (aggregate ? 400 : 100) * 1024 * 1024) throw new TaskError(400, 'Artifact quota exceeded');
  }
  const context = (row: typeof artifactRunContext.$inferSelect) => ({ owner: { id: row.ownerId, organizationId: row.organizationId }, sessionId: row.originSessionId, runId: row.runId, projectKey: row.projectKey });
  return {
    list, get, all,
    remove(owner: Owner, id: string) {
      return transactions.transaction(async () => {
        const row = await get(owner, id);
        if (row.source === 'generated' && row.runId) {
          const [pending] = await transactions.use().select({ id: artifactRunContext.runId }).from(artifactRunContext).where(eq(artifactRunContext.runId, row.runId));
          if (pending) throw new TaskError(409, 'Wait for this artifact run or recovery to finish before deleting it');
        }
        await transactions.use().delete(chatArtifact).where(and(owned(owner), eq(chatArtifact.id, id)));
        return row;
      });
    },
    async ids() { return (await transactions.use().select({ id: chatArtifact.id }).from(chatArtifact)).map(row => row.id); },
    save(row: ArtifactRow, write: () => Promise<void>) {
      return transactions.transaction(async () => {
        const rows = await all({ id: row.ownerId, organizationId: row.organizationId });
        if (row.source === 'generated') {
          const duplicate = rows.find(entry => entry.source === 'generated' && entry.runId === row.runId && entry.name === row.name && entry.sha256 === row.sha256);
          if (duplicate) return duplicate;
        }
        quota(rows, row.size, true);
        quota(rows.filter(entry => entry.projectKey === row.projectKey), row.size);
        await write();
        await transactions.use().insert(chatArtifact).values(row);
        return row;
      });
    },
    move(owner: Owner, id: string, projectKey: string | null) {
      return transactions.transaction(async () => {
        const row = await get(owner, id);
        if (row.projectKey === projectKey) return row;
        quota(await list(owner, projectKey), row.size);
        await transactions.use().update(chatArtifact).set({ projectKey }).where(and(owned(owner), eq(chatArtifact.id, id)));
        return { ...row, projectKey };
      });
    },
    /** Pins or unpins an artifact for its owner; pinned ones are listed first. */
    pin(owner: Owner, id: string, pinnedAt: Date | null) {
      return transactions.transaction(async () => {
        const row = await get(owner, id);
        await transactions.use().update(chatArtifact).set({ pinnedAt }).where(and(owned(owner), eq(chatArtifact.id, id)));
        return { ...row, pinnedAt };
      });
    },
    /** Replaces an artifact's bytes in place. The row changes first and `write` second, so a failed write leaves the artifact as it was. */
    replace(owner: Owner, id: string, next: { size: number; sha256: string; runId?: string }, write: () => Promise<void>) {
      return transactions.transaction(async () => {
        const row = await get(owner, id);
        await transactions.use().update(chatArtifact).set(next).where(and(owned(owner), eq(chatArtifact.id, id)));
        await write();
        return { ...row, ...next };
      });
    },
    recordRunContext(owner: Owner, input: { sessionId: string; runId: string; projectKey: string | null }, now: Date) {
      return transactions.transaction(async () => {
        const [session] = await transactions.use().select().from(chatSession).where(and(eq(chatSession.id, input.sessionId), eq(chatSession.createdBy, owner.id), eq(chatSession.organizationId, owner.organizationId)));
        if (!session) throw new TaskError(404, 'Chat not found');
        await transactions.use().insert(artifactRunContext).values({ runId: input.runId, ownerId: owner.id, organizationId: owner.organizationId, originSessionId: input.sessionId, projectKey: input.projectKey, createdAt: now }).onConflictDoNothing();
        const [stored] = await transactions.use().select().from(artifactRunContext).where(eq(artifactRunContext.runId, input.runId));
        if (!stored || stored.ownerId !== owner.id || stored.organizationId !== owner.organizationId || stored.originSessionId !== input.sessionId || stored.projectKey !== input.projectKey) throw new TaskError(409, 'Artifact run context is immutable');
      });
    },
    async contextForRun(runId: string) {
      const [row] = await transactions.use().select().from(artifactRunContext).where(eq(artifactRunContext.runId, runId));
      return row ? context(row) : undefined;
    },
    forgetRunContext(runId: string) {
      return transactions.transaction(async () => { await transactions.use().delete(artifactRunContext).where(eq(artifactRunContext.runId, runId)); });
    },
    async latestContextForSession(sessionId: string) {
      const [row] = await transactions.use().select().from(artifactRunContext).where(eq(artifactRunContext.originSessionId, sessionId)).orderBy(desc(artifactRunContext.createdAt), desc(artifactRunContext.position)).limit(1);
      return row ? context(row) : undefined;
    },
  };
}
