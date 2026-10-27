import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createCentralRepository, describeGitFailure, gitRun, GitSyncError, organizationSource, repositoryLabel, type GitRun,
} from '../../packages/runner/src/git.ts';
import { commitAll, git, originRepository } from '../organization-fixture.ts';

describe('managed checkout of the central organization repository', () => {
  let directory: string;
  beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'arz-git-test-')); });
  afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

  it('clones the tracked branch, then fast-forwards to new commits as a detached managed checkout', async () => {
    const origin = await originRepository(join(directory, 'origin'));
    const central = createCentralRepository({ directory: join(directory, 'orgs/arzov/central'), origin: origin.url, branch: 'dev' });
    expect(await central.head()).toBeUndefined();
    expect(await central.sync({})).toEqual({ previous: undefined, commit: origin.commit });
    expect(await central.head()).toBe(origin.commit);
    expect(existsSync(join(central.directory, 'config/instance.yaml'))).toBe(true);
    await writeFile(join(origin.directory, 'NEW.md'), 'new');
    const next = commitAll(origin.directory, 'Next');
    // Local edits and stray files never survive a sync: the checkout is app-owned.
    await writeFile(join(central.directory, 'config/instance.yaml'), 'edited by hand');
    await writeFile(join(central.directory, 'stray.txt'), 'stray');
    expect(await central.sync({})).toEqual({ previous: origin.commit, commit: next });
    expect(await readFile(join(central.directory, 'NEW.md'), 'utf8')).toBe('new');
    expect(await readFile(join(central.directory, 'config/instance.yaml'), 'utf8')).not.toBe('edited by hand');
    expect(existsSync(join(central.directory, 'stray.txt'))).toBe(false);
    await central.restore(origin.commit);
    expect(await central.head()).toBe(origin.commit);
    expect(existsSync(join(central.directory, 'NEW.md'))).toBe(false);
  });

  it('follows a changed origin URL for an existing checkout', async () => {
    const first = await originRepository(join(directory, 'first'));
    const second = await originRepository(join(directory, 'second'));
    await writeFile(join(second.directory, 'SECOND.md'), 'second');
    const commit = commitAll(second.directory, 'Second origin');
    const path = join(directory, 'central');
    await createCentralRepository({ directory: path, origin: first.url, branch: 'dev' }).sync({});
    expect((await createCentralRepository({ directory: path, origin: second.url, branch: 'dev' }).sync({})).commit).toBe(commit);
  });

  it('reports a missing branch and an inaccessible repository with actionable messages', async () => {
    const origin = await originRepository(join(directory, 'origin'));
    const missing = createCentralRepository({ directory: join(directory, 'a'), origin: origin.url, branch: 'release' });
    await expect(missing.sync({})).rejects.toMatchObject({ kind: 'branch', message: expect.stringMatching(/Branch release does not exist/) });
    const absent = createCentralRepository({ directory: join(directory, 'b'), origin: `file://${join(directory, 'absent')}`, branch: 'dev' });
    await expect(absent.sync({})).rejects.toMatchObject({ kind: 'access', message: expect.stringMatching(/You don't have access to .*Connect GitHub in My connections/) });
  });

  it('rejects unsafe branch names and option-like origins before running git', () => {
    expect(() => createCentralRepository({ directory, origin: '--upload-pack=x', branch: 'dev' })).toThrow('Invalid organization repository');
    for (const branch of ['-x', 'a..b', 'a b', '']) expect(() => createCentralRepository({ directory, origin: 'https://github.com/Arzov/arz-org.git', branch })).toThrow('Invalid organization branch');
  });

  it('authenticates HTTPS fetches through the caller GitHub login and never prompts', async () => {
    const calls: { args: string[]; env: Record<string, string> }[] = [];
    const run: GitRun = async (args, options) => {
      calls.push({ args, env: options.env });
      if (args.includes('rev-parse')) return { code: 0, stdout: `${'a'.repeat(40)}\n`, stderr: '' };
      return { code: 0, stdout: '', stderr: '' };
    };
    const central = createCentralRepository({ directory: join(directory, 'c'), origin: 'https://github.com/Arzov/arz-org.git', branch: 'dev', run, baseEnv: { PATH: '/bin', GH_TOKEN: 'shared' } });
    await central.sync({ GH_CONFIG_DIR: '/data/users/u1/gh' });
    const fetch = calls.find((call) => call.args.includes('fetch'))!;
    expect(fetch.args.slice(0, 4)).toEqual(['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential']);
    expect(fetch.env).toMatchObject({ PATH: '/bin', GH_CONFIG_DIR: '/data/users/u1/gh', GIT_TERMINAL_PROMPT: '0' });
    // The caller's login is authoritative: an ambient token never overrides it.
    expect(fetch.env).not.toHaveProperty('GH_TOKEN');
    expect(calls.find((call) => call.args.includes('checkout'))?.args).toEqual(expect.arrayContaining(['--detach', 'refs/remotes/origin/dev']));
  });

  it('reports a git failure without output as a generic failure', async () => {
    const central = createCentralRepository({ directory: join(directory, 'd'), origin: 'https://github.com/Arzov/arz-org.git', branch: 'dev', run: async () => ({ code: 1, stdout: '', stderr: '' }) });
    await expect(central.sync({})).rejects.toBeInstanceOf(GitSyncError);
    const failing = createCentralRepository({ directory: join(directory, 'e'), origin: 'https://github.com/Arzov/arz-org.git', branch: 'dev', run: async () => null });
    await expect(failing.sync({})).rejects.toThrow('Git is not installed');
  });

  it('maps git and GitHub failures to clear messages and redacts credentials', () => {
    const label = 'Arzov/arz-org';
    expect(describeGitFailure('remote: Repository not found.\nfatal: repository \'https://github.com/Arzov/arz-org.git/\' not found', label, 'dev'))
      .toMatchObject({ kind: 'access', message: "You don't have access to Arzov/arz-org. Connect GitHub in My connections." });
    expect(describeGitFailure('fatal: could not read Username for \'https://github.com\': terminal prompts disabled', label, 'dev').kind).toBe('access');
    expect(describeGitFailure('fatal: Authentication failed for \'https://github.com/Arzov/arz-org.git/\'', label, 'dev').kind).toBe('access');
    expect(describeGitFailure('fatal: unable to access \'https://github.com/Arzov/arz-org.git/\': The requested URL returned error: 403', label, 'dev').kind).toBe('access');
    expect(describeGitFailure('fatal: couldn\'t find remote ref dev', label, 'dev')).toMatchObject({ kind: 'branch', message: 'Branch dev does not exist in Arzov/arz-org.' });
    expect(describeGitFailure('fatal: unable to access \'https://github.com/x/\': Could not resolve host: github.com', label, 'dev'))
      .toMatchObject({ kind: 'network', message: 'Cannot reach Arzov/arz-org. Check the network connection and try again.' });
    expect(describeGitFailure('fatal: unable to access: Failed to connect to github.com port 443', label, 'dev').kind).toBe('network');
    const other = describeGitFailure('error: something odd at https://user:secret@example.com/repo.git\nfatal: bad object', label, 'dev');
    expect(other.kind).toBe('failed');
    expect(other.message).not.toContain('secret');
    expect(other.message).toContain('Git sync failed');
  });

  it('labels GitHub origins by owner/name and other origins without credentials', () => {
    expect(repositoryLabel('https://github.com/Arzov/arz-org.git')).toBe('Arzov/arz-org');
    expect(repositoryLabel('https://token@github.com/Arzov/arz-org')).toBe('Arzov/arz-org');
    expect(repositoryLabel('https://user:pass@example.com/org/repo.git')).toBe('https://example.com/org/repo.git');
    expect(repositoryLabel('/srv/git/org')).toBe('/srv/git/org');
  });

  it('reads the repository and tracked branch from the environment with Arzov defaults', () => {
    expect(organizationSource({})).toEqual({ repository: 'https://github.com/Arzov/arz-org.git', branch: 'dev' });
    expect(organizationSource({ ARZ_ORG_REPOSITORY: 'file:///srv/org', ARZ_ORG_BRANCH: 'main' })).toEqual({ repository: 'file:///srv/org', branch: 'main' });
  });

  it('runs git and reports a missing git binary as not installed', async () => {
    expect(await gitRun(['--version'], { cwd: directory, env: { PATH: process.env.PATH! } })).toMatchObject({ code: 0, stdout: expect.stringMatching(/^git version/) });
    expect(await gitRun(['rev-parse', 'HEAD'], { cwd: directory, env: { PATH: process.env.PATH! } })).toMatchObject({ code: 128 });
    expect(await gitRun(['--version'], { cwd: directory, env: { PATH: join(directory, 'nowhere') } })).toBeNull();
  });

  it('treats a directory without commits as having no checkout', async () => {
    const path = join(directory, 'empty');
    git(directory, 'init', '-q', path);
    expect(await createCentralRepository({ directory: path, origin: 'file:///absent', branch: 'dev' }).head()).toBeUndefined();
  });
});
