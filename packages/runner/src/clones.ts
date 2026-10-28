import { existsSync } from 'node:fs';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { CommandRunner } from './command.ts';

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

export class CloneError extends Error {
  constructor(readonly statusCode: 400 | 403 | 404 | 409 | 503, message: string) { super(message); }
}
export interface Clone { repository: string; path: string; branch: string; updatedAt: string }
export interface ClonePermissions { pull: boolean; push: boolean; admin: boolean }

function parse(full: string) {
  const parts = typeof full === 'string' ? full.split('/') : [];
  if (parts.length !== 2 || !parts.every((part) => NAME.test(part))) throw new CloneError(400, 'Use owner/name, for example Arzov/stg-api.');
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
  const clonePath = (owner: string, name: string) => join(home, 'repos', owner, name);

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

  /** `git` authenticates through `gh`, and commits are authored as the person, marked as made through the app. */
  async function setUpGit(displayName: string) {
    const helper = await run('gh', ['auth', 'setup-git']);
    if (helper?.code !== 0) throw new CloneError(503, 'Could not set up git with your GitHub login.');
    const who = await run('gh', ['api', 'user', '--jq', '"\\(.id) \\(.login)"']);
    const [id, login] = (who?.code === 0 ? who.stdout.trim() : '').split(' ');
    if (!id || !login) throw new CloneError(503, 'Could not read your GitHub account. Try again.');
    await run('git', ['config', '--global', 'user.name', `${displayName.trim() || login} via Arzov Org`]);
    await run('git', ['config', '--global', 'user.email', `${id}+${login}@users.noreply.github.com`]);
  }

  async function describe(full: string, folder: string): Promise<Clone> {
    const branch = await run('git', ['-C', folder, 'rev-parse', '--abbrev-ref', 'HEAD']);
    return { repository: full, path: folder, branch: branch?.stdout.trim() || 'unknown', updatedAt: (await stat(join(folder, '.git'))).mtime.toISOString() };
  }

  return {
    /** Copies the repository into the person's folder (mirroring it first for everyone), or brings their copy up to date. */
    async ensure(full: string, displayName: string): Promise<Clone & { permissions: ClonePermissions }> {
      const { owner, name, url } = parse(full);
      const permissions = await access(`${owner}/${name}`);
      await setUpGit(displayName);
      await mirrors.sync(owner, name, url, run);
      const folder = clonePath(owner, name);
      await mirrors.locked(folder, async () => {
        if (!existsSync(join(folder, '.git'))) {
          await mkdir(join(home, 'repos', owner), { recursive: true, mode: 0o700 });
          // A local clone from the mirror shares its objects (hard links), so it is quick and light.
          const cloned = await run('git', ['clone', mirrors.path(owner, name), folder]);
          if (cloned?.code !== 0) { await rm(folder, { recursive: true, force: true }); throw new CloneError(503, `Could not copy ${owner}/${name} into your folder.`); }
          await run('git', ['-C', folder, 'remote', 'set-url', 'origin', url]);
        }
        const fetched = await run('git', ['-C', folder, 'fetch', 'origin', '--prune']);
        if (fetched?.code !== 0) throw new CloneError(503, `Could not fetch ${owner}/${name} from GitHub. Try again.`);
      });
      return { ...await describe(`${owner}/${name}`, folder), permissions };
    },
    async list(): Promise<Clone[]> {
      const found: Clone[] = [];
      const owners = await readdir(join(home, 'repos')).catch(() => [] as string[]);
      for (const owner of owners) {
        for (const name of await readdir(join(home, 'repos', owner)).catch(() => [] as string[])) {
          if (existsSync(join(home, 'repos', owner, name, '.git'))) found.push(await describe(`${owner}/${name}`, join(home, 'repos', owner, name)));
        }
      }
      return found;
    },
    /** Removes the person's own copy, but never work that would be lost. The shared mirror stays. */
    async remove(full: string): Promise<void> {
      const { owner, name } = parse(full);
      const folder = clonePath(owner, name);
      if (!existsSync(join(folder, '.git'))) throw new CloneError(404, `You have no local copy of ${owner}/${name}.`);
      await mirrors.locked(folder, async () => {
        const status = await run('git', ['-C', folder, 'status', '--porcelain']);
        if (status?.stdout.trim()) throw new CloneError(409, `${owner}/${name} has uncommitted changes. Commit and push or discard them first.`);
        const unpushed = await run('git', ['-C', folder, 'log', '--branches', '--not', '--remotes', '--oneline']);
        if (unpushed?.stdout.trim()) throw new CloneError(409, `${owner}/${name} has commits that are not pushed. Push them first.`);
        await rm(folder, { recursive: true, force: true });
      });
    },
  };
}
