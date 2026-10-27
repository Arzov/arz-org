import { randomUUID } from 'node:crypto';
import { closeSync, fsyncSync, openSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import Database from 'better-sqlite3';
import { and, eq, gt } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import type { SeedConfiguration } from '../../configuration/src/index.ts';
import { assertWorkerConsolidation, classifyAutomaticChange, validateRegisteredChanges, type RegisteredConfigurationChange } from '../../configuration/src/reconciliation.ts';
import * as schema from './schema.ts';
import { createChatStore } from './chat.ts';
import { createTaskStore } from './tasks.ts';

export { schema };

/** Exclusive creation prevents replacing an operator's existing setup credential. */
export function writePrivateFile(path: string, value: string): void {
  let descriptor: number;
  try {
    descriptor = openSync(path, 'wx', 0o600);
  } catch {
    throw new Error('Cannot exclusively create private setup file. Check its parent directory and resolve an existing setup file before retrying.');
  }
  try {
    writeFileSync(descriptor, `${value}\n`, { encoding: 'utf8' });
    fsyncSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
}

export function openPersistence(path: string) {
  if (path !== ':memory:') {
    try { closeSync(openSync(path, 'wx', 0o600)); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
  }
  const sqlite = new Database(path);
  try {
    sqlite.pragma('busy_timeout = 5000');
    sqlite.pragma('journal_mode = WAL');
    const db = drizzle(sqlite, { schema });
    // SQLite's table-rebuild procedure: migrate with foreign keys off, verify every reference, then enforce them.
    sqlite.pragma('foreign_keys = OFF');
    migrate(db, { migrationsFolder: fileURLToPath(new URL('../migrations', import.meta.url)) });
    if ((sqlite.pragma('foreign_key_check') as unknown[]).length) throw new Error('Migration left dangling references');
    sqlite.pragma('foreign_keys = ON');

    function currentInstallation() {
      return db.select().from(schema.installation).where(eq(schema.installation.id, 1)).get();
    }

    function assertSnapshot(configuration: SeedConfiguration): boolean {
      const current = currentInstallation();
      if (!current) return false;
      if (current.revision !== configuration.revision) {
        throw new Error('Configuration revision mismatch: restore the initialized source revision or use an explicitly approved reconciliation/migration. The stored catalog and operational data have not been overwritten.');
      }
      return true;
    }

    function insertIdentity(email: string, name: string, passwordHash: string, role: 'admin' | 'collaborator', mustChangePassword: boolean) {
      const id = randomUUID();
      const timestamp = new Date();
      db.insert(schema.user).values({ id, email, name, role, mustChangePassword, emailVerified: false, createdAt: timestamp, updatedAt: timestamp }).run();
      db.insert(schema.account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: passwordHash, createdAt: timestamp, updatedAt: timestamp }).run();
    }

    function catalog(): SeedConfiguration {
      const current = currentInstallation();
      if (!current) throw new Error('Installation is not initialized');
      return JSON.parse(current.snapshot) as SeedConfiguration;
    }

    return {
      db,
      close: () => sqlite.close(),
      assertSnapshot,
      reconcileConfiguration(desired: SeedConfiguration, registeredChanges: RegisteredConfigurationChange[]): boolean {
        return sqlite.transaction(() => {
          const current = currentInstallation();
          if (!current) return false;
          const beforeSnapshot: unknown = JSON.parse(current.snapshot);
          if (current.revision === desired.revision) {
            if (!isDeepStrictEqual(beforeSnapshot, desired)) throw new Error('Configuration snapshot mismatch at the same revision');
            return false;
          }
          const changes = validateRegisteredChanges(registeredChanges);
          const change = changes.find((entry) => entry.kind === 'consolidate-workers'
            && entry.fromRevision === current.revision && entry.toRevision === desired.revision);
          if (change) assertWorkerConsolidation(beforeSnapshot, desired);
          const automatic = change ? undefined : classifyAutomaticChange(beforeSnapshot, desired);
          // The stored revision and snapshot must agree before any mutation.
          if (!beforeSnapshot || typeof beforeSnapshot !== 'object' || !('revision' in beforeSnapshot)
            || beforeSnapshot.revision !== current.revision) throw new Error('Inconsistent stored configuration revision');
          db.insert(schema.configurationChange).values({
            ...(change ?? { key: `${automatic}-${randomUUID()}`, kind: automatic!,
              fromRevision: current.revision, toRevision: desired.revision }),
            beforeSnapshot: current.snapshot, appliedAt: new Date(),
          }).run();
          db.update(schema.installation).set({ revision: desired.revision, snapshot: JSON.stringify(desired) })
            .where(eq(schema.installation.id, 1)).run();
          return true;
        }).immediate();
      },
      /** Repository-sourced revisions were approved through a pull request: any valid change applies and is recorded. */
      applyRepositoryConfiguration(desired: SeedConfiguration, commit: string, now: Date): boolean {
        return sqlite.transaction(() => {
          const current = currentInstallation();
          if (!current) return false;
          const unchanged = current.revision === desired.revision && isDeepStrictEqual(JSON.parse(current.snapshot), desired);
          if (!unchanged) {
            db.insert(schema.configurationChange).values({
              key: `repository-sync-${randomUUID()}`, kind: 'repository-sync', fromRevision: current.revision, toRevision: desired.revision,
              fromCommit: current.sourceCommit, toCommit: commit, beforeSnapshot: current.snapshot, appliedAt: now,
            }).run();
          }
          db.update(schema.installation).set({ revision: desired.revision, snapshot: JSON.stringify(desired), sourceCommit: commit })
            .where(eq(schema.installation.id, 1)).run();
          return !unchanged;
        }).immediate();
      },
      sourceCommit(): string | null {
        return currentInstallation()?.sourceCommit ?? null;
      },
      recordSync({ at, error }: { at: Date; error: string | null }) {
        const values = { lastAttemptAt: at, error, ...error ? {} : { lastSyncAt: at } };
        db.insert(schema.organizationSync).values({ id: 1, ...values })
          .onConflictDoUpdate({ target: schema.organizationSync.id, set: values }).run();
      },
      syncState() {
        const row = db.select().from(schema.organizationSync).where(eq(schema.organizationSync.id, 1)).get();
        return row && { lastAttemptAt: row.lastAttemptAt, lastSyncAt: row.lastSyncAt, error: row.error };
      },
      configurationChanges() {
        return db.select().from(schema.configurationChange).all();
      },
      tasks: createTaskStore(sqlite, db, catalog),
      chat: createChatStore(sqlite, db),
      initialize(configuration: SeedConfiguration, email: string, passwordHash: string, credentialFile: string, password: string, sourceCommit: string | null = null) {
        sqlite.transaction(() => {
          if (assertSnapshot(configuration)) return;
          if (db.select({ id: schema.user.id }).from(schema.user).get()) {
            throw new Error('Uninitialized catalog with existing identities: restore a consistent backup before startup.');
          }
          writePrivateFile(credentialFile, password);
          insertIdentity(email, 'Administrator', passwordHash, 'admin', true);
          db.insert(schema.installation).values({ id: 1, revision: configuration.revision, snapshot: JSON.stringify(configuration), initializedAt: new Date(), sourceCommit }).run();
        }).immediate();
      },
      catalog,
      findUser(email: string) {
        return db.select().from(schema.user).where(eq(schema.user.email, email)).get();
      },
      findUserById(id: string) {
        return db.select().from(schema.user).where(eq(schema.user.id, id)).get();
      },
      finishPasswordRotation(id: string) {
        db.update(schema.user).set({ mustChangePassword: false, updatedAt: new Date() }).where(eq(schema.user.id, id)).run();
      },
      issueInvitation(email: string, name: string, tokenHash: string, expiresAt: Date, createdBy: string): boolean {
        return sqlite.transaction(() => {
          if (db.select().from(schema.user).where(eq(schema.user.email, email)).get()) return false;
          db.insert(schema.invitation).values({ email, name, tokenHash, expiresAt, createdBy })
            .onConflictDoUpdate({ target: schema.invitation.email, set: { name, tokenHash, expiresAt, createdBy } }).run();
          return true;
        }).immediate();
      },
      acceptInvitation(tokenHash: string, passwordHash: string, now: Date): boolean {
        // No async work inside this transaction: token claim and identity commit together.
        return sqlite.transaction(() => {
          const claimed = db.delete(schema.invitation)
            .where(and(eq(schema.invitation.tokenHash, tokenHash), gt(schema.invitation.expiresAt, now)))
            .returning().get();
          if (!claimed) return false;
          insertIdentity(claimed.email, claimed.name, passwordHash, 'collaborator', false);
          return true;
        }).immediate();
      },
    };
  } catch (error) {
    sqlite.close();
    throw error;
  }
}
