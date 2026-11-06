import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { describeLocalCheckout, LocalCheckoutConflict, openLocalRepository } from '../../apps/local-runner/src/repository-session.ts';

const sha = 'a'.repeat(40);
const older = 'c'.repeat(40);
const branch = 'users/ada/flutter-hello';

let base: string;
beforeEach(async () => { base = await mkdtemp(join(tmpdir(), 'zorg-worktrees-')); process.env.ZORG_WORKTREES_DIR = base; });
afterEach(async () => { delete process.env.ZORG_WORKTREES_DIR; await rm(base, { recursive: true, force: true }); });

const root = () => join(base, 'hello');
const worktree = () => join(root(), '.worktrees', 'users-ada-flutter-hello');

/** A fake git for an existing clone whose selected branch is a worktree in the given state. */
function existing(state: { status?: string; head?: string; ancestor?: boolean; origin?: string } = {}) {
  return vi.fn(async (_file: string, args: string[]) => {
    if (args.includes('get-url')) return state.origin ?? 'https://github.com/Acme/hello.git';
    if (args.includes('worktree') && args.includes('list')) return `worktree ${root()}\nbranch refs/heads/main\n\nworktree ${worktree()}\nbranch refs/heads/${branch}\n`;
    if (args.includes('status')) return state.status ?? '';
    if (args.includes('--verify') && args.some(arg => arg.startsWith('refs/remotes/origin/'))) return sha;
    if (args.includes('rev-parse')) return state.head ?? sha;
    if (args.includes('merge-base') && state.ancestor === false) throw new Error('Not an ancestor');
    if (args.includes('merge')) state.head = sha;
    return '';
  });
}

describe('the person\'s persistent local checkout', () => {
  it('clones <work folder>/<repo> once and checks the branch out as a worktree inside it', async () => {
    const run = vi.fn(async (_file: string, args: string[]) => {
      if (args.includes('get-url')) return 'https://github.com/Acme/hello.git';
      if (args.includes('show-ref')) throw new Error('missing');
      if (args.includes('rev-parse')) return sha;
      return '';
    });
    const local = await openLocalRepository({ repository: 'Acme/hello', branch, sha, signal: new AbortController().signal, run });
    const clone = run.mock.calls.find(([file, args]) => file === 'gh' && args.includes('clone'));
    expect(clone?.[1]).toEqual(['repo', 'clone', 'Acme/hello', root(), '--', '--no-recurse-submodules', '-c', 'core.hooksPath=/dev/null']);
    expect(run.mock.calls.some(([, args]) => args.includes('worktree') && args.includes('add') && args.includes(worktree()))).toBe(true);
    expect(local.source).toBe(worktree());
    expect(run.mock.calls.some(([, args]) => args.includes('push') || args.includes('commit'))).toBe(false);
  });

  it('reports uncommitted local changes as a conflict and overwrites nothing', async () => {
    await mkdir(join(root(), '.git'), { recursive: true });
    const run = existing({ status: ' M lib/main.dart\n?? notes.txt', head: older });
    await expect(openLocalRepository({ repository: 'Acme/hello', branch, sha, signal: new AbortController().signal, run }))
      .rejects.toThrow(LocalCheckoutConflict);
    expect(run.mock.calls.some(([, args]) => args.includes('merge') || args.includes('reset') || args.includes('stash'))).toBe(false);
    const notes = await describeLocalCheckout({ repository: 'Acme/hello', branch, sha, signal: new AbortController().signal, run });
    expect(notes.join('\n')).toMatch(/2 uncommitted change\(s\).*lib\/main\.dart, notes\.txt/);
  });

  it('hands over a conflicted checkout as it is only for the Git action that resolves it', async () => {
    await mkdir(join(root(), '.git'), { recursive: true });
    const run = existing({ status: ' M lib/main.dart' });
    const local = await openLocalRepository({ repository: 'Acme/hello', branch, sha, signal: new AbortController().signal, run, asIs: true });
    expect(local.source).toBe(worktree());
  });

  it('moves a clean checkout forward and refuses local commits that are not on GitHub', async () => {
    await mkdir(join(root(), '.git'), { recursive: true });
    const behind = existing({ head: older });
    await openLocalRepository({ repository: 'Acme/hello', branch, sha, signal: new AbortController().signal, run: behind });
    expect(behind.mock.calls.some(([, args]) => args.includes('--ff-only'))).toBe(true);
    const diverged = existing({ head: older, ancestor: false });
    await expect(openLocalRepository({ repository: 'Acme/hello', branch, sha, signal: new AbortController().signal, run: diverged })).rejects.toThrow(/local commits/);
    expect(diverged.mock.calls.some(([, args]) => args.includes('--ff-only'))).toBe(false);
  });

  it('refuses a folder that holds another repository', async () => {
    await mkdir(join(root(), '.git'), { recursive: true });
    const run = existing({ origin: 'https://github.com/Other/hello.git' });
    await expect(openLocalRepository({ repository: 'Acme/hello', branch, sha, signal: new AbortController().signal, run })).rejects.toThrow(/another repository/);
    expect(run.mock.calls.some(([, args]) => args.includes('fetch'))).toBe(false);
  });
});
