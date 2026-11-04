import { createHash } from 'node:crypto';
import { lstat, mkdir, open, readdir, realpath } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { z } from 'zod';

const LIMIT = 16 * 1024 * 1024;
const fileSchema = z.strictObject({ path: z.string().min(1).max(256), size: z.number().int().min(0).max(5 * 1024 * 1024),
  sha256: z.string().regex(/^[a-f0-9]{64}$/), mode: z.union([z.literal(0o644), z.literal(0o755)]), content: z.string().max(7 * 1024 * 1024) });
const snapshotSchema = z.strictObject({ files: z.array(fileSchema).max(200), digest: z.string().regex(/^[a-f0-9]{64}$/) });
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
export function validateSnapshot(input: unknown, expectedDigest: string) {
  const snapshot = snapshotSchema.parse(input);
  if (snapshot.digest !== expectedDigest) throw new Error('Snapshot approval digest differs');
  let total = 0;
  const files = snapshot.files.map(file => {
    segments(file.path);
    const content = Buffer.from(file.content, 'base64');
    total += content.length;
    if (content.length !== file.size || total > LIMIT || content.toString('base64') !== file.content || hash(content) !== file.sha256) throw new Error('Snapshot file hash or size mismatch');
    return { path: file.path, size: file.size, sha256: file.sha256, mode: file.mode, content };
  });
  if (files.some((file, index) => index > 0 && files[index - 1]!.path >= file.path)) throw new Error('Snapshot paths are duplicated or unordered');
  if (hash(JSON.stringify(files.map(({ path, size, sha256, mode }) => [path, size, sha256, mode]))) !== expectedDigest) throw new Error('Snapshot manifest changed');
  return files;
}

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
