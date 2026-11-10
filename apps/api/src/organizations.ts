import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { hashPassword } from 'better-auth/crypto';
import { z } from 'zod';
import { TASK_STATUSES } from '../../../packages/domain/src/tasks.ts';
import { OrganizationError, ORGANIZATION_KEY, type openPersistence, type OrganizationRole } from '../../../packages/persistence/src/index.ts';

type Persistence = Awaited<ReturnType<typeof openPersistence>>;
type User = NonNullable<Awaited<ReturnType<Persistence['findUserById']>>>;
/** A signed-in person acting in one organization: `role` is their role there. */
export type Actor = User & { organizationId: string; role: OrganizationRole };

export const ORGANIZATION_HEADER = 'x-zorg-organization';
const email = z.email().max(254).transform((value) => value.toLowerCase());
const password = z.string().min(8).max(128);
const setupInput = z.strictObject({
  token: z.string().min(1).max(256), name: z.string().trim().min(1).max(120), email, password,
  organization: z.strictObject({ name: z.string().trim().min(1).max(80), key: z.string().regex(ORGANIZATION_KEY) }),
});
const descriptionInput = z.strictObject({ description: z.string().trim().max(1000) });
const switchInput = z.strictObject({ organizationId: z.string().min(1).max(64) });
const memberInput = z.strictObject({ userId: z.string().min(1).max(128) });
const roleInput = z.strictObject({ role: z.enum(['admin', 'collaborator']) });
const invitationInput = z.strictObject({ email, name: z.string().trim().min(1).max(120), role: z.enum(['admin', 'collaborator']).default('collaborator') });
const tokenInput = z.strictObject({ token: z.string().min(32).max(256) });
const acceptInput = z.strictObject({ token: z.string().min(32).max(256), password });
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const sameSecret = (left: string, right: string) => {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
};

/**
 * The organization a request acts in: the `X-Zorg-Organization` header, else the person's last organization,
 * else their first membership. A header naming an organization they do not belong to is refused.
 */
export async function resolveOrganization(persistence: Persistence, user: User, request: FastifyRequest, ignoreHeader = false): Promise<{ organizationId: string; role: OrganizationRole } | 'forbidden' | undefined> {
  const requested = request.headers[ORGANIZATION_HEADER];
  if (!ignoreHeader && typeof requested === 'string' && requested) {
    const role = await persistence.organizations.role(requested, user.id);
    return role ? { organizationId: requested, role } : 'forbidden';
  }
  const memberships = await persistence.organizations.of(user.id);
  const chosen = memberships.find((entry) => entry.id === user.lastOrganizationId) ?? memberships[0];
  return chosen && { organizationId: chosen.id, role: chosen.role };
}

/** Where an organization's photo is served, versioned so a new photo is never shown from the browser's cache. */
const logoUrl = (organizationId: string, updatedAt: string | null) => updatedAt ? `/api/organizations/${organizationId}/logo?v=${Date.parse(updatedAt)}` : null;
/** Photos are images a browser shows safely: the bytes must prove the type. SVG is refused, since it can carry scripts. */
const IMAGE_TYPES: [string, (bytes: Buffer) => boolean][] = [
  ['image/png', (bytes) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ['image/jpeg', (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff],
  ['image/gif', (bytes) => ['GIF87a', 'GIF89a'].includes(bytes.subarray(0, 6).toString('latin1'))],
  ['image/webp', (bytes) => bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP'],
];
const LOGO_MAX_BYTES = 1_000_000;
function readImage(value: unknown): { type: string; data: Buffer } | undefined {
  const match = typeof value === 'string' ? /^data:[\w/+.-]+;base64,([A-Za-z0-9+/=]+)$/.exec(value) : null;
  if (!match) return undefined;
  const data = Buffer.from(match[1]!, 'base64');
  const type = IMAGE_TYPES.find(([, test]) => test(data))?.[0];
  return type && data.length <= LOGO_MAX_BYTES ? { type, data } : undefined;
}

/** What the web app knows about the person: their organizations and the active one with their role in it. */
export async function publicUser(persistence: Persistence, user: User, active?: { organizationId: string; role: OrganizationRole }) {
  const organizations = (await persistence.organizations.of(user.id)).map(({ id, key, name, role, logoUpdatedAt }) => ({ id, key, name, role, logo: logoUrl(id, logoUpdatedAt) }));
  const current = active && organizations.find((entry) => entry.id === active.organizationId);
  const mfa = await persistence.security.mfa.enabled(user.id);
  return {
    mfa,
    id: user.id, email: user.email, name: user.name, mustChangePassword: user.mustChangePassword, instanceOwner: user.instanceOwner,
    role: current?.role ?? 'collaborator', organization: current ? { id: current.id, key: current.key, name: current.name, logo: current.logo } : null, organizations,
  };
}

export function registerOrganizationRoutes(server: FastifyInstance, options: {
  persistence: Persistence;
  /** Signed in, password rotated, acting in an organization (`admin` requires that role there). */
  authorize: (request: FastifyRequest, reply: FastifyReply, admin?: boolean) => Promise<Actor | undefined>;
  /** Signed in, with or without an active organization. */
  authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<User | undefined>;
  /** One-time first-run token, present only while the server waits for setup. */
  setupToken: () => string | undefined;
  onSetupComplete: () => void;
  /** Where invitation links point when the app is published; null keeps the inviting browser's own origin. */
  invitationOrigin?: () => Promise<string | null>;
  /** Invitation links are derived from it, so an administrator can copy a pending invitation's link again without it being stored. */
  authSecret: string;
  now: () => Date;
}): void {
  const { persistence, now } = options;
  const fail = (reply: FastifyReply, code: number, error: string) => reply.code(code).send({ error });
  /** The link's secret: unguessable without the server's auth secret, and different for every invitation (a new one changes the expiry). */
  const inviteToken = (organizationId: string, invitee: string, expiresAt: Date) => createHmac('sha256', options.authSecret).update(`zorg-invitation:${organizationId}:${invitee}:${expiresAt.getTime()}`).digest('base64url');
  const guard = async (operation: () => unknown, reply: FastifyReply) => {
    try { return await operation(); }
    catch (error) {
      if (error instanceof OrganizationError) return fail(reply, error.statusCode, error.message);
      throw error;
    }
  };

  server.get('/api/setup', async () => ({ required: await persistence.needsSetup() && !!options.setupToken() }));
  server.post('/api/setup', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (request, reply) => {
    if (!await persistence.needsSetup()) return fail(reply, 409, 'This server is already set up');
    const input = setupInput.safeParse(request.body);
    if (!input.success) return fail(reply, 400, 'Invalid setup');
    const token = options.setupToken();
    if (!token || !sameSecret(input.data.token.trim(), token)) return fail(reply, 403, 'Invalid setup token');
    const passwordHash = await hashPassword(input.data.password);
    const organization = await persistence.setup({ email: input.data.email, name: input.data.name, passwordHash, organization: input.data.organization }, now());
    if (!organization) return fail(reply, 409, 'This server is already set up');
    options.onSetupComplete();
    return reply.code(201).send({ organization: { id: organization.id, key: organization.key, name: organization.name } });
  });

  server.put('/api/session/organization', async (request, reply) => {
    const user = await options.authenticate(request, reply);
    if (!user) return;
    const input = switchInput.safeParse(request.body);
    if (!input.success) return fail(reply, 400, 'Invalid request');
    const role = await persistence.organizations.role(input.data.organizationId, user.id);
    if (!role) return fail(reply, 403, 'Access forbidden');
    await persistence.organizations.remember(user.id, input.data.organizationId);
    return { user: await publicUser(persistence, user, { organizationId: input.data.organizationId, role }) };
  });

  // An overview of the active organization: who and what it has, and how its work stands.
  server.get('/api/organization/overview', async (request, reply) => {
    const actor = await options.authorize(request, reply);
    if (!actor) return;
    const organization = (await persistence.organizations.get(actor.organizationId))!;
    const members = await persistence.organizations.members(actor.organizationId);
    const definitions = persistence.definitions.in(actor.organizationId);
    const projects = (await definitions.projects()).filter((project) => !project.system);
    const tasks = persistence.tasks.in(actor.organizationId);
    const byStatus = Object.fromEntries(await Promise.all(TASK_STATUSES.map(async (status) => [status, (await tasks.list({ status, limit: 1, offset: 0 })).total] as const)));
    const total = Object.values(byStatus).reduce((sum, value) => sum + value, 0);
    return {
      organization: { id: organization.id, key: organization.key, name: organization.name, description: organization.description, createdAt: organization.createdAt, logo: logoUrl(organization.id, organization.logoUpdatedAt) },
      counts: {
        members: members.length, admins: members.filter((member) => member.role === 'admin').length,
        projects: projects.length, repositories: new Set(projects.flatMap((project) => project.repositories.map((repository) => repository.github.toLowerCase()))).size,
        agents: (await definitions.agents()).length, skills: (await definitions.catalog(actor)).skills.filter((skill) => skill.scope === 'organization').length,
        tasks: { total, open: total - byStatus.done! - byStatus.cancelled!, done: byStatus.done, byStatus: Object.fromEntries(Object.entries(byStatus).filter(([, value]) => value > 0)) },
      },
    };
  });
  server.patch('/api/organization', async (request, reply) => {
    const actor = await options.authorize(request, reply, true);
    if (!actor) return;
    const input = descriptionInput.safeParse(request.body);
    if (!input.success) return fail(reply, 400, 'Description must be at most 1000 characters.');
    await persistence.organizations.setDescription(actor.organizationId, input.data.description);
    return { organization: { description: input.data.description } };
  });
  // The photo: any member sees it; only an admin changes it.
  server.get('/api/organizations/:id/logo', async (request, reply) => {
    const user = await options.authenticate(request, reply);
    if (!user) return;
    const { id } = request.params as { id: string };
    const logo = await persistence.organizations.role(id, user.id) ? await persistence.organizations.logo(id) : undefined;
    if (!logo) return fail(reply, 404, 'No photo');
    return reply.header('content-type', logo.type).header('x-content-type-options', 'nosniff').header('content-security-policy', "default-src 'none'")
      .header('cache-control', 'private, max-age=31536000, immutable').send(logo.data);
  });
  server.put('/api/organization/logo', { bodyLimit: 2 * 1024 * 1024 }, async (request, reply) => {
    const actor = await options.authorize(request, reply, true);
    if (!actor) return;
    const image = readImage((request.body as { image?: unknown } | null)?.image);
    if (!image) return fail(reply, 400, 'Use a PNG, JPEG, GIF or WebP image of up to 1 MB.');
    await persistence.organizations.setLogo(actor.organizationId, image, now());
    const organization = (await persistence.organizations.get(actor.organizationId))!;
    return { organization: { id: organization.id, logo: logoUrl(organization.id, organization.logoUpdatedAt) } };
  });
  server.delete('/api/organization/logo', async (request, reply) => {
    const actor = await options.authorize(request, reply, true);
    if (!actor) return;
    await persistence.organizations.setLogo(actor.organizationId, null, now());
    return { organization: { id: actor.organizationId, logo: null } };
  });

  server.get('/api/organization/members', async (request, reply) => {
    const actor = await options.authorize(request, reply);
    if (!actor) return;
    return { members: (await persistence.organizations.members(actor.organizationId)).map((member) => ({ ...member, you: member.userId === actor.id })) };
  });
  server.patch('/api/organization/members/:userId', async (request, reply) => {
    const actor = await options.authorize(request, reply, true);
    if (!actor) return;
    const params = memberInput.safeParse(request.params);
    const input = roleInput.safeParse(request.body);
    if (!params.success || !input.success) return fail(reply, 400, 'Invalid request');
    return guard(async () => {
      const member = await persistence.organizations.setRole(actor.organizationId, params.data.userId, input.data.role);
      return { member: { ...member, you: member.userId === actor.id } };
    }, reply);
  });
  server.delete('/api/organization/members/:userId', async (request, reply) => {
    const actor = await options.authorize(request, reply, true);
    if (!actor) return;
    const params = memberInput.safeParse(request.params);
    if (!params.success) return fail(reply, 400, 'Invalid request');
    return guard(async () => { await persistence.organizations.remove(actor.organizationId, params.data.userId); return { removed: true }; }, reply);
  });

  // Invitations: only admins invite, as a collaborator or an admin of their active organization.
  server.post('/api/invitations', async (request, reply) => {
    const actor = await options.authorize(request, reply, true);
    if (!actor) return;
    const input = invitationInput.safeParse(request.body);
    if (!input.success) return fail(reply, 400, 'Invalid invitation');
    const expiresAt = new Date(now().getTime() + 24 * 60 * 60 * 1000);
    const invitationToken = inviteToken(actor.organizationId, input.data.email, expiresAt);
    if (!await persistence.issueInvitation(actor.organizationId, input.data.email, input.data.name, digest(invitationToken), expiresAt, actor.id, input.data.role)) {
      return fail(reply, 409, 'This person is already a member');
    }
    return reply.code(201).send({ invitationToken, expiresAt: expiresAt.toISOString(), origin: await options.invitationOrigin?.() ?? null });
  });
  // Pending invitations show in the member list; an administrator can copy a link again or cancel it.
  server.get('/api/organization/invitations', async (request, reply) => {
    const actor = await options.authorize(request, reply, true);
    if (!actor) return;
    const origin = await options.invitationOrigin?.() ?? null;
    const invitations = (await persistence.invitations(actor.organizationId)).map((row) => {
      const token = inviteToken(actor.organizationId, row.email, row.expiresAt);
      // An invitation made before links could be derived has no recoverable link: it has to be created again.
      return { email: row.email, name: row.name, role: row.role, expiresAt: row.expiresAt.toISOString(), expired: row.expiresAt.getTime() <= now().getTime(), invitationToken: sameSecret(digest(token), row.tokenHash) ? token : null };
    });
    reply.header('Cache-Control', 'no-store');
    return { invitations, origin };
  });
  server.delete('/api/organization/invitations/:email', async (request, reply) => {
    const actor = await options.authorize(request, reply, true);
    if (!actor) return;
    const params = z.strictObject({ email }).safeParse(request.params);
    if (!params.success) return fail(reply, 400, 'Invalid request');
    if (!await persistence.revokeInvitation(actor.organizationId, params.data.email)) return fail(reply, 404, 'No pending invitation for that email');
    return { removed: true };
  });
  server.get('/api/invitations/:token', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (request, reply) => {
    const params = tokenInput.safeParse(request.params);
    const invitation = params.success ? await persistence.invitation(digest(params.data.token), now()) : undefined;
    if (!invitation) return fail(reply, 404, 'Invalid or expired invitation');
    return { organization: { name: invitation.organization.name }, email: invitation.email, role: invitation.role, existingAccount: invitation.existingAccount };
  });
  server.post('/api/invitations/accept', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    const input = acceptInput.safeParse(request.body);
    if (!input.success) return fail(reply, 400, 'Invalid invitation or password');
    // Hash before claiming. A failed hash or weak password must not consume the invitation.
    const hash = await hashPassword(input.data.password);
    if (!await persistence.acceptInvitation(digest(input.data.token), hash, now())) return fail(reply, 400, 'Invalid or expired invitation');
    return reply.code(201).send({ success: true });
  });
  server.post('/api/invitations/join', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    const user = await options.authenticate(request, reply);
    if (!user) return;
    const input = tokenInput.safeParse(request.body);
    if (!input.success) return fail(reply, 400, 'Invalid invitation');
    const tokenHash = digest(input.data.token);
    const invitation = await persistence.invitation(tokenHash, now());
    const result = await persistence.joinInvitation(tokenHash, user, now());
    if (result === 'mismatch') return fail(reply, 403, 'This invitation is for another account');
    if (result === 'invalid' || !invitation) return fail(reply, 400, 'Invalid or expired invitation');
    const { id, key, name } = invitation.organization;
    return { organization: { id, key, name } };
  });
}
