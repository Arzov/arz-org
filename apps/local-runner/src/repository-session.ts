import { access, appendFile, mkdir, readFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { elevatedUser, isElevated, ownForUser } from './elevation.ts';
import { assertWithinWorkFolder, loadRoot } from './config.ts';

type Run = (executable: string, args: string[], signal: AbortSignal) => Promise<string>;
type Binding = { repository: string; branch: string; sha: string; signal: AbortSignal; run: Run };
const shaPattern = /^[a-f0-9]{40}$/i;
/** Branch worktrees live inside the repository clone, ignored by its own Git status. */
const WORKTREES = '.worktrees';

/** A local checkout the runner refuses to update because the person changed it; the agent reports it in the chat. */
export class LocalCheckoutConflict extends Error {
  constructor(message: string) { super(message); this.name = 'LocalCheckoutConflict'; }
}

function assertBinding({ repository, branch, sha }: { repository: string; branch: string; sha?: string }) {
  if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(repository) ||
    !branch || branch.startsWith('-') || branch.length > 200 || (sha !== undefined && !shaPattern.test(sha))) throw new Error('Invalid local repository binding');
}

/** `<work folder>/<repo>` is the clone; a branch other than the clone's own is a worktree in `<repo>/.worktrees/<branch>`. */
export async function localCheckoutPaths(repository: string, branch: string) {
  const base = await loadRoot();
  const root = join(base, repository.split('/')[1]!);
  await assertWithinWorkFolder(root);
  const worktree = join(root, WORKTREES, branch.replace(/[^A-Za-z0-9._-]+/g, '-'));
  await assertWithinWorkFolder(worktree);
  return { root, worktree };
}

const exists = (path: string) => access(path).then(() => true, () => false);

/** Linked worktrees can refer to Git storage elsewhere even when their working directory is inside the root. */
async function assertGitStorage(source: string) {
  let git = join(source, '.git');
  await assertWithinWorkFolder(git);
  const link = await readFile(git, 'utf8').catch(() => '');
  if (link.startsWith('gitdir: ')) git = resolve(source, link.slice(8).trim());
  await assertWithinWorkFolder(git);
  const common = await readFile(join(git, 'commondir'), 'utf8').catch(() => '');
  if (common.trim()) await assertWithinWorkFolder(resolve(git, common.trim()));
}

function gitIn(run: Run, signal: AbortSignal, directory: string) {
  // GitHub's credential helper keeps https clones working even when git has no credential helper of its own.
  const helper = 'credential.helper=!gh auth git-credential';
  return (args: string[]) => run('git', ['-C', directory, '-c', 'core.hooksPath=/dev/null', '-c', helper, ...args], signal).then(value => value.trim());
}

async function assertOrigin(git: (args: string[]) => Promise<string>, repository: string, root: string) {
  const remote = (await git(['remote', 'get-url', 'origin'])).toLowerCase();
  const expected = repository.toLowerCase();
  if (![`https://github.com/${expected}`, `https://github.com/${expected}.git`, `git@github.com:${expected}`, `git@github.com:${expected}.git`].includes(remote)) {
    throw new LocalCheckoutConflict(`${root} is a clone of another repository (${remote}); move or rename that folder so ${repository} can be cloned there.`);
  }
}

/** What the person changed and did not commit, bounded for a note: the runner never overwrites these. */
async function pendingChanges(git: (args: string[]) => Promise<string>) {
  const status = await git(['status', '--porcelain', '--untracked-files=normal']);
  return status.split('\n').filter(Boolean).map(line => line.slice(3));
}

const listed = (files: string[]) => `${files.slice(0, 8).join(', ')}${files.length > 8 ? ` and ${files.length - 8} more` : ''}`;

/** Where the selected branch is checked out today, if anywhere: the clone itself or one of its worktrees. */
async function branchCheckout(root: string, branch: string, git: (args: string[]) => Promise<string>) {
  const list = await git(['worktree', 'list', '--porcelain']).catch(() => '');
  let path = '';
  for (const line of list.split('\n')) {
    if (line.startsWith('worktree ')) path = line.slice(9);
    else if (line === `branch refs/heads/${branch}`) { await assertWithinWorkFolder(path || root); await assertGitStorage(path || root); return path || root; }
  }
  return undefined;
}

/**
 * Read-only description of the person's local checkout for the agent's analysis: where it is, and whether it has
 * uncommitted changes or local commits that a refresh would conflict with. Never changes anything.
 */
export async function describeLocalCheckout({ repository, branch, sha, signal, run }: Binding): Promise<string[]> {
  assertBinding({ repository, branch, sha });
  const { root, worktree } = await localCheckoutPaths(repository, branch);
  if (!await exists(join(root, '.git'))) return [await exists(root)
    ? `Local checkout conflict: ${root} already exists and is not a Git clone of ${repository}. Ask the person to move or rename it.`
    : `Local checkout: ${repository} is not cloned yet; the first action clones it into ${root} and checks out ${branch} as the worktree ${worktree}. It persists after the session.`];
  await assertGitStorage(root);
  const git = gitIn(run, signal, root);
  try { await assertOrigin(git, repository, root); }
  catch (error) { return [`Local checkout conflict: ${(error as Error).message}`]; }
  const source = await branchCheckout(root, branch, git);
  if (!source) return [`Local checkout: ${root} exists; branch ${branch} will be added as the worktree ${worktree}.`];
  const here = gitIn(run, signal, source);
  const changes = await pendingChanges(here).catch(() => [] as string[]);
  const head = await here(['rev-parse', 'HEAD']).catch(() => '');
  const ahead = head && head.toLowerCase() !== sha.toLowerCase()
    ? await here(['merge-base', '--is-ancestor', head, sha]).then(() => false, () => true) : false;
  const notes = [`Local checkout: ${branch} is checked out in ${source}; it persists after the session so the person can work in it.`];
  if (changes.length) notes.push(`Local checkout conflict: ${source} has ${changes.length} uncommitted change(s) made on this computer: ${listed(changes)}. The runner will not overwrite them. Tell the person in the chat and ask how to resolve it (they commit or stash it themselves, or you propose git stash to keep it recoverable, or git restore/git clean to discard it); project actions wait until it is clean.`);
  if (ahead) notes.push(`Local checkout conflict: ${source} has local commits not on GitHub's ${branch} (${head.slice(0, 12)} is not an ancestor of ${sha.slice(0, 12)}). The runner will not move it. Tell the person in the chat and ask how to resolve it.`);
  return notes;
}

/** The person's clone of the repository, cloned now if it is missing. Never moves a branch or touches their changes. */
async function ensureClone(repository: string, signal: AbortSignal, run: Run) {
  const { root } = await localCheckoutPaths(repository, 'main');
  const elevated = isElevated() ? elevatedUser() : null;
  const cloned = await exists(join(root, '.git'));
  if (!cloned) {
    if (await exists(root)) throw new LocalCheckoutConflict(`${root} already exists and is not a Git clone; move or rename it so ${repository} can be cloned there.`);
    await run('gh', ['auth', 'status'], signal).catch(() => { throw new Error('GitHub CLI is not signed in on this computer; run gh auth login in the terminal that starts the runner'); });
    await mkdir(join(root, '..'), { recursive: true, mode: 0o750 });
    try {
      // The clone keeps the default branch; the selected branch gets its own worktree.
      await run('gh', ['repo', 'clone', repository, root, '--', '--no-recurse-submodules', '-c', 'core.hooksPath=/dev/null'], signal);
    } catch (error) { await rm(root, { recursive: true, force: true }); throw error; }
    ownForUser(root, elevated);
    if (elevated) await run('chown', ['-R', `${elevated.uid}:${elevated.gid}`, root], signal).catch(() => undefined);
  }
  await assertGitStorage(root);
  const git = gitIn(run, signal, root);
  await assertOrigin(git, repository, root);
  return { root, git };
}

/**
 * The person's persistent checkout of exactly the selected branch at the pinned revision. A clean checkout moves
 * forward to it; uncommitted changes or local commits are never overwritten and raise a conflict instead.
 * `asIs` returns the checkout without updating it, for the person-approved Git command that resolves such a conflict.
 * Never commits, pushes or switches the branch of a checkout.
 */
export async function openLocalRepository({ repository, branch, sha, signal, run, asIs = false }: Binding & { asIs?: boolean }) {
  assertBinding({ repository, branch, sha });
  const { worktree } = await localCheckoutPaths(repository, branch);
  const elevated = isElevated() ? elevatedUser() : null;
  const { root, git } = await ensureClone(repository, signal, run);
  // Worktrees stay out of the clone's own status.
  const exclude = join(root, '.git', 'info', 'exclude');
  await assertWithinWorkFolder(exclude);
  if (!(await readFile(exclude, 'utf8').catch(() => '')).split('\n').includes(`/${WORKTREES}/`)) {
    await mkdir(join(root, '.git', 'info'), { recursive: true });
    await appendFile(exclude, `\n/${WORKTREES}/\n`);
  }
  await git(['fetch', '--no-tags', '--no-recurse-submodules', 'origin', `+refs/heads/${branch}:refs/remotes/origin/${branch}`]);
  const remote = await git(['rev-parse', '--verify', `refs/remotes/origin/${branch}`]);
  if (remote.toLowerCase() !== sha.toLowerCase()) throw new Error('Published branch revision changed');
  let source = await branchCheckout(root, branch, git);
  if (!source) {
    const local = await git(['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]).then(() => true, () => false);
    await git(local ? ['worktree', 'add', worktree, branch] : ['worktree', 'add', '--track', '-b', branch, worktree, `origin/${branch}`]);
    if (elevated) await run('chown', ['-R', `${elevated.uid}:${elevated.gid}`, worktree], signal).catch(() => undefined);
    source = worktree;
  }
  const here = gitIn(run, signal, source);
  if (asIs) return { source };
  const changes = await pendingChanges(here);
  if (changes.length) throw new LocalCheckoutConflict(`Local checkout conflict: ${source} has ${changes.length} uncommitted change(s) made on this computer (${listed(changes)}). Nothing was overwritten. Ask the person how to resolve it, or propose git stash to keep the changes recoverable.`);
  const head = await here(['rev-parse', 'HEAD']);
  if (head.toLowerCase() !== sha.toLowerCase()) {
    const behind = await here(['merge-base', '--is-ancestor', head, sha]).then(() => true, () => false);
    if (!behind) throw new LocalCheckoutConflict(`Local checkout conflict: ${source} has local commits not on GitHub's ${branch} (${head.slice(0, 12)}). Nothing was moved. Ask the person how to resolve it.`);
    await here(['merge', '--ff-only', sha]);
  }
  if ((await here(['rev-parse', 'HEAD'])).toLowerCase() !== sha.toLowerCase()) throw new Error('Local checkout is not at the pinned revision');
  return { source };
}

/**
 * A private copy of the published commit `base`, for an unpublished change to be applied on top of it. It comes from the person's
 * clone (cloned now if missing) and is a plain folder with no Git link, so nothing run in it can touch the clone or its branches.
 */
export async function extractBase({ repository, base, destination, signal, run }: { repository: string; base: string; destination: string; signal: AbortSignal; run: Run }) {
  assertBinding({ repository, branch: 'main', sha: base });
  const { root, git } = await ensureClone(repository, signal, run);
  await git(['fetch', '--no-tags', '--no-recurse-submodules', 'origin', base]).catch(() => undefined);
  await git(['cat-file', '-e', `${base}^{commit}`]).catch(() => { throw new Error('The published commit this change builds on is not on GitHub (it may have been force-pushed away). Push the branch and start again.'); });
  const archive = join(dirname(destination), 'base.tar');
  try {
    await git(['archive', '--format=tar', '-o', archive, base]);
    await run('tar', ['-xf', archive, '-C', destination], signal);
  } finally { await rm(archive, { force: true }); }
}
