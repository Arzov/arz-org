import { expect, it, vi } from 'vitest';
import { createManagementTools } from '../../apps/api/src/management-tools.ts';

it('lets the agent read only its own pinned guided job and submit an inert proposal', async () => {
  const actor = { id: 'user', organizationId: 'org', role: 'collaborator' as const };
  const id = '01234567-89ab-4cde-8fab-0123456789ab';
  const sha = 'a'.repeat(40);
  const readRevisionFile = vi.fn(async () => 'Project setup instructions');
  const getJob = vi.fn(() => ({ mode: 'guided' as const, repository: 'Acme/demo', commitSha: sha }));
  const proposeGuided = vi.fn(() => ({ digest: 'd'.repeat(64) }));
  const tools = createManagementTools({ persistence: {} as never, now: () => new Date(), localReview: { getJob, proposeGuided, getAgentOutput: vi.fn(async () => ({ text: '', truncated: false })), getSnapshotFile: vi.fn(() => ''), listGuided: () => [{ id }], createOffer: async () => ({ id }), requestConnection: async () => ({ connected: true }), refreshSource: vi.fn() },
    connections: (() => ({ github: { status: async () => ({ connected: true }) }, repositories: { readRevisionFile } })) as never });
  expect(await tools.list_local_review_jobs!.execute({}, actor)).toEqual({ jobs: [{ id }] });
  expect(await tools.read_local_review_file!.execute({ jobId: id, path: 'README.md' }, actor)).toMatchObject({ content: 'Project setup instructions', revision: sha });
  expect(readRevisionFile).toHaveBeenCalledWith('Acme/demo', sha, 'README.md');
  const fields = { jobId: id, executable: 'python3', args: ['--version'], cwd: '.', shell: false, target: 'host', network: 'none', privilege: 'user', effects: ['Read version'] };
  expect(await tools.propose_local_action!.execute(fields, actor)).toEqual({ proposal: { digest: 'd'.repeat(64) } });
  expect(proposeGuided).toHaveBeenCalledWith(actor, id, expect.objectContaining({ executable: 'python3' }));
});

it('reads the frozen snapshot rather than an outdated GitHub branch for unpublished work', async () => {
  const actor = { id: 'user', organizationId: 'org', role: 'collaborator' as const };
  const id = '01234567-89ab-4cde-8fab-0123456789ab';
  const readRevisionFile = vi.fn(async () => 'outdated published source');
  const getSnapshotFile = vi.fn(() => 'name: unpublished\n');
  const tools = createManagementTools({ persistence: {} as never, now: () => new Date(),
    localReview: { listGuided: () => [], proposeGuided: vi.fn(), getJob: () => ({ mode: 'guided', sourceKind: 'worktree-snapshot', repository: 'Acme/demo', commitSha: 'a'.repeat(40) }), getSnapshotFile } as never,
    connections: (() => ({ repositories: { readRevisionFile } })) as never });
  await expect(tools.read_local_review_file!.execute({ jobId: id, path: 'pubspec.yaml' }, actor)).rejects.toThrow(/snapshot/i);
  expect(await tools.read_local_snapshot_file!.execute({ jobId: id, path: 'pubspec.yaml' }, actor)).toMatchObject({ content: 'name: unpublished\n' });
  expect(getSnapshotFile).toHaveBeenCalledWith(actor, id, 'pubspec.yaml');
  expect(readRevisionFile).not.toHaveBeenCalled();
});
