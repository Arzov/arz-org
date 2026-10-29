import Database from 'better-sqlite3';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import { undoLabelCatalog } from '../migration-fixture.ts';
import { connectionFor } from '../app-fixture.ts';
import { snapshotLegacy, replayLegacy } from '../legacy-postgres-fixture.ts';

let directory: string;
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'arz-publication-upgrade-')); });
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

it('upgrades synthetic 0013 pending proposals without inferring approval targets or losing submitted content', async () => {
  const path = join(directory, 'synthetic.sqlite');
  let connection = await connectionFor(path);
  let store = await openPersistence(connection);
  let taskId: string;
  let organizationId: string;
  let adminId: string;
  let memberId: string;
  const now = new Date();
  try {
    organizationId = (await store.setup({ email: 'admin@example.com', name: 'Admin', passwordHash: 'synthetic-only', organization: { key: 'TST', name: 'Test' } }, now))!.id;
    adminId = (await store.findUser('admin@example.com'))!.id;
    await store.issueInvitation(organizationId, 'member@example.com', 'Member', 'synthetic-token-hash', new Date(now.getTime() + 60_000), adminId);
    await store.acceptInvitation('synthetic-token-hash', 'synthetic-only', now);
    memberId = (await store.findUser('member@example.com'))!.id;
    const member = { id: memberId, organizationId, role: 'collaborator' as const };
    const definitions = store.definitions.in(organizationId);
    const current = await definitions.agent('ceo');
    for (const version of [0, Number.NaN]) await expect(definitions.updateAgent('ceo', { ...current.agent, instructions: current.instructions, version }, { id: adminId, organizationId, role: 'admin' }, now)).rejects.toThrow(/positive integer version/i);
    const skill = (await definitions.createSkill('legacy-review', { description: 'Submitted.', files: { 'SKILL.md': '# Submitted legacy content' } }, 'personal', member, now)).skill;
    taskId = (await definitions.publishSkill(skill.id, member, now)).task.id;
    expect(await definitions.publication(taskId, { id: adminId, organizationId, role: 'admin' })).toMatchObject({ sourceVersion: 1, files: { 'SKILL.md': '# Submitted legacy content' } });
    expect(await definitions.publication(taskId, { id: 'another-member', organizationId, role: 'collaborator' })).toBeNull();
  } finally { await connection.close(); }
  await snapshotLegacy(path);
  const legacy = new Database(path);
  try {
    undoLabelCatalog(legacy);
    legacy.exec('DROP TABLE user_mfa; DROP TABLE publication; ALTER TABLE skill_publication DROP COLUMN target_skill_id; ALTER TABLE skill_publication DROP COLUMN target_version; ALTER TABLE task DROP COLUMN labels; ALTER TABLE task DROP COLUMN pull_requests;');
    legacy.prepare('DELETE FROM __drizzle_migrations WHERE created_at >= ?').run(1793000000014);
  } finally { legacy.close(); }
  await replayLegacy(path);
  connection = await connectionFor(path);
  store = await openPersistence(connection);
  try {
    const admin = { id: adminId!, organizationId: organizationId!, role: 'admin' as const };
    const tasks = store.tasks.in(organizationId!);
    const definitions = store.definitions.in(organizationId!);
    expect(await definitions.publication(taskId!, admin)).toMatchObject({ sourceVersion: 1, files: { 'SKILL.md': '# Submitted legacy content' } });
    const legacyProposal = (await definitions.pendingPublications(admin))[0]!;
    expect(legacyProposal).toMatchObject({ name: 'legacy-review', legacy: true });
    await expect(definitions.decidePublication(legacyProposal.id, 'approve', admin, now)).rejects.toThrow(/legacy publication/i);
    expect(await tasks.get(taskId!)).toMatchObject({ version: 1, status: 'in_review' });
    expect(await tasks.events(taskId!)).toHaveLength(1);
    expect(await definitions.decidePublication(legacyProposal.id, 'reject', admin, now)).toEqual({ status: 'rejected', task: expect.any(String) });
    expect(await tasks.get(taskId!)).toMatchObject({ status: 'cancelled', resolution: expect.stringMatching(/^Rejected by /) });
    const member = { id: memberId!, organizationId: organizationId!, role: 'collaborator' as const };
    const skill = (await definitions.catalog(member)).skills.find(entry => entry.name === 'legacy-review')!;
    const fresh = (await definitions.publishSkill(skill.id, member, now)).task;
    expect(await definitions.decidePublication((await definitions.pendingPublications(admin))[0]!.id, 'approve', admin, now)).toMatchObject({ status: 'published' });
    expect(await tasks.get(fresh.id)).toMatchObject({ status: 'done' });
    const other = await store.organizations.create({ key: 'OTH', name: 'Other', createdBy: adminId! }, now);
    expect(await store.definitions.in(other.id).publication(fresh.id, { ...admin, organizationId: other.id })).toBeNull();
  } finally { await connection.close(); }
});
