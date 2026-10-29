import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { writePrivateFile } from '../../../packages/persistence/src/index.ts';

/** Never treat a new PostgreSQL database as an implicit replacement for an existing installation. */
export function databaseUrl(value: string | undefined, legacyExists: boolean): string {
  if (legacyExists) throw new Error('Existing SQLite installation detected. Preserve its backup and complete an explicitly approved PostgreSQL transfer and cutover before starting.');
  if (!value) throw new Error('DATABASE_URL is required.');
  let url: URL;
  try { url = new URL(value); } catch { throw new Error('DATABASE_URL must be a PostgreSQL URL.'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.pathname.slice(1) || url.hash) {
    throw new Error('DATABASE_URL must be a PostgreSQL URL.');
  }
  return value;
}

/** The same secret protects sessions and encrypted MFA material across database/storage upgrades. */
export async function loadAuthSecret(file: string, configured: string | undefined, hasUsers: boolean): Promise<string> {
  if (configured !== undefined) {
    if (configured.length < 32) throw new Error('Authentication secret requires at least 32 characters.');
    return configured;
  }
  if (!existsSync(file)) {
    if (hasUsers) throw new Error('Authentication secret missing for existing accounts; restore the original secret instead of generating a replacement.');
    writePrivateFile(file, randomBytes(48).toString('base64url'));
  }
  const metadata = await stat(file);
  if (!metadata.isFile() || (metadata.mode & 0o077) !== 0) throw new Error('Authentication secret file must be a private file (mode 0600).');
  const secret = (await readFile(file, 'utf8')).trim();
  if (secret.length < 32) throw new Error('Authentication secret requires at least 32 characters.');
  return secret;
}
