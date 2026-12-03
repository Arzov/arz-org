import { expect, it, vi } from 'vitest';
import { createGuidedActions } from '../../apps/api/src/local-guided-actions.ts';

const sha = 'a'.repeat(40);
const actor = { id: 'person-1', organizationId: 'org-1' };
const job = { id: 'job-1', taskId: 'task-1', deviceId: 'device-1', actorId: actor.id, organizationId: actor.organizationId, repository: 'Aurora/demo', commitSha: sha };
const action = { executable: 'python3', args: ['-m', 'venv', '.venv'], cwd: '.', shell: false as const, target: 'host' as const, network: 'none' as const, privilege: 'user' as const, effects: ['Create .venv inside the disposable checkout'] };

it('does not dispatch a proposed command until its exact action is approved', () => {
  const actions = createGuidedActions(() => new Date('2026-11-01T12:00:00Z'));
  actions.register(job);
  actions.analysis('device-1', job.id, { paths: ['README.md'], notes: ['Python project'] });
  const proposed = actions.propose(actor, job.id, action);
  expect(actions.next('device-1')).toBeNull();
  expect(() => actions.approve(actor, job.id, 'f'.repeat(64))).toThrow();
  actions.approve(actor, job.id, proposed.digest);
  expect(actions.next('device-1')).toMatchObject({ id: job.id, action: proposed.action, digest: proposed.digest });
  expect(actions.next('device-1')).toMatchObject({ id: job.id, action: proposed.action, digest: proposed.digest });
  actions.complete('device-1', job.id, proposed.digest, { outcome: 'completed', summary: 'Environment prepared' });
  expect(actions.next('device-1')).toBeNull();
  expect(actions.get(actor, job.id).result).toMatchObject({ outcome: 'completed' });
  const next = actions.propose(actor, job.id, { ...action, executable: 'cargo', args: ['test'], effects: ['Run project tests'] });
  expect(actions.next('device-1')).toBeNull();
  actions.approve(actor, job.id, next.digest);
  expect(actions.next('device-1')).toMatchObject({ action: { executable: 'cargo' }, digest: next.digest });
});

it('denies cross-actor or device operations and cannot approve changed effects', () => {
  const actions = createGuidedActions(() => new Date('2026-11-01T12:00:00Z'));
  actions.register(job);
  expect(() => actions.analysis('device-2', job.id, { paths: [] })).toThrow();
  actions.analysis('device-1', job.id, { paths: [] });
  expect(() => actions.propose(actor, job.id, { ...action, privilege: 'elevated' })).toThrow(/administrator session/i);
  expect(() => actions.propose(actor, job.id, { ...action, executable: 'sudo' })).toThrow(/elevat/i);
  expect(() => actions.propose(actor, job.id, { ...action, executable: 'brew', args: ['install', 'python'] })).toThrow(/installation/i);
  const proposed = actions.propose(actor, job.id, action);
  expect(() => actions.approve({ id: 'other', organizationId: actor.organizationId }, job.id, proposed.digest)).toThrow();
  expect(() => actions.complete('device-2', job.id, proposed.digest, { outcome: 'completed', summary: 'forged' })).toThrow();
});

it('rejects execution when the approval expires and cancels on stop', () => {
  let time = new Date('2026-11-01T12:00:00Z');
  const actions = createGuidedActions(() => time);
  actions.register(job);
  actions.analysis('device-1', job.id, { paths: [] });
  const proposed = actions.propose(actor, job.id, action);
  time = new Date('2026-11-01T12:11:00Z');
  expect(() => actions.approve(actor, job.id, proposed.digest)).toThrow(/expir/i);
  actions.stop(actor, job.id);
  expect(actions.next('device-1')).toBeNull();
});

it('requires a distinct install confirmation for a persistent host tool', () => {
  const actions = createGuidedActions(() => new Date('2026-11-01T12:00:00Z'));
  actions.register(job);
  actions.analysis('device-1', job.id, { paths: ['pyproject.toml'] });
  const install = actions.propose(actor, job.id, { ...action, executable: 'brew', args: ['install', 'python@3.13'], network: 'required',
    installation: true, source: 'Homebrew formula python@3.13', version: '3.13', effects: ['Persistent tool installation'] });
  expect(() => actions.approve(actor, job.id, install.digest)).toThrow(/install confirmation/i);
  expect(actions.next('device-1')).toBeNull();
  actions.approve(actor, job.id, install.digest, 'install');
  expect(actions.next('device-1')).toMatchObject({ action: { executable: 'brew', installation: true } });
});

it('reports a known platform mismatch instead of proposing an impossible Xcode command', () => {
  const actions = createGuidedActions(() => new Date('2026-11-01T12:00:00Z'));
  actions.register({ ...job, platform: 'linux' });
  actions.analysis('device-1', job.id, { paths: ['App.xcodeproj'] });
  expect(() => actions.propose(actor, job.id, { ...action, executable: 'xcodebuild', args: ['-version'] })).toThrow(/macos/i);
  expect(actions.next('device-1')).toBeNull();
});

it('proposes an approved action for a repository worktree without inventing a Task', () => {
  const actions = createGuidedActions(() => new Date('2026-11-01T12:00:00Z'));
  const { taskId: _taskId, ...source } = job;
  actions.register({ ...source, worktreeId: 'worktree-1', sourceKind: 'published-commit' });
  actions.analysis('device-1', job.id, { paths: ['pubspec.yaml'] });
  const proposed = actions.propose(actor, job.id, action);
  expect(proposed.action).toMatchObject({ worktreeId: 'worktree-1', sourceKind: 'published-commit', repository: job.repository, revision: sha });
  expect(proposed.action).not.toHaveProperty('taskId');
  actions.approve(actor, job.id, proposed.digest);
  expect(actions.next('device-1')).toMatchObject({ action: { worktreeId: 'worktree-1' } });
});

it('pins a dirty worktree proposal to the snapshot digest and rejects a changed source', () => {
  const actions = createGuidedActions(() => new Date('2026-11-01T12:00:00Z'));
  const { taskId: _taskId, ...source } = job;
  const sourceDigest = 'b'.repeat(64);
  actions.register({ ...source, worktreeId: 'worktree-1', sourceKind: 'worktree-snapshot', sourceDigest });
  actions.analysis('device-1', job.id, { paths: ['lib/main.dart'] });
  const proposed = actions.propose(actor, job.id, action);
  expect(proposed.action).toMatchObject({ worktreeId: 'worktree-1', sourceKind: 'worktree-snapshot', sourceDigest });
  expect(() => actions.approve(actor, job.id, 'f'.repeat(64))).toThrow();
  actions.approve(actor, job.id, proposed.digest);
  expect(actions.next('device-1')).toMatchObject({ digest: proposed.digest });
});

it('executes bounded project-local Flutter actions after a one-time scoped session consent', () => {
  const actions = createGuidedActions(() => new Date('2026-11-01T12:00:00Z'));
  const { taskId: _taskId, ...source } = job;
  actions.register({ ...source, worktreeId: 'worktree-1', sourceKind: 'published-commit', autonomy: 'repository-user' });
  actions.analysis('device-1', job.id, { paths: ['pubspec.yaml'] });
  const proposed = actions.propose(actor, job.id, { ...action, executable: 'flutter', args: ['pub', 'get'], network: 'required', effects: ['Install Dart dependencies in the session checkout'] });
  expect(actions.next('device-1')).toMatchObject({ id: job.id, digest: proposed.digest });
  actions.complete('device-1', job.id, proposed.digest, { outcome: 'completed', summary: 'Dependencies ready' });
  const test = actions.propose(actor, job.id, { ...action, executable: 'flutter', args: ['test'], effects: ['Run Flutter tests'] });
  expect(actions.next('device-1')).toMatchObject({ id: job.id, digest: test.digest });
});

it('never auto-approves Git publication, global installs, elevation, shell or a task-only job', () => {
  const actions = createGuidedActions(() => new Date('2026-11-01T12:00:00Z'));
  const { taskId: _taskId, ...source } = job;
  actions.register({ ...source, worktreeId: 'worktree-1', sourceKind: 'published-commit', autonomy: 'repository-user' });
  actions.analysis('device-1', job.id, { paths: ['pubspec.yaml'] });
  expect(() => actions.propose(actor, job.id, { ...action, executable: 'git', args: ['push'], network: 'required', effects: ['Publish changes'] })).toThrow(/publication/i);
  expect(actions.next('device-1')).toBeNull();
  actions.propose(actor, job.id, { ...action, executable: 'brew', args: ['install', 'flutter'], network: 'required', installation: true, source: 'Homebrew', version: '1', effects: ['Persistent host install'] });
  expect(actions.next('device-1')).toBeNull();
  expect(() => actions.propose(actor, job.id, { ...action, executable: 'sudo', args: ['true'] })).toThrow();
  expect(() => actions.propose(actor, job.id, { ...action, executable: 'sh', args: ['-c', 'true'] })).toThrow(/shell|autonomous/i);

  const separate = createGuidedActions(() => new Date('2026-11-01T12:00:00Z'));
  separate.register(job);
  separate.analysis('device-1', job.id, { paths: [] });
  separate.propose(actor, job.id, { ...action, executable: 'flutter', args: ['test'] });
  expect(separate.next('device-1')).toBeNull();
});

it('allows administrator proposals only in an administrator session and never runs them automatically', () => {
  const actions = createGuidedActions(() => new Date('2026-11-01T12:00:00Z'));
  actions.register({ ...job, autonomy: 'repository-user', elevated: true });
  actions.analysis('device-1', job.id, { paths: [] });
  const elevated = actions.propose(actor, job.id, { ...action, executable: 'brew', args: ['install', 'flutter'], installation: true, source: 'Homebrew', version: '4.6.0', privilege: 'elevated', effects: ['Install Flutter'] });
  expect(actions.next('device-1')).toBeNull();
  actions.approve(actor, job.id, elevated.digest, 'install');
  expect(actions.next('device-1')).toMatchObject({ action: { privilege: 'elevated', installation: true } });
});

it('never auto-approves a project command inside an administrator session', () => {
  const actions = createGuidedActions(() => new Date('2026-11-01T12:00:00Z'));
  actions.register({ ...job, autonomy: 'repository-user', elevated: true });
  actions.analysis('device-1', job.id, { paths: [] });
  const install = actions.propose(actor, job.id, { ...action, executable: 'npm', args: ['install'], effects: ['Install dependencies'] });
  expect(actions.next('device-1')).toBeNull();
  actions.approve(actor, job.id, install.digest);
  expect(actions.next('device-1')).toMatchObject({ action: { executable: 'npm' } });
});

it('limits administrator actions to installing or upgrading a tool', () => {
  const actions = createGuidedActions(() => new Date('2026-11-01T12:00:00Z'));
  actions.register({ ...job, autonomy: 'repository-user', elevated: true });
  actions.analysis('device-1', job.id, { paths: [] });
  const base = { ...action, privilege: 'elevated' as const, installation: true, source: 'Homebrew', version: '4.6.0', effects: ['System change'] };
  expect(() => actions.propose(actor, job.id, { ...base, executable: 'rm', args: ['-rf', '/tmp/x'] })).toThrow(/install or upgrade/i);
  expect(() => actions.propose(actor, job.id, { ...base, executable: 'cat', args: ['/etc/passwd'] })).toThrow(/install or upgrade/i);
  expect(() => actions.propose(actor, job.id, { ...base, executable: 'brew', args: ['install', '../../etc'] })).toThrow(/install or upgrade/i);
  expect(() => actions.propose(actor, job.id, { ...base, executable: 'brew', args: ['install', 'flutter'], installation: false })).toThrow(/install or upgrade|source and version/i);
});

it('runs emulator launches and device runs as detached device sessions so the job stays free for the next proposal', () => {
  const actions = createGuidedActions(() => new Date('2026-11-01T12:00:00Z'));
  actions.register({ ...job, platform: 'darwin' } as never);
  actions.analysis('device-1', job.id, { paths: ['pubspec.yaml'] });
  const device = { cwd: '.', shell: false as const, target: 'device' as const, network: 'none' as const, privilege: 'user' as const, effects: ['Start the emulator'] };
  expect(actions.propose(actor, job.id, { ...device, executable: 'emulator', args: ['-avd', 'Medium_Phone'] }).action).toMatchObject({ mode: 'device' });
  expect(actions.propose(actor, job.id, { ...device, executable: 'flutter', args: ['run', '-d', 'emulator-5554'] }).action).toMatchObject({ mode: 'device' });
  expect(actions.propose(actor, job.id, { ...device, executable: 'adb', args: ['devices'] }).action.mode).toBeUndefined();
});
