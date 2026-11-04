import { access, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { elevatedUser, isElevated, ownForUser } from './elevation.ts';
import { loadRoot } from './config.ts';

type Run = (executable: string, args: string[], signal: AbortSignal) => Promise<string>;
type Binding = { repository: string; branch: string; sha: string; signal: AbortSignal; run: Run };
const shaPattern = /^[a-f0-9]{40}$/i;

/** A local checkout of exactly the branch selected by the person; never create, change or publish a branch. */
export async function openLocalRepository({ repository, branch, sha, signal, run }: Binding) {
  if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(repository) ||
    !branch || branch.startsWith('-') || branch.length > 200 || !shaPattern.test(sha)) throw new Error('Invalid local repository binding');
  // Persistent checkout per repository and branch: it survives the session so the person can keep working in it.
  const base = await loadRoot();
  const directory = join(base, repository.replace('/', '__'), branch.replace(/[^A-Za-z0-9._-]+/g, '-'));
  await mkdir(directory, { recursive: true, mode: 0o750 });
  const elevated = isElevated() ? elevatedUser() : null;
  ownForUser(directory, elevated);
  if (elevated) await run('chown', ['-R', `${elevated.uid}:${elevated.gid}`, directory], signal).catch(() => undefined);
  const source = join(directory, 'source');
  const existing = await access(join(source, '.git')).then(() => true).catch(() => false);
  // GitHub's credential helper keeps https clones working even when git has no credential helper of its own.
  const helper = 'credential.helper=!gh auth git-credential';
  const git = (args: string[]) => run('git', ['-C', source, '-c', 'core.hooksPath=/dev/null', '-c', helper, ...args], signal).then(value => value.trim());
  const verify = async () => {
    if (await git(['symbolic-ref', '--quiet', '--short', 'HEAD']) !== branch) throw new Error('Selected branch changed');
    const remote = await git(['remote', 'get-url', 'origin']);
    const expected = repository.toLowerCase();
    if (![ `https://github.com/${expected}`, `https://github.com/${expected}.git`, `git@github.com:${expected}`, `git@github.com:${expected}.git` ]
      .includes(remote.toLowerCase())) throw new Error('Repository origin changed');
  };
  try {
    if (existing) {
      // A saved checkout is reused only when it still points at the same repository, branch and revision.
      await verify();
      if ((await git(['rev-parse', '--verify', 'HEAD'])).toLowerCase() !== sha.toLowerCase()) {
        throw new Error(`The saved local checkout is not at the pinned revision; move or delete ${source} to refresh it`);
      }
    } else {
      await run('gh', ['auth', 'status'], signal).catch(() => { throw new Error('GitHub CLI is not signed in on this computer; run gh auth login in the terminal that starts the runner'); });
      await run('gh', ['repo', 'clone', repository, source, '--', '--branch', branch, '--single-branch', '--no-recurse-submodules', '-c', 'core.hooksPath=/dev/null'], signal);
      await verify();
      if (elevated) await run('chown', ['-R', `${elevated.uid}:${elevated.gid}`, directory], signal).catch(() => undefined);
      if ((await git(['rev-parse', '--verify', 'HEAD'])).toLowerCase() !== sha.toLowerCase()) throw new Error('Selected branch revision changed');
      const remote = await git(['ls-remote', '--exit-code', '--heads', 'origin', `refs/heads/${branch}`]);
      if (remote.split(/\s+/)[0]?.toLowerCase() !== sha.toLowerCase() || !remote.endsWith(`refs/heads/${branch}`)) throw new Error('Published branch revision changed');
    }
    return {
      source,
      /** Only move a clean local branch forward to the same named remote branch. Never commit, push, reset or choose another branch. */
      async sync() {
        await verify();
        if (await git(['status', '--porcelain', '--untracked-files=normal'])) throw new Error('Local checkout has uncommitted or untracked changes');
        await git(['fetch', '--no-tags', '--no-recurse-submodules', 'origin', `refs/heads/${branch}`]);
        const fetched = await git(['rev-parse', '--verify', 'FETCH_HEAD']);
        if (!shaPattern.test(fetched)) throw new Error('Fetched revision is invalid');
        await git(['merge-base', '--is-ancestor', 'HEAD', 'FETCH_HEAD']);
        await verify();
        await git(['merge', '--ff-only', 'FETCH_HEAD']);
        if ((await git(['rev-parse', '--verify', 'HEAD'])).toLowerCase() !== fetched.toLowerCase()) throw new Error('Fast-forward result differs from fetched revision');
        return fetched;
      },
      // Keep the checkout: it is the person's persistent local copy of this branch.
      close: async () => undefined,
    };
  } catch (error) {
    // A failed first clone leaves nothing usable behind; a failed reuse keeps the person's checkout intact.
    if (!existing) await rm(directory, { recursive: true, force: true });
    throw error;
  }
}
