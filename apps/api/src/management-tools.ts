import { z } from 'zod';
import { COMMENT_MAX_LENGTH, type TaskActor } from '../../../packages/domain/src/tasks.ts';
import { HARNESSES } from '../../../packages/domain/src/runtimes.ts';
import type { Persistence } from '../../../packages/persistence/src/index.ts';
import { OrganizationError } from '../../../packages/persistence/src/organizations.ts';
import { ConnectionError } from '../../../packages/runner/src/device-login.ts';
import type { UserConnections } from './connections.ts';

export interface ManagementTool {
  description: string;
  input: z.ZodType;
  requiredRole?: 'admin';
  execute: (input: unknown, actor: TaskActor) => Promise<unknown>;
}

function tool<Schema extends z.ZodType>(
  description: string,
  input: Schema,
  execute: (input: z.output<Schema>, actor: TaskActor) => Promise<unknown>,
): ManagementTool {
  return { description, input, execute: async (value, actor) => execute(input.parse(value), actor) };
}

const text = (max: number) => z.string().trim().min(1).max(max);
const identifier = text(32);
const label = z.string().min(1).max(200);
const version = z.number().int().positive();
const admin = (actor: TaskActor) => {
  if (actor.role !== 'admin') throw new OrganizationError(403, 'Administrator required');
};

export function createManagementTools(options: {
  persistence: Pick<Persistence, 'tasks' | 'organizations'>;
  now: () => Date;
  connections?: UserConnections;
}): Record<string, ManagementTool> {
  const { persistence, now } = options;
  const { tasks, organizations } = persistence;
  const archive = (archived: boolean) => tool(
    `${archived ? 'Archive' : 'Restore'} a task in the current organization using its current version.`,
    z.strictObject({ identifier, version }),
    async ({ identifier, version }, actor) => {
      const scope = tasks.in(actor.organizationId);
      return scope.setArchived((await scope.byIdentifier(identifier)).id, archived, version, actor, now());
    },
  );
  const registry: Record<string, ManagementTool> = {
    create_label: tool('Create an organization label (admin only); the store normalizes its name.', z.strictObject({ name: label }), async ({ name }, actor) => {
      admin(actor);
      return { labels: await tasks.in(actor.organizationId).labels.add(name, actor.id, now()) };
    }),
    remove_label: tool('Remove an organization label (admin only), after explicit confirmation.', z.strictObject({ name: label, confirmation: z.literal('remove') }), async ({ name }, actor) => {
      admin(actor);
      return { labels: await tasks.in(actor.organizationId).labels.remove(name) };
    }),
    archive_task: archive(true),
    restore_task: archive(false),
    delete_task: tool('Permanently delete a task (admin only), after explicit confirmation.', z.strictObject({ identifier, confirmation: z.literal('delete') }), async ({ identifier }, actor) => {
      admin(actor);
      const scope = tasks.in(actor.organizationId);
      await scope.remove((await scope.byIdentifier(identifier)).id);
      return { deleted: true };
    }),
    edit_task_comment: tool('Edit only a comment authored by the initiating person; admins cannot rewrite another person words.', z.strictObject({ identifier, commentId: text(128), body: text(COMMENT_MAX_LENGTH) }), async ({ identifier, commentId, body }, actor) => {
      const scope = tasks.in(actor.organizationId);
      return scope.editComment((await scope.byIdentifier(identifier)).id, commentId, body, actor, now());
    }),
    delete_task_comment: tool('Delete a task comment after explicit confirmation, preserving author checks.', z.strictObject({ identifier, commentId: text(128), confirmation: z.literal('delete') }), async ({ identifier, commentId }, actor) => {
      const scope = tasks.in(actor.organizationId);
      await scope.removeComment((await scope.byIdentifier(identifier)).id, commentId, actor);
      return { deleted: true };
    }),
    list_task_events: tool('Read the event history of a task in the current organization.', z.strictObject({ identifier }), async ({ identifier }, actor) => {
      const scope = tasks.in(actor.organizationId);
      return { events: await scope.events((await scope.byIdentifier(identifier)).id) };
    }),
    organization_get: tool('Read the current organization.', z.strictObject({}), async (_input, actor) => ({ organization: await organizations.get(actor.organizationId) })),
    organization_list: tool('List the organizations the person belongs to.', z.strictObject({}), async (_input, actor) => ({ organizations: await organizations.of(actor.id) })),
    organization_create: tool('Create an organization as an admin. The active agent run stays in its original organization; select a new organization explicitly in the interface.', z.strictObject({ key: z.string().regex(/^[A-Z]{3}$/), name: text(80), description: z.string().max(4000).optional() }), async (input, actor) => {
      admin(actor);
      return { organization: await organizations.create({ ...input, createdBy: actor.id }, now(), { remember: false }), activeOrganizationId: actor.organizationId };
    }),
    organization_github_unlink: tool('Unlink the organization GitHub association (admin only); does not log the person out of GitHub.', z.strictObject({ confirmation: z.literal('unlink') }), async (_input, actor) => {
      admin(actor);
      await organizations.setGithubOrganization(actor.organizationId, null);
      return { login: null, membership: 'unlinked' };
    }),
    list_members: tool('List current organization members, marking the person you act for.', z.strictObject({}), async (_input, actor) => ({
      members: (await organizations.members(actor.organizationId)).map((member) => ({ ...member, you: member.userId === actor.id })),
    })),
    member_set_role: tool('Change a current organization member role (admin only), after explicit confirmation. The organization must keep an admin.', z.strictObject({ userId: text(128), role: z.enum(['admin', 'collaborator']), confirmation: z.literal('change-role') }), async ({ userId, role }, actor) => {
      admin(actor);
      return { member: await organizations.setRole(actor.organizationId, userId, role) };
    }),
    member_remove: tool('Remove a current organization member (admin only), after explicit confirmation. The organization must keep an admin.', z.strictObject({ userId: text(128), confirmation: z.literal('remove') }), async ({ userId }, actor) => {
      admin(actor);
      await organizations.remove(actor.organizationId, userId);
      return { removed: true };
    }),
  };

  const connections = options.connections;
  if (connections) {
    registry.organization_github_get = tool('Read the current organization GitHub link and the initiating person membership status.', z.strictObject({}), async (_input, actor) => {
      const login = (await organizations.get(actor.organizationId))?.githubOrganization ?? null;
      const checker = connections(actor.id).githubMembership;
      return { login, membership: !login ? 'unlinked' : checker ? await checker.check(login) : 'not-connected' };
    });
    registry.organization_github_link = tool('Link a GitHub organization (admin only) after checking the initiating person belongs to it.', z.strictObject({ login: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/) }), async ({ login }, actor) => {
      admin(actor);
      const checker = connections(actor.id).githubMembership;
      const membership = checker ? await checker.check(login) : 'not-connected';
      if (membership !== 'member') throw new OrganizationError(409, membership === 'not-connected' ? 'Connect your GitHub account first.' : `Your GitHub account is not a member of ${login}.`);
      await organizations.setGithubOrganization(actor.organizationId, login);
      return { login, membership };
    });
    registry.runtime_options = tool('Read the person’s available runtime options.', z.strictObject({}), async (_input, actor) => {
      const catalog = connections(actor.id).catalog;
      if (!catalog) throw new ConnectionError(503, 'Runtime connection unavailable');
      return { runtimes: await catalog.options() };
    });
    registry.runtime_usage = tool('Read the person’s runtime usage, optionally refreshing one harness.', z.strictObject({ refresh: z.boolean().optional(), harness: z.enum(HARNESSES).optional() }), async ({ refresh, harness }, actor) => {
      const usage = connections(actor.id).usage;
      if (!usage) throw new ConnectionError(503, 'Runtime connection unavailable');
      return { usage: await usage.usage(refresh, harness) };
    });
    registry.connection_status = tool('Read personal connection status only; never starts login or returns login codes.', z.strictObject({}), async (_input, actor) => {
      const mine = connections(actor.id);
      const statuses: Record<string, { installed: boolean; connected: boolean; account: string | null; loginPending: boolean }> = {};
      if (mine.claude) {
        const status = await mine.claude.status();
        statuses.claude = { installed: status.available === true, connected: status.loggedIn === true, account: typeof status.email === 'string' ? status.email : null, loginPending: status.loginPending === true };
      }
      for (const name of ['codex', 'github'] as const) {
        const service = mine[name];
        if (!service) continue;
        const status = await service.status();
        statuses[name] = { installed: status.installed === true, connected: status.connected === true, account: typeof status.account === 'string' ? status.account : null, loginPending: status.loginPending === true };
      }
      return { connections: statuses };
    });
  }
  for (const name of ['create_label', 'remove_label', 'delete_task', 'organization_create', 'organization_github_link', 'organization_github_unlink', 'member_set_role', 'member_remove']) {
    if (registry[name]) registry[name].requiredRole = 'admin';
  }
  return registry;
}
