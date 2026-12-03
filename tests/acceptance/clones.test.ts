import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CloneError, createClones, createMirrors } from '../../packages/runner/src/clones.ts';
import { probePrivateProcesses, probeSandbox, sandboxed } from '../../packages/runner/src/sandbox.ts';
import type { CommandRunner } from '../../packages/runner/src/command.ts';

let directory: string;
let mirrorRoot: string;
let home: string;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'aur-clones-'));
  mirrorRoot = join(directory, 'repos');
  home = join(directory, 'home');
  await mkdir(home, { recursive: true });
});
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

/** A pretend `git` and `gh`: they record every command and create the folders the real ones would. */
function fakes(options: { permissions?: string; gh?: 'ok' | 'logged-out' | 'no-access' | 'missing' | 'broken'; mirrorFails?: boolean; dirty?: boolean; unpushed?: boolean; setupFails?: boolean; userFails?: boolean; noName?: boolean; worktrees?: boolean; quiet?: boolean; localCloneFails?: boolean; fetchFails?: boolean; updateFails?: boolean; noBranch?: boolean } = {}) {
  const commands: string[] = [];
  const run: CommandRunner = async (command, args) => {
    const line = [command, ...args].join(' ');
    commands.push(line);
    if (command === 'gh' && args[0] === 'api' && args[1]?.startsWith('repos/')) {
      if (options.gh === 'missing') return null;
      if (options.gh === 'broken') return { code: 1, stdout: '', stderr: 'HTTP 502' };
      if (options.gh === 'logged-out') return { code: 1, stdout: '', stderr: 'gh auth login' };
      if (options.gh === 'no-access') return { code: 1, stdout: '', stderr: 'HTTP 404: Not Found' };
      return { code: 0, stdout: `${options.permissions ?? 'true true false'}\n` };
    }
    if (command === 'gh' && args[0] === 'api' && args[1] === 'user') return options.userFails ? { code: 1, stdout: '' } : { code: 0, stdout: `42\tocto-dev\t${options.noName ? '' : 'Ada Lovelace'}\t\n` };
    if (command === 'gh' && args[0] === 'api' && args[1] === 'user/emails') return { code: 1, stdout: '' };
    if (command === 'gh' && args[0] === 'auth' && args[1] === 'setup-git') return { code: options.setupFails ? 1 : 0, stdout: '' };
    if (command !== 'git') return null;
    if (args[0] === 'clone') {
      if (args.includes('--mirror')) {
        if (options.mirrorFails) { await mkdir(args.at(-1)!, { recursive: true }); return { code: 128, stdout: '', stderr: 'fatal: repository not found' }; }
        await mkdir(args.at(-1)!, { recursive: true });
      } else {
        if (options.localCloneFails) return { code: 128, stdout: '', stderr: 'fatal' };
        // A bare copy: history only, no files to edit.
        await mkdir(args.at(-1)!, { recursive: true });
        await writeFile(join(args.at(-1)!, 'HEAD'), 'ref: refs/heads/main\n');
      }
      return { code: 0, stdout: '' };
    }
    if (args.includes('remote') && args.includes('update')) return { code: options.updateFails ? 1 : 0, stdout: '' };
    if (args.includes('fetch')) return { code: options.fetchFails ? 1 : 0, stdout: '' };
    if (args.includes('symbolic-ref')) return options.noBranch ? { code: 1, stdout: '' } : { code: 0, stdout: args.includes('refs/remotes/origin/HEAD') ? 'origin/main\n' : 'refs/heads/main\n' };
    if (options.quiet && (args.includes('for-each-ref') || args.includes('list'))) return null;
    if (args.includes('for-each-ref')) return { code: 0, stdout: 'refs/heads/main\nrefs/heads/old-feature\n' };
    if (args.includes('worktree') && args.includes('list')) return { code: 0, stdout: options.worktrees ? 'worktree /x\nbare\n\nworktree /workspaces/AUR/u1/Aurora/stl-api/abcd\n' : 'worktree /x\nbare\n' };
    if (args.includes('status')) return { code: 0, stdout: options.dirty ? ' M file.txt\n' : '' };
    if (args.includes('log')) return { code: 0, stdout: options.unpushed ? 'abc123 wip\n' : '' };
    return { code: 0, stdout: '' };
  };
  const mirrors = createMirrors({ root: mirrorRoot });
  return { commands, clones: createClones({ mirrors, run, home }) };
}

describe('shared mirrors and personal clones', () => {
  it('mirrors the repository once for everyone, clones it into the person\'s own folder, and sets up git with their GitHub login', async () => {
    const { clones, commands } = fakes();
    const info = await clones.ensure('Aurora/stl-api');
    expect(info).toMatchObject({ repository: 'Aurora/stl-api', branch: 'main', permissions: { pull: true, push: true, admin: false } });
    // A bare copy: only history, so the only way to change files is a worktree.
    expect(info.path).toBe(join(home, 'repos', 'Aurora', 'stl-api.git'));
    expect(existsSync(join(mirrorRoot, 'Aurora', 'stl-api.git'))).toBe(true);
    expect(commands).toContain('gh auth setup-git');
    // The person's own GitHub identity, without the product's name in it.
    expect(commands).toContain('git config --global user.name Ada Lovelace');
    expect(commands).toContain('git config --global user.email 42+octo-dev@users.noreply.github.com');
    const mirror = commands.find((line) => line.startsWith('git clone --mirror'))!;
    expect(mirror).toContain('https://github.com/Aurora/stl-api.git');
    const local = commands.find((line) => line.startsWith('git clone ') && !line.includes('--mirror'))!;
    expect(local).toBe(`git clone --bare ${join(mirrorRoot, 'Aurora', 'stl-api.git')} ${info.path}`);
    // The mirror's branches are not the person's: only GitHub's, as remote-tracking branches.
    expect(commands).toContain(`git -C ${info.path} update-ref -d refs/heads/main`);
    expect(commands).toContain(`git -C ${info.path} update-ref -d refs/heads/old-feature`);
    expect(commands).toContain(`git -C ${info.path} remote set-url origin https://github.com/Aurora/stl-api.git`);
    expect(commands).toContain(`git -C ${info.path} config remote.origin.fetch +refs/heads/*:refs/remotes/origin/*`);
    expect(commands).toContain(`git -C ${info.path} fetch origin --prune`);
    expect(commands).toContain(`git -C ${info.path} symbolic-ref refs/remotes/origin/HEAD refs/remotes/origin/main`);
  });

  it('updates instead of cloning again, and never clones the same mirror twice when asked at once', async () => {
    const { clones, commands } = fakes();
    await Promise.all([clones.ensure('Aurora/stl-api'), clones.ensure('Aurora/stl-api')]);
    expect(commands.filter((line) => line.startsWith('git clone --mirror'))).toHaveLength(1);
    expect(commands.filter((line) => line.startsWith('git clone ') && !line.includes('--mirror'))).toHaveLength(1);
    commands.length = 0;
    await clones.ensure('Aurora/stl-api');
    expect(commands.some((line) => line.startsWith('git clone'))).toBe(false);
    expect(commands.some((line) => line.includes('remote update --prune'))).toBe(true);
    expect(commands.some((line) => line.includes('fetch origin --prune'))).toBe(true);
  });

  it('refuses names that are not owner/name, people without access, and a GitHub that is not connected', async () => {
    for (const name of ['stl-api', '../etc/passwd', 'a/b/c', 'Aurora/..', 'Aurora/a b', '']) {
      await expect(fakes().clones.ensure(name)).rejects.toMatchObject({ statusCode: 400 });
    }
    await expect(fakes({ gh: 'no-access' }).clones.ensure('Aurora/private')).rejects.toMatchObject({ statusCode: 403, message: expect.stringMatching(/access to Aurora\/private/) });
    await expect(fakes({ gh: 'logged-out' }).clones.ensure('Aurora/stl-api')).rejects.toMatchObject({ statusCode: 503, message: expect.stringMatching(/Connect GitHub in Connectors/) });
    // Someone who can only read gets a clone, with their permission reported.
    expect((await fakes({ permissions: 'true false false' }).clones.ensure('Aurora/stl-api')).permissions).toEqual({ pull: true, push: false, admin: false });
    // Without even read access nothing is mirrored.
    const { clones, commands } = fakes({ permissions: 'false false false' });
    await expect(clones.ensure('Aurora/stl-api')).rejects.toBeInstanceOf(CloneError);
    expect(commands.some((line) => line.startsWith('git clone'))).toBe(false);
  });

  it('leaves no half-made mirror behind when cloning fails, and says why', async () => {
    const { clones } = fakes({ mirrorFails: true });
    await expect(clones.ensure('Aurora/stl-api')).rejects.toMatchObject({ statusCode: 503, message: expect.stringMatching(/Could not copy Aurora\/stl-api/) });
    expect(existsSync(join(mirrorRoot, 'Aurora', 'stl-api.git'))).toBe(false);
  });

  it('lists only the person\'s own clones, and removes one only when nothing would be lost', async () => {
    const { clones } = fakes();
    expect(await clones.list()).toEqual([]);
    await clones.ensure('Aurora/stl-api');
    await mkdir(join(home, 'repos', 'Aurora', 'not-a-clone'), { recursive: true });
    // A copy made before copies became bare still shows (its worktrees keep working) and can be removed the old way.
    await mkdir(join(home, 'repos', 'Aurora', 'legacy', '.git'), { recursive: true });
    expect((await clones.list()).map((entry) => entry.repository).sort()).toEqual(['Aurora/legacy', 'Aurora/stl-api']);
    await expect(fakes({ worktrees: true }).clones.remove('Aurora/stl-api')).rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/worktrees/) });
    await expect(fakes({ unpushed: true }).clones.remove('Aurora/stl-api')).rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/commits that are not pushed/) });
    await expect(fakes({ dirty: true }).clones.remove('Aurora/legacy')).rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/uncommitted changes/) });
    await clones.remove('Aurora/legacy');
    expect(existsSync(join(home, 'repos', 'Aurora', 'legacy'))).toBe(false);
    expect(existsSync(join(home, 'repos', 'Aurora', 'stl-api.git'))).toBe(true);
    await clones.remove('Aurora/stl-api');
    expect(existsSync(join(home, 'repos', 'Aurora', 'stl-api.git'))).toBe(false);
    // A git that says nothing about branches or worktrees still yields a usable copy that can be removed.
    const quiet = fakes({ quiet: true });
    await quiet.clones.ensure('Aurora/stl-api');
    expect(quiet.commands.some((line) => line.includes('update-ref -d'))).toBe(false);
    await quiet.clones.remove('Aurora/stl-api');
    // The shared mirror stays for everyone else.
    expect(existsSync(join(mirrorRoot, 'Aurora', 'stl-api.git'))).toBe(true);
    await expect(clones.remove('Aurora/stl-api')).rejects.toMatchObject({ statusCode: 404 });
    await expect(clones.remove('nope')).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('what goes wrong while copying', () => {
  it('names the failing step: GitHub missing or unreachable, git login setup, the mirror update, the local copy and the fetch', async () => {
    await expect(fakes({ gh: 'missing' }).clones.ensure('Aurora/stl-api')).rejects.toMatchObject({ statusCode: 503, message: 'GitHub CLI is not installed' });
    await expect(fakes({ gh: 'broken' }).clones.ensure('Aurora/stl-api')).rejects.toMatchObject({ statusCode: 503, message: expect.stringMatching(/could not be reached/) });
    await expect(fakes({ setupFails: true }).clones.ensure('Aurora/stl-api')).rejects.toMatchObject({ message: expect.stringMatching(/set up git with your GitHub login/) });
    await expect(fakes({ userFails: true }).clones.ensure('Aurora/stl-api')).rejects.toMatchObject({ message: expect.stringMatching(/read your GitHub account/) });
    await expect(fakes({ localCloneFails: true }).clones.ensure('Aurora/stl-api')).rejects.toMatchObject({ message: expect.stringMatching(/into your folder/) });
    expect(existsSync(join(home, 'repos', 'Aurora', 'stl-api.git'))).toBe(false);
    await expect(fakes({ fetchFails: true }).clones.ensure('Aurora/stl-api')).rejects.toMatchObject({ message: expect.stringMatching(/Could not fetch/) });
  });

  it('reports a failed mirror update, signs commits with the login when the GitHub profile has no name, and tolerates an unreadable branch', async () => {
    await fakes().clones.ensure('Aurora/stl-api');
    await expect(fakes({ updateFails: true }).clones.ensure('Aurora/stl-api')).rejects.toMatchObject({ message: expect.stringMatching(/Could not update the shared copy/) });
    const { clones, commands } = fakes({ noBranch: true, noName: true });
    const info = await clones.ensure('Aurora/stl-api');
    expect(commands).toContain('git config --global user.name octo-dev');
    expect(info.branch).toBe('unknown');
  });
});

describe('isolation self-test', () => {
  it('reports the sandbox available only when bubblewrap really hides a folder', async () => {
    const seen: string[][] = [];
    const ok: CommandRunner = async (_command, args) => { seen.push(args); return { code: 0, stdout: 'hidden\n' }; };
    expect(await probeSandbox(ok)).toEqual({ available: true, detail: 'Bubblewrap works: each agent run can get a private view of the filesystem that hides other folders.' });
    expect(seen[0]).toEqual(expect.arrayContaining(['--unshare-user', '--ro-bind', '--tmpfs']));
    const denied: CommandRunner = async () => ({ code: 1, stdout: '', stderr: 'bwrap: No permissions to creating new namespace\nmore' });
    expect(await probeSandbox(denied)).toEqual({ available: false, detail: 'bwrap: No permissions to creating new namespace' });
    expect((await probeSandbox(async () => null)).detail).toMatch(/bubblewrap is not installed/);
    expect((await probeSandbox(async () => ({ code: 0, stdout: 'visible\n' }))).available).toBe(false);
    expect((await probeSandbox(async () => { throw new Error('boom'); })).available).toBe(false);
    expect(await probeSandbox(async () => ({ code: 1, stdout: '' }))).toEqual({ available: false, detail: 'The isolation test failed.' });
  });
});

describe('a private view of processes', () => {
  it('is offered only when the host lets a sandbox mount its own /proc', async () => {
    const seen: string[][] = [];
    expect(await probePrivateProcesses(async (_command, args) => { seen.push(args); return { code: 0, stdout: '' }; })).toBe(true);
    expect(seen[0]).toEqual(expect.arrayContaining(['--unshare-pid', '--proc', '/proc']));
    expect(await probePrivateProcesses(async () => ({ code: 1, stdout: '', stderr: "bwrap: Can't mount proc on /newroot/proc: Operation not permitted" }))).toBe(false);
    expect(await probePrivateProcesses(async () => null)).toBe(false);
    expect(await probePrivateProcesses(async () => { throw new Error('boom'); })).toBe(false);
  });

  it('gives a sandbox its own process numbers and /proc: it sees and signals only what it started', () => {
    const plan = { uid: 1000, gid: 1000, home: '/h', workspace: '/w', cwd: '/w', hide: [] };
    const args = sandboxed({ command: 'sh', args: [], cwd: '/w', env: {} }, { ...plan, privateProcesses: true }).args;
    const at = args.indexOf('--unshare-pid');
    expect(at).toBeGreaterThan(-1);
    expect(args.slice(args.indexOf('--proc'), args.indexOf('--proc') + 2)).toEqual(['--proc', '/proc']);
    expect(args.indexOf('--proc')).toBeGreaterThan(args.indexOf('--ro-bind'));
    expect(sandboxed({ command: 'sh', args: [], cwd: '/w', env: {} }, plan).args).not.toContain('--unshare-pid');
  });
});

describe('the sandbox around an agent run', () => {
  const plan = { uid: 1000, gid: 1000, home: '/home/node/users/ada', workspace: '/data/runs/s1', cwd: '/data/runs/s1', hide: ['/data', '/home/node/users', '/tmp'] };
  it('shows the person only their own home and run folder, read-only everything else, and keeps command, arguments, folder and environment', () => {
    const wrapped = sandboxed({ command: 'claude', args: ['-p', 'hola'], cwd: '/data/runs/s1', env: { HOME: '/home/node/users/ada', TMPDIR: '/data/runs/s1/tmp' }, stdin: 'x' }, plan);
    expect(wrapped.command).toBe('bwrap');
    const args = wrapped.args;
    const at = (...parts: string[]) => args.findIndex((_, i) => parts.every((part, j) => args[i + j] === part));
    expect(args.slice(args.indexOf('--') + 1)).toEqual(['claude', '-p', 'hola']);
    expect(args).toEqual(expect.arrayContaining(['--die-with-parent', '--new-session', '--unshare-user', '--unshare-ipc', '--unshare-uts']));
    expect(args).not.toContain('--unshare-net');
    expect(args).toEqual(expect.arrayContaining(['--uid', '1000', '--gid', '1000', '--chdir', '/data/runs/s1']));
    // Everything is read-only first; then the secret places are hidden; only then the person's own folders come back, writable.
    expect(at('--ro-bind', '/', '/')).toBeGreaterThanOrEqual(0);
    // A fresh /dev of its own (null, zero, urandom, tty…): the read-only host one would break `2>/dev/null` and most tools.
    expect(at('--dev', '/dev')).toBeGreaterThan(at('--ro-bind', '/', '/'));
    for (const folder of plan.hide) expect(at('--tmpfs', folder)).toBeGreaterThan(at('--ro-bind', '/', '/'));
    expect(at('--bind', plan.home, plan.home)).toBeGreaterThan(at('--tmpfs', '/home/node/users'));
    expect(at('--bind', plan.workspace, plan.workspace)).toBeGreaterThan(at('--tmpfs', '/data'));
    expect(wrapped).toMatchObject({ cwd: '/data/runs/s1', env: { HOME: '/home/node/users/ada', TMPDIR: '/data/runs/s1/tmp' }, stdin: 'x' });
  });

  it('gives the run back only the single files it was handed, read-only, after the hidden places were emptied', () => {
    const wrapped = sandboxed({ command: 'claude', args: [], cwd: '/x', env: {} }, { ...plan, share: ['/tmp/zorg-mcp-run.json'] });
    const args = wrapped.args;
    expect(args.indexOf('--ro-bind', args.indexOf('--tmpfs'))).toBeGreaterThan(args.lastIndexOf('--tmpfs'));
    const at = args.findIndex((_, i) => args[i] === '--ro-bind' && args[i + 1] === '/tmp/zorg-mcp-run.json' && args[i + 2] === '/tmp/zorg-mcp-run.json');
    expect(at).toBeGreaterThan(args.indexOf('/tmp'));
    expect(() => sandboxed({ command: 'claude', args: [], cwd: '/x', env: {} }, { ...plan, share: ['relative.json'] })).toThrow(/Unsafe sandbox folder/);
  });

  it('gives back, writable, the person\'s own workspace folder after hiding everyone\'s', () => {
    const own = '/workspaces/AUR/ada';
    const args = sandboxed({ command: 'claude', args: [], cwd: '/x', env: {} }, { ...plan, hide: [...plan.hide, '/workspaces'], writable: [own] }).args;
    const at = (...parts: string[]) => args.findIndex((_, i) => parts.every((part, j) => args[i + j] === part));
    expect(at('--bind', own, own)).toBeGreaterThan(at('--tmpfs', '/workspaces'));
    expect(() => sandboxed({ command: 'claude', args: [], cwd: '/x', env: {} }, { ...plan, writable: ['../x'] })).toThrow(/Unsafe sandbox folder/);
  });

  it('refuses folders that are not absolute or could be mistaken for options, so a path can never add a mount', () => {
    for (const bad of ['relative/path', '-x', '/a\nb', '']) {
      expect(() => sandboxed({ command: 'claude', args: [], cwd: '/x', env: {} }, { ...plan, home: bad })).toThrow(/Unsafe sandbox folder/);
    }
    expect(() => sandboxed({ command: 'claude', args: [], cwd: '/x', env: {} }, { ...plan, workspace: '/data/../etc' })).toThrow(/Unsafe sandbox folder/);
  });
});
