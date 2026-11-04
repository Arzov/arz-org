import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { materializeSnapshot, validateSnapshot } from '../../apps/local-runner/src/snapshot.ts';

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
