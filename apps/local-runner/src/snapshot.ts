import { createHash } from 'node:crypto';
import { lchown, lstat, mkdir, open, readdir, realpath, unlink } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { z } from 'zod';

const LIMIT = 16 * 1024 * 1024;
const fileSchema = z.strictObject({ path: z.string().min(1).max(256), size: z.number().int().min(0).max(5 * 1024 * 1024),
  sha256: z.string().regex(/^[a-f0-9]{64}$/), mode: z.union([z.literal(0o644), z.literal(0o755)]), content: z.string().max(7 * 1024 * 1024) });
// With `base`, the files are only what changed since that published commit and `deleted` what was removed: it is applied on a clone of `base`.
const snapshotSchema = z.strictObject({ files: z.array(fileSchema).max(200), digest: z.string().regex(/^[a-f0-9]{64}$/), base: z.string().regex(/^[a-f0-9]{40}$/i).optional(), deleted: z.array(z.string().min(1).max(256)).max(200).optional() });
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');

function segments(path: string): string[] {
  if (isAbsolute(path) || path.includes('\\') || /[\u0000-\u001f\u007f]/.test(path) || /^[a-z]:/i.test(path)) throw new Error('Unsafe snapshot path');
  const parts = path.split('/');
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (!part || part === '.' || part === '..' || lower === '.git' || lower === '.env' || lower.startsWith('.env.') ||
      ['.npmrc', '.pypirc', '.netrc', '.ssh', '.aws', '.gnupg'].includes(lower) ||
      /secret|credential|(?:^|[._-])(?:id_rsa|id_ed25519|private_key)(?:[._-]|$)|\.(?:pem|key|p12|pfx|jks|keystore|asc)$/.test(lower)) throw new Error('Unsafe snapshot path');
  }
  return parts;
}

/** Validate all bytes and the approved manifest before creating any local file. */
export function validateChange(input: unknown, expectedDigest: string) {
  const snapshot = snapshotSchema.parse(input);
  if (snapshot.digest !== expectedDigest) throw new Error('Snapshot approval digest differs');
  if ((snapshot.base === undefined) !== (snapshot.deleted === undefined)) throw new Error('Snapshot base and deletions go together');
  let total = 0;
  const files = snapshot.files.map(file => {
    segments(file.path);
    const content = Buffer.from(file.content, 'base64');
    total += content.length;
    if (content.length !== file.size || total > LIMIT || content.toString('base64') !== file.content || hash(content) !== file.sha256) throw new Error('Snapshot file hash or size mismatch');
    return { path: file.path, size: file.size, sha256: file.sha256, mode: file.mode, content };
  });
  if (files.some((file, index) => index > 0 && files[index - 1]!.path >= file.path)) throw new Error('Snapshot paths are duplicated or unordered');
  const deleted = snapshot.deleted ?? [];
  for (const path of deleted) segments(path);
  if (deleted.some((path, index) => index > 0 && deleted[index - 1]! >= path) || deleted.some(path => files.some(file => file.path === path))) throw new Error('Snapshot deletions are duplicated, unordered or also changed');
  const manifest = files.map(({ path, size, sha256, mode }) => [path, size, sha256, mode]);
  const base = snapshot.base?.toLowerCase();
  if (hash(JSON.stringify(base ? { base, files: manifest, deleted } : manifest)) !== expectedDigest) throw new Error('Snapshot manifest changed');
  return { files, base, deleted };
}
export const validateSnapshot = (input: unknown, expectedDigest: string) => validateChange(input, expectedDigest).files;

/** Caller owns the newly created empty destination and removes it on failure or stop. */
export async function materializeSnapshot(input: unknown, expectedDigest: string, destination: string) {
  const files = validateSnapshot(input, expectedDigest);
  const base = await lstat(destination);
  if (!base.isDirectory() || base.isSymbolicLink() || (await readdir(destination)).length) throw new Error('Snapshot destination must be an empty private directory');
  const canonical = await realpath(destination);
  for (const file of files) {
    const parts = segments(file.path);
    let parent = canonical;
    for (const part of parts.slice(0, -1)) {
      parent = join(parent, part);
      await mkdir(parent, { mode: 0o700 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
      const info = await lstat(parent);
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Snapshot directory changed');
    }
    const handle = await open(join(parent, parts.at(-1)!), 'wx', 0o600);
    try { await handle.writeFile(file.content); await handle.chmod(file.mode); }
    finally { await handle.close(); }
  }
  return files.map(({ path }) => path);
}

/**
 * Applies an approved change on top of a checkout of its base commit: writes the changed files and removes the deleted ones.
 * Every step stays inside `destination` and never follows a link; anything else is an error and nothing is guessed.
 */
export async function applyChange(input: unknown, expectedDigest: string, destination: string) {
  const { files, base, deleted } = validateChange(input, expectedDigest);
  if (!base) throw new Error('This snapshot has no base commit to apply onto');
  const root = await realpath(destination);
  // Under sudo this process is root while the project runs as the person who owns the folder: what is written here is handed to them.
  const owner = process.getuid?.() === 0 ? await lstat(root) : undefined;
  const own = async (path: string) => { if (owner) await lchown(path, owner.uid, owner.gid); };
  const parentOf = async (path: string, create: boolean) => {
    let parent = root;
    for (const part of segments(path).slice(0, -1)) {
      parent = join(parent, part);
      const info = await lstat(parent).catch(error => { if (error.code === 'ENOENT') return undefined; throw error; });
      if (!info) {
        if (!create) return undefined;
        await mkdir(parent, { mode: 0o755 });
        await own(parent);
      } else if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Snapshot directory changed');
    }
    return parent;
  };
  const clear = async (target: string) => {
    const info = await lstat(target).catch(error => { if (error.code === 'ENOENT') return undefined; throw error; });
    if (!info) return false;
    if (info.isDirectory()) throw new Error('Snapshot path is a directory in the base commit');
    await unlink(target);
    return true;
  };
  for (const path of deleted) {
    const parent = await parentOf(path, false);
    if (parent) await clear(join(parent, segments(path).at(-1)!));
  }
  for (const file of files) {
    const parent = (await parentOf(file.path, true))!;
    const target = join(parent, segments(file.path).at(-1)!);
    await clear(target);
    const handle = await open(target, 'wx', 0o600);
    try { await handle.writeFile(file.content); await handle.chmod(file.mode); if (owner) await handle.chown(owner.uid, owner.gid); }
    finally { await handle.close(); }
  }
  return { base, changed: files.map(({ path }) => path), deleted };
}
