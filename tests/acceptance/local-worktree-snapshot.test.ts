import { createHash } from 'node:crypto';
import { chmod, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { captureWorktreeSnapshot } from '../../apps/api/src/local-worktree-snapshot.ts';

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });

it('freezes tracked and untracked regular files at one stable content digest without running them', async () => {
  const root = await mkdtemp(join(tmpdir(), 'arz-snapshot-test-')); roots.push(root);
  await mkdir(join(root, 'lib'));
  await writeFile(join(root, 'pubspec.yaml'), 'name: demo\n');
  await writeFile(join(root, 'lib', 'main.dart'), 'void main() {}\n');
  const snapshot = await captureWorktreeSnapshot(root, ['lib/main.dart', 'pubspec.yaml']);
  expect(snapshot.files.map(file => file.path)).toEqual(['lib/main.dart', 'pubspec.yaml']);
  expect(snapshot.files[1]).toMatchObject({ size: 11, content: Buffer.from('name: demo\n').toString('base64') });
  expect(snapshot.files[1]).toMatchObject({ mode: 0o644 });
  expect(snapshot.digest).toMatch(/^[a-f0-9]{64}$/);
  await writeFile(join(root, 'lib', 'main.dart'), 'void main() { print("changed"); }\n');
  expect(snapshot.files[0]!.content).toBe(Buffer.from('void main() {}\n').toString('base64'));
  expect((await captureWorktreeSnapshot(root, ['lib/main.dart', 'pubspec.yaml'])).digest).not.toBe(snapshot.digest);
  expect(createHash('sha256').update(Buffer.from(snapshot.files[0]!.content, 'base64')).digest('hex')).toBe(snapshot.files[0]!.sha256);
});

it('binds executable source mode to the frozen snapshot digest', async () => {
  const root = await mkdtemp(join(tmpdir(), 'arz-snapshot-test-')); roots.push(root);
  await writeFile(join(root, 'gradlew'), '#!/bin/sh\nexit 0\n');
  const ordinary = await captureWorktreeSnapshot(root, ['gradlew']);
  await chmod(join(root, 'gradlew'), 0o755);
  const executable = await captureWorktreeSnapshot(root, ['gradlew']);
  expect(executable.files[0]?.mode).toBe(0o755);
  expect(executable.digest).not.toBe(ordinary.digest);
});

it('refuses traversal, symlinks, secret filenames and oversized source', async () => {
  const root = await mkdtemp(join(tmpdir(), 'arz-snapshot-test-')); roots.push(root);
  await writeFile(join(root, 'pubspec.yaml'), 'name: demo\n');
  await writeFile(join(root, '.env'), 'not-a-real-secret');
  await symlink(join(root, 'pubspec.yaml'), join(root, 'linked'));
  for (const path of ['../outside', '/etc/passwd', '.git/config', '.env', 'linked']) {
    await expect(captureWorktreeSnapshot(root, [path])).rejects.toThrow();
  }
  await expect(captureWorktreeSnapshot(root, ['bad\nname'])).rejects.toThrow();
  await writeFile(join(root, 'large.bin'), Buffer.alloc(6 * 1024 * 1024));
  await expect(captureWorktreeSnapshot(root, ['large.bin'])).rejects.toThrow(/limit|large|size/i);
});
