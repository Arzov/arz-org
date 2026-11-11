import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { devNull } from 'node:os';
import { CloneError, type createClones } from './clones.ts';
import type { CommandRunner } from './command.ts';

export const WorktreeError = CloneError;
export interface Worktree {
  id: string; repository: string; branch: string; base: string; path: string;
  /** How the branch came to be: created now, or an existing local or GitHub branch picked up. */
  origin: 'new-branch' | 'existing-local' | 'existing-remote';
  existsOnRemote: boolean;
}

/** A name git and a shell cannot misread. The product assumes no convention: any valid branch name is fine. */
function checkName(value: string, what: string) {
  if (typeof value !== 'string' || !value || value.length > 200 || value.startsWith('-') || /[\s\x00-\x1f\x7f]/.test(value) || value.includes('..')) {
    throw new CloneError(400, `"${String(value).slice(0, 40)}" is not a valid ${what}.`);
  }
}

/**
 * All work on a repository happens in a worktree: copies are bare (history only), so a worktree is the one place files
 * change. Each lives in the organization's workspace folder, per person: `<workspaces>/<ORG>/<person>/<owner>/<repo>/<id>`.
 * Nothing here names branches or prescribes a way of working.
 */
export function createWorktrees(options: {
  run: CommandRunner; workspaces: string; person: string; clones: Pick<ReturnType<typeof createClones>, 'ensure'>;
  /** Where worktrees were made before the workspace folder existed: those can still be removed. */
  legacyRoot: string;
}) {
  const { run, clones } = options;
  const personal = (organization: string) => {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(organization)) throw new CloneError(400, 'Invalid organization.');
    return join(options.workspaces, organization, options.person);
  };
  /** This person's folders, in every organization (and the old place), are the only ones they may remove. */
  const owned = (target: string) => {
    const relative = target.startsWith(options.workspaces + sep) ? target.slice(options.workspaces.length + 1).split(sep) : [];
    return (relative.length > 3 && relative[1] === options.person) || target.startsWith(options.legacyRoot + sep);
  };
  const first = (text?: string) => (text ?? '').split('\n')[0]!.trim();

  async function inspect(path: string) {
    const status = await run('git', ['-C', path, 'status', '--porcelain']);
    const unpushed = await run('git', ['-C', path, 'log', 'HEAD', '--not', '--remotes', '--oneline']);
    return { dirty: !!status?.stdout.trim(), unpushed: !!unpushed?.stdout.trim() };
  }

  async function comparison(path: string) {
    const target = resolve(path);
    if (!owned(target)) throw new CloneError(400, 'That folder is not one of your worktrees.');
    const git = (args: string[]) => run('git', ['-C', target, ...args]);
    const reference = first((await git(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']))?.stdout)
      || first((await git(['rev-parse', '--symbolic-full-name', '@{upstream}']))?.stdout) || 'HEAD';
    const base = first((await git(['merge-base', 'HEAD', reference]))?.stdout);
    if (!/^[a-f0-9]{40}$/i.test(base)) throw new CloneError(409, 'No common Git base is available for this branch.');
    return { target, base, reference };
  }

  return {
    /** Whether a worktree has work that is not saved on GitHub yet: uncommitted changes, or commits not pushed. */
    async state(path: string) {
      if (!owned(resolve(path))) throw new CloneError(400, 'That folder is not one of your worktrees.');
      return inspect(resolve(path));
    },
    /** The current full commit ID of one owned worktree, independent of uncommitted files. */
    async revision(path: string): Promise<string> {
      const target = resolve(path);
      if (!owned(target)) throw new CloneError(400, 'That folder is not one of your worktrees.');
      const result = await run('git', ['-C', target, 'rev-parse', '--verify', 'HEAD^{commit}']);
      const sha = first(result?.stdout);
      if (result?.code !== 0 || !/^[a-f0-9]{40}$/i.test(sha)) throw new CloneError(409, 'Worktree has no verifiable full Git commit.');
      return sha;
    },
    /** Per-path Git state (modified, added, deleted, renamed, untracked, ignored) for the file explorer. */
    async status(path: string): Promise<Record<string, 'modified' | 'added' | 'deleted' | 'renamed' | 'untracked' | 'ignored'>> {
      const target = resolve(path);
      if (!owned(target)) throw new CloneError(400, 'That folder is not one of your worktrees.');
      const result = await run('git', ['-C', target, 'status', '--porcelain=v1', '-z', '--untracked-files=all', '--ignored=matching']);
      if (result?.code !== 0) return {};
      const states: Record<string, 'modified' | 'added' | 'deleted' | 'renamed' | 'untracked' | 'ignored'> = {};
      const tokens = result.stdout.split('\0');
      for (let index = 0; index < tokens.length; index++) {
        const token = tokens[index]!;
        if (!token || token.length < 4) continue;
        const code = token.slice(0, 2);
        const file = token.slice(3);
        // A rename or copy carries the previous path in the next token.
        if (/[RC]/.test(code)) index++;
        states[file] = code === '??' ? 'untracked' : code === '!!' ? 'ignored' : code.includes('D') ? 'deleted' : code.includes('A') ? 'added' : code.includes('R') ? 'renamed' : 'modified';
      }
      return states;
    },
    /** Branch changes from the default branch's merge base, including staged and unstaged work. */
    async browserChanges(path: string) {
      const { target, base, reference } = await comparison(path);
      const result = await run('git', ['-C', target, 'diff', '--no-ext-diff', '--no-textconv', '--name-status', '-z', '--no-renames', base, '--'], { until: output => output.length > 1024 * 1024 });
      if (result?.code !== 0 || result.stdout.length > 1024 * 1024) throw new CloneError(409, 'Branch changes are too large or unavailable.');
      const statuses: Record<string, string> = {};
      const tokens = result.stdout.split('\0');
      for (let index = 0; index + 1 < tokens.length; index += 2) {
        if (tokens[index + 1]) statuses[tokens[index + 1]!] = tokens[index] === 'A' ? 'added' : tokens[index] === 'D' ? 'deleted' : 'modified';
      }
      const pending = await this.status(path);
      for (const [file, status] of Object.entries(pending)) {
        if (!statuses[file] || status === 'deleted' || status === 'renamed' || status === 'ignored' || status === 'untracked') statuses[file] = status;
      }
      return { base, reference, statuses };
    },
    async diff(path: string, relative: string) {
      const { target, base, reference } = await comparison(path);
      if (!relative || relative.startsWith('/') || relative.split(/[\\/]/).some(part => part === '..' || part === '.git') || relative.includes('\0')) throw new CloneError(400, 'Invalid file path.');
      const limit = 512 * 1024;
      const bounded = { until: (output: string) => output.length > limit };
      // Literal pathspecs prevent names containing Git magic from selecting other files.
      const result = await run('git', ['--literal-pathspecs', '-C', target, 'diff', '--no-ext-diff', '--no-textconv', '--no-color', '--no-renames', '--unified=3', base, '--', relative], bounded);
      if (result && result.stdout.length > limit) return { path: relative, base, reference, patch: result.stdout.slice(0, limit), truncated: true };
      if (result?.code !== 0) throw new CloneError(409, 'Unable to read the Git diff.');
      let patch = result.stdout;
      if (!patch) {
        const untracked = await run('git', ['--literal-pathspecs', '-C', target, 'ls-files', '--others', '--exclude-standard', '-z', '--', relative]);
        if (untracked?.stdout.split('\0').includes(relative)) {
          const added = await run('git', ['-C', target, 'diff', '--no-index', '--no-ext-diff', '--no-textconv', '--no-color', '--', devNull, join(target, relative)], bounded);
          if (!added || added.stdout.length <= limit && added.code !== 0 && added.code !== 1) throw new CloneError(409, 'Unable to read the new file diff.');
          patch = added.stdout;
        }
      }
      return { path: relative, base, reference, patch: patch.slice(0, limit), truncated: patch.length > limit };
    },
    /** Git's tracked plus nonignored untracked filenames; bounded before any file is read. */
    async files(path: string): Promise<string[]> {
      const target = resolve(path);
      if (!owned(target)) throw new CloneError(400, 'That folder is not one of your worktrees.');
      const result = await run('git', ['-C', target, 'ls-files', '--cached', '--others', '--exclude-standard', '-z'], { until: output => output.length > 64 * 1024 });
      if (result?.code !== 0 || result.stdout.length > 64 * 1024) throw new CloneError(409, 'Worktree source file list cannot be safely captured');
      const paths = result.stdout.split('\0').filter(Boolean);
      if (paths.length > 200) throw new CloneError(409, 'Worktree source file count exceeds snapshot limit');
      return paths;
    },
    /**
     * What differs from the last commit GitHub has: the files changed or new since the merge base with the published branch
     * (or the default branch for a branch never pushed), and the ones removed. Unpushed commits count as changes, so a computer
     * that clones `base` and applies this gets exactly the worktree. Bounded before any file is read.
     */
    async changes(path: string): Promise<{ base: string; files: string[]; deleted: string[] }> {
      const target = resolve(path);
      if (!owned(target)) throw new CloneError(400, 'That folder is not one of your worktrees.');
      const git = (args: string[], bounded = false) => run('git', ['-C', target, ...args], bounded ? { until: output => output.length > 64 * 1024 } : undefined);
      let reference = first((await git(['rev-parse', '--verify', '--quiet', '@{upstream}']))?.stdout);
      if (!/^[a-f0-9]{40}$/i.test(reference)) {
        const head = first((await git(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']))?.stdout);
        reference = head ? first((await git(['rev-parse', '--verify', '--quiet', head]))?.stdout) : '';
      }
      if (!/^[a-f0-9]{40}$/i.test(reference)) throw new CloneError(409, 'This branch has no published commit to compare with. Push it first.');
      const base = first((await git(['merge-base', 'HEAD', reference]))?.stdout);
      if (!/^[a-f0-9]{40}$/i.test(base)) throw new CloneError(409, 'This branch shares no history with the published one.');
      const diff = await git(['diff', '--name-status', '-z', '--no-renames', base], true);
      const others = await git(['ls-files', '--others', '--exclude-standard', '-z'], true);
      if (diff?.code !== 0 || others?.code !== 0 || diff.stdout.length > 64 * 1024 || others.stdout.length > 64 * 1024) throw new CloneError(409, 'Worktree changes cannot be safely listed');
      const files = new Set(others.stdout.split('\0').filter(Boolean));
      const deleted = new Set<string>();
      const tokens = diff.stdout.split('\0').filter(Boolean);
      for (let index = 0; index + 1 < tokens.length; index += 2) (tokens[index]!.startsWith('D') ? deleted : files).add(tokens[index + 1]!);
      if (files.size > 200 || deleted.size > 200) throw new CloneError(409, `This worktree changed ${files.size + deleted.size} files, more than the 200 a snapshot can carry. Commit and push instead.`);
      return { base, files: [...files], deleted: [...deleted] };
    },
    /** A folder on a branch of the person's own copy (made and refreshed here if needed). */
    async add(input: { organization: string; repository: string; branch: string; base?: string }): Promise<Worktree> {
      const root = personal(input.organization);
      checkName(input.branch, 'branch name');
      if (input.base !== undefined) checkName(input.base, 'base');
      const copy = await clones.ensure(input.repository);
      const folder = copy.path;
      const checked = await run('git', ['-C', folder, 'check-ref-format', '--branch', input.branch]);
      if (checked?.code !== 0) throw new CloneError(400, `"${input.branch}" is not a valid branch name.`);
      const [owner, name] = copy.repository.split('/') as [string, string];
      const id = randomBytes(4).toString('hex');
      const path = join(root, owner, name, id);
      const has = async (ref: string) => (await run('git', ['-C', folder, 'show-ref', '--verify', '--quiet', ref]))?.code === 0;
      const local = await has(`refs/heads/${input.branch}`);
      const remote = await has(`refs/remotes/origin/${input.branch}`);
      const head = await run('git', ['-C', folder, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD']);
      const base = input.base ?? (head?.code === 0 && first(head.stdout) ? first(head.stdout) : 'HEAD');
      const origin: Worktree['origin'] = local ? 'existing-local' : remote ? 'existing-remote' : 'new-branch';
      const args = local ? ['worktree', 'add', path, input.branch]
        : remote ? ['worktree', 'add', '--track', '-b', input.branch, path, `origin/${input.branch}`]
          : ['worktree', 'add', '-b', input.branch, path, base];
      const added = await run('git', ['-C', folder, ...args]);
      if (added?.code !== 0) {
        // Git prints progress before the error: the fatal line (or the last one) says what happened.
        const lines = (added?.stderr ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
        const said = lines.find((line) => line.startsWith('fatal:')) ?? lines.at(-1) ?? '';
        throw new CloneError(/already checked out|already used by worktree/i.test(said) ? 409 : 503, /already checked out|already used by worktree/i.test(said)
          ? `${input.branch} is already checked out in another worktree of yours.` : `Could not create the worktree: ${said || 'git failed'}`);
      }
      return { id, repository: copy.repository, branch: input.branch, base: origin === 'new-branch' ? base : origin === 'existing-remote' ? `origin/${input.branch}` : input.branch, path, origin, existsOnRemote: remote };
    },

    /** Removes a worktree folder, but not work that would be lost unless `force` says so. Only paths inside the person's work folder. */
    async remove(path: string, options: { force?: boolean } = {}): Promise<void> {
      const target = resolve(path);
      if (!owned(target)) throw new CloneError(400, 'That folder is not one of your worktrees.');
      if (existsSync(target) && !options.force) {
        const { dirty, unpushed } = await inspect(target);
        if (dirty) throw new CloneError(409, 'This worktree has uncommitted changes. Commit and push or discard them first.');
        if (unpushed) throw new CloneError(409, 'This worktree has commits that are not pushed. Push them first.');
      }
      // Git will not remove the folder it is run from: work through the repository the worktree belongs to.
      const common = await run('git', ['-C', target, 'rev-parse', '--path-format=absolute', '--git-common-dir']);
      const repository = first(common?.stdout) ? ['--git-dir', first(common!.stdout)] : ['-C', target];
      await run('git', [...repository, 'worktree', 'remove', ...options.force ? ['--force'] : [], target]);
      await run('git', [...repository, 'worktree', 'prune']);
      await rm(target, { recursive: true, force: true });
    },
  };
}
