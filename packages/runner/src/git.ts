import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

/** Environment for git/gh supplied by the caller, e.g. `{ GH_CONFIG_DIR }` of the admin who triggered a sync. */
export type GitEnv = Record<string, string>;
export interface GitResult { code: number | null; stdout: string; stderr: string }
/** Runs `git`; resolves `null` when git is not installed. */
export type GitRun = (args: string[], options: { cwd: string; env: Record<string, string> }) => Promise<GitResult | null>;
export type GitErrorKind = 'access' | 'branch' | 'network' | 'failed';

export class GitSyncError extends Error {
  constructor(readonly kind: GitErrorKind, message: string) { super(message); }
}

export const DEFAULT_ORGANIZATION_REPOSITORY = 'https://github.com/Arzov/arz-org.git';

export function organizationSource(env: NodeJS.ProcessEnv): { repository: string; branch: string } {
  return { repository: env.ARZ_ORG_REPOSITORY || DEFAULT_ORGANIZATION_REPOSITORY, branch: env.ARZ_ORG_BRANCH || 'dev' };
}

export const gitRun: GitRun = (args, { cwd, env }) => new Promise((resolve) => {
  execFile('git', args, { cwd, env, timeout: 120_000, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) => {
    if ((error as NodeJS.ErrnoException | null)?.code === 'ENOENT') return resolve(null);
    resolve({ code: error ? typeof error.code === 'number' ? error.code : 1 : 0, stdout, stderr });
  });
});

const redact = (value: string) => value.replace(/(\w+:\/\/)[^/@\s]+@/g, '$1');

/** `owner/name` for GitHub origins; other origins as given, without credentials. */
export function repositoryLabel(origin: string): string {
  const github = /^https:\/\/(?:[^@/]+@)?github\.com\/([^/]+\/[^/]+?)(?:\.git)?\/?$/.exec(origin);
  return github ? github[1]! : redact(origin);
}

export function describeGitFailure(stderr: string, label: string, branch: string): GitSyncError {
  if (/couldn't find remote ref|remote branch .* not found/i.test(stderr)) return new GitSyncError('branch', `Branch ${branch} does not exist in ${label}.`);
  if (/could not resolve host|failed to connect|connection (timed out|refused|reset)|network is unreachable|operation timed out/i.test(stderr)) {
    return new GitSyncError('network', `Cannot reach ${label}. Check the network connection and try again.`);
  }
  if (/repository .*not found|authentication failed|could not read username|permission denied|error: 403|returned error: 40[134]|does not appear to be a git repository|access denied/i.test(stderr)) {
    return new GitSyncError('access', `You don't have access to ${label}. Connect GitHub in My connections.`);
  }
  const detail = redact(stderr).split('\n').map((line) => line.trim()).filter(Boolean).at(-1);
  return new GitSyncError('failed', `Git sync failed for ${label}${detail ? `: ${detail.slice(0, 300)}` : '.'}`);
}

// The caller's GitHub login is authoritative: ambient tokens (GH_TOKEN, GITHUB_TOKEN) never reach git or gh.
const BASE_ENVIRONMENT = ['PATH', 'HOME', 'LANG', 'TMPDIR', 'GH_CONFIG_DIR', 'GH_NO_UPDATE_NOTIFIER'];

export interface CentralRepository {
  readonly directory: string;
  readonly origin: string;
  readonly branch: string;
  /** Human-readable repository name for messages: `owner/name` on GitHub. */
  readonly label: string;
  /** Checked-out commit, or undefined when there is no checkout yet. */
  head(): Promise<string | undefined>;
  /** Clone or fetch, then move the checkout to the tip of the tracked branch. */
  sync(env: GitEnv): Promise<{ previous: string | undefined; commit: string }>;
  /** Return the checkout to a previously valid commit (local only, no fetch). */
  restore(commit: string): Promise<void>;
}

/**
 * App-owned checkout of the central organization repository: a detached HEAD at `origin/<branch>`,
 * reset on every sync. It is never edited by hand; local changes are discarded.
 */
export function createCentralRepository(options: {
  directory: string; origin: string; branch: string; run?: GitRun; baseEnv?: NodeJS.ProcessEnv;
}): CentralRepository {
  const { directory, origin, branch } = options;
  if (!origin || origin.startsWith('-') || /\s/.test(origin)) throw new Error('Invalid organization repository');
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(branch) || branch.includes('..') || branch.endsWith('/') || branch.endsWith('.lock')) {
    throw new Error('Invalid organization branch');
  }
  const run = options.run ?? gitRun;
  const base = options.baseEnv ?? process.env;
  const baseEnv = Object.fromEntries(BASE_ENVIRONMENT.flatMap((key) => base[key] ? [[key, base[key]!]] : []));
  const label = repositoryLabel(origin);
  const remoteRef = `refs/remotes/origin/${branch}`;

  async function git(args: string[], env: GitEnv = {}): Promise<string> {
    const result = await run(args, { cwd: directory, env: { ...baseEnv, ...env, GIT_TERMINAL_PROMPT: '0' } });
    if (!result) throw new GitSyncError('failed', 'Git is not installed in this runtime.');
    if (result.code !== 0) throw describeGitFailure(result.stderr, label, branch);
    return result.stdout.trim();
  }

  async function head(): Promise<string | undefined> {
    if (!existsSync(join(directory, '.git'))) return undefined;
    try {
      return await git(['rev-parse', '--verify', '--quiet', 'HEAD^{commit}']);
    } catch { return undefined; }
  }

  async function checkout(ref: string) {
    await git(['checkout', '--quiet', '--force', '--detach', ref]);
    await git(['clean', '-ffdq']);
  }

  return {
    directory, origin, branch, label, head,
    async sync(env) {
      if (!existsSync(join(directory, '.git'))) {
        await mkdir(directory, { recursive: true, mode: 0o700 });
        await git(['init', '--quiet']);
        await git(['remote', 'add', 'origin', '--', origin]);
      } else await git(['remote', 'set-url', 'origin', '--', origin]);
      const previous = await head();
      // Only this sync's admin login authenticates the fetch; no stored or ambient helper applies.
      await git(['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential',
        'fetch', '--quiet', '--prune', '--no-tags', 'origin', `+refs/heads/${branch}:${remoteRef}`], env);
      await checkout(remoteRef);
      return { previous, commit: await git(['rev-parse', 'HEAD']) };
    },
    restore: checkout,
  };
}
