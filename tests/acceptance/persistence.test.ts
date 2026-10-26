import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfiguration } from '../../packages/configuration/src/index.ts';
import { openPersistence, schema, writePrivateFile } from '../../packages/persistence/src/index.ts';
import { getTableConfig } from 'drizzle-orm/sqlite-core';

describe('local SQLite adapter with synthetic in-memory identities', () => {
  let directory: string;
  beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'arz-db-test-')); });
  afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

  it('preserves a snapshot, rejects source drift and never overwrites the setup credential', async () => {
    const db = openPersistence(':memory:');
    try {
      const config = await loadConfiguration(process.cwd());
      expect(() => db.catalog()).toThrow('not initialized');
      expect(db.assertSnapshot(config)).toBe(false);
      const file = join(directory, 'setup');
      db.initialize(config, 'admin@example.com', 'synthetic-hash', file, 'synthetic-only');
      expect((await stat(file)).mode & 0o777).toBe(0o600);
      db.initialize(config, 'other@example.com', 'synthetic-hash', file, 'must-not-overwrite');
      expect(await readFile(file, 'utf8')).toBe('synthetic-only\n');
      expect(db.assertSnapshot(config)).toBe(true);
      expect(() => db.assertSnapshot({ ...config, revision: 'different' })).toThrow('revision mismatch');
      expect(db.catalog()).toEqual(config);
      expect(db.findUser('unknown@example.com')).toBeUndefined();
      expect(db.findUser('admin@example.com')?.role).toBe('admin');
      expect(() => writePrivateFile(file, 'cannot-replace')).toThrow('exclusively create');
    } finally { db.close(); }
  });

  it('rejects initialization over orphaned identities and rolls back failed invitation consumption', async () => {
    const db = openPersistence(':memory:');
    try {
      const config = await loadConfiguration(process.cwd());
      const timestamp = new Date();
      db.db.insert(schema.user).values({ id: 'orphan', name: 'Orphan', email: 'orphan@example.com', createdAt: timestamp, updatedAt: timestamp, role: 'collaborator' }).run();
      expect(() => db.initialize(config, 'admin@example.com', 'synthetic-hash', join(directory, 'never-created'), 'synthetic')).toThrow('existing identities');
      expect(db.issueInvitation('orphan@example.com', 'Already exists', 'hash', timestamp, 'orphan')).toBe(false);
      expect(db.issueInvitation('new@example.com', 'New', 'token-hash', new Date(timestamp.getTime() + 60_000), 'orphan')).toBe(true);
      expect(db.acceptInvitation('not-valid', 'synthetic-hash', timestamp)).toBe(false);
      expect(db.acceptInvitation('token-hash', 'synthetic-hash', timestamp)).toBe(true);
      expect(db.findUser('new@example.com')?.role).toBe('collaborator');
      expect(db.acceptInvitation('token-hash', 'synthetic-hash', timestamp)).toBe(false);
    } finally { db.close(); }
  });

  it('fails safely for missing parent directories and inconsistent database content', async () => {
    expect(() => openPersistence(join(directory, 'missing', 'app.sqlite'))).toThrow();
    const db = openPersistence(':memory:');
    try {
      expect(() => db.db.insert(schema.installation).values({ id: 2, revision: 'fake', snapshot: '{}', initializedAt: new Date() }).run()).toThrow();
      expect(() => db.db.insert(schema.user).values({ id: 'fake', name: 'Fake', email: 'fake@example.com', role: 'owner' as 'admin', createdAt: new Date(), updatedAt: new Date() }).run()).toThrow();
    } finally { db.close(); }
  });

  it('declares foreign-key metadata for auth and task relationships consistently', () => {
    const expected = [
      [schema.session, ['user_id']], [schema.account, ['user_id']],
      [schema.invitation, ['created_by']], [schema.task, ['assignee_agent_key', 'created_by', 'project_key']],
      [schema.taskEvent, ['actor_id', 'task_id']],
    ] as const;
    for (const [table, columns] of expected) {
      const config = getTableConfig(table);
      expect(config.foreignKeys.flatMap((key) => key.reference().columns.map((column) => column.name)).sort()).toEqual([...columns].sort());
      expect(config.columns.length).toBeGreaterThan(0);
    }
  });
});
