import { expect, it } from 'vitest';
import { actionDigest, parseActionProposal } from '../../packages/domain/src/local-action-proposal.ts';

const proposal = {
  actionId: 'action-1', taskId: 'task-1', deviceId: 'device-1', actorId: 'user-1', organizationId: 'org-1', expiresAt: '2026-12-01T12:00:00Z', repository: 'Aurora/test', revision: 'a'.repeat(40),
  executable: 'python3', args: ['-m', 'venv', '.venv'], cwd: 'project', shell: false,
  target: 'host', network: 'none', privilege: 'user', effects: ['Create .venv in project'],
};

it('accepts an arbitrary executable as a proposal without executing it', () => {
  expect(parseActionProposal(proposal)).toEqual(proposal);
  expect(parseActionProposal({ ...proposal, executable: 'cargo', args: ['test'] }).executable).toBe('cargo');
  expect(parseActionProposal({ ...proposal, args: ['--flag', ''] }).args).toEqual(['--flag', '']);
});

it('binds approvals to command, revision, effects and device', () => {
  const digest = actionDigest(proposal);
  for (const changed of [
    { ...proposal, args: ['-m', 'pip', 'install', 'example'] },
    { ...proposal, revision: 'b'.repeat(40) },
    { ...proposal, deviceId: 'device-2' },
    { ...proposal, effects: ['Modify global installation'] },
  ]) expect(actionDigest(changed)).not.toBe(digest);
  expect(actionDigest({ ...proposal })).toBe(digest);
});

it('rejects undeclared fields, malformed revisions and shell interpretation', () => {
  expect(() => parseActionProposal({ ...proposal, revision: 'main' })).toThrow();
  expect(() => parseActionProposal({ ...proposal, shell: true })).toThrow();
  expect(() => parseActionProposal({ ...proposal, cwd: '../other' })).toThrow();
  expect(() => parseActionProposal({ ...proposal, cwd: '/Users/person' })).toThrow();
  expect(() => parseActionProposal({ ...proposal, extra: 'unapproved' })).toThrow();
});

it('treats a host software install as a distinct, source-bound action', () => {
  const install = { ...proposal, executable: 'brew', args: ['install', 'python@3.13'], installation: true, source: 'Homebrew formula python@3.13', version: '3.13', network: 'required', effects: ['Install a persistent tool for this user'] };
  expect(parseActionProposal(install)).toEqual(install);
  expect(actionDigest(install)).not.toBe(actionDigest(proposal));
  expect(() => parseActionProposal({ ...install, source: '' })).toThrow();
});

it('binds a long-running local service to an approved port and network disclosure', () => {
  const service = { ...proposal, mode: 'service', port: 4321, network: 'required' };
  expect(parseActionProposal(service)).toEqual(service);
  expect(actionDigest({ ...service, port: 4322 })).not.toBe(actionDigest(service));
  expect(() => parseActionProposal({ ...service, port: 80 })).toThrow();
});

it('binds a taskless workspace action to its owned worktree and published source commit', () => {
  const { taskId: _taskId, ...base } = proposal;
  const workspace = { ...base, worktreeId: 'worktree-1', sourceKind: 'published-commit' };
  expect(parseActionProposal(workspace)).toEqual(workspace);
  expect(actionDigest({ ...workspace, worktreeId: 'worktree-2' })).not.toBe(actionDigest(workspace));
  expect(() => parseActionProposal({ ...workspace, taskId: 'task-1' })).toThrow();
  expect(() => parseActionProposal(base)).toThrow();
});

it('binds a dirty workspace action to its frozen snapshot digest, not merely its base commit', () => {
  const { taskId: _taskId, ...base } = proposal;
  const snapshot = { ...base, worktreeId: 'worktree-1', sourceKind: 'worktree-snapshot', sourceDigest: 'b'.repeat(64) };
  expect(parseActionProposal(snapshot)).toEqual(snapshot);
  expect(actionDigest({ ...snapshot, sourceDigest: 'c'.repeat(64) })).not.toBe(actionDigest(snapshot));
  expect(() => parseActionProposal({ ...snapshot, sourceDigest: undefined })).toThrow();
});
