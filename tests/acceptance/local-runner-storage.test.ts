import { mkdtemp, mkdir, readFile, readdir, readlink, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { initializeStorage, loadRoot, managedDirectory, migrateLegacyStorage, runnerEnvironment, saveRoot, toolsDirectory } from '../../apps/local-runner/src/config.ts';
import { openLocalRepository } from '../../apps/local-runner/src/repository-session.ts';

let base: string;
beforeEach(async () => { base = await mkdtemp(join(tmpdir(), 'zorg-storage-')); vi.stubEnv('ZORG_WORKTREES_DIR', join(base, 'Work folder')); });
afterEach(async () => { vi.unstubAllEnvs(); await rm(base, { recursive: true, force: true }); });

it('keeps runner configuration, tools, caches and temporaries in the selected work folder', async () => {
  const root = await saveRoot(join(base, 'Work folder'));
  await initializeStorage();
  expect(await loadRoot()).toBe(root);
  expect(JSON.parse(await readFile(join(root, '.zorg-runner', 'config.json'), 'utf8'))).toEqual({ root });
  expect(await toolsDirectory()).toBe(join(root, '.zorg-runner', 'tools'));
  const { JAVA_TOOL_OPTIONS, ...paths } = runnerEnvironment();
  for (const path of Object.values(paths)) {
    expect(relative(root, path!)).not.toMatch(/^\.\./);
  }
  expect(runnerEnvironment()).toMatchObject({ HOME: join(root, '.zorg-runner', 'home'), TMPDIR: join(root, '.zorg-runner', 'tmp') });
  expect(JAVA_TOOL_OPTIONS).toContain(`-Duser.home="${join(root, '.zorg-runner', 'home')}"`);
  expect(await readdir(base)).toEqual(['Work folder']);
});

it('refuses managed folders that escape through a symlink or a traversal', async () => {
  const root = await loadRoot();
  await mkdir(join(base, 'outside'));
  await symlink(join(base, 'outside'), join(root, '.zorg-runner'));
  await expect(initializeStorage()).rejects.toThrow(/outside|escape/i);
  await expect(managedDirectory('..', '..', 'outside')).rejects.toThrow(/outside|escape/i);
  expect(await readdir(join(base, 'outside'))).toEqual([]);
});

it('copies only legacy managed tools and stacks on explicit migration, retaining the originals', async () => {
  const legacy = join(base, 'legacy');
  await mkdir(join(legacy, 'tools', 'sdk', 'bin'), { recursive: true });
  await mkdir(join(legacy, 'stacks'));
  await writeFile(join(legacy, 'tools', 'sdk', 'bin', 'tool'), 'portable tool');
  await writeFile(join(legacy, 'stacks', 'old.json'), '{}');
  await writeFile(join(legacy, 'private-token'), 'not migrated');
  await initializeStorage();
  expect(await readdir(await toolsDirectory())).toEqual([]);
  await migrateLegacyStorage(legacy);
  expect(await readFile(join(await toolsDirectory(), 'sdk', 'bin', 'tool'), 'utf8')).toBe('portable tool');
  expect(await readFile(join(legacy, 'tools', 'sdk', 'bin', 'tool'), 'utf8')).toBe('portable tool');
  expect(await readdir(await managedDirectory())).not.toContain('private-token');
  await expect(migrateLegacyStorage(legacy)).rejects.toThrow(/already exists/i);
});

it('does not migrate legacy symlinks that point outside their tool', async () => {
  const legacy = join(base, 'legacy');
  await mkdir(join(legacy, 'tools', 'sdk'), { recursive: true });
  await symlink(base, join(legacy, 'tools', 'sdk', 'external'));
  await initializeStorage();
  await expect(migrateLegacyStorage(legacy)).rejects.toThrow(/symlink|outside/i);
  expect(await readdir(await toolsDirectory())).toEqual([]);
});

it('does not follow a config file symlink when saving the selected root', async () => {
  const root = await loadRoot();
  const outside = join(base, 'personal.json');
  await writeFile(outside, 'personal file');
  await mkdir(join(root, '.zorg-runner'));
  await symlink(outside, join(root, '.zorg-runner', 'config.json'));
  await saveRoot(root);
  expect(await readFile(outside, 'utf8')).toBe('personal file');
  expect(JSON.parse(await readFile(join(root, '.zorg-runner', 'config.json'), 'utf8'))).toEqual({ root });
});

it('retains internal relative SDK links during additive migration', async () => {
  const legacy = join(base, 'legacy');
  await mkdir(join(legacy, 'tools', 'sdk', 'bin'), { recursive: true });
  await writeFile(join(legacy, 'tools', 'sdk', 'tool'), 'sdk');
  await symlink('../tool', join(legacy, 'tools', 'sdk', 'bin', 'tool'));
  await initializeStorage();
  await migrateLegacyStorage(legacy);
  expect(await readlink(join(await toolsDirectory(), 'sdk', 'bin', 'tool'))).toBe('../tool');
  expect(await readFile(join(await toolsDirectory(), 'sdk', 'bin', 'tool'), 'utf8')).toBe('sdk');
});

it.each(['git-link', 'worktree-link'])('refuses repository writes redirected outside the root (%s)', async kind => {
  const root = await loadRoot();
  const repository = join(root, 'demo');
  const outside = join(base, 'personal-git');
  await mkdir(repository);
  await mkdir(outside);
  if (kind === 'git-link') await writeFile(join(repository, '.git'), `gitdir: ${outside}\n`);
  else await symlink(outside, join(repository, '.worktrees'));
  const run = vi.fn(async () => '');
  await expect(openLocalRepository({ repository: 'Acme/demo', branch: 'chosen', sha: 'a'.repeat(40), signal: new AbortController().signal, run })).rejects.toThrow(/outside/i);
  expect(run).not.toHaveBeenCalled();
  expect(await readdir(outside)).toEqual([]);
});
