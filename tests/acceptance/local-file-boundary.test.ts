import { mkdtemp, mkdir, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { localFileActionPaths } from '../../packages/domain/src/local-file-actions.ts';
import { assertLocalFileAction } from '../../apps/local-runner/src/file-actions.ts';

const context = { root: '/work', cwd: '/work/project/.worktrees/feature', platform: 'linux' };
const action = (executable: string, args: string[]) => ({ executable, args, target: 'host' as const });
let directory: string | undefined;
const previousRoot = process.env.ZORG_WORKTREES_DIR;
afterEach(async () => {
  if (previousRoot === undefined) delete process.env.ZORG_WORKTREES_DIR;
  else process.env.ZORG_WORKTREES_DIR = previousRoot;
  if (directory) await rm(directory, { recursive: true, force: true });
  directory = undefined;
});

it('rejects ordinary install -D copies and removals outside the work folder without an installation flag', () => {
  for (const destination of ['/home/person/local-preview/app.jar', '~/local-preview/app.jar', '/work-other/app.jar', '../../../../outside/app.jar']) {
    expect(() => localFileActionPaths(action('install', ['-D', 'build/libs/app.jar', destination]), context)).toThrow(/work folder/i);
    expect(() => localFileActionPaths(action('rm', ['-rf', destination]), context)).toThrow(/work folder/i);
  }
});

it('allows artifacts inside the existing worktree and managed work-folder destinations', () => {
  expect(localFileActionPaths(action('install', ['-Dm755', 'build/libs/app.jar', '/work/previews/app.jar']), context))
    .toEqual(['/work/project/.worktrees/feature/build/libs/app.jar', '/work/previews/app.jar']);
});

it('checks path operands, target-directory options and multicall filesystem tools', () => {
  for (const executable of ['install', '/usr/bin/install', 'cp', 'mv', 'mkdir', 'rm', 'rmdir', 'touch', 'ln', 'tee', 'truncate']) {
    expect(() => localFileActionPaths(action(executable, ['/outside/file']), context)).toThrow(/work folder/i);
  }
  for (const args of [['-t/outside', 'build/app.jar'], ['--target-directory=/outside', 'build/app.jar'], ['-Dt/outside', 'build/app.jar'], ['--', '/outside']]) {
    expect(() => localFileActionPaths(action('install', args), context)).toThrow(/work folder/i);
  }
  expect(() => localFileActionPaths(action('busybox', ['install', '-D', 'build/app.jar', '/outside/app.jar']), context)).toThrow(/work folder/i);
  expect(() => localFileActionPaths(action('install', ['build/app.jar', '$HOME/app.jar']), context)).toThrow(/work folder/i);
});

it('uses the device platform for Windows paths and leaves container paths in the container namespace', () => {
  const windows = { root: 'C:\\Work', cwd: 'C:\\Work\\repo', platform: 'win32' };
  expect(() => localFileActionPaths(action('install.exe', ['app.jar', 'C:\\Other\\app.jar']), windows)).toThrow(/work folder/i);
  expect(localFileActionPaths(action('install.exe', ['app.jar', 'C:\\Work\\preview\\app.jar']), windows)).toEqual(['C:\\Work\\repo\\app.jar', 'C:\\Work\\preview\\app.jar']);
  expect(localFileActionPaths({ ...action('install', ['app.jar', '/workspace/app.jar']), target: 'container' }, context)).toEqual([]);
  expect(localFileActionPaths(action('adb', ['shell', 'ls', '/sdcard']), context)).toEqual([]);
});

it('rejects an in-folder destination symlink that points outside before dispatching the file action', async () => {
  directory = await mkdtemp(join(tmpdir(), 'zorg-file-boundary-'));
  const root = join(directory, 'work');
  const outside = join(directory, 'outside');
  await mkdir(root); await mkdir(outside);
  process.env.ZORG_WORKTREES_DIR = root;
  await symlink(outside, join(root, 'preview'), 'dir');
  await expect(assertLocalFileAction(action('install', ['-D', 'app.jar', 'preview/app.jar']), root)).rejects.toThrow(/symlink|work folder/i);
  await expect(assertLocalFileAction(action('install', ['-D', 'app.jar', 'preview/link/../app.jar']), root)).rejects.toThrow(/work folder/i);
  await expect(assertLocalFileAction(action('install', ['-D', 'app.jar', 'build/app.jar']), root)).resolves.toBeUndefined();
});
