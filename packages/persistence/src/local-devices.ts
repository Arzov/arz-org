import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import type { LocalRunnerCapabilities } from '../../domain/src/local-review.ts';
import type { Transactions } from './database.ts';
import * as schema from './schema.ts';

type Device = typeof schema.localDevice.$inferSelect;

export interface LocalDeviceProfile {
  id: string;
  capabilities: LocalRunnerCapabilities;
  worktreesRoot: string | null;
  createdAt: string;
  lastConnectedAt: string;
}

const profile = (row: Device): LocalDeviceProfile => ({
  id: row.id,
  capabilities: row.capabilities,
  worktreesRoot: row.worktreesRoot,
  createdAt: row.createdAt.toISOString(),
  lastConnectedAt: row.lastConnectedAt.toISOString(),
});

/** The computers a person connected before, newest first. Tokens and live state stay in the runtime. */
export function createLocalDeviceStore(transactions: Transactions) {
  const db = transactions.use;
  return {
    async list(organizationId: string, userId: string, limit = 12): Promise<LocalDeviceProfile[]> {
      const rows = await db().select().from(schema.localDevice)
        .where(and(eq(schema.localDevice.organizationId, organizationId), eq(schema.localDevice.userId, userId)))
        .orderBy(desc(schema.localDevice.lastConnectedAt)).limit(limit);
      return rows.map(profile);
    },
    /** Forgets one computer of this person; returns whether it existed. */
    async forget(organizationId: string, userId: string, id: string): Promise<boolean> {
      const removed = await db().delete(schema.localDevice).where(and(
        eq(schema.localDevice.id, id), eq(schema.localDevice.organizationId, organizationId), eq(schema.localDevice.userId, userId),
      )).returning({ id: schema.localDevice.id });
      return removed.length > 0;
    },
    /** Reuses the id the runner offers when it belongs to this person; otherwise this is a new computer. */
    async register(input: { organizationId: string; userId: string; id?: string; capabilities: LocalRunnerCapabilities; now: Date }): Promise<LocalDeviceProfile> {
      const root = input.capabilities.worktreesRoot ?? null;
      if (input.id) {
        const [existing] = await db().select().from(schema.localDevice).where(and(
          eq(schema.localDevice.id, input.id),
          eq(schema.localDevice.organizationId, input.organizationId),
          eq(schema.localDevice.userId, input.userId),
        ));
        if (existing) {
          const [updated] = await db().update(schema.localDevice)
            .set({ capabilities: input.capabilities, worktreesRoot: root ?? existing.worktreesRoot, lastConnectedAt: input.now })
            .where(eq(schema.localDevice.id, existing.id)).returning();
          return profile(updated!);
        }
      }
      const [created] = await db().insert(schema.localDevice).values({
        id: randomUUID(),
        organizationId: input.organizationId,
        userId: input.userId,
        capabilities: input.capabilities,
        worktreesRoot: root,
        createdAt: input.now,
        lastConnectedAt: input.now,
      }).returning();
      return profile(created!);
    },
  };
}
