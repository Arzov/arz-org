import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

const MAX_FILES = 200;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 16 * 1024 * 1024;

type SnapshotFile = { path: string; size: number; content: string; sha256: string; mode: 0o644 | 0o755 };

function safeSegments(path: string): string[] {
  if (!path || path.includes('\\') || /[\u0000-\u001f\u007f]/.test(path) || isAbsolute(path) || /^[a-z]:/i.test(path)) {
    throw new Error('Invalid snapshot path');
  }
  const segments = path.split('/');
  for (const segment of segments) {
    if (!segment || segment === '.' || segment === '..') throw new Error('Invalid snapshot path');
    const name = segment.toLowerCase();
    if (
      name === '.git' || name === '.env' || name.startsWith('.env.') ||
      name === '.npmrc' || name === '.pypirc' || name === '.netrc' ||
      name === '.ssh' || name === '.aws' || name === '.gnupg' ||
      name === 'key' || name === 'keys' ||
      name.includes('secret') || name.includes('credential') ||
      /(^|[._-])(private[._-]?key|id_rsa|id_ed25519|id_ecdsa)([._-]|$)/.test(name) ||
      /\.(pem|key|p12|pfx|jks|keystore|asc)$/.test(name)
    ) throw new Error(`Sensitive snapshot path: ${path}`);
  }
  return segments;
}

function unchanged(before: Awaited<ReturnType<typeof lstat>>, after: Awaited<ReturnType<typeof lstat>>): boolean {
  return before.dev === after.dev && before.ino === after.ino && before.mode === after.mode &&
    before.size === after.size && before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs;
}

/**
 * With `base`, the files are only what changed since that published commit and `deleted` what was removed: the computer clones
 * `base` and applies them. The digest then covers base and deletions too, so approving it approves exactly that result.
 */
export function snapshotDigest(files: Array<{ path: string; size: number; sha256: string; mode: number }>, change?: { base: string; deleted: string[] }) {
  const manifest = files.map(({ path, size, sha256, mode }) => [path, size, sha256, mode]);
  return createHash('sha256').update(JSON.stringify(change ? { base: change.base, files: manifest, deleted: change.deleted } : manifest)).digest('hex');
}

export async function captureWorktreeSnapshot(
  root: string,
  paths: string[],
  change?: { base: string; deleted: string[] },
): Promise<{ files: SnapshotFile[]; digest: string; base?: string; deleted?: string[] }> {
  if (!Array.isArray(paths) || paths.length > MAX_FILES) throw new Error('Snapshot file count limit exceeded');
  if (change) {
    if (!/^[a-f0-9]{40}$/i.test(change.base) || change.deleted.length > MAX_FILES) throw new Error('Invalid snapshot base');
    change = { base: change.base.toLowerCase(), deleted: [...new Set(change.deleted)].sort() };
    for (const path of change.deleted) safeSegments(path);
  }
  const base = resolve(root);
  const baseStat = await lstat(base);
  if (!baseStat.isDirectory() || baseStat.isSymbolicLink()) throw new Error('Invalid snapshot root');
  const actualBase = await realpath(base);
  const entries = paths.map(path => ({ path, segments: safeSegments(path) }));
  entries.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  if (entries.some((entry, index) => index > 0 && entry.path === entries[index - 1]!.path)) {
    throw new Error('Duplicate snapshot path');
  }

  const files: SnapshotFile[] = [];
  let total = 0;
  for (const { path, segments } of entries) {
    let target = base;
    const directories: Array<{ path: string; info: Awaited<ReturnType<typeof lstat>> }> = [];
    for (const [index, segment] of segments.entries()) {
      target = join(target, segment);
      const info = await lstat(target);
      if (info.isSymbolicLink() || (index < segments.length - 1 && !info.isDirectory())) {
        throw new Error('Snapshot path contains a symlink or non-directory');
      }
      if (index < segments.length - 1) directories.push({ path: target, info });
    }
    const canonical = await realpath(target);
    const within = relative(actualBase, canonical);
    if (within === '..' || within.startsWith(`..${sep}`) || isAbsolute(within)) {
      throw new Error('Snapshot path escapes root');
    }

    const before = await lstat(target);
    if (!before.isFile() || before.isSymbolicLink()) throw new Error('Snapshot requires regular files');
    if (before.size > MAX_FILE_BYTES || total + before.size > MAX_TOTAL_BYTES) {
      throw new Error('Snapshot size limit exceeded');
    }
    const handle = await open(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    let content: Buffer;
    try {
      const opened = await handle.stat();
      if (!opened.isFile() || !unchanged(before, opened)) throw new Error('Snapshot file changed during capture');
      const chunks: Buffer[] = [];
      let bytes = 0;
      const chunk = Buffer.allocUnsafe(64 * 1024);
      while (true) {
        const { bytesRead } = await handle.read(chunk, 0, chunk.length, null);
        if (bytesRead === 0) break;
        bytes += bytesRead;
        if (bytes > MAX_FILE_BYTES || total + bytes > MAX_TOTAL_BYTES) {
          throw new Error('Snapshot size limit exceeded');
        }
        chunks.push(Buffer.from(chunk.subarray(0, bytesRead)));
      }
      const after = await handle.stat();
      const pathAfter = await lstat(target);
      if (bytes !== before.size || !unchanged(before, after) || !unchanged(before, pathAfter) ||
          await realpath(target) !== canonical ||
          !(await Promise.all(directories.map(async directory =>
            unchanged(directory.info, await lstat(directory.path))))).every(Boolean)) {
        throw new Error('Snapshot file changed during capture');
      }
      content = Buffer.concat(chunks, bytes);
      total += bytes;
    } finally {
      await handle.close();
    }
    files.push({
      path,
      size: content.length,
      content: content.toString('base64'),
      sha256: createHash('sha256').update(content).digest('hex'),
      mode: before.mode & 0o111 ? 0o755 : 0o644,
    });
  }
  if (!unchanged(baseStat, await lstat(base)) || await realpath(base) !== actualBase) {
    throw new Error('Snapshot root changed during capture');
  }
  return { files, digest: snapshotDigest(files, change), ...change ? { base: change.base, deleted: change.deleted } : {} };
}
