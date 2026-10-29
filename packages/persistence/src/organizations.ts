import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { and, asc, count, eq } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.ts';

export type OrganizationRole = 'admin' | 'collaborator';
export interface Organization { id: string; key: string; name: string; description: string; githubOrganization: string | null; logoUpdatedAt: string | null; createdAt: string }
export interface Member { userId: string; name: string; email: string; role: OrganizationRole; joinedAt: string }

export class OrganizationError extends Error {
  constructor(readonly statusCode: 400 | 403 | 404 | 409, message: string) { super(message); }
}

/** Organization keys are three uppercase letters, like `ARZ`. */
export const ORGANIZATION_KEY = /^[A-Z]{3}$/;
const view = (row: typeof schema.organization.$inferSelect): Organization => ({
  id: row.id, key: row.key, name: row.name, description: row.description, githubOrganization: row.githubOrganization,
  logoUpdatedAt: row.logoUpdatedAt ? row.logoUpdatedAt.toISOString() : null, createdAt: row.createdAt.toISOString(),
});

/** Organizations and memberships. Roles live on the membership: a person can be admin in one and collaborator in another. */
export function createOrganizationStore(sqlite: Database.Database, db: BetterSQLite3Database<typeof schema>, onCreated: (organizationId: string, createdBy: string, now: Date) => void) {
  const membership = (organizationId: string, userId: string) => db.select().from(schema.membership)
    .where(and(eq(schema.membership.organizationId, organizationId), eq(schema.membership.userId, userId))).get();
  const admins = (organizationId: string) => db.select({ total: count() }).from(schema.membership)
    .where(and(eq(schema.membership.organizationId, organizationId), eq(schema.membership.role, 'admin'))).get()!.total;

  function members(organizationId: string): Member[] {
    return db.select({ userId: schema.user.id, name: schema.user.name, email: schema.user.email, role: schema.membership.role, joinedAt: schema.membership.createdAt })
      .from(schema.membership).innerJoin(schema.user, eq(schema.user.id, schema.membership.userId))
      .where(eq(schema.membership.organizationId, organizationId)).orderBy(asc(schema.membership.createdAt)).all()
      .map((row) => ({ ...row, joinedAt: row.joinedAt.toISOString() }));
  }

  function insert(input: { key: string; name: string; description?: string; createdBy: string }, now: Date): Organization {
    if (!ORGANIZATION_KEY.test(input.key)) throw new OrganizationError(400, 'Organization keys are 3 uppercase letters');
    const name = input.name.trim();
    if (!name || name.length > 80) throw new OrganizationError(400, 'Invalid organization name');
    if (db.select().from(schema.organization).where(eq(schema.organization.key, input.key)).get()) {
      throw new OrganizationError(409, 'An organization with this key already exists');
    }
    const row = db.insert(schema.organization).values({ id: randomUUID(), key: input.key, name, description: input.description ?? '', createdBy: input.createdBy, createdAt: now }).returning().get()!;
    db.insert(schema.membership).values({ organizationId: row.id, userId: input.createdBy, role: 'admin', createdAt: now }).run();
    db.update(schema.user).set({ lastOrganizationId: row.id }).where(eq(schema.user.id, input.createdBy)).run();
    onCreated(row.id, input.createdBy, now);
    return view(row);
  }

  return {
    /** Creates an organization whose creator becomes its first admin. Callers must already be inside a transaction or none. */
    create: insert,
    /** Calls `seed` for every organization with an admin, so a store can fill in missing defaults. */
    ensureAgents(seed: (organizationId: string, adminId: string) => void) {
      for (const row of db.select().from(schema.organization).all()) {
        const admin = db.select().from(schema.membership).where(and(eq(schema.membership.organizationId, row.id), eq(schema.membership.role, 'admin'))).orderBy(asc(schema.membership.createdAt)).get();
        if (admin) seed(row.id, admin.userId);
      }
    },
    get(id: string): Organization | undefined {
      const row = db.select().from(schema.organization).where(eq(schema.organization.id, id)).get();
      return row && view(row);
    },
    /** The person's organizations with their role in each, oldest membership first. */
    of(userId: string): (Organization & { role: OrganizationRole })[] {
      return db.select({ organization: schema.organization, role: schema.membership.role }).from(schema.membership)
        .innerJoin(schema.organization, eq(schema.organization.id, schema.membership.organizationId))
        .where(eq(schema.membership.userId, userId)).orderBy(asc(schema.membership.createdAt)).all()
        .map(({ organization, role }) => ({ ...view(organization), role }));
    },
    role(organizationId: string, userId: string): OrganizationRole | undefined {
      return membership(organizationId, userId)?.role;
    },
    remember(userId: string, organizationId: string) {
      db.update(schema.user).set({ lastOrganizationId: organizationId }).where(eq(schema.user.id, userId)).run();
    },
    /** The linked GitHub organization login, or `null` to unlink. */
    setGithubOrganization(organizationId: string, login: string | null) {
      db.update(schema.organization).set({ githubOrganization: login }).where(eq(schema.organization.id, organizationId)).run();
    },
    members,
    /** The organization's photo, if it has one. */
    logo(organizationId: string): { type: string; data: Buffer } | undefined {
      return db.select({ type: schema.organizationLogo.type, data: schema.organizationLogo.data }).from(schema.organizationLogo).where(eq(schema.organizationLogo.organizationId, organizationId)).get();
    },
    /** Replaces the photo, or removes it with `null`. */
    setLogo(organizationId: string, logo: { type: string; data: Buffer } | null, now: Date) {
      sqlite.transaction(() => {
        db.delete(schema.organizationLogo).where(eq(schema.organizationLogo.organizationId, organizationId)).run();
        if (logo) db.insert(schema.organizationLogo).values({ organizationId, ...logo, updatedAt: now }).run();
        db.update(schema.organization).set({ logoUpdatedAt: logo ? now : null }).where(eq(schema.organization.id, organizationId)).run();
      }).immediate();
    },
    join(organizationId: string, userId: string, role: OrganizationRole, now: Date) {
      db.insert(schema.membership).values({ organizationId, userId, role, createdAt: now }).onConflictDoNothing().run();
    },
    /** An organization always keeps at least one admin. */
    setRole(organizationId: string, userId: string, role: OrganizationRole): Member {
      return sqlite.transaction(() => {
        const current = membership(organizationId, userId);
        if (!current) throw new OrganizationError(404, 'Member not found');
        if (current.role === 'admin' && role !== 'admin' && admins(organizationId) === 1) throw new OrganizationError(409, 'An organization needs at least one admin.');
        db.update(schema.membership).set({ role }).where(and(eq(schema.membership.organizationId, organizationId), eq(schema.membership.userId, userId))).run();
        return members(organizationId).find((member) => member.userId === userId)!;
      }).immediate();
    },
    remove(organizationId: string, userId: string) {
      sqlite.transaction(() => {
        const current = membership(organizationId, userId);
        if (!current) throw new OrganizationError(404, 'Member not found');
        if (current.role === 'admin' && admins(organizationId) === 1) throw new OrganizationError(409, 'An organization needs at least one admin.');
        db.delete(schema.membership).where(and(eq(schema.membership.organizationId, organizationId), eq(schema.membership.userId, userId))).run();
        // Tasks they were responsible for here are free again.
        db.update(schema.task).set({ assigneeId: null }).where(and(eq(schema.task.organizationId, organizationId), eq(schema.task.assigneeId, userId))).run();
        db.update(schema.user).set({ lastOrganizationId: null }).where(and(eq(schema.user.id, userId), eq(schema.user.lastOrganizationId, organizationId))).run();
      }).immediate();
    },
  };
}
