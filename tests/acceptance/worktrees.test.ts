import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createWorktrees } from '../../packages/runner/src/worktrees.ts';
import type { CommandRunner } from '../../packages/runner/src/command.ts';

let directory: string;
let home: string;
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'aur-worktrees-')); home = join(directory, 'home'); await mkdir(home, { recursive: true }); });
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

const clone = () => join(home, 'repos', 'Aurora', 'stl-api.git');
const workspaces = () => join(directory, 'workspaces');
/** A pretend git: records commands, knows which branches exist, and creates the folder `worktree add` would. */
function fakes(options: { local?: string[]; remote?: string[]; badRef?: boolean; headless?: boolean; commonDir?: string; dirty?: boolean; unpushed?: boolean; addFails?: string; commitSha?: string; files?: string[] } = {}) {
  const commands: string[] = [];
  const ensured: string[] = [];
  const run: CommandRunner = async (command, args) => {
    commands.push([command, ...args].join(' '));
    if (command !== 'git') return null;
    if (args.includes('check-ref-format')) return { code: options.badRef ? 1 : 0, stdout: '' };
    if (args.includes('symbolic-ref')) return options.headless ? { code: 1, stdout: '' } : { code: 0, stdout: 'origin/main\n' };
    if (args.includes('show-ref')) {
      const ref = args.at(-1)!;
      return { code: (ref.startsWith('refs/heads/') && options.local?.includes(ref.slice(11))) || (ref.startsWith('refs/remotes/origin/') && options.remote?.includes(ref.slice(20))) ? 0 : 1, stdout: '' };
    }
    if (args.includes('worktree') && args.includes('add')) {
      // Real git prints a progress line before the error.
      if (options.addFails) return { code: 128, stdout: '', stderr: `Preparing worktree (checking out 'topic')\nfatal: ${options.addFails}\n` };
      // In every form the folder is the second to last argument.
      await mkdir(args.at(-2)!, { recursive: true });
      return { code: 0, stdout: '' };
    }
    if (args.includes('--git-common-dir')) return { code: 0, stdout: options.commonDir ? `${options.commonDir}\n` : '' };
    if (args.includes('rev-parse')) return { code: 0, stdout: `${options.commitSha ?? 'a'.repeat(40)}\n` };
    if (args.includes('ls-files')) return { code: 0, stdout: `${(options.files ?? []).join('\0')}\0` };
    if (args.includes('status')) return { code: 0, stdout: options.dirty ? ' M a.txt\n' : '' };
    if (args.includes('log')) return { code: 0, stdout: options.unpushed ? 'abc wip\n' : '' };
    return { code: 0, stdout: '' };
  };
  const clones = { ensure: async (full: string) => { ensured.push(full); return { repository: full, path: clone(), branch: 'main', updatedAt: '', permissions: { pull: true, push: true, admin: false } }; } };
  return { commands, ensured, worktrees: createWorktrees({ run, workspaces: workspaces(), person: 'u1', legacyRoot: join(home, 'work'), clones: clones as never }) };
}
const addCommand = (commands: string[]) => commands.find((line) => line.includes('worktree add'))!;

describe('worktrees for parallel work, with no naming scheme of their own', () => {
  it('opens a new branch from the default branch in its own folder, copying the repository first when needed', async () => {
    // Any valid branch name works: slashes, dots and underscores included. The product never picks or checks a convention.
    const ok = await fakes().worktrees.add({ organization: 'AUR', repository: 'Aurora/stl-api', branch: 'team/any_name-1.x' });
    expect(ok).toMatchObject({ repository: 'Aurora/stl-api', branch: 'team/any_name-1.x', base: 'origin/main', origin: 'new-branch', existsOnRemote: false });
    // Every worktree lives in the organization's workspace folder, per person: /workspaces/<ORG>/<person>/<owner>/<repo>/<id>.
    expect(ok.path.startsWith(join(workspaces(), 'AUR', 'u1', 'Aurora', 'stl-api') + '/')).toBe(true);
    expect(ok.id).toMatch(/^[0-9a-f]{8}$/);
    expect(existsSync(ok.path)).toBe(true);
    const second = fakes();
    const info = await second.worktrees.add({ organization: 'AUR', repository: 'Aurora/stl-api', branch: 'feature-x' });
    expect(second.ensured).toEqual(['Aurora/stl-api']);
    expect(addCommand(second.commands)).toBe(`git -C ${clone()} worktree add -b feature-x ${info.path} origin/main`);
  });

  it('reuses a branch that already exists locally or on GitHub instead of recreating it', async () => {
    const local = fakes({ local: ['shared'] });
    const a = await local.worktrees.add({ organization: 'AUR', repository: 'Aurora/stl-api', branch: 'shared' });
    expect(a.origin).toBe('existing-local');
    expect(addCommand(local.commands)).toBe(`git -C ${clone()} worktree add ${a.path} shared`);
    const remote = fakes({ remote: ['shared'] });
    const b = await remote.worktrees.add({ organization: 'AUR', repository: 'Aurora/stl-api', branch: 'shared' });
    expect(b).toMatchObject({ origin: 'existing-remote', existsOnRemote: true });
    expect(addCommand(remote.commands)).toBe(`git -C ${clone()} worktree add --track -b shared ${b.path} origin/shared`);
  });

  it('starts from the base the caller names, and from HEAD when the default branch is unknown', async () => {
    const named = fakes();
    const a = await named.worktrees.add({ organization: 'AUR', repository: 'Aurora/stl-api', branch: 'topic', base: 'origin/dev' });
    expect(addCommand(named.commands)).toBe(`git -C ${clone()} worktree add -b topic ${a.path} origin/dev`);
    const headless = fakes({ headless: true });
    const b = await headless.worktrees.add({ organization: 'AUR', repository: 'Aurora/stl-api', branch: 'topic' });
    expect(addCommand(headless.commands)).toBe(`git -C ${clone()} worktree add -b topic ${b.path} HEAD`);
  });

  it('refuses names git or a shell could misread, and says what git itself said when it cannot add', async () => {
    for (const branch of ['', '-rf', '--detach', ' x', 'a b', 'a..b', 'x'.repeat(201), 'a\nb']) {
      await expect(fakes().worktrees.add({ organization: 'AUR', repository: 'Aurora/stl-api', branch })).rejects.toMatchObject({ statusCode: 400 });
    }
    await expect(fakes({ badRef: true }).worktrees.add({ organization: 'AUR', repository: 'Aurora/stl-api', branch: 'bad~name' })).rejects.toMatchObject({ statusCode: 400, message: expect.stringMatching(/not a valid branch name/) });
    await expect(fakes().worktrees.add({ organization: 'AUR', repository: 'Aurora/stl-api', branch: 'topic', base: '--evil' })).rejects.toMatchObject({ statusCode: 400 });
    await expect(fakes({ addFails: "'topic' is already used by worktree at '/x'" }).worktrees.add({ organization: 'AUR', repository: 'Aurora/stl-api', branch: 'topic' }))
      .rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/already checked out in another worktree/) });
    await expect(fakes({ addFails: 'something else' }).worktrees.add({ organization: 'AUR', repository: 'Aurora/stl-api', branch: 'topic' }))
      .rejects.toMatchObject({ statusCode: 503, message: expect.stringMatching(/Could not create the worktree: fatal: something else/) });
  });

  it('cleans up a worktree whose folder is already gone, working through the repository it belonged to', async () => {
    const gone = join(home, 'work', 'Aurora', 'stl-api', 'deadbeef');
    const { worktrees, commands } = fakes({ commonDir: `${clone()}/.git` });
    await worktrees.remove(gone);
    // Nothing to inspect, so nothing can be lost; git is asked to forget it from the repository's own side.
    expect(commands.some((line) => line.includes('status --porcelain'))).toBe(false);
    expect(commands).toContain(`git --git-dir ${clone()}/.git worktree remove ${gone}`);
    expect(commands).toContain(`git --git-dir ${clone()}/.git worktree prune`);
  });

  it('says whether a worktree holds work not on GitHub yet, only for the person\'s own', async () => {
    const made = await fakes().worktrees.add({ organization: 'AUR', repository: 'Aurora/stl-api', branch: 'topic' });
    expect(await fakes({ dirty: true }).worktrees.state(made.path)).toEqual({ dirty: true, unpushed: false });
    const unpushed = fakes({ unpushed: true });
    expect(await unpushed.worktrees.state(made.path)).toEqual({ dirty: false, unpushed: true });
    expect(unpushed.commands).toContain(`git -C ${made.path} log HEAD --not --remotes --oneline`);
    await expect(fakes().worktrees.state('/etc')).rejects.toMatchObject({ statusCode: 400 });
  });

  it('resolves only a full commit from an owned worktree for local review', async () => {
    const made = await fakes().worktrees.add({ organization: 'AUR', repository: 'Aurora/stl-api', branch: 'topic' });
    const reader = fakes({ commitSha: 'b'.repeat(40) });
    expect(await reader.worktrees.revision(made.path)).toBe('b'.repeat(40));
    expect(reader.commands).toContain(`git -C ${made.path} rev-parse --verify HEAD^{commit}`);
    await expect(reader.worktrees.revision('/etc')).rejects.toMatchObject({ statusCode: 400 });
    await expect(fakes({ commitSha: 'short' }).worktrees.revision(made.path)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('lists only tracked and nonignored untracked paths in an owned worktree for a bounded snapshot', async () => {
    const made = await fakes().worktrees.add({ organization: 'AUR', repository: 'Aurora/stl-api', branch: 'topic' });
    const reader = fakes({ files: ['pubspec.yaml', 'lib/main.dart'] });
    expect(await reader.worktrees.files(made.path)).toEqual(['pubspec.yaml', 'lib/main.dart']);
    expect(reader.commands).toContain(`git -C ${made.path} ls-files --cached --others --exclude-standard -z`);
    await expect(reader.worktrees.files('/etc')).rejects.toMatchObject({ statusCode: 400 });
  });

  it('removes a worktree only when no work would be lost, unless told to', async () => {
    const made = await fakes().worktrees.add({ organization: 'AUR', repository: 'Aurora/stl-api', branch: 'topic' });
    await expect(fakes({ dirty: true }).worktrees.remove(made.path)).rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/uncommitted changes/) });
    await expect(fakes({ unpushed: true }).worktrees.remove(made.path)).rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/commits that are not pushed/) });
    const forced = fakes({ dirty: true, unpushed: true });
    await forced.worktrees.remove(made.path, { force: true });
    expect(forced.commands.some((line) => line.includes('worktree remove --force'))).toBe(true);
    const clean = fakes();
    await clean.worktrees.remove(made.path);
    expect(clean.commands.some((line) => line.includes(`worktree remove ${made.path}`))).toBe(true);
    // A path outside the person's own work folder is never touched.
    await expect(fakes().worktrees.remove('/etc')).rejects.toMatchObject({ statusCode: 400 });
    await expect(fakes().worktrees.remove(join(home, 'work', '..', 'repos'))).rejects.toMatchObject({ statusCode: 400 });
    // Nor another person's worktree, nor an organization key that could escape the folder.
    await expect(fakes().worktrees.remove(join(workspaces(), 'AUR', 'u2', 'Aurora', 'stl-api', 'abcd1234'))).rejects.toMatchObject({ statusCode: 400 });
    await expect(fakes().worktrees.add({ organization: '../x', repository: 'Aurora/stl-api', branch: 'topic' })).rejects.toMatchObject({ statusCode: 400 });
  });
  it('reports per-file Git state for the file explorer, and only for the person\'s own folders', async () => {
    const output = [' M a.txt', 'A  added.txt', ' D gone.txt', 'R  new.txt\0old.txt', '?? fresh.txt', '!! .env'].join('\0') + '\0';
    const commands: string[] = [];
    const run: CommandRunner = async (command, args) => {
      commands.push([command, ...args].join(' '));
      return { code: args.includes('status') ? 0 : 1, stdout: args.includes('status') ? output : '' };
    };
    const worktrees = createWorktrees({ run, workspaces: workspaces(), person: 'u1', legacyRoot: join(home, 'work'), clones: { ensure: async () => { throw new Error('unused'); } } as never });
    const own = join(workspaces(), 'AUR', 'u1', 'acme', 'web', 'abcd1234');
    expect(await worktrees.status(own)).toEqual({ 'a.txt': 'modified', 'added.txt': 'added', 'gone.txt': 'deleted', 'new.txt': 'renamed', 'fresh.txt': 'untracked', '.env': 'ignored' });
    expect(commands.some(line => line.includes('--ignored=matching'))).toBe(true);
    await expect(worktrees.status(join(workspaces(), 'AUR', 'u2', 'acme', 'web', 'abcd1234'))).rejects.toMatchObject({ statusCode: 400 });
    // A Git that cannot answer leaves the tree usable without state rather than failing the whole panel.
    const failing = createWorktrees({ run: async () => ({ code: 128, stdout: '' }), workspaces: workspaces(), person: 'u1', legacyRoot: join(home, 'work'), clones: { ensure: async () => { throw new Error('unused'); } } as never });
    expect(await failing.status(own)).toEqual({});
  });

});
