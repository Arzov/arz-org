import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { applyChange, materializeSnapshot, validateSnapshot } from '../../apps/local-runner/src/snapshot.ts';

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });
const sha = (value: Buffer) => createHash('sha256').update(value).digest('hex');
const fixture = (path: string, text: string) => {
  const bytes = Buffer.from(text);
  const file = { path, size: bytes.length, sha256: sha(bytes), mode: 0o644, content: bytes.toString('base64') };
  return { files: [file], digest: createHash('sha256').update(JSON.stringify([[file.path, file.size, file.sha256, file.mode]])).digest('hex') };
};

it('verifies a frozen snapshot before writing its files to an isolated local directory', async () => {
  const root = await mkdtemp(join(tmpdir(), 'arz-local-source-')); roots.push(root);
  const source = join(root, 'source'); await mkdir(source);
  const snapshot = fixture('lib/main.dart', 'void main() {}\n');
  expect(validateSnapshot(snapshot, snapshot.digest).map(file => file.path)).toEqual(['lib/main.dart']);
  await materializeSnapshot(snapshot, snapshot.digest, source);
  expect(await readFile(join(source, 'lib/main.dart'), 'utf8')).toBe('void main() {}\n');
});

it('rejects changed digest, content, traversal and secret-like paths before writing', async () => {
  const root = await mkdtemp(join(tmpdir(), 'arz-local-source-')); roots.push(root);
  const source = join(root, 'source'); await mkdir(source);
  const snapshot = fixture('pubspec.yaml', 'name: demo\n');
  await expect(materializeSnapshot(snapshot, 'f'.repeat(64), source)).rejects.toThrow();
  expect(() => validateSnapshot({ ...snapshot, files: [{ ...snapshot.files[0], content: Buffer.from('changed').toString('base64') }] }, snapshot.digest)).toThrow();
  expect(() => validateSnapshot(fixture('../escape', 'x'), fixture('../escape', 'x').digest)).toThrow();
  expect(() => validateSnapshot(fixture('.env', 'not-a-secret'), fixture('.env', 'not-a-secret').digest)).toThrow();
  await expect(readFile(join(source, 'pubspec.yaml'))).rejects.toThrow();
});

it('preserves an approved executable source bit in the local copy', async () => {
  const root = await mkdtemp(join(tmpdir(), 'arz-local-source-')); roots.push(root);
  const source = join(root, 'source'); await mkdir(source);
  const file = fixture('gradlew', '#!/bin/sh\nexit 0\n').files[0]!;
  const executable = { ...file, mode: 0o755 };
  const digest = createHash('sha256').update(JSON.stringify([[executable.path, executable.size, executable.sha256, executable.mode]])).digest('hex');
  await materializeSnapshot({ files: [executable], digest }, digest, source);
  const { stat } = await import('node:fs/promises');
  expect((await stat(join(source, 'gradlew'))).mode & 0o111).toBe(0o111);
});

const BASE = 'a'.repeat(40);
const change = (files: Array<[string, string]>, deleted: string[], base = BASE) => {
  const entries = files.map(([path, text]) => { const bytes = Buffer.from(text); return { path, size: bytes.length, sha256: sha(bytes), mode: 0o644 as const, content: bytes.toString('base64') }; });
  const manifest = entries.map(file => [file.path, file.size, file.sha256, file.mode]);
  return { files: entries, base, deleted, digest: createHash('sha256').update(JSON.stringify({ base, files: manifest, deleted })).digest('hex') };
};

it('applies only the approved changes and removals on top of the published commit', async () => {
  const root = await mkdtemp(join(tmpdir(), 'arz-local-source-')); roots.push(root);
  await mkdir(join(root, 'src'), { recursive: true });
  await writeFile(join(root, 'src/a.kt'), 'old'); await writeFile(join(root, 'src/gone.kt'), 'bye'); await writeFile(join(root, 'keep.txt'), 'same');
  const approved = change([['assets/new.png', 'png'], ['src/a.kt', 'new']], ['src/gone.kt']);
  const result = await applyChange(approved, approved.digest, root);
  expect(result).toEqual({ base: BASE, changed: ['assets/new.png', 'src/a.kt'], deleted: ['src/gone.kt'] });
  expect(await readFile(join(root, 'src/a.kt'), 'utf8')).toBe('new');
  expect(await readFile(join(root, 'assets/new.png'), 'utf8')).toBe('png');
  expect(await readFile(join(root, 'keep.txt'), 'utf8')).toBe('same');
  await expect(readFile(join(root, 'src/gone.kt'))).rejects.toThrow();
});

it('binds the base commit and the removals into the approved digest', async () => {
  const root = await mkdtemp(join(tmpdir(), 'arz-local-source-')); roots.push(root);
  const approved = change([['a.txt', 'x']], ['b.txt']);
  await expect(applyChange({ ...approved, base: 'b'.repeat(40) }, approved.digest, root)).rejects.toThrow();
  await expect(applyChange({ ...approved, deleted: ['c.txt'] }, approved.digest, root)).rejects.toThrow();
});

it('never writes through a link or into .git when applying changes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'arz-local-source-')); roots.push(root);
  const outside = await mkdtemp(join(tmpdir(), 'arz-local-outside-')); roots.push(outside);
  await symlink(outside, join(root, 'link'));
  const through = change([['link/x.txt', 'x']], []);
  await expect(applyChange(through, through.digest, root)).rejects.toThrow();
  await expect(readFile(join(outside, 'x.txt'))).rejects.toThrow();
  const git = change([['.git/config', 'x']], []);
  await expect(applyChange(git, git.digest, root)).rejects.toThrow();
});

it('gives approved host actions the desktop session of the person, whatever they run', async () => {
  const { desktopSession } = await import('../../apps/local-runner/src/desktop-session.ts');
  expect(desktopSession({ env: { DISPLAY: ':1', XAUTHORITY: '/home/p/.Xauthority', SECRET_TOKEN: 'x', PATH: '/bin' }, user: null, platform: 'linux' }))
    .toEqual({ DISPLAY: ':1', XAUTHORITY: '/home/p/.Xauthority' });
  // Under sudo the system drops them: they are found where the desktop keeps them for that person.
  const present = new Set(['/run/user/1000', '/run/user/1000/bus', '/home/p/.Xauthority']);
  expect(desktopSession({ env: {}, user: { uid: 1000, home: '/home/p' }, platform: 'linux', exists: path => present.has(path),
    list: path => path === '/tmp/.X11-unix' ? ['X0'] : path === '/run/user/1000' ? ['bus', 'wayland-0'] : [] }))
    .toEqual({ XDG_RUNTIME_DIR: '/run/user/1000', DBUS_SESSION_BUS_ADDRESS: 'unix:path=/run/user/1000/bus', WAYLAND_DISPLAY: 'wayland-0', DISPLAY: ':0', XAUTHORITY: '/home/p/.Xauthority' });
  expect(desktopSession({ env: { DISPLAY: ':0' }, user: null, platform: 'win32' })).toEqual({});
});
