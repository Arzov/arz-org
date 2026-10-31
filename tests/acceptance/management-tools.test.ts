import { beforeEach, expect, it, vi } from 'vitest';
import { createManagementTools } from '../../apps/api/src/management-tools.ts';
import type { TaskActor } from '../../packages/domain/src/tasks.ts';

const admin: TaskActor = { id: 'admin', organizationId: 'org-a', role: 'admin', agentKey: 'ceo' };
const collaborator: TaskActor = { ...admin, id: 'person', role: 'collaborator' };
const currentTask = { id: 'task-a', identifier: 'WEB-1', version: 3, projectKey: 'WEB' };
const scope = {
  labels: { list: vi.fn(async () => ['type:feature']), add: vi.fn(async () => ['type:feature']), remove: vi.fn(async () => []) },
  byIdentifier: vi.fn(async () => currentTask),
  setArchived: vi.fn(async () => ({ ...currentTask, version: 4 })), remove: vi.fn(async () => undefined),
  editComment: vi.fn(async () => ({ id: 'comment' })), removeComment: vi.fn(async () => undefined), events: vi.fn(async () => []),
};
const organizations = {
  get: vi.fn(async () => ({ id: 'org-a', key: 'ACM', name: 'Acme' })),
  of: vi.fn(async () => [{ id: 'org-a', role: 'admin' }]), members: vi.fn(async () => [{ userId: 'person', role: 'collaborator' }]),
  setRole: vi.fn(async () => ({ userId: 'person', role: 'admin' })), remove: vi.fn(async () => undefined),
  create: vi.fn(async () => ({ id: 'new-org', key: 'NEW', name: 'New organization' })),
  setGithubOrganization: vi.fn(async () => undefined),
};
const persistence = { tasks: { in: vi.fn(() => scope) }, organizations };
const now = () => new Date('2026-10-31T12:00:00Z');
const tools = () => createManagementTools({ persistence: persistence as never, now });
async function call(name: string, input: object, actor = admin) {
  const tool = tools()[name];
  if (!tool) throw new Error(`Missing tool ${name}`);
  return tool.execute(tool.input.parse(input), actor);
}
beforeEach(() => { vi.clearAllMocks(); });

it('allows admin vocabulary management using the fixed actor organization and existing store normalization', async () => {
  await call('create_label', { name: ' Type:Feature ' });
  expect(persistence.tasks.in).toHaveBeenCalledWith('org-a');
  expect(scope.labels.add).toHaveBeenCalledWith(' Type:Feature ', 'admin', now());
  await call('remove_label', { name: 'type:feature', confirmation: 'remove' });
  expect(scope.labels.remove).toHaveBeenCalledWith('type:feature');
});

it('denies collaborator label writes and rejects caller-supplied identity or missing destructive confirmation', async () => {
  await expect(call('create_label', { name: 'type:feature' }, collaborator)).rejects.toMatchObject({ statusCode: 403 });
  await expect(call('remove_label', { name: 'type:feature', confirmation: 'remove' }, collaborator)).rejects.toMatchObject({ statusCode: 403 });
  await expect(call('create_label', { name: 'type:feature', organizationId: 'other', role: 'admin' })).rejects.toThrow();
  await expect(call('remove_label', { name: 'type:feature' })).rejects.toThrow();
  expect(scope.labels.add).not.toHaveBeenCalled();
  expect(scope.labels.remove).not.toHaveBeenCalled();
});

it('archives and restores with current task version and actor, but requires admin typed confirmation for deletion', async () => {
  await call('archive_task', { identifier: 'WEB-1', version: 3 }, collaborator);
  expect(scope.setArchived).toHaveBeenCalledWith('task-a', true, 3, collaborator, now());
  await call('restore_task', { identifier: 'WEB-1', version: 3 });
  expect(scope.setArchived).toHaveBeenCalledWith('task-a', false, 3, admin, now());
  await expect(call('delete_task', { identifier: 'WEB-1' })).rejects.toThrow();
  await expect(call('delete_task', { identifier: 'WEB-1', confirmation: 'delete' }, collaborator)).rejects.toMatchObject({ statusCode: 403 });
  expect(scope.remove).not.toHaveBeenCalled();
  await call('delete_task', { identifier: 'WEB-1', confirmation: 'delete' });
  expect(scope.remove).toHaveBeenCalledWith('task-a');
});

it('preserves comment authorship checks through the existing actor-aware store', async () => {
  await call('edit_task_comment', { identifier: 'WEB-1', commentId: 'comment', body: 'Corrected observation' }, collaborator);
  expect(scope.editComment).toHaveBeenCalledWith('task-a', 'comment', 'Corrected observation', collaborator, now());
  await call('delete_task_comment', { identifier: 'WEB-1', commentId: 'comment', confirmation: 'delete' });
  expect(scope.removeComment).toHaveBeenCalledWith('task-a', 'comment', admin);
  await call('list_task_events', { identifier: 'WEB-1' });
  expect(scope.events).toHaveBeenCalledWith('task-a');
});

it('exposes organization/member reads and guards admin role changes and removals', async () => {
  await call('organization_get', {}, collaborator);
  expect(organizations.get).toHaveBeenCalledWith('org-a');
  await call('organization_list', {}, collaborator);
  expect(organizations.of).toHaveBeenCalledWith('person');
  await call('list_members', {}, collaborator);
  expect(organizations.members).toHaveBeenCalledWith('org-a');
  await expect(call('member_set_role', { userId: 'person', role: 'admin', confirmation: 'change-role' }, collaborator)).rejects.toMatchObject({ statusCode: 403 });
  await expect(call('member_remove', { userId: 'person', confirmation: 'remove' }, collaborator)).rejects.toMatchObject({ statusCode: 403 });
  await call('member_set_role', { userId: 'person', role: 'admin', confirmation: 'change-role' });
  expect(organizations.setRole).toHaveBeenCalledWith('org-a', 'person', 'admin');
  await call('member_remove', { userId: 'person', confirmation: 'remove' });
  expect(organizations.remove).toHaveBeenCalledWith('org-a', 'person');
});

it('keeps credential input, human reports, recursive chat execution and public exposure out of generic tools', () => {
  const registry = tools();
  for (const name of ['password_set', 'mfa_setup', 'provider_set_secret', 'create_human_report', 'chat_send', 'publication_enable']) expect(registry[name]).toBeUndefined();
});

it('projects only safe personal connection fields and uses the initiating user for diagnostics', async () => {
  const options = vi.fn(async () => []);
  const usage = vi.fn(async () => []);
  const connections = vi.fn(() => ({
    claude: { status: async () => ({ available: true, loggedIn: true, email: 'user@example.invalid', loginPending: false, code: 'MUST-NOT-LEAK', token: 'MUST-NOT-LEAK' }) },
    codex: { status: async () => ({ installed: true, connected: true, account: 'user', loginPending: false, code: 'MUST-NOT-LEAK' }) },
    github: { status: async () => ({ installed: true, connected: false, account: null, loginPending: true, verificationUri: 'MUST-NOT-LEAK' }) },
    catalog: { options }, usage: { usage },
  }));
  const registry = createManagementTools({ persistence: persistence as never, now, connections: connections as never });
  const statuses = await registry.connection_status!.execute({}, collaborator);
  expect(JSON.stringify(statuses)).not.toContain('MUST-NOT-LEAK');
  expect(statuses).toMatchObject({ connections: { claude: { installed: true, connected: true }, github: { connected: false } } });
  await registry.runtime_options!.execute({}, collaborator);
  await registry.runtime_usage!.execute({ refresh: true, harness: 'claude' }, collaborator);
  expect(connections.mock.calls.every(args => (args as unknown as [string])[0] === 'person')).toBe(true);
  expect(options).toHaveBeenCalledOnce();
  expect(usage).toHaveBeenCalledWith(true, 'claude');
});

it('reports missing personal services without falling back to other accounts', async () => {
  const registry = createManagementTools({ persistence: persistence as never, now, connections: (() => ({})) as never });
  expect(await registry.connection_status!.execute({}, admin)).toEqual({ connections: {} });
  await expect(registry.runtime_options!.execute({}, admin)).rejects.toMatchObject({ statusCode: 503 });
  await expect(registry.runtime_usage!.execute({}, admin)).rejects.toMatchObject({ statusCode: 503 });
});

it('creates an organization as admin without silently retargeting the active run', async () => {
  const result = await call('organization_create', { key: 'NEW', name: 'New organization' });
  expect(organizations.create).toHaveBeenCalledWith({ key: 'NEW', name: 'New organization', createdBy: admin.id }, now(), { remember: false });
  expect(result).toMatchObject({ organization: { id: 'new-org' }, activeOrganizationId: 'org-a' });
});

it('links a GitHub organization only after verifying the initiating admin membership', async () => {
  const check = vi.fn(async () => 'member');
  const connections = vi.fn(() => ({ githubMembership: { check } }));
  const registry = createManagementTools({ persistence: persistence as never, now, connections: connections as never });
  await registry.organization_github_link!.execute({ login: 'Acme' }, admin);
  expect(check).toHaveBeenCalledWith('Acme');
  expect(organizations.setGithubOrganization).toHaveBeenCalledWith('org-a', 'Acme');
  expect(connections).toHaveBeenCalledWith('admin');
  check.mockResolvedValueOnce('not-connected');
  await expect(registry.organization_github_link!.execute({ login: 'Other' }, admin)).rejects.toMatchObject({ statusCode: 409 });
  await expect(registry.organization_github_link!.execute({ login: 'Acme' }, collaborator)).rejects.toMatchObject({ statusCode: 403 });
  await registry.organization_github_unlink!.execute({ confirmation: 'unlink' }, admin);
  expect(organizations.setGithubOrganization).toHaveBeenCalledWith('org-a', null);
});

it('reads GitHub link status and fails nonmember or missing-connector linking without mutating the association', async () => {
  const linkedOrganizations = { ...organizations, get: vi.fn(async (): Promise<{ id: string; githubOrganization: string | null }> => ({ id: 'org-a', githubOrganization: 'Acme' })) };
  const check = vi.fn(async () => 'member');
  const options = { persistence: { ...persistence, organizations: linkedOrganizations } as never, now };
  const registry = createManagementTools({ ...options, connections: (() => ({ githubMembership: { check } })) as never });
  expect(await registry.organization_github_get!.execute({}, admin)).toEqual({ login: 'Acme', membership: 'member' });
  check.mockResolvedValueOnce('not-member');
  await expect(registry.organization_github_link!.execute({ login: 'Other' }, admin)).rejects.toMatchObject({ statusCode: 409 });
  expect(organizations.setGithubOrganization).not.toHaveBeenCalled();

  const disconnected = createManagementTools({ ...options, connections: (() => ({})) as never });
  expect(await disconnected.organization_github_get!.execute({}, admin)).toEqual({ login: 'Acme', membership: 'not-connected' });
  await expect(disconnected.organization_github_link!.execute({ login: 'Other' }, admin)).rejects.toMatchObject({ statusCode: 409 });
  expect(organizations.setGithubOrganization).not.toHaveBeenCalled();

  linkedOrganizations.get.mockResolvedValueOnce({ id: 'org-a', githubOrganization: null });
  expect(await registry.organization_github_get!.execute({}, admin)).toEqual({ login: null, membership: 'unlinked' });
});
