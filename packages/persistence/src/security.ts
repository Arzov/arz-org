import { and, count, eq, isNotNull, isNull, lt } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.ts';

export type PublicationMode = 'off' | 'cloudflare-quick' | 'cloudflare' | 'ngrok';
export interface PublicationSetting { mode: PublicationMode; hostname: string | null }

/** Two-step verification per person and the instance publication setting. Secrets arrive already encrypted. */
export function createSecurityStore(db: BetterSQLite3Database<typeof schema>) {
  const row = (userId: string) => db.select().from(schema.userMfa).where(eq(schema.userMfa.userId, userId)).get();
  return {
    mfa: {
      get(userId: string) {
        const entry = row(userId);
        return entry && { secret: entry.secret, enabled: !!entry.confirmedAt, lastStep: entry.lastStep };
      },
      enabled: (userId: string) => !!row(userId)?.confirmedAt,
      /** Starts (or restarts) enrollment; an enabled person must disable first. */
      begin(userId: string, secret: string): boolean {
        if (row(userId)?.confirmedAt) return false;
        db.insert(schema.userMfa).values({ userId, secret }).onConflictDoUpdate({ target: schema.userMfa.userId, set: { secret, lastStep: 0, backupCodes: '[]' } }).run();
        return true;
      },
      confirm(userId: string, step: number, backupCodeHashes: string[], now: Date) {
        db.update(schema.userMfa).set({ confirmedAt: now, lastStep: step, backupCodes: JSON.stringify(backupCodeHashes) }).where(eq(schema.userMfa.userId, userId)).run();
      },
      /** Accepts a step only if it is newer than the last accepted one. */
      useStep(userId: string, step: number): boolean {
        return db.update(schema.userMfa).set({ lastStep: step }).where(and(eq(schema.userMfa.userId, userId), lt(schema.userMfa.lastStep, step))).run().changes === 1;
      },
      /** Spends one backup code; each works once. */
      useBackupCode(userId: string, hash: string): boolean {
        const entry = row(userId);
        const codes = entry ? JSON.parse(entry.backupCodes) as string[] : [];
        if (!codes.includes(hash)) return false;
        db.update(schema.userMfa).set({ backupCodes: JSON.stringify(codes.filter((code) => code !== hash)) }).where(eq(schema.userMfa.userId, userId)).run();
        return true;
      },
      remove(userId: string) { db.delete(schema.userMfa).where(eq(schema.userMfa.userId, userId)).run(); },
      /** How many people have not turned two-step verification on. */
      missing(): number {
        return db.select({ total: count() }).from(schema.user).leftJoin(schema.userMfa, and(eq(schema.userMfa.userId, schema.user.id), isNotNull(schema.userMfa.confirmedAt)))
          .where(isNull(schema.userMfa.userId)).get()!.total;
      },
    },
    publication: {
      get(): PublicationSetting {
        const entry = db.select().from(schema.publication).where(eq(schema.publication.id, 1)).get();
        return { mode: entry?.mode ?? 'off', hostname: entry?.hostname ?? null };
      },
      set(setting: PublicationSetting, updatedBy: string, now: Date) {
        db.insert(schema.publication).values({ id: 1, ...setting, updatedBy, updatedAt: now })
          .onConflictDoUpdate({ target: schema.publication.id, set: { ...setting, updatedBy, updatedAt: now } }).run();
      },
    },
    /** The stored credential hash, for verifying a password without starting a session. */
    passwordHash(userId: string): string | undefined {
      return db.select({ password: schema.account.password }).from(schema.account)
        .where(and(eq(schema.account.userId, userId), eq(schema.account.providerId, 'credential'))).get()?.password ?? undefined;
    },
  };
}
