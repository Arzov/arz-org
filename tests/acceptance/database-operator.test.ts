import Sqlite from 'better-sqlite3';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { snapshotSqlite, verifySqliteTransfer, runDatabaseOperator } from '../../packages/persistence/src/operator.ts';
import { transferSqlite } from '../../packages/persistence/src/sqlite-transfer.ts';
import { testConnection } from '../postgres-fixture.ts';
import * as schema from '../../packages/persistence/src/schema.ts';
import { eq } from 'drizzle-orm';
import type { Connection } from '../../packages/persistence/src/database.ts';

let directory: string;
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'arz-operator-')); });
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

it('takes a consistent WAL snapshot without replacing any existing destination or changing the source', async () => {
  const source = join(directory, 'source.sqlite');
  const destination = join(directory, 'snapshot.sqlite');
  const db = new Sqlite(source);
  db.pragma('journal_mode = WAL');
  db.exec('CREATE TABLE example (id INTEGER PRIMARY KEY, value TEXT NOT NULL)');
  db.prepare('INSERT INTO example VALUES (?, ?)').run(1, 'synthetic');
  await snapshotSqlite(source, destination);
  const copy = new Sqlite(destination, { readonly: true });
  expect(copy.pragma('journal_mode', { simple: true })).toBe('delete');
  expect(copy.prepare('SELECT * FROM example').all()).toEqual([{ id: 1, value: 'synthetic' }]);
  copy.close();
  const bytes = await readFile(destination);
  await expect(snapshotSqlite(source, destination)).rejects.toThrow(/exist|replace/i);
  expect(await readFile(destination)).toEqual(bytes);
  expect(db.prepare('SELECT count(*) AS total FROM example').get()).toEqual({ total: 1 });
  expect(db.pragma('journal_mode', { simple: true })).toBe('wal');
  db.close();
});

it('verifies complete transferred row content and catches same-count changes without returning private row values', async () => {
  const source = join(directory, 'source.sqlite');
  const db = new Sqlite(source);
  migrate(drizzle(db), { migrationsFolder: fileURLToPath(new URL('../../packages/persistence/legacy-sqlite-migrations', import.meta.url)) });
  db.prepare('INSERT INTO user (id,name,email,created_at,updated_at,role) VALUES (?,?,?,?,?,?)').run('u1', 'Synthetic', 'synthetic@example.com', 1000, 2000, 'admin');
  db.close();
  const connection = await testConnection();
  try {
    await transferSqlite(source, connection);
    expect(await verifySqliteTransfer(source, connection)).toMatchObject({ counts: { user: 1 } });
    await connection.db.update(schema.user).set({ name: 'private-row-value-must-not-be-logged' }).where(eq(schema.user.id, 'u1'));
    await expect(verifySqliteTransfer(source, connection)).rejects.toThrow(/mismatch|differ/i);
    await expect(verifySqliteTransfer(source, connection)).rejects.not.toThrow(/private-row-value/);
  } finally { await connection.close(); }
});

it('closes supplied connections on operator failure and rejects ambiguous commands', async () => {
  const connection = await testConnection();
  let closed = 0;
  const supplied = { ...connection, close: async () => { closed++; await connection.close(); } };
  await expect(runDatabaseOperator(['transfer', join(directory, 'missing.sqlite')], supplied)).rejects.toThrow();
  expect(closed).toBe(1);
  await expect(runDatabaseOperator(['unknown'])).rejects.toThrow(/Usage/);
  await expect(runDatabaseOperator(['snapshot', join(directory, 'missing.sqlite')])).rejects.toThrow(/Usage/);
});

function currentSource(path: string) {
  const db = new Sqlite(path);
  migrate(drizzle(db), { migrationsFolder: fileURLToPath(new URL('../../packages/persistence/legacy-sqlite-migrations', import.meta.url)) });
  db.prepare('INSERT INTO user (id,name,email,created_at,updated_at,role,email_verified,instance_owner) VALUES (?,?,?,?,?,?,?,?)').run('u1', 'Synthetic', 'synthetic@example.com', 1000, 2000, 'admin', 1, 1);
  return db;
}

it('runs snapshot, transfer and verification commands with binary, boolean and nested JSON content', async () => {
  const source = join(directory, 'rich.sqlite');
  const snapshot = join(directory, 'rich-snapshot.sqlite');
  const db = currentSource(source);
  db.prepare('INSERT INTO organization (id,key,name,created_by,created_at) VALUES (?,?,?,?,?)').run('o1', 'ACM', 'Acme', 'u1', 1000);
  db.prepare('INSERT INTO membership (organization_id,user_id,role,created_at) VALUES (?,?,?,?)').run('o1', 'u1', 'admin', 1000);
  db.prepare('INSERT INTO task_project (organization_id,key,prefix,name,counter) VALUES (?,?,?,?,?)').run('o1', 'ORG', 'ORG', 'Organization', 42);
  db.prepare('INSERT INTO organization_logo (organization_id,type,data,updated_at) VALUES (?,?,?,?)').run('o1', 'image/png', Buffer.from([0, 255, 128]), 1000);
  db.prepare('INSERT INTO task (id,organization_id,identifier,title,project_key,created_by,created_at,updated_at,repositories,labels,pull_requests) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run('t1', 'o1', 'ORG-42', 'Preserved', 'ORG', 'u1', 1000, 2000, '["Acme/api"]', '["bug"]', '[{"number":12,"repository":"Acme/api"}]');
  db.prepare('INSERT INTO skill (id,organization_id,name,created_at,updated_at) VALUES (?,?,?,?,?)').run('s1', 'o1', 'synthetic-skill', 1000, 1000);
  db.prepare('INSERT INTO skill_version (id,skill_id,number,description,files,content_hash,author_id,created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run('sv1', 's1', 1, 'Synthetic skill', '{"z.md":"last","SKILL.md":"first","a.md":"other"}', 'synthetic-hash', 'u1', 1000);
  db.close();
  expect(await runDatabaseOperator(['snapshot', source, snapshot])).toEqual({ operation: 'snapshot' });
  const connection = await testConnection();
  // Borrow the test connection between commands; each real supplied connection is still explicitly closed.
  const borrowed = { ...connection, close: async () => undefined };
  try {
    expect(await runDatabaseOperator(['transfer', snapshot], borrowed)).toMatchObject({ operation: 'transfer', counts: { user: 1, task: 1, organization_logo: 1, skill_version: 1 } });
    expect(await runDatabaseOperator(['verify', snapshot], borrowed)).toMatchObject({ operation: 'verify', counts: { user: 1, task: 1 } });
    await connection.db.delete(schema.task);
    await expect(runDatabaseOperator(['verify', snapshot], borrowed)).rejects.toThrow(/mismatch/);
  } finally { await connection.close(); }
});

it('refuses missing snapshots, incomplete schemas, journal drift and extra columns during verification', async () => {
  const source = join(directory, 'invalid.sqlite');
  const connection = await testConnection();
  try {
    await expect(verifySqliteTransfer(source, connection)).rejects.toThrow(/mismatch/);
    const db = currentSource(source);
    db.prepare('DELETE FROM __drizzle_migrations WHERE created_at = ?').run(1793000000031);
    db.close();
    await expect(verifySqliteTransfer(source, connection)).rejects.toThrow(/mismatch/);
    const other = join(directory, 'extra.sqlite');
    const changed = currentSource(other);
    changed.exec('ALTER TABLE user ADD COLUMN extra TEXT');
    changed.close();
    await expect(verifySqliteTransfer(other, connection)).rejects.toThrow(/mismatch/);
    const missing = join(directory, 'missing-table.sqlite');
    const partial = currentSource(missing);
    partial.exec('DROP TABLE verification');
    partial.close();
    await expect(verifySqliteTransfer(missing, connection)).rejects.toThrow(/mismatch/);
  } finally { await connection.close(); }
});

it('sanitizes snapshot source failures and operator cleanup failures', async () => {
  await expect(snapshotSqlite(join(directory, 'absent.sqlite'), join(directory, 'never.sqlite'))).rejects.toThrow(/existing source/);
  const connection = await testConnection();
  try {
    await expect(runDatabaseOperator(['unknown'], { ...connection, close: async () => { throw new Error('private-provider-detail'); } })).rejects.toThrow('Database operator connection cleanup failed.');
  } finally { await connection.close(); }
});

it('rejects empty paths and connection-less transfers before touching an installation', async () => {
  for (const args of [
    ['snapshot', '', 'destination'],
    ['snapshot', 'source', ''],
    ['transfer', 'source'],
    ['verify', ''],
  ]) await expect(runDatabaseOperator(args)).rejects.toThrow(/Usage/);
});

it('rejects malformed source types and unexpected driver values instead of accepting a lossy comparison', async () => {
  const source = join(directory, 'typed.sqlite');
  currentSource(source).close();
  const connection = await testConnection();
  try {
    await transferSqlite(source, connection);
    const original = (await connection.db.select().from(schema.user))[0]!;
    for (const patch of [
      { createdAt: 'not-a-date' },
      { createdAt: new Date(Number.NaN) },
      { emailVerified: 'true' },
      { name: undefined },
      { name: { unexpected: true } },
      { name: Number.POSITIVE_INFINITY },
      { name: 9223372036854775807n },
    ]) {
      // A malformed driver is an external-boundary fake; real PostgreSQL never receives these values.
      const malformed = { ...connection, db: {
        transaction: async (work: (tx: unknown) => Promise<unknown>) => work({ select: () => ({ from: async (table: unknown) => table === schema.user ? [{ ...original, ...patch }] : [] }) }),
      } } as unknown as Connection;
      await expect(verifySqliteTransfer(source, malformed)).rejects.toThrow(/mismatch/);
    }
    for (const statement of [
      "UPDATE user SET created_at = 'not-a-time'",
      'UPDATE user SET created_at = 9223372036854775807',
      'UPDATE user SET email_verified = 2',
    ]) {
      const db = new Sqlite(source);
      db.pragma('ignore_check_constraints = ON');
      db.exec('UPDATE user SET created_at = 1000, email_verified = 1');
      db.exec(statement);
      db.close();
      await expect(verifySqliteTransfer(source, connection)).rejects.toThrow(/mismatch/);
    }
  } finally { await connection.close(); }
});

it('refuses a snapshot with corrupted JSON/blob types or broken references during verification', async () => {
  const source = join(directory, 'corruption.sqlite');
  const db = currentSource(source);
  db.prepare('INSERT INTO organization (id,key,name,created_by,created_at) VALUES (?,?,?,?,?)').run('o1', 'ACM', 'Acme', 'u1', 1000);
  db.prepare('INSERT INTO task_project (organization_id,key,prefix,name) VALUES (?,?,?,?)').run('o1', 'ORG', 'ORG', 'Organization');
  db.prepare('INSERT INTO organization_logo (organization_id,type,data,updated_at) VALUES (?,?,?,?)').run('o1', 'image/png', Buffer.from([0, 255]), 1000);
  db.prepare('INSERT INTO task (id,organization_id,identifier,title,project_key,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)')
    .run('t1', 'o1', 'ORG-1', 'Synthetic task', 'ORG', 'u1', 1000, 1000);
  db.close();
  const connection = await testConnection();
  try {
    await transferSqlite(source, connection);
    for (const statement of [
      "UPDATE task SET labels = CAST('[]' AS BLOB)",
      "UPDATE organization_logo SET data = 'not-a-blob'",
      "UPDATE organization SET created_by = 'missing-user'",
    ]) {
      const changed = new Sqlite(source);
      changed.pragma('foreign_keys = OFF');
      changed.pragma('ignore_check_constraints = ON');
      changed.exec("UPDATE task SET labels = '[]'; UPDATE organization SET created_by = 'u1'");
      changed.prepare('UPDATE organization_logo SET data = ?').run(Buffer.from([0, 255]));
      changed.exec(statement);
      changed.close();
      await expect(verifySqliteTransfer(source, connection)).rejects.toThrow(/mismatch/);
    }
  } finally { await connection.close(); }
});
