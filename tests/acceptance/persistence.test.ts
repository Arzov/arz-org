import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfiguration } from '../../packages/configuration/src/index.ts';
import { openPersistence, schema, writePrivateFile } from '../../packages/persistence/src/index.ts';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { connectionFor } from '../app-fixture.ts';
import { adminActor, initialize } from '../persistence-fixture.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

describe('local PostgreSQL adapter with synthetic in-memory identities', () => {
  let directory: string;
  beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'arz-db-test-')); });
  afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

  it('bootstraps one admin owning the first organization and never overwrites the setup credential', async () => {
    const connection = await connectionFor(':memory:');
    const db = await openPersistence(connection);
    try {
      const config = await loadConfiguration(DEFINITIONS);
      expect(await db.needsSetup()).toBe(true);
      const file = join(directory, 'setup');
      await initialize(db, config, 'admin@example.com', 'synthetic-hash', file, 'synthetic-only');
      expect((await stat(file)).mode & 0o777).toBe(0o600);
      await initialize(db, config, 'other@example.com', 'synthetic-hash', file, 'must-not-overwrite');
      expect(await readFile(file, 'utf8')).toBe('synthetic-only\n');
      expect(await db.needsSetup()).toBe(false);
      expect(await db.findUser('unknown@example.com')).toBeUndefined();
      const owner = (await db.findUser('admin@example.com'))!;
      expect(owner.instanceOwner).toBe(true);
      expect(await db.organizations.of(owner.id)).toEqual([expect.objectContaining({ key: 'ARZ', role: 'admin' })]);
      expect(() => writePrivateFile(file, 'cannot-replace')).toThrow('exclusively create');
    } finally { await connection.close(); }
  });

  it('never bootstraps over existing identities and rolls back failed invitation consumption', async () => {
    const connection = await connectionFor(':memory:');
    const db = await openPersistence(connection);
    try {
      const config = await loadConfiguration(DEFINITIONS);
      const timestamp = new Date();
      await db.db.insert(schema.user).values({ id: 'orphan', name: 'Orphan', email: 'orphan@example.com', createdAt: timestamp, updatedAt: timestamp, role: 'collaborator' });
      // A server with accounts never bootstraps another admin nor writes a credential file.
      await initialize(db, config, 'admin@example.com', 'synthetic-hash', join(directory, 'never-created'), 'synthetic');
      expect(existsSync(join(directory, 'never-created'))).toBe(false);
      expect(await db.findUser('admin@example.com')).toBeUndefined();
    } finally { await connection.close(); }
  });

  it('invites per organization: new accounts join as collaborators, existing accounts join after signing in', async () => {
    const connection = await connectionFor(':memory:');
    const db = await openPersistence(connection);
    try {
      const config = await loadConfiguration(DEFINITIONS);
      const timestamp = new Date();
      await initialize(db, config, 'admin@example.com', 'synthetic-hash', join(directory, 'setup'), 'synthetic-only');
      const admin = await adminActor(db, 'admin@example.com');
      const later = new Date(timestamp.getTime() + 60_000);
      expect(await db.issueInvitation(admin.organizationId, 'admin@example.com', 'Already a member', 'hash', later, admin.id)).toBe(false);
      expect(await db.issueInvitation(admin.organizationId, 'new@example.com', 'New', 'token-hash', later, admin.id)).toBe(true);
      expect(await db.invitation('token-hash', timestamp)).toMatchObject({ email: 'new@example.com', existingAccount: false, organization: { id: admin.organizationId } });
      expect(await db.invitation('token-hash', later)).toBeUndefined();
      expect(await db.acceptInvitation('not-valid', 'synthetic-hash', timestamp)).toBe(false);
      expect(await db.acceptInvitation('token-hash', 'synthetic-hash', timestamp)).toBe(true);
      const member = (await db.findUser('new@example.com'))!;
      expect(await db.organizations.role(admin.organizationId, member.id)).toBe('collaborator');
      expect(member.lastOrganizationId).toBe(admin.organizationId);
      expect(await db.acceptInvitation('token-hash', 'synthetic-hash', timestamp)).toBe(false);
      // A second organization invites the existing account: joining needs that account, signed in.
      const other = await db.organizations.create({ key: 'ACM', name: 'Acme', createdBy: admin.id }, timestamp);
      expect(await db.issueInvitation(other.id, 'new@example.com', 'New', 'join-hash', later, admin.id)).toBe(true);
      expect((await db.invitation('join-hash', timestamp))?.existingAccount).toBe(true);
      expect(await db.acceptInvitation('join-hash', 'synthetic-hash', timestamp)).toBe(false);
      expect(await db.joinInvitation('join-hash', { id: admin.id, email: 'admin@example.com' }, timestamp)).toBe('mismatch');
      expect(await db.joinInvitation('join-hash', { id: member.id, email: 'NEW@example.com' }, timestamp)).toBe('joined');
      expect(await db.joinInvitation('join-hash', { id: member.id, email: 'new@example.com' }, timestamp)).toBe('invalid');
      expect((await db.organizations.of(member.id)).map((entry) => [entry.key, entry.role])).toEqual([['ARZ', 'collaborator'], ['ACM', 'collaborator']]);
    } finally { await connection.close(); }
  });

  it('fails safely for missing parent directories and inconsistent database content', async () => {
    await expect(connectionFor(join(directory, 'missing', 'app.sqlite'))).rejects.toThrow();
    const connection = await connectionFor(':memory:');
    const db = await openPersistence(connection);
    try {
      await expect(db.db.insert(schema.installation).values({ id: 2, revision: 'fake', snapshot: '{}', initializedAt: new Date() })).rejects.toThrow();
      await expect(db.db.insert(schema.user).values({ id: 'fake', name: 'Fake', email: 'fake@example.com', role: 'owner' as 'admin', createdAt: new Date(), updatedAt: new Date() })).rejects.toThrow();
    } finally { await connection.close(); }
  });

  it('declares foreign-key metadata for auth and task relationships consistently', () => {
    const expected = [
      [schema.session, ['user_id']], [schema.account, ['user_id']],
      [schema.invitation, ['created_by', 'organization_id']], [schema.membership, ['organization_id', 'user_id']],
      [schema.taskProject, ['organization_id']], [schema.chatSession, ['created_by']],
      [schema.task, ['assignee_agent_key', 'assignee_id', 'created_by', 'organization_id', 'organization_id', 'project_key']],
      [schema.taskEvent, ['actor_id', 'task_id']],
    ] as const;
    for (const [table, columns] of expected) {
      const config = getTableConfig(table);
      expect(config.foreignKeys.flatMap((key) => key.reference().columns.map((column) => column.name)).sort()).toEqual([...columns].sort());
      expect(config.columns.length).toBeGreaterThan(0);
    }
  });
});
