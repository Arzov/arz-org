import { randomUUID } from 'node:crypto';
import { closeSync, fsyncSync, openSync, writeFileSync } from 'node:fs';
import { and, eq, gt } from 'drizzle-orm';
import * as schema from './schema.ts';
import { createTransactions, MIGRATIONS, type Connection } from './database.ts';
import { createChatStore } from './chat.ts';
import { createArtifactStore } from './artifacts.ts';
import { createAttachmentStore } from './attachments.ts';
import { createTaskStore } from './tasks.ts';
import { createOrganizationStore, type OrganizationRole } from './organizations.ts';
import { createDefinitionStore } from './definitions.ts';
import { createSecurityStore } from './security.ts';
import { createWorktreeStore } from './worktrees.ts';
import { createLocalValidationStore } from './local-validation.ts';
import { createLocalDeviceStore } from './local-devices.ts';
import { createGoogleDriveStore } from './google-drive.ts';

export { DefinitionError } from '../../definitions/src/index.ts';
export { type PublicationMode, type PublicationSetting } from './security.ts';
export { OrganizationError, ORGANIZATION_KEY, type Organization, type OrganizationRole, type Member } from './organizations.ts';

export { schema };
export { connectPostgres, type Connection, type Database } from './database.ts';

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

/** The application's stores over an open database, brought up to date first. The connection stays the caller's to close. */
export async function openPersistence(connection: Connection) {
  await connection.migrate(MIGRATIONS);
  const db = connection.db;
  const transactions = createTransactions(db);
  const { transaction } = transactions;
  const use = transactions.use;

  async function insertIdentity(email: string, name: string, passwordHash: string, options: { mustChangePassword: boolean; instanceOwner?: boolean }) {
    const id = randomUUID();
    const timestamp = new Date();
    // `role` is the legacy single-organization column, kept consistent; memberships carry the real role.
    await use().insert(schema.user).values({ id, email, name, role: options.instanceOwner ? 'admin' : 'collaborator', mustChangePassword: options.mustChangePassword, instanceOwner: options.instanceOwner ?? false, emailVerified: false, createdAt: timestamp, updatedAt: timestamp });
    await use().insert(schema.account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: passwordHash, createdAt: timestamp, updatedAt: timestamp });
    return id;
  }
  const hasUsers = async () => (await use().select({ id: schema.user.id }).from(schema.user).limit(1)).length > 0;
  const userByEmail = async (email: string) => (await use().select().from(schema.user).where(eq(schema.user.email, email)))[0];
  const pendingInvitation = async (tokenHash: string, now: Date) => (await use().select().from(schema.invitation).where(and(eq(schema.invitation.tokenHash, tokenHash), gt(schema.invitation.expiresAt, now))))[0];

  const tasks = createTaskStore(transactions);
  const definitions = createDefinitionStore(transactions, tasks);
  // A new organization starts with the ORG scope and the default agent.
  const organizations = createOrganizationStore(transactions, async (organizationId, createdBy, now) => {
    await tasks.initializeCatalog(organizationId);
    await definitions.in(organizationId).seedDefaultAgent(createdBy, now);
  });

  return {
    db,
    tasks,
    organizations,
    definitions,
    chat: createChatStore(transactions),
    artifacts: createArtifactStore(transactions),
    attachments: createAttachmentStore(transactions),
    security: createSecurityStore(transactions),
    worktrees: createWorktreeStore(transactions),
    localValidation: createLocalValidationStore(transactions),
    localDevices: createLocalDeviceStore(transactions),
    googleDrive: createGoogleDriveStore(transactions),
    /** No account exists yet: the server waits for first-run setup. */
    needsSetup: async () => !await hasUsers(),
    /** First-run setup: the instance owner and the first organization, which they administer. */
    setup(input: { email: string; name: string; passwordHash: string; organization: { key: string; name: string } }, now: Date) {
      return transaction(async () => {
        if (await hasUsers()) return undefined;
        const owner = await insertIdentity(input.email, input.name.trim(), input.passwordHash, { mustChangePassword: false, instanceOwner: true });
        return organizations.create({ ...input.organization, createdBy: owner }, now);
      });
    },
    /**
     * Programmatic first admin for automation and tests (never the server entry point): one-use password written to a
     * private file, rotated at first sign-in, administering an organization named after the catalog.
     */
    bootstrap(organization: { key: string; name: string }, email: string, passwordHash: string, credentialFile: string, password: string) {
      return transaction(async () => {
        if (await hasUsers()) return;
        writePrivateFile(credentialFile, password);
        const admin = await insertIdentity(email, 'Administrator', passwordHash, { mustChangePassword: true, instanceOwner: true });
        await organizations.create({ ...organization, createdBy: admin }, new Date());
      });
    },
    findUser: userByEmail,
    async findUserById(id: string) {
      return (await use().select().from(schema.user).where(eq(schema.user.id, id)))[0];
    },
    async finishPasswordRotation(id: string) {
      await use().update(schema.user).set({ mustChangePassword: false, updatedAt: new Date() }).where(eq(schema.user.id, id));
    },
    /** One pending invitation per organization and email; people who are already members are not invited again. */
    issueInvitation(organizationId: string, email: string, name: string, tokenHash: string, expiresAt: Date, createdBy: string, role: OrganizationRole = 'collaborator'): Promise<boolean> {
      return transaction(async () => {
        const existing = await userByEmail(email);
        if (existing && await organizations.role(organizationId, existing.id)) return false;
        await use().insert(schema.invitation).values({ organizationId, email, name, role, tokenHash, expiresAt, createdBy })
          .onConflictDoUpdate({ target: [schema.invitation.organizationId, schema.invitation.email], set: { name, role, tokenHash, expiresAt, createdBy } });
        return true;
      });
    },
    /** Everyone invited to the organization who has not joined yet, soonest to expire first; expired ones stay so they can be removed. */
    async invitations(organizationId: string) {
      return use().select({ email: schema.invitation.email, name: schema.invitation.name, role: schema.invitation.role, tokenHash: schema.invitation.tokenHash, expiresAt: schema.invitation.expiresAt }).from(schema.invitation)
        .where(eq(schema.invitation.organizationId, organizationId)).orderBy(schema.invitation.expiresAt);
    },
    /** Cancels a pending invitation: its link stops working. False when there was none. */
    async revokeInvitation(organizationId: string, email: string): Promise<boolean> {
      return (await use().delete(schema.invitation).where(and(eq(schema.invitation.organizationId, organizationId), eq(schema.invitation.email, email))).returning({ email: schema.invitation.email })).length > 0;
    },
    /** What an invitation link leads to, without claiming it. */
    async invitation(tokenHash: string, now: Date) {
      const row = await pendingInvitation(tokenHash, now);
      if (!row) return undefined;
      const organization = (await organizations.get(row.organizationId))!;
      return { organization: { id: organization.id, key: organization.key, name: organization.name }, email: row.email, role: row.role, existingAccount: !!await userByEmail(row.email) };
    },
    /** New account from an invitation: identity and collaborator membership commit with the token claim. */
    acceptInvitation(tokenHash: string, passwordHash: string, now: Date): Promise<boolean> {
      return transaction(async () => {
        const pending = await pendingInvitation(tokenHash, now);
        if (!pending || await userByEmail(pending.email)) return false;
        await use().delete(schema.invitation).where(eq(schema.invitation.tokenHash, tokenHash));
        const userId = await insertIdentity(pending.email, pending.name, passwordHash, { mustChangePassword: false });
        await organizations.join(pending.organizationId, userId, pending.role, now);
        await organizations.remember(userId, pending.organizationId);
        return true;
      });
    },
    /** An existing account joins the inviting organization; the signed-in email must be the invited one. */
    joinInvitation(tokenHash: string, user: { id: string; email: string }, now: Date): Promise<'joined' | 'invalid' | 'mismatch'> {
      return transaction(async () => {
        const pending = await pendingInvitation(tokenHash, now);
        if (!pending) return 'invalid' as const;
        if (pending.email.toLowerCase() !== user.email.toLowerCase()) return 'mismatch' as const;
        await use().delete(schema.invitation).where(eq(schema.invitation.tokenHash, tokenHash));
        await organizations.join(pending.organizationId, user.id, pending.role, now);
        await organizations.remember(user.id, pending.organizationId);
        return 'joined' as const;
      });
    },
  };
}

export type Persistence = Awaited<ReturnType<typeof openPersistence>>;
