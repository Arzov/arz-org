import { randomUUID } from 'node:crypto';
import { cp, mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { expect, it } from 'vitest';
import { openPersistence, schema } from '../../packages/persistence/src/index.ts';
import { testConnection } from '../postgres-fixture.ts';

it('upgrades baseline PostgreSQL in place, retains task history and serializes concurrent request replays', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'arz-validation-upgrade-'));
  const connection = await testConnection();
  try {
    await mkdir(join(directory, 'meta'));
    await cp(fileURLToPath(new URL('../../packages/persistence/migrations/0000_baseline.sql', import.meta.url)), join(directory, '0000_baseline.sql'));
    await writeFile(join(directory, 'meta/_journal.json'), JSON.stringify({ version: '7', dialect: 'postgresql', entries: [{ idx: 0, version: '7', when: 1793232000000, tag: '0000_baseline', breakpoints: true }] }));
    await connection.migrate(directory);
    const now = new Date();
    await connection.db.insert(schema.user).values({ id: 'owner', name: 'Owner', email: 'owner@example.com', createdAt: now, updatedAt: now, role: 'admin' });
    await connection.db.insert(schema.organization).values({ id: 'org', key: 'ACM', name: 'Acme', createdBy: 'owner', createdAt: now });
    await connection.db.insert(schema.membership).values({ organizationId: 'org', userId: 'owner', role: 'admin', createdAt: now });
    await connection.db.insert(schema.taskProject).values({ organizationId: 'org', key: 'ORG', prefix: 'ORG', system: true });
    await connection.db.insert(schema.repository).values({ id: 'repo', organizationId: 'org', projectKey: 'ORG', github: 'Acme/app', layer: 'Web', purpose: 'Synthetic validation', createdAt: now });
    await connection.db.insert(schema.task).values({ id: 'task', organizationId: 'org', identifier: 'ORG-1', title: 'Keep this task', projectKey: 'ORG', createdBy: 'owner', createdAt: now, updatedAt: now });
    await connection.db.insert(schema.taskEvent).values({ id: 'event', taskId: 'task', actorId: 'owner', action: 'created', toStatus: 'backlog', version: 1, createdAt: now });
    const before = await connection.db.select().from(schema.task);
    const store = await openPersistence(connection);
    await openPersistence(connection);
    const orgChat = await store.chat.create({ owner: { id: 'owner', organizationId: 'org' }, agentKey: 'ceo', harness: 'claude', model: 'sonnet', effort: null, projectKey: 'ORG', taskId: 'task', now });
    expect(orgChat).toMatchObject({ taskId: 'task', projectKey: null });
    for (const table of [schema.localValidationRevision, schema.localValidationReport]) {
      expect(getTableConfig(table).foreignKeys.length).toBeGreaterThan(0);
      expect(getTableConfig(table).checks.length).toBeGreaterThan(0);
      expect(getTableConfig(table).indexes.length).toBeGreaterThan(0);
    }
    const revisions = store.localValidation.in('org');
    const input = { requestId: randomUUID(), repository: 'acme/app', branch: 'main', instructions: 'Run the local check.' };
    const [first, replay] = await Promise.all([1, 2].map(() => revisions.createRevision('task', input, 'a'.repeat(40), 'owner', now)));
    expect(first!.id).toBe(replay!.id);
    expect(first!.repository).toBe('Acme/app');
    const second = await revisions.createRevision('task', { ...input, requestId: randomUUID(), branch: 'feature/next' }, 'b'.repeat(40), 'owner', now);
    await expect(async () => revisions.createRevision('task', { ...input, requestId: randomUUID() }, 'short', 'owner', now)).rejects.toMatchObject({ statusCode: 503 });
    await expect(revisions.createRevision('task', { ...input, requestId: randomUUID() }, 'a'.repeat(40), 'not-a-member', now)).rejects.toMatchObject({ statusCode: 403 });
    const reportInput = { requestId: randomUUID(), outcome: 'blocked' as const, feedback: 'Need a compatible device.', environment: 'Manual macOS pilot' };
    await revisions.createReport('task', second!.id, { requestId: randomUUID(), outcome: 'passed', feedback: 'The newer revision works.', environment: 'Manual macOS pilot' }, 'owner', now);
    const [report, duplicate] = await Promise.all([1, 2].map(() => revisions.createReport('task', first!.id, reportInput, 'owner', now)));
    expect(report!.id).toBe(duplicate!.id);
    await expect(revisions.createReport('task', first!.id, { ...reportInput, requestId: input.requestId }, 'owner', now)).rejects.toMatchObject({ statusCode: 409 });
    expect(await connection.db.select().from(schema.task)).toEqual(before);
    expect(await connection.db.select().from(schema.taskEvent)).toHaveLength(1);
    const history = await revisions.history('task');
    expect(history.revisions).toHaveLength(2);
    expect(history).toMatchObject({ lastResult: { outcome: 'blocked', commitSha: 'a'.repeat(40), authorName: 'Owner', createdAt: now.toISOString() } });
  } finally { await connection.close(); await rm(directory, { recursive: true, force: true }); }
});
