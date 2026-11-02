import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openLocalRepository } from '../../apps/local-runner/src/repository-session.ts';

const sha = 'a'.repeat(40);
const updated = 'b'.repeat(40);
const branch = 'users/ada/flutter-hello';

let base: string;
beforeEach(async () => { base = await mkdtemp(join(tmpdir(), 'arz-worktrees-')); process.env.ARZ_WORKTREES_DIR = base; });
afterEach(async () => { delete process.env.ARZ_WORKTREES_DIR; await rm(base, { recursive: true, force: true }); });

describe('local repository session', () => {
  it('clones exactly the selected existing branch and pinned commit, and keeps it until close', async () => {
    const run = vi.fn(async (_file: string, args: string[]) => {
      if (args.includes('symbolic-ref')) return branch;
      if (args.includes('rev-parse')) return sha;
      if (args.includes('ls-remote')) return `${sha}\trefs/heads/${branch}`;
      if (args.includes('get-url')) return 'https://github.com/Acme/hello.git';
      if (args.includes('status')) return '';
      return '';
    });
    const local = await openLocalRepository({ repository: 'Acme/hello', branch, sha, signal: new AbortController().signal, run });
    expect(run.mock.calls[0]?.slice(0, 2)).toEqual(['gh', ['auth', 'status']]);
    const clone = run.mock.calls.find(([file, args]) => file === 'gh' && args.includes('clone'));
    expect(clone?.slice(0, 2)).toEqual(['gh', ['repo', 'clone', 'Acme/hello', local.source, '--', '--branch', branch, '--single-branch', '--no-recurse-submodules', '-c', 'core.hooksPath=/dev/null']]);
    // GitHub's credential helper keeps the https remote readable even when the person's git has none configured.
    expect(run.mock.calls.some(([, args]) => args.includes('credential.helper=!gh auth git-credential'))).toBe(true);
    // One stable folder per repository and branch, under the configured base.
    expect(local.source).toBe(join(base, 'Acme__hello', 'users-ada-flutter-hello', 'source'));
    await local.close();
  });

  it('refuses a changed branch or remote without selecting a fallback', async () => {
    const run = vi.fn(async (_file: string, args: string[]) => args.includes('symbolic-ref') ? 'main' : sha);
    await expect(openLocalRepository({ repository: 'Acme/hello', branch, sha, signal: new AbortController().signal, run })).rejects.toThrow(/branch/i);
    expect(run.mock.calls.some(([, args]) => args.includes('checkout') || args.includes('push'))).toBe(false);
  });

  it('refuses dirty local work before fetching and fast-forwards only an unchanged named branch', async () => {
    let dirty = true;
    let head = sha;
    const run = vi.fn(async (_file: string, args: string[]) => {
      if (args.includes('symbolic-ref')) return branch;
      if (args.includes('get-url')) return 'git@github.com:Acme/hello.git';
      if (args.includes('status')) return dirty ? ' M lib/main.dart' : '';
      if (args.includes('ls-remote')) return `${sha}\trefs/heads/${branch}`;
      if (args.includes('rev-parse')) return args.includes('FETCH_HEAD') ? updated : head;
      if (args.includes('merge')) head = updated;
      return '';
    });
    const local = await openLocalRepository({ repository: 'Acme/hello', branch, sha, signal: new AbortController().signal, run });
    try {
      await expect(local.sync()).rejects.toThrow(/uncommitted/i);
      expect(run.mock.calls.some(([, args]) => args.includes('fetch'))).toBe(false);
      dirty = false;
      expect(await local.sync()).toBe(updated);
      expect(run.mock.calls.some(([, args]) => args.includes('--ff-only'))).toBe(true);
      expect(run.mock.calls.some(([, args]) => args.includes('push') || args.includes('reset'))).toBe(false);
    } finally { await local.close(); }
  });

  it('never merges a divergent update or a checkout whose origin changed', async () => {
    let changed = false;
    const run = vi.fn(async (_file: string, args: string[]) => {
      if (args.includes('symbolic-ref')) return branch;
      if (args.includes('get-url')) return changed ? 'https://github.com/Other/hello.git' : 'https://github.com/Acme/hello.git';
      if (args.includes('ls-remote')) return `${sha}\trefs/heads/${branch}`;
      if (args.includes('rev-parse')) return args.includes('FETCH_HEAD') ? updated : sha;
      if (args.includes('merge-base')) throw new Error('Not an ancestor');
      return '';
    });
    const local = await openLocalRepository({ repository: 'Acme/hello', branch, sha, signal: new AbortController().signal, run });
    try {
      await expect(local.sync()).rejects.toThrow(/ancestor/);
      expect(run.mock.calls.some(([, args]) => args.includes('merge'))).toBe(false);
      changed = true;
      const count = run.mock.calls.length;
      await expect(local.sync()).rejects.toThrow(/origin/i);
      expect(run.mock.calls.slice(count).some(([, args]) => args.includes('fetch'))).toBe(false);
    } finally { await local.close(); }
  });
});

it('reuses a saved checkout that is already at the pinned revision', async () => {
  await mkdir(join(base, 'Acme__hello', 'users-ada-flutter-hello', 'source', '.git'), { recursive: true });
  const run = vi.fn(async (_file: string, args: string[]) => {
    if (args.includes('symbolic-ref')) return branch;
    if (args.includes('get-url')) return 'https://github.com/Acme/hello.git';
    if (args.includes('rev-parse')) return sha;
    return '';
  });
  const local = await openLocalRepository({ repository: 'Acme/hello', branch, sha, signal: new AbortController().signal, run });
  expect(run.mock.calls.some(([, args]) => args.includes('clone'))).toBe(false);
  expect(local.source).toBe(join(base, 'Acme__hello', 'users-ada-flutter-hello', 'source'));
});

it('refuses to reuse a saved checkout at a different revision instead of overwriting it', async () => {
  await mkdir(join(base, 'Acme__hello', 'users-ada-flutter-hello', 'source', '.git'), { recursive: true });
  const run = vi.fn(async (_file: string, args: string[]) => {
    if (args.includes('symbolic-ref')) return branch;
    if (args.includes('get-url')) return 'https://github.com/Acme/hello.git';
    if (args.includes('rev-parse')) return updated;
    return '';
  });
  await expect(openLocalRepository({ repository: 'Acme/hello', branch, sha, signal: new AbortController().signal, run })).rejects.toThrow(/move or delete/i);
});
