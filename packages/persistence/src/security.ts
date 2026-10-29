import { and, count, eq, isNotNull, isNull, lt } from 'drizzle-orm';
import type { Transactions } from './database.ts';
import * as schema from './schema.ts';

export type PublicationMode = 'off' | 'cloudflare' | 'ngrok';
export interface PublicationSetting { mode: PublicationMode; hostname: string | null }

/** Two-step verification per person and the instance publication setting. Secrets arrive already encrypted. */
export function createSecurityStore(transactions: Transactions) {
  const db = transactions.use;
  const row = async (userId: string) => (await db().select().from(schema.userMfa).where(eq(schema.userMfa.userId, userId)))[0];
  return {
    mfa: {
      async get(userId: string) {
        const entry = await row(userId);
        return entry && { secret: entry.secret, enabled: !!entry.confirmedAt, lastStep: entry.lastStep };
      },
      enabled: async (userId: string) => !!(await row(userId))?.confirmedAt,
      /** Starts (or restarts) enrollment; an enabled person must disable first. */
      async begin(userId: string, secret: string): Promise<boolean> {
        if ((await row(userId))?.confirmedAt) return false;
        return (await db().insert(schema.userMfa).values({ userId, secret }).onConflictDoUpdate({ target: schema.userMfa.userId, set: { secret, lastStep: 0, backupCodes: '[]' }, setWhere: isNull(schema.userMfa.confirmedAt) }).returning({ userId: schema.userMfa.userId })).length === 1;
      },
      async confirm(userId: string, step: number, backupCodeHashes: string[], now: Date, expectedSecret: string): Promise<boolean> {
        return (await db().update(schema.userMfa).set({ confirmedAt: now, lastStep: step, backupCodes: JSON.stringify(backupCodeHashes) })
          .where(and(eq(schema.userMfa.userId, userId), isNull(schema.userMfa.confirmedAt), eq(schema.userMfa.secret, expectedSecret))).returning({ userId: schema.userMfa.userId })).length === 1;
      },
      /** Accepts a step only if it is newer than the last accepted one. */
      async useStep(userId: string, step: number): Promise<boolean> {
        return (await db().update(schema.userMfa).set({ lastStep: step }).where(and(eq(schema.userMfa.userId, userId), lt(schema.userMfa.lastStep, step))).returning({ userId: schema.userMfa.userId })).length === 1;
      },
      /** Spends one backup code; each works once. */
      useBackupCode(userId: string, hash: string): Promise<boolean> {
        return transactions.transaction(async () => {
          const entry = await row(userId);
          const codes = entry ? JSON.parse(entry.backupCodes) as string[] : [];
          if (!codes.includes(hash)) return false;
          await db().update(schema.userMfa).set({ backupCodes: JSON.stringify(codes.filter((code) => code !== hash)) }).where(eq(schema.userMfa.userId, userId));
          return true;
        });
      },
      async remove(userId: string) { await db().delete(schema.userMfa).where(eq(schema.userMfa.userId, userId)); },
      /** How many people have not turned two-step verification on. */
      async missing(): Promise<number> {
        return (await db().select({ total: count() }).from(schema.user).leftJoin(schema.userMfa, and(eq(schema.userMfa.userId, schema.user.id), isNotNull(schema.userMfa.confirmedAt)))
          .where(isNull(schema.userMfa.userId)))[0]!.total;
      },
    },
    publication: {
      async get(): Promise<PublicationSetting> {
        const [entry] = await db().select().from(schema.publication).where(eq(schema.publication.id, 1));
        return { mode: entry?.mode ?? 'off', hostname: entry?.hostname ?? null };
      },
      async set(setting: PublicationSetting, updatedBy: string, now: Date) {
        await db().insert(schema.publication).values({ id: 1, ...setting, updatedBy, updatedAt: now })
          .onConflictDoUpdate({ target: schema.publication.id, set: { ...setting, updatedBy, updatedAt: now } });
      },
    },
    /** The stored credential hash, for verifying a password without starting a session. */
    async passwordHash(userId: string): Promise<string | undefined> {
      return (await db().select({ password: schema.account.password }).from(schema.account)
        .where(and(eq(schema.account.userId, userId), eq(schema.account.providerId, 'credential'))))[0]?.password ?? undefined;
    },
  };
}
