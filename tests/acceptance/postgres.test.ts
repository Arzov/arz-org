import { afterEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import * as schema from '../../packages/persistence/src/schema.ts';
import { createApp } from '../../apps/api/src/app.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import { createTransactions, type Connection } from '../../packages/persistence/src/database.ts';
import { testConnection } from '../postgres-fixture.ts';

const connections: Connection[] = [];
async function connect() { const connection = await testConnection(); connections.push(connection); return connection; }
afterEach(async () => { for (const connection of connections.splice(0)) await connection.close(); });
const setup = { email: 'owner@example.com', name: 'Owner', passwordHash: 'synthetic-only', organization: { key: 'ACM', name: 'Acme' } };

describe('PostgreSQL persistence contract', () => {
  it('declares baseline dependencies and partial uniqueness in the schema metadata used by offline transfer', () => {
    for (const [table, column] of [[schema.organization, 'created_by'], [schema.chatRun, 'parent_run_id'], [schema.skill, 'published_from']] as const) {
      expect(getTableConfig(table).foreignKeys.flatMap((key) => key.reference().columns.map((entry) => entry.name))).toContain(column);
    }
    for (const [table, name] of [[schema.user, 'single_admin_idx'], [schema.chatRun, 'chat_run_active_idx'], [schema.skill, 'skill_organization_name_idx'], [schema.skill, 'skill_personal_name_idx']] as const) {
      expect(getTableConfig(table).indexes.find((index) => index.config.name === name)?.config).toMatchObject({ unique: true, where: expect.anything() });
    }
  });
  it('reopens the migrated schema without resetting identities and matches emails case-insensitively', async () => {
    const connection = await connect();
    const first = await openPersistence(connection);
    expect(await first.needsSetup()).toBe(true);
    const organization = await first.setup(setup, new Date());
    expect(organization?.key).toBe('ACM');
    const second = await openPersistence(connection);
    expect(await second.needsSetup()).toBe(false);
    expect(await second.findUser('OWNER@EXAMPLE.COM')).toMatchObject({ email: setup.email });
    expect(await second.setup(setup, new Date())).toBeUndefined();
  });

  it('rolls back nested work with its outer transaction', async () => {
    const connection = await connect();
    await openPersistence(connection);
    const transactions = createTransactions(connection.db);
    await expect(transactions.transaction(async () => {
      await transactions.use().execute(sql`create table rollback_probe (id integer)`);
      await transactions.transaction(async () => { await transactions.use().execute(sql`insert into rollback_probe values (1)`); });
      throw new Error('rollback');
    })).rejects.toThrow('rollback');
    const result = await connection.db.execute(sql`select to_regclass('public.rollback_probe') as name`) as { rows: { name: string | null }[] };
    expect(result.rows[0]).toMatchObject({ name: null });
  });

  it('returns an application conflict for concurrent organization keys', async () => {
    const store = await openPersistence(await connect());
    await store.setup(setup, new Date());
    const user = (await store.findUser(setup.email))!;
    const outcomes = await Promise.allSettled([1, 2].map(() => store.organizations.create({ key: 'NEW', name: 'New', createdBy: user.id }, new Date())));
    expect(outcomes.filter((entry) => entry.status === 'fulfilled')).toHaveLength(1);
    const failure = outcomes.find((entry) => entry.status === 'rejected') as PromiseRejectedResult;
    expect(failure.reason).toMatchObject({ statusCode: 409 });
  });

  it('never replaces enabled MFA enrollment and consumes a backup code once', async () => {
    const store = await openPersistence(await connect());
    await store.setup(setup, new Date());
    const user = (await store.findUser(setup.email))!;
    expect(await store.security.mfa.begin(user.id, 'synthetic-encrypted-secret')).toBe(true);
    await store.security.mfa.confirm(user.id, 1, ['synthetic-code-hash'], new Date(), 'synthetic-encrypted-secret');
    expect(await store.security.mfa.begin(user.id, 'replacement')).toBe(false);
    expect(await store.security.mfa.get(user.id)).toMatchObject({ secret: 'synthetic-encrypted-secret', enabled: true });
    expect((await Promise.all([1, 2].map(() => store.security.mfa.useBackupCode(user.id, 'synthetic-code-hash')))).sort()).toEqual([false, true]);
  });

  it('does not replace an enrollment that becomes confirmed during restart', async () => {
    const store = await openPersistence(await connect());
    await store.setup(setup, new Date());
    const user = (await store.findUser(setup.email))!;
    await store.security.mfa.begin(user.id, 'original-encrypted-secret');
    await Promise.all([
      store.security.mfa.begin(user.id, 'replacement-encrypted-secret'),
      store.security.mfa.confirm(user.id, 1, ['original-backup-hash'], new Date(), 'original-encrypted-secret'),
    ]);
    const state = (await store.security.mfa.get(user.id))!;
    // Either operation may win, but a secret whose code was never checked must never become enabled.
    if (state.enabled) {
      expect(state.secret).toBe('original-encrypted-secret');
      expect(await store.security.mfa.useBackupCode(user.id, 'original-backup-hash')).toBe(true);
    } else {
      expect(state.secret).toBe('replacement-encrypted-secret');
      expect(await store.security.mfa.useBackupCode(user.id, 'original-backup-hash')).toBe(false);
    }
  });

  it('serializes a comment behind an already requested archive instead of writing to a now-archived task', async () => {
    const store = await openPersistence(await connect());
    const organization = (await store.setup(setup, new Date()))!;
    const user = (await store.findUser(setup.email))!;
    const actor = { id: user.id, organizationId: organization.id, role: 'admin' as const };
    const tasks = store.tasks.in(organization.id);
    const task = await tasks.create({ title: 'Archive race', projectKey: 'ORG' }, actor, new Date());
    const results = await Promise.allSettled([
      tasks.setArchived(task.id, true, task.version, actor, new Date()),
      tasks.comment(task.id, 'Must not slip past the archive', actor, new Date()),
    ]);
    expect(results[0]!.status).toBe('fulfilled');
    expect(results[1]!.status).toBe('rejected');
    expect((results[1] as PromiseRejectedResult).reason).toMatchObject({ statusCode: 409 });
    expect(await tasks.comments(task.id)).toEqual([]);
  });
});

describe('PostgreSQL API connection lifecycle', () => {
  it('awaits startup and releases its supplied connection once on shutdown', async () => {
    const connection = await connect();
    let closes = 0;
    const app = await createApp({
      database: { ...connection, close: async () => { closes++; await connection.close(); } },
      dataDirectory: '/tmp/arz-postgres-contract',
      baseUrl: 'http://localhost:3000', authSecret: 'synthetic-postgres-auth-secret-never-used-in-production',
    });
    try { expect((await app.inject('/api/health')).statusCode).toBe(200); }
    finally { await app.close(); }
    expect(closes).toBe(1);
  });

  it('releases its supplied connection after migration failure without leaking provider details', async () => {
    const connection = await connect();
    let closes = 0;
    await expect(createApp({
      database: { ...connection, migrate: async () => { throw new Error('synthetic migration failure'); }, close: async () => { closes++; await connection.close(); } },
      dataDirectory: '/tmp/arz-postgres-contract',
      baseUrl: 'http://localhost:3000', authSecret: 'synthetic-postgres-auth-secret-never-used-in-production',
    })).rejects.toThrow();
    expect(closes).toBe(1);
  });

  it('registers embedding plugins before readiness and closes the connection when a plugin fails', async () => {
    const connection = await connect();
    const options = { dataDirectory: '/tmp/arz-postgres-contract', baseUrl: 'http://localhost:3000', authSecret: 'synthetic-postgres-auth-secret-never-used-in-production' };
    const app = await createApp({ ...options, database: connection, beforeReady: async (server) => { server.get('/embedded', async () => ({ embedded: true })); } });
    try { expect((await app.inject('/embedded')).json()).toEqual({ embedded: true }); }
    finally { await app.close(); }
    let closes = 0;
    const failing = await connect();
    await expect(createApp({ ...options, database: { ...failing, close: async () => { closes++; await failing.close(); } }, beforeReady: async () => { throw new Error('synthetic plugin failure'); } })).rejects.toThrow('synthetic plugin failure');
    expect(closes).toBe(1);
  });
});
