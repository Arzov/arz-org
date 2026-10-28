import { existsSync } from 'node:fs';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { CommandRunner } from './command.ts';
import { createGitIdentity } from './git-identity.ts';

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

export class CloneError extends Error {
  constructor(readonly statusCode: 400 | 403 | 404 | 409 | 503, message: string) { super(message); }
}
export interface Clone { repository: string; path: string; branch: string; updatedAt: string }
export interface ClonePermissions { pull: boolean; push: boolean; admin: boolean }

function parse(full: string) {
  const parts = typeof full === 'string' ? full.split('/') : [];
  if (parts.length !== 2 || !parts.every((part) => NAME.test(part))) throw new CloneError(400, 'Use owner/name, for example acme/api.');
  return { owner: parts[0]!, name: parts[1]!, url: `https://github.com/${parts[0]}/${parts[1]}.git` };
}

/**
 * The organization's shared, read-only object store: one mirror per repository under `root`, refreshed on demand with the
 * credentials of whoever asks. People never write here; they clone from it into their own folder.
 */
export function createMirrors(options: { root: string }) {
  const locks = new Map<string, Promise<unknown>>();
  /** Runs one operation at a time per key (a mirror or a clone folder). */
  async function locked<T>(key: string, operation: () => Promise<T>): Promise<T> {
    const previous = locks.get(key) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(operation);
    locks.set(key, current);
    try { return await current; } finally { if (locks.get(key) === current) locks.delete(key); }
  }
  const path = (owner: string, name: string) => join(options.root, owner, `${name}.git`);
  return {
    path,
    locked,
    /** Creates the mirror, or brings it up to date. A failed first copy leaves nothing behind. */
    sync(owner: string, name: string, url: string, run: CommandRunner) {
      const target = path(owner, name);
      return locked(target, async () => {
        if (existsSync(target)) {
          const updated = await run('git', ['-C', target, 'remote', 'update', '--prune']);
          if (updated?.code !== 0) throw new CloneError(503, `Could not update the shared copy of ${owner}/${name}. Try again.`);
          return;
        }
        const partial = `${target}.partial`;
        await rm(partial, { recursive: true, force: true });
        await mkdir(join(options.root, owner), { recursive: true, mode: 0o755 });
        const cloned = await run('git', ['clone', '--mirror', url, partial]);
        if (cloned?.code !== 0) {
          await rm(partial, { recursive: true, force: true });
          throw new CloneError(503, `Could not copy ${owner}/${name} from GitHub. Check that GitHub is connected and try again.`);
        }
        await rename(partial, target);
      });
    },
  };
}

/** One person's clones, made with their own `git` and `gh` login inside their private home. */
export function createClones(options: { mirrors: ReturnType<typeof createMirrors>; run: CommandRunner; home: string }) {
  const { mirrors, run, home } = options;
  const identity = createGitIdentity({ run });
  const clonePath = (owner: string, name: string) => join(home, 'repos', owner, `${name}.git`);

  /** What this person may do on GitHub, which is also the authorization to copy the repository. */
  async function access(full: string): Promise<ClonePermissions> {
    const result = await run('gh', ['api', `repos/${full}`, '--jq', '.permissions | "\\(.pull) \\(.push) \\(.admin)"']).catch(() => null);
    if (!result) throw new CloneError(503, 'GitHub CLI is not installed');
    if (result.code !== 0) {
      const detail = `${result.stderr ?? ''}\n${result.stdout}`;
      if (/not logged in|gh auth login|authentication required|HTTP 401/i.test(detail)) throw new CloneError(503, 'Connect GitHub in Connectors to clone repositories.');
      if (/HTTP 40[34]|Not Found/i.test(detail)) throw new CloneError(403, `You don't have access to ${full} on GitHub.`);
      throw new CloneError(503, 'GitHub could not be reached. Try again later.');
    }
    const [pull, push, admin] = result.stdout.trim().split(' ').map((value) => value === 'true');
    if (!pull) throw new CloneError(403, `You don't have access to ${full} on GitHub.`);
    return { pull: true, push: !!push, admin: !!admin };
  }

  /** `git` authenticates through `gh`; commits use the person's own identity, taken from their GitHub account only if they have none. */
  async function setUpGit() {
    const helper = await run('gh', ['auth', 'setup-git']);
    if (helper?.code !== 0) throw new CloneError(503, 'Could not set up git with your GitHub login.');
    await identity.adopt().catch(() => { throw new CloneError(503, 'Could not read your GitHub account. Try again.'); });
  }

  async function describe(full: string, folder: string): Promise<Clone> {
    // A bare copy has no branch checked out: it reports GitHub's default branch. An older working copy, its current one.
    const bare = folder.endsWith('.git');
    const branch = bare ? await run('git', ['-C', folder, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD'])
      : await run('git', ['-C', folder, 'rev-parse', '--abbrev-ref', 'HEAD']);
    const name = branch?.code === 0 ? branch.stdout.trim().replace(/^origin\//, '') : '';
    return { repository: full, path: folder, branch: name || 'unknown', updatedAt: (await stat(bare ? folder : join(folder, '.git'))).mtime.toISOString() };
  }
  /** Copies made before copies became bare: kept for the worktrees that still use them. */
  const legacyPath = (owner: string, name: string) => join(home, 'repos', owner, name);
  const isBare = (folder: string) => existsSync(join(folder, 'HEAD')) && !existsSync(join(folder, '.git'));

  return {
    /**
     * The person's own bare copy (history only, mirrored first for everyone), made or brought up to date. Nobody edits a
     * copy: work always happens in a worktree made from it.
     */
    async ensure(full: string): Promise<Clone & { permissions: ClonePermissions }> {
      const { owner, name, url } = parse(full);
      const permissions = await access(`${owner}/${name}`);
      await setUpGit();
      await mirrors.sync(owner, name, url, run);
      const folder = clonePath(owner, name);
      await mirrors.locked(folder, async () => {
        if (!isBare(folder)) {
          await mkdir(join(home, 'repos', owner), { recursive: true, mode: 0o700 });
          // A local clone from the mirror shares its objects (hard links), so it is quick and light.
          const cloned = await run('git', ['clone', '--bare', mirrors.path(owner, name), folder]);
          if (cloned?.code !== 0) { await rm(folder, { recursive: true, force: true }); throw new CloneError(503, `Could not copy ${owner}/${name} into your folder.`); }
          // The mirror's branches are not the person's own: they only get GitHub's, as remote-tracking branches.
          const heads = await run('git', ['-C', folder, 'for-each-ref', '--format=%(refname)', 'refs/heads']);
          for (const ref of (heads?.stdout ?? '').split('\n').map((line) => line.trim()).filter(Boolean)) await run('git', ['-C', folder, 'update-ref', '-d', ref]);
          await run('git', ['-C', folder, 'remote', 'set-url', 'origin', url]);
          await run('git', ['-C', folder, 'config', 'remote.origin.fetch', '+refs/heads/*:refs/remotes/origin/*']);
        }
        const fetched = await run('git', ['-C', folder, 'fetch', 'origin', '--prune']);
        if (fetched?.code !== 0) throw new CloneError(503, `Could not fetch ${owner}/${name} from GitHub. Try again.`);
        // Where new branches start by default: GitHub's default branch, as the mirror knows it.
        const head = await run('git', ['-C', mirrors.path(owner, name), 'symbolic-ref', 'HEAD']);
        const main = head?.code === 0 ? head.stdout.trim().replace(/^refs\/heads\//, '') : '';
        if (main) await run('git', ['-C', folder, 'symbolic-ref', 'refs/remotes/origin/HEAD', `refs/remotes/origin/${main}`]);
      });
      return { ...await describe(`${owner}/${name}`, folder), permissions };
    },
    async list(): Promise<Clone[]> {
      const found: Clone[] = [];
      const owners = await readdir(join(home, 'repos')).catch(() => [] as string[]);
      for (const owner of owners) {
        for (const entry of await readdir(join(home, 'repos', owner)).catch(() => [] as string[])) {
          const folder = join(home, 'repos', owner, entry);
          if (entry.endsWith('.git') && isBare(folder)) found.push(await describe(`${owner}/${entry.slice(0, -4)}`, folder));
          else if (existsSync(join(folder, '.git'))) found.push(await describe(`${owner}/${entry}`, folder));
        }
      }
      return found;
    },
    /** Removes the person's own copy, but never work that would be lost. The shared mirror stays. */
    async remove(full: string): Promise<void> {
      const { owner, name } = parse(full);
      const bare = clonePath(owner, name);
      const legacy = legacyPath(owner, name);
      const folder = isBare(bare) ? bare : existsSync(join(legacy, '.git')) ? legacy : undefined;
      if (!folder) throw new CloneError(404, `You have no local copy of ${owner}/${name}.`);
      await mirrors.locked(folder, async () => {
        if (folder === bare) {
          const trees = await run('git', ['-C', folder, 'worktree', 'list', '--porcelain']);
          if ((trees?.stdout.match(/^worktree /gm) ?? []).length > 1) throw new CloneError(409, `${owner}/${name} still has worktrees. Remove them first.`);
        } else {
          const status = await run('git', ['-C', folder, 'status', '--porcelain']);
          if (status?.stdout.trim()) throw new CloneError(409, `${owner}/${name} has uncommitted changes. Commit and push or discard them first.`);
        }
        const unpushed = await run('git', ['-C', folder, 'log', '--branches', '--not', '--remotes', '--oneline']);
        if (unpushed?.stdout.trim()) throw new CloneError(409, `${owner}/${name} has commits that are not pushed. Push them first.`);
        await rm(folder, { recursive: true, force: true });
      });
    },
  };
}
