import Database from 'better-sqlite3';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import { undoLabelCatalog } from '../migration-fixture.ts';

let directory: string;
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'arz-publication-upgrade-')); });
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

it('upgrades synthetic 0013 pending proposals without inferring approval targets or losing submitted content', () => {
  const path = join(directory, 'synthetic.sqlite');
  let store = openPersistence(path);
  let taskId: string;
  let organizationId: string;
  let adminId: string;
  let memberId: string;
  const now = new Date();
  try {
    organizationId = store.setup({ email: 'admin@example.com', name: 'Admin', passwordHash: 'synthetic-only', organization: { key: 'TST', name: 'Test' } }, now)!.id;
    adminId = store.findUser('admin@example.com')!.id;
    store.issueInvitation(organizationId, 'member@example.com', 'Member', 'synthetic-token-hash', new Date(now.getTime() + 60_000), adminId);
    store.acceptInvitation('synthetic-token-hash', 'synthetic-only', now);
    memberId = store.findUser('member@example.com')!.id;
    const member = { id: memberId, organizationId, role: 'collaborator' as const };
    const definitions = store.definitions.in(organizationId);
    const current = definitions.agent('ceo');
    for (const version of [0, Number.NaN]) expect(() => definitions.updateAgent('ceo', { ...current.agent, instructions: current.instructions, version }, { id: adminId, organizationId, role: 'admin' }, now)).toThrow(/positive integer version/i);
    const skill = definitions.createSkill('legacy-review', { description: 'Submitted.', files: { 'SKILL.md': '# Submitted legacy content' } }, 'personal', member, now).skill;
    taskId = definitions.publishSkill(skill.id, member, now).task.id;
    expect(definitions.publication(taskId, { id: adminId, organizationId, role: 'admin' })).toMatchObject({ sourceVersion: 1, files: { 'SKILL.md': '# Submitted legacy content' } });
    expect(definitions.publication(taskId, { id: 'another-member', organizationId, role: 'collaborator' })).toBeNull();
  } finally { store.close(); }
  const legacy = new Database(path);
  try {
    undoLabelCatalog(legacy);
    legacy.exec('DROP TABLE user_mfa; DROP TABLE publication; ALTER TABLE skill_publication DROP COLUMN target_skill_id; ALTER TABLE skill_publication DROP COLUMN target_version; ALTER TABLE task DROP COLUMN labels; ALTER TABLE task DROP COLUMN pull_requests;');
    legacy.prepare('DELETE FROM __drizzle_migrations WHERE created_at >= ?').run(1793000000014);
  } finally { legacy.close(); }
  store = openPersistence(path);
  try {
    const admin = { id: adminId!, organizationId: organizationId!, role: 'admin' as const };
    const tasks = store.tasks.in(organizationId!);
    const definitions = store.definitions.in(organizationId!);
    expect(definitions.publication(taskId!, admin)).toMatchObject({ sourceVersion: 1, files: { 'SKILL.md': '# Submitted legacy content' } });
    const legacyProposal = definitions.pendingPublications(admin)[0]!;
    expect(legacyProposal).toMatchObject({ name: 'legacy-review', legacy: true });
    expect(() => definitions.decidePublication(legacyProposal.id, 'approve', admin, now)).toThrow(/legacy publication/i);
    expect(tasks.get(taskId!)).toMatchObject({ version: 1, status: 'in_review' });
    expect(tasks.events(taskId!)).toHaveLength(1);
    expect(definitions.decidePublication(legacyProposal.id, 'reject', admin, now)).toEqual({ status: 'rejected', task: expect.any(String) });
    expect(tasks.get(taskId!)).toMatchObject({ status: 'cancelled', resolution: expect.stringMatching(/^Rejected by /) });
    const member = { id: memberId!, organizationId: organizationId!, role: 'collaborator' as const };
    const skill = definitions.catalog(member).skills.find(entry => entry.name === 'legacy-review')!;
    const fresh = definitions.publishSkill(skill.id, member, now).task;
    expect(definitions.decidePublication(definitions.pendingPublications(admin)[0]!.id, 'approve', admin, now)).toMatchObject({ status: 'published' });
    expect(tasks.get(fresh.id)).toMatchObject({ status: 'done' });
    const other = store.organizations.create({ key: 'OTH', name: 'Other', createdBy: adminId! }, now);
    expect(store.definitions.in(other.id).publication(fresh.id, { ...admin, organizationId: other.id })).toBeNull();
  } finally { store.close(); }
});
