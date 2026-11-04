import { expect, it, vi } from 'vitest';
import { createLocalValidationActions } from '../../apps/api/src/local-validation.ts';
import type { LocalValidationHistory } from '../../packages/domain/src/local-validation.ts';
import { GitHubError } from '../../packages/runner/src/github.ts';

it('fails closed if the GitHub account changes between repositories in one task-history response', async () => {
  let generation = 0;
  const revision = (id: string, repository: string) => ({
    id, taskId: 'task', repository, branch: 'main', commitSha: 'a'.repeat(40), instructions: 'Synthetic only.',
    createdBy: { id: 'person', name: 'Person' }, createdAt: '2026-10-30T10:00:00Z', reports: [], reportsTruncated: false,
  });
  const history: LocalValidationHistory = {
    revisions: [revision('r1', 'Acme/first'), revision('r2', 'Acme/second')], restricted: false, truncated: false,
  };
  const validationAccess = vi.fn(async (repository: string) => {
    if (repository === 'Acme/second') generation++;
  });
  const assertValidationIdentity = vi.fn(async (expected: number) => {
    if (generation !== expected) throw new GitHubError(503, 'GitHub connection changed or is unavailable. Try again.');
  });
  const github = {
    validationIdentity: vi.fn(async () => generation), assertValidationIdentity, validationAccess,
    validationBranch: vi.fn(),
  };
  const actions = createLocalValidationActions({
    persistence: { localValidation: { in: () => ({ task: vi.fn(async () => undefined), history: vi.fn(async () => history) }) } } as never,
    now: () => new Date('2026-10-30T10:00:00Z'),
    github: () => github as never,
  });

  await expect(actions.history({ id: 'person', organizationId: 'org', role: 'admin' }, 'task')).rejects.toMatchObject({ statusCode: 503, reason: 'github_unavailable' });
  expect(validationAccess).toHaveBeenCalledTimes(2);
  expect(assertValidationIdentity).toHaveBeenCalledWith(0);
});
