import { randomUUID } from 'node:crypto';
import { closeSync, fsyncSync, openSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { and, eq, gt } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import * as schema from './schema.ts';
import { createChatStore } from './chat.ts';
import { createTaskStore } from './tasks.ts';
import { createOrganizationStore } from './organizations.ts';
import { createDefinitionStore } from './definitions.ts';
import { createSecurityStore } from './security.ts';
import { createWorktreeStore } from './worktrees.ts';

export { DefinitionError } from '../../definitions/src/index.ts';
export { type PublicationMode, type PublicationSetting } from './security.ts';
export { OrganizationError, ORGANIZATION_KEY, type Organization, type OrganizationRole, type Member } from './organizations.ts';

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

    function insertIdentity(email: string, name: string, passwordHash: string, options: { mustChangePassword: boolean; instanceOwner?: boolean }) {
      const id = randomUUID();
      const timestamp = new Date();
      // `role` is the legacy single-organization column, kept consistent; memberships carry the real role.
      db.insert(schema.user).values({ id, email, name, role: options.instanceOwner ? 'admin' : 'collaborator', mustChangePassword: options.mustChangePassword, instanceOwner: options.instanceOwner ?? false, emailVerified: false, createdAt: timestamp, updatedAt: timestamp }).run();
      db.insert(schema.account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: passwordHash, createdAt: timestamp, updatedAt: timestamp }).run();
      return id;
    }
    const hasUsers = () => !!db.select({ id: schema.user.id }).from(schema.user).get();

    const tasks = createTaskStore(sqlite, db);
    const definitions = createDefinitionStore(sqlite, db, tasks);
    tasks.onClosed((organizationId, taskId, status, now) => definitions.taskClosed(organizationId, taskId, status, now));
    // A new organization starts with the ORG scope and the default agent.
    const organizations = createOrganizationStore(sqlite, db, (organizationId, createdBy, now) => {
      tasks.initializeCatalog(organizationId);
      definitions.in(organizationId).seedDefaultAgent(createdBy, now);
    });

    return {
      db,
      close: () => sqlite.close(),
      tasks,
      organizations,
      definitions,
      chat: createChatStore(sqlite, db),
      security: createSecurityStore(db),
      worktrees: createWorktreeStore(db),
      /** No account exists yet: the server waits for first-run setup. */
      needsSetup: () => !hasUsers(),
      /** First-run setup: the instance owner and the first organization, which they administer. */
      setup(input: { email: string; name: string; passwordHash: string; organization: { key: string; name: string } }, now: Date) {
        return sqlite.transaction(() => {
          if (hasUsers()) return undefined;
          const owner = insertIdentity(input.email, input.name.trim(), input.passwordHash, { mustChangePassword: false, instanceOwner: true });
          return organizations.create({ ...input.organization, createdBy: owner }, now);
        }).immediate();
      },
      /**
       * Programmatic first admin for automation and tests (never the server entry point): one-use password written to a
       * private file, rotated at first sign-in, administering an organization named after the catalog.
       */
      bootstrap(organization: { key: string; name: string }, email: string, passwordHash: string, credentialFile: string, password: string) {
        sqlite.transaction(() => {
          if (hasUsers()) return;
          writePrivateFile(credentialFile, password);
          const admin = insertIdentity(email, 'Administrator', passwordHash, { mustChangePassword: true, instanceOwner: true });
          organizations.create({ ...organization, createdBy: admin }, new Date());
        }).immediate();
      },
      findUser(email: string) {
        return db.select().from(schema.user).where(eq(schema.user.email, email)).get();
      },
      findUserById(id: string) {
        return db.select().from(schema.user).where(eq(schema.user.id, id)).get();
      },
      finishPasswordRotation(id: string) {
        db.update(schema.user).set({ mustChangePassword: false, updatedAt: new Date() }).where(eq(schema.user.id, id)).run();
      },
      /** One pending invitation per organization and email; people who are already members are not invited again. */
      issueInvitation(organizationId: string, email: string, name: string, tokenHash: string, expiresAt: Date, createdBy: string): boolean {
        return sqlite.transaction(() => {
          const existing = db.select().from(schema.user).where(eq(schema.user.email, email)).get();
          if (existing && organizations.role(organizationId, existing.id)) return false;
          db.insert(schema.invitation).values({ organizationId, email, name, tokenHash, expiresAt, createdBy })
            .onConflictDoUpdate({ target: [schema.invitation.organizationId, schema.invitation.email], set: { name, tokenHash, expiresAt, createdBy } }).run();
          return true;
        }).immediate();
      },
      /** What an invitation link leads to, without claiming it. */
      invitation(tokenHash: string, now: Date) {
        const row = db.select().from(schema.invitation).where(and(eq(schema.invitation.tokenHash, tokenHash), gt(schema.invitation.expiresAt, now))).get();
        if (!row) return undefined;
        const organization = organizations.get(row.organizationId)!;
        return { organization: { id: organization.id, key: organization.key, name: organization.name }, email: row.email, existingAccount: !!db.select().from(schema.user).where(eq(schema.user.email, row.email)).get() };
      },
      /** New account from an invitation: identity and collaborator membership commit with the token claim. */
      acceptInvitation(tokenHash: string, passwordHash: string, now: Date): boolean {
        // No async work inside this transaction: token claim and identity commit together.
        return sqlite.transaction(() => {
          const pending = db.select().from(schema.invitation).where(and(eq(schema.invitation.tokenHash, tokenHash), gt(schema.invitation.expiresAt, now))).get();
          if (!pending || db.select().from(schema.user).where(eq(schema.user.email, pending.email)).get()) return false;
          db.delete(schema.invitation).where(eq(schema.invitation.tokenHash, tokenHash)).run();
          const userId = insertIdentity(pending.email, pending.name, passwordHash, { mustChangePassword: false });
          organizations.join(pending.organizationId, userId, 'collaborator', now);
          organizations.remember(userId, pending.organizationId);
          return true;
        }).immediate();
      },
      /** An existing account joins the inviting organization; the signed-in email must be the invited one. */
      joinInvitation(tokenHash: string, user: { id: string; email: string }, now: Date): 'joined' | 'invalid' | 'mismatch' {
        return sqlite.transaction(() => {
          const pending = db.select().from(schema.invitation).where(and(eq(schema.invitation.tokenHash, tokenHash), gt(schema.invitation.expiresAt, now))).get();
          if (!pending) return 'invalid' as const;
          if (pending.email.toLowerCase() !== user.email.toLowerCase()) return 'mismatch' as const;
          db.delete(schema.invitation).where(eq(schema.invitation.tokenHash, tokenHash)).run();
          organizations.join(pending.organizationId, user.id, 'collaborator', now);
          organizations.remember(user.id, pending.organizationId);
          return 'joined' as const;
        }).immediate();
      },
    };
  } catch (error) {
    sqlite.close();
    throw error;
  }
}
