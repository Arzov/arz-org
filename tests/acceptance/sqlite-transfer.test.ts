import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { fileURLToPath } from 'node:url';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { transferSqlite } from '../../packages/persistence/src/sqlite-transfer.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import * as schema from '../../packages/persistence/src/schema.ts';
import type { Connection } from '../../packages/persistence/src/database.ts';
import { testConnection } from '../postgres-fixture.ts';

let directory: string;
let connection: Connection;
let source: string;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'arz-transfer-'));
  source = join(directory, 'synthetic.sqlite');
  const db = new Database(source);
  migrate(drizzle(db), { migrationsFolder: fileURLToPath(new URL('../../packages/persistence/legacy-sqlite-migrations', import.meta.url)) });
  db.prepare('INSERT INTO user (id,name,email,created_at,updated_at,role,email_verified,instance_owner) VALUES (?,?,?,?,?,?,?,?)').run('u1', 'Owner', 'owner@example.com', 1000, 2000, 'admin', 1, 1);
  db.prepare('INSERT INTO organization (id,key,name,created_by,created_at) VALUES (?,?,?,?,?)').run('o1', 'ACM', 'Acme', 'u1', 1000);
  db.prepare('INSERT INTO membership (organization_id,user_id,role,created_at) VALUES (?,?,?,?)').run('o1', 'u1', 'admin', 1000);
  db.prepare('INSERT INTO task_project (organization_id,key,prefix,name,counter) VALUES (?,?,?,?,?)').run('o1', 'ORG', 'ORG', 'Organization', 42);
  db.prepare('INSERT INTO user_mfa (user_id,secret,confirmed_at,last_step,backup_codes) VALUES (?,?,?,?,?)').run('u1', 'synthetic-encrypted', 1000, 3, '["synthetic-hash"]');
  db.close();
  connection = await testConnection();
});
afterEach(async () => { await connection?.close(); await rm(directory, { recursive: true, force: true }); });

it('copies a current synthetic SQLite snapshot without changing its bytes, timestamps, identities or counters', async () => {
  const original = await readFile(source);
  const result = await transferSqlite(source, connection);
  expect(result.counts.user).toBe(1);
  expect(result.counts.membership).toBe(1);
  const store = await openPersistence(connection);
  expect(await store.findUser('OWNER@example.com')).toMatchObject({ id: 'u1', createdAt: new Date(1000), emailVerified: true, instanceOwner: true });
  expect(await store.organizations.role('o1', 'u1')).toBe('admin');
  expect(await store.security.mfa.get('u1')).toMatchObject({ secret: 'synthetic-encrypted', enabled: true, lastStep: 3 });
  expect(await readFile(source)).toEqual(original);
});

it('refuses a nonempty target instead of replacing or merging installation data', async () => {
  await transferSqlite(source, connection);
  await expect(transferSqlite(source, connection)).rejects.toThrow(/empty/i);
  expect((await (await openPersistence(connection)).findUser('owner@example.com'))?.id).toBe('u1');
});

it('rolls back all copied rows when a source reference is inconsistent', async () => {
  const db = new Database(source);
  db.pragma('foreign_keys = OFF');
  db.prepare('UPDATE membership SET user_id = ?').run('missing-user');
  db.close();
  await expect(transferSqlite(source, connection)).rejects.toThrow();
  expect(await (await openPersistence(connection)).needsSetup()).toBe(true);
});

it('refuses an unupgraded legacy source and never creates a missing source', async () => {
  const db = new Database(source);
  db.prepare('DELETE FROM __drizzle_migrations WHERE created_at >= ?').run(1793000000031);
  db.close();
  await expect(transferSqlite(source, connection)).rejects.toThrow(/0031|current|upgrade/i);
  await expect(transferSqlite(join(directory, 'missing.sqlite'), connection)).rejects.toThrow();
});

it('preserves binary organization photos, JSON task references, versions and the next task counter', async () => {
  const db = new Database(source);
  const photo = Buffer.from([0, 255, 10, 128, 20]);
  db.prepare('INSERT INTO organization_logo (organization_id,type,data,updated_at) VALUES (?,?,?,?)').run('o1', 'image/png', photo, 1000);
  db.prepare('INSERT INTO task (id,organization_id,identifier,title,project_key,created_by,created_at,updated_at,version,repositories,labels,pull_requests) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
    .run('t1', 'o1', 'ORG-42', 'Preserved task', 'ORG', 'u1', 1000, 1000, 7, '["Acme/api"]', '["bug"]', '[{"repository":"Acme/api","number":12}]');
  db.close();
  const result = await transferSqlite(source, connection);
  expect(result.counts.organization_logo).toBe(1);
  const store = await openPersistence(connection);
  expect(await store.organizations.logo('o1')).toEqual({ type: 'image/png', data: photo });
  expect(await store.tasks.in('o1').get('t1')).toMatchObject({ identifier: 'ORG-42', version: 7, labels: ['bug'], repositories: ['Acme/api'], pullRequests: [{ repository: 'Acme/api', number: 12 }] });
  const [project] = await connection.db.select().from(schema.taskProject);
  expect(project?.counter).toBe(42);
  const next = await store.tasks.in('o1').create({ title: 'Next', projectKey: 'ORG' }, { id: 'u1', organizationId: 'o1', role: 'admin' }, new Date());
  expect(next.identifier).toBe('ORG-43');
  const rows = await connection.db.select().from(schema.task);
  expect(rows.map((row) => row.position)).toEqual([1, 2]);
});

it('refuses a target containing operational history even when no user exists', async () => {
  await openPersistence(connection);
  await connection.db.insert(schema.installation).values({ id: 1, revision: 'synthetic', snapshot: '{}', initializedAt: new Date(1000) });
  await expect(transferSqlite(source, connection)).rejects.toThrow(/empty/i);
  expect(await (await openPersistence(connection)).needsSetup()).toBe(true);
  expect(await connection.db.select().from(schema.installation)).toHaveLength(1);
});

it('rolls back copied identities on a PostgreSQL constraint failure without exposing row contents', async () => {
  const db = new Database(source);
  db.pragma('ignore_check_constraints = ON');
  db.prepare('INSERT INTO task (id,organization_id,identifier,title,project_key,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)')
    .run('bad', 'o1', 'ORG-42', '', 'ORG', 'u1', 1000, 1000);
  db.close();
  await expect(transferSqlite(source, connection)).rejects.toThrow('copied application rows were rolled back');
  const store = await openPersistence(connection);
  expect(await store.needsSetup()).toBe(true);
  expect(await connection.db.select().from(schema.organization)).toEqual([]);
});

it('rejects nonboolean values, unsafe integers and unknown source columns without partial imports', async () => {
  for (const change of [
    'UPDATE user SET email_verified = 2',
    "UPDATE user SET created_at = 9223372036854775807",
    'ALTER TABLE user ADD COLUMN unrecognized TEXT',
  ]) {
    const variant = join(directory, `variant-${change.length}.sqlite`);
    const sourceDb = new Database(source, { readonly: true });
    await sourceDb.backup(variant);
    sourceDb.close();
    const db = new Database(variant);
    db.pragma('ignore_check_constraints = ON');
    db.exec(change);
    db.close();
    await expect(transferSqlite(variant, connection)).rejects.toThrow(/current 0031|rolled back/);
    expect(await (await openPersistence(connection)).needsSetup()).toBe(true);
  }
});
