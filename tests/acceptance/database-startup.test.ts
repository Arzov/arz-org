import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { databaseUrl, loadAuthSecret } from '../../apps/api/src/database-startup.ts';

let directory: string;
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'arz-startup-')); });
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

it('requires an explicit PostgreSQL URL and refuses an implicit SQLite cutover', () => {
  expect(() => databaseUrl(undefined, false)).toThrow(/DATABASE_URL/);
  expect(() => databaseUrl('sqlite:///data/app.sqlite', false)).toThrow(/PostgreSQL/);
  expect(() => databaseUrl('postgresql://test:test@localhost/test', true)).toThrow(/SQLite|cutover/);
  expect(databaseUrl('postgresql://test:test@localhost/test', false)).toBe('postgresql://test:test@localhost/test');
  for (const value of ['not-a-url', 'postgresql:///test', 'postgresql://localhost', 'postgresql://localhost/test#fragment']) {
    expect(() => databaseUrl(value, false)).toThrow(/PostgreSQL/);
  }
});

it('generates a private authentication secret only for a fresh database and preserves it', async () => {
  const file = join(directory, 'auth-secret');
  const secret = await loadAuthSecret(file, undefined, false);
  expect(secret.length).toBeGreaterThanOrEqual(32);
  expect((await stat(file)).mode & 0o777).toBe(0o600);
  expect(await loadAuthSecret(file, undefined, true)).toBe(secret);
  expect((await readFile(file, 'utf8')).trim()).toBe(secret);
});

it('never creates a replacement authentication secret for existing PostgreSQL accounts', async () => {
  await expect(loadAuthSecret(join(directory, 'auth-secret'), undefined, true)).rejects.toThrow(/restore|existing/i);
  await expect(stat(join(directory, 'auth-secret'))).rejects.toMatchObject({ code: 'ENOENT' });
});

it('rejects insecure or invalid stored secrets without printing their contents', async () => {
  const file = join(directory, 'auth-secret');
  await writeFile(file, 'synthetic-secret-that-must-not-appear-in-an-error', { mode: 0o644 });
  await expect(loadAuthSecret(file, undefined, true)).rejects.toThrow(/private|0600/);
  await expect(loadAuthSecret(file, 'short', true)).rejects.toThrow(/32/);
});

it('accepts an explicitly supplied secret without writing a file and rejects a short private file', async () => {
  const file = join(directory, 'auth-secret');
  const configured = 'synthetic-configured-secret-for-startup-contract-only';
  expect(await loadAuthSecret(file, configured, true)).toBe(configured);
  await expect(stat(file)).rejects.toMatchObject({ code: 'ENOENT' });
  await writeFile(file, 'short', { mode: 0o600 });
  await expect(loadAuthSecret(file, undefined, true)).rejects.toThrow(/32/);
});
