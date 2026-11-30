import { randomUUID } from 'node:crypto';
import { and, asc, count, eq } from 'drizzle-orm';
import type { Transactions } from './database.ts';
import * as schema from './schema.ts';

export type OrganizationRole = 'admin' | 'collaborator';
export interface Organization { id: string; key: string; name: string; description: string; logoUpdatedAt: string | null; createdAt: string }
/** `instanceOwner`: the person who owns the whole Zorg instance (shown as Owner); their role and membership cannot be changed by others. */
export interface Member { userId: string; name: string; email: string; role: OrganizationRole; joinedAt: string; instanceOwner: boolean }

export class OrganizationError extends Error {
  constructor(readonly statusCode: 400 | 403 | 404 | 409, message: string) { super(message); }
}

/** Organization keys are three uppercase letters, like `ARZ`. */
export const ORGANIZATION_KEY = /^[A-Z]{3}$/;
const view = (row: typeof schema.organization.$inferSelect): Organization => ({
  id: row.id, key: row.key, name: row.name, description: row.description,
  logoUpdatedAt: row.logoUpdatedAt ? row.logoUpdatedAt.toISOString() : null, createdAt: row.createdAt.toISOString(),
});

/** Organizations and memberships. Roles live on the membership: a person can be admin in one and collaborator in another. */
export function createOrganizationStore(transactions: Transactions, onCreated: (organizationId: string, createdBy: string, now: Date) => Promise<void>) {
  const db = transactions.use;
  const { transaction } = transactions;
  const membership = async (organizationId: string, userId: string) => (await db().select().from(schema.membership)
    .where(and(eq(schema.membership.organizationId, organizationId), eq(schema.membership.userId, userId))))[0];
  const owner = async (userId: string) => (await db().select({ instanceOwner: schema.user.instanceOwner }).from(schema.user).where(eq(schema.user.id, userId)))[0]?.instanceOwner ?? false;
  const admins = async (organizationId: string) => (await db().select({ total: count() }).from(schema.membership)
    .where(and(eq(schema.membership.organizationId, organizationId), eq(schema.membership.role, 'admin'))))[0]!.total;

  async function members(organizationId: string): Promise<Member[]> {
    return (await db().select({ userId: schema.user.id, name: schema.user.name, email: schema.user.email, role: schema.membership.role, joinedAt: schema.membership.createdAt, instanceOwner: schema.user.instanceOwner })
      .from(schema.membership).innerJoin(schema.user, eq(schema.user.id, schema.membership.userId))
      .where(eq(schema.membership.organizationId, organizationId)).orderBy(asc(schema.membership.createdAt)))
      .map((row) => ({ ...row, joinedAt: row.joinedAt.toISOString() }));
  }

  async function insert(input: { key: string; name: string; description?: string; createdBy: string }, now: Date, options: { remember?: boolean } = {}): Promise<Organization> {
    if (!ORGANIZATION_KEY.test(input.key)) throw new OrganizationError(400, 'Organization keys are 3 uppercase letters');
    const name = input.name.trim();
    if (!name || name.length > 80) throw new OrganizationError(400, 'Invalid organization name');
    const description = input.description?.trim() ?? '';
    if (description.length > 1000) throw new OrganizationError(400, 'Organization description must be at most 1000 characters');
    return transaction(async () => {
      if ((await db().select().from(schema.organization).where(eq(schema.organization.key, input.key))).length) {
        throw new OrganizationError(409, 'An organization with this key already exists');
      }
      const [row] = await db().insert(schema.organization).values({ id: randomUUID(), key: input.key, name, description, createdBy: input.createdBy, createdAt: now }).returning();
      await db().insert(schema.membership).values({ organizationId: row!.id, userId: input.createdBy, role: 'admin', createdAt: now });
      if (options.remember !== false) await db().update(schema.user).set({ lastOrganizationId: row!.id }).where(eq(schema.user.id, input.createdBy));
      await onCreated(row!.id, input.createdBy, now);
      return view(row!);
    });
  }

  return {
    /** Creates an organization whose creator becomes its first admin, in one transaction (or the caller's). */
    create: insert,
    /** Calls `seed` for every organization with an admin, so a store can fill in missing defaults. */
    async ensureAgents(seed: (organizationId: string, adminId: string) => Promise<void>) {
      for (const row of await db().select().from(schema.organization)) {
        const [admin] = await db().select().from(schema.membership).where(and(eq(schema.membership.organizationId, row.id), eq(schema.membership.role, 'admin'))).orderBy(asc(schema.membership.createdAt)).limit(1);
        if (admin) await seed(row.id, admin.userId);
      }
    },
    async get(id: string): Promise<Organization | undefined> {
      const [row] = await db().select().from(schema.organization).where(eq(schema.organization.id, id));
      return row && view(row);
    },
    /** The person's organizations with their role in each, oldest membership first. */
    async of(userId: string): Promise<(Organization & { role: OrganizationRole })[]> {
      return (await db().select({ organization: schema.organization, role: schema.membership.role }).from(schema.membership)
        .innerJoin(schema.organization, eq(schema.organization.id, schema.membership.organizationId))
        .where(eq(schema.membership.userId, userId)).orderBy(asc(schema.membership.createdAt)))
        .map(({ organization, role }) => ({ ...view(organization), role }));
    },
    async role(organizationId: string, userId: string): Promise<OrganizationRole | undefined> {
      return (await membership(organizationId, userId))?.role;
    },
    async remember(userId: string, organizationId: string) {
      await db().update(schema.user).set({ lastOrganizationId: organizationId }).where(eq(schema.user.id, userId));
    },
    /** Updates the active organization's public description. */
    async setDescription(organizationId: string, description: string) {
      await db().update(schema.organization).set({ description }).where(eq(schema.organization.id, organizationId));
    },
    members,
    /** The organization's photo, if it has one. */
    async logo(organizationId: string): Promise<{ type: string; data: Buffer } | undefined> {
      return (await db().select({ type: schema.organizationLogo.type, data: schema.organizationLogo.data }).from(schema.organizationLogo).where(eq(schema.organizationLogo.organizationId, organizationId)))[0];
    },
    /** Replaces the photo, or removes it with `null`. */
    setLogo(organizationId: string, logo: { type: string; data: Buffer } | null, now: Date) {
      return transaction(async () => {
        await db().delete(schema.organizationLogo).where(eq(schema.organizationLogo.organizationId, organizationId));
        if (logo) await db().insert(schema.organizationLogo).values({ organizationId, ...logo, updatedAt: now });
        await db().update(schema.organization).set({ logoUpdatedAt: logo ? now : null }).where(eq(schema.organization.id, organizationId));
      });
    },
    async join(organizationId: string, userId: string, role: OrganizationRole, now: Date) {
      await db().insert(schema.membership).values({ organizationId, userId, role, createdAt: now }).onConflictDoNothing();
    },
    /** An organization always keeps at least one admin. */
    setRole(organizationId: string, userId: string, role: OrganizationRole): Promise<Member> {
      return transaction(async () => {
        const current = await membership(organizationId, userId);
        if (!current) throw new OrganizationError(404, 'Member not found');
        if (role !== 'admin' && await owner(userId)) throw new OrganizationError(409, 'The owner of this instance is always an admin.');
        if (current.role === 'admin' && role !== 'admin' && await admins(organizationId) === 1) throw new OrganizationError(409, 'An organization needs at least one admin.');
        await db().update(schema.membership).set({ role }).where(and(eq(schema.membership.organizationId, organizationId), eq(schema.membership.userId, userId)));
        return (await members(organizationId)).find((member) => member.userId === userId)!;
      });
    },
    remove(organizationId: string, userId: string) {
      return transaction(async () => {
        const current = await membership(organizationId, userId);
        if (!current) throw new OrganizationError(404, 'Member not found');
        if (await owner(userId)) throw new OrganizationError(409, 'The owner of this instance cannot be removed.');
        if (current.role === 'admin' && await admins(organizationId) === 1) throw new OrganizationError(409, 'An organization needs at least one admin.');
        await db().delete(schema.membership).where(and(eq(schema.membership.organizationId, organizationId), eq(schema.membership.userId, userId)));
        // Tasks they were responsible for here are free again.
        await db().update(schema.task).set({ assigneeId: null }).where(and(eq(schema.task.organizationId, organizationId), eq(schema.task.assigneeId, userId)));
        await db().update(schema.user).set({ lastOrganizationId: null }).where(and(eq(schema.user.id, userId), eq(schema.user.lastOrganizationId, organizationId)));
      });
    },
  };
}
