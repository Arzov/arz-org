import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfiguration, type SeedConfiguration } from '../../packages/configuration/src/index.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import { installation } from '../../packages/persistence/src/schema.ts';
import { assertWorkerConsolidation, loadReconciliations, validateRegisteredChanges } from '../../packages/configuration/src/reconciliation.ts';
import { adminActor, initialize } from '../persistence-fixture.ts';

describe('explicit revision-pinned Worker consolidation', () => {
  let directory: string;
  beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'arz-reconcile-test-')); });
  afterEach(async () => { await rm(directory, { recursive: true, force: true }); });
  const oldRevision = '467f09771cbd513dfd68bd415a9bd5a1de52c47113cc45513c8e1bf2afaa40d4';

  function legacySnapshot(desired: SeedConfiguration) {
    const worker = desired.agents.find((agent) => agent.key === 'worker')!;
    return {
      ...structuredClone(desired), revision: oldRevision,
      agents: [desired.agents.find((agent) => agent.key === 'ceo')!, ...['claude', 'codex', 'opencode'].map((profile) => ({ ...worker, key: `worker-${profile}`, name: `Worker-${profile}`, profiles: [profile] }))],
    } as unknown as SeedConfiguration;
  }

  it('requires an exact registered from/to pair and preserves historical assignments and auth', async () => {
    const desired = await loadConfiguration(process.cwd());
    const legacy = legacySnapshot(desired);
    const store = openPersistence(':memory:');
    try {
      const file = join(directory, 'initial');
      initialize(store, legacy, 'synthetic@example.com', 'synthetic-hash', file, 'synthetic-only');
      store.tasks.initializeCatalog();
      const actor = adminActor(store, 'synthetic@example.com');
      const tasks = store.tasks.in(actor.organizationId);
      const task = tasks.create({ title: 'Existing work', projectKey: 'arzov' }, actor, new Date());
      expect(() => store.assertSnapshot(desired)).toThrow('revision mismatch');
      expect(() => store.reconcileConfiguration(desired, [])).toThrow();
      const change = { key: 'unified-worker-v1', kind: 'consolidate-workers' as const, fromRevision: oldRevision, toRevision: desired.revision };
      expect(() => store.reconcileConfiguration(desired, [{ ...change, toRevision: 'f'.repeat(64) }])).toThrow();
      store.reconcileConfiguration(desired, [change]);
      store.tasks.initializeCatalog();
      expect(store.catalog().agents.map((agent) => agent.key)).toEqual(['ceo', 'worker']);
      expect(store.findUser('synthetic@example.com')?.id).toBe(actor.id);
      expect(tasks.get(task.id).title).toBe('Existing work');
      expect(tasks.events(task.id)).toHaveLength(1);
      expect(await readFile(file, 'utf8')).toBe('synthetic-only\n');
      expect(tasks.create({ title: 'New work', projectKey: 'arzov' }, actor, new Date()).identifier).toBe('ARZ-2');
      expect(store.reconcileConfiguration(desired, [change])).toBe(false);
      expect(store.configurationChanges()).toHaveLength(1);
      expect(store.configurationChanges()[0]).toMatchObject({ key: change.key, fromRevision: oldRevision, toRevision: desired.revision });
    } finally { store.close(); }
  });

  it('does not reinterpret a different configuration change as Worker consolidation', async () => {
    const desired = await loadConfiguration(process.cwd());
    const store = openPersistence(':memory:');
    try {
      initialize(store, { ...desired, revision: oldRevision }, 'synthetic@example.com', 'synthetic-hash', join(directory, 'initial'), 'synthetic-only');
      expect(() => store.reconcileConfiguration(desired, [{ key: 'fake', kind: 'consolidate-workers', fromRevision: oldRevision, toRevision: desired.revision }])).toThrow();
    } finally { store.close(); }
  });

  it.each(['project', 'identity', 'hash'] as const)('rejects inconsistent legacy skill %s without changing the installation', async (field) => {
    const desired = await loadConfiguration(process.cwd());
    const legacy = legacySnapshot(desired);
    const skill = legacy.skills.find((entry) => entry.name === 'stg-tch-deployment')!;
    if (field === 'project') skill.project = 'arzov';
    if (field === 'identity') skill.key = 'arzov/stg-tch-other';
    if (field === 'hash') skill.contentHash = 'f'.repeat(64);
    const store = openPersistence(':memory:');
    try {
      initialize(store, legacy, 'synthetic@example.com', 'synthetic-hash', join(directory, 'initial'), 'synthetic-only');
      const change = { key: 'unified-worker-v1', kind: 'consolidate-workers' as const, fromRevision: oldRevision, toRevision: desired.revision };
      await expect(Promise.resolve().then(() => store.reconcileConfiguration(desired, [change]))).rejects.toThrow();
      expect(store.catalog().revision).toBe(oldRevision);
      expect(store.configurationChanges()).toHaveLength(0);
    } finally { store.close(); }
  });

  it('loads only a strict explicit registration and rejects missing, malformed or duplicate policies', async () => {
    expect(await loadReconciliations(directory)).toEqual([]);
    await mkdir(join(directory, 'config'));
    await writeFile(join(directory, 'config/reconciliations.yaml'), 'schemaVersion: 2\nchanges: []\n');
    await expect(loadReconciliations(directory)).rejects.toThrow();
    await writeFile(join(directory, 'config/reconciliations.yaml'), 'schemaVersion: [');
    await expect(loadReconciliations(directory)).rejects.toThrow();
    const registered = await loadReconciliations(process.cwd());
    expect(registered).toHaveLength(1);
    expect(registered[0]).toMatchObject({ kind: 'consolidate-workers', fromRevision: oldRevision });
    expect(() => validateRegisteredChanges([registered[0], registered[0]])).toThrow('Duplicate reconciliation');
    expect(() => validateRegisteredChanges([{ ...registered[0], fromRevision: registered[0].toRevision }])).toThrow('must change revision');
    expect(() => validateRegisteredChanges([{ ...registered[0], kind: 'arbitrary-sync' }])).toThrow();
  });

  it.each(['revision', 'manager', 'profile', 'missing-skill', 'inventory'] as const)('rejects inconsistent prior %s metadata', async (field) => {
    const desired = await loadConfiguration(process.cwd());
    const legacy = legacySnapshot(desired);
    if (field === 'revision') legacy.revision = 'f'.repeat(64);
    if (field === 'manager') (legacy.agents.find((agent) => agent.key === 'ceo') as { reportsTo?: string }).reportsTo = 'ceo';
    if (field === 'profile') legacy.agents[1]!.profiles = ['codex'];
    if (field === 'missing-skill') legacy.agents[1]!.skills = ['arzov/arz-str-unknown'];
    if (field === 'inventory') legacy.skills[0]!.description = 'Unapproved metadata mutation';
    expect(() => assertWorkerConsolidation(legacy, desired)).toThrow();
  });

  it('rejects changed-bundle metadata and undeclared desired-agent skills', async () => {
    const desired = await loadConfiguration(process.cwd());
    const legacy = legacySnapshot(desired);
    legacy.skills.find((skill) => skill.name === 'arz-str-core')!.description = 'Unexpected policy scope';
    expect(() => assertWorkerConsolidation(legacy, desired)).toThrow();
    const unknown = structuredClone(desired);
    unknown.agents.find((agent) => agent.key === 'ceo')!.skills = ['arzov/arz-str-unknown'];
    expect(() => assertWorkerConsolidation(legacySnapshot(desired), unknown)).toThrow();
    const wrongWorker = structuredClone(desired);
    wrongWorker.agents.find((agent) => agent.key === 'worker')!.skills = ['arzov/arz-str-core'];
    expect(() => assertWorkerConsolidation(legacySnapshot(desired), wrongWorker)).toThrow();
  });

  function contentEdited(desired: SeedConfiguration) {
    const prior = structuredClone(desired);
    prior.revision = 'a'.repeat(64);
    prior.skills[0]!.contentHash = 'b'.repeat(64);
    (prior.agents[0] as unknown as { instructionHash: string }).instructionHash = 'c'.repeat(64);
    return prior;
  }

  it('applies a content-only change automatically and records an audit entry', async () => {
    const desired = await loadConfiguration(process.cwd());
    const store = openPersistence(':memory:');
    try {
      initialize(store, contentEdited(desired), 'synthetic@example.com', 'synthetic-hash', join(directory, 'initial'), 'synthetic-only');
      const actor = store.findUser('synthetic@example.com')!;
      expect(store.reconcileConfiguration(desired, [])).toBe(true);
      expect(store.catalog()).toEqual(desired);
      expect(store.findUser('synthetic@example.com')?.id).toBe(actor.id);
      expect(store.configurationChanges()).toHaveLength(1);
      expect(store.configurationChanges()[0]).toMatchObject({ kind: 'content-only', fromRevision: 'a'.repeat(64), toRevision: desired.revision });
      expect(store.reconcileConfiguration(desired, [])).toBe(false);
    } finally { store.close(); }
  });

  it('records repeated content-only round trips without key collisions', async () => {
    const desired = await loadConfiguration(process.cwd());
    const prior = contentEdited(desired);
    const store = openPersistence(':memory:');
    try {
      initialize(store, prior, 'synthetic@example.com', 'synthetic-hash', join(directory, 'initial'), 'synthetic-only');
      store.reconcileConfiguration(desired, []);
      store.reconcileConfiguration(prior, []);
      store.reconcileConfiguration(desired, []);
      expect(store.configurationChanges()).toHaveLength(3);
    } finally { store.close(); }
  });

  it('treats a skill description edit as content', async () => {
    const desired = await loadConfiguration(process.cwd());
    const prior = contentEdited(desired);
    prior.skills[0]!.description = 'Previous wording';
    const store = openPersistence(':memory:');
    try {
      initialize(store, prior, 'synthetic@example.com', 'synthetic-hash', join(directory, 'initial'), 'synthetic-only');
      expect(store.reconcileConfiguration(desired, [])).toBe(true);
      expect(store.catalog().skills[0]!.description).toBe(desired.skills[0]!.description);
    } finally { store.close(); }
  });

  it('treats agent and project descriptions and repositories as content, including snapshots stored before they existed', async () => {
    const desired = await loadConfiguration(process.cwd());
    const prior = contentEdited(desired);
    for (const agent of prior.agents) delete (agent as { description?: string }).description;
    for (const project of prior.projects) { delete project.description; delete project.repositories; }
    const store = openPersistence(':memory:');
    try {
      initialize(store, prior, 'synthetic@example.com', 'synthetic-hash', join(directory, 'initial'), 'synthetic-only');
      expect(store.reconcileConfiguration(desired, [])).toBe(true);
      expect(store.catalog().projects.find((project) => project.key === 'streeling')!.repositories).toHaveLength(3);
      expect(store.catalog().agents[0]!.description).toBe(desired.agents[0]!.description);
      expect(store.configurationChanges()[0]).toMatchObject({ kind: 'content-only' });
    } finally { store.close(); }
  });

  it('accepts added skills automatically and records them as skills-added', async () => {
    const desired = await loadConfiguration(process.cwd());
    const prior = contentEdited(desired);
    prior.skills = prior.skills.filter((skill) => skill.name !== 'arz-dsn-impeccable');
    const store = openPersistence(':memory:');
    try {
      initialize(store, prior, 'synthetic@example.com', 'synthetic-hash', join(directory, 'initial'), 'synthetic-only');
      expect(store.reconcileConfiguration(desired, [])).toBe(true);
      expect(store.catalog().skills.map((skill) => skill.key)).toContain('arzov/arz-dsn-impeccable');
      expect(store.configurationChanges()[0]).toMatchObject({ kind: 'skills-added', toRevision: desired.revision });
    } finally { store.close(); }
  });

  it.each(['skill-identity', 'skill-removal', 'agent', 'project', 'stored-revision'] as const)(
    'rejects an unregistered %s change as not content-only', async (field) => {
      const desired = await loadConfiguration(process.cwd());
      const prior = contentEdited(desired);
      if (field === 'skill-identity') Object.assign(prior.skills[0]!, { name: 'arz-str-renamed', key: 'arzov/arz-str-renamed' });
      if (field === 'skill-removal') prior.skills.push({ ...prior.skills[0]!, key: 'arzov/arz-str-retired', name: 'arz-str-retired' });
      if (field === 'agent') prior.agents[0]!.skills = [...prior.agents[0]!.skills, 'arzov/arz-tch-commit'];
      if (field === 'project') (prior.projects[0] as { name: string }).name = 'Other';
      const store = openPersistence(':memory:');
      try {
        initialize(store, prior, 'synthetic@example.com', 'synthetic-hash', join(directory, 'initial'), 'synthetic-only');
        if (field === 'stored-revision') store.db.update(installation).set({ revision: 'd'.repeat(64) }).run();
        expect(() => store.reconcileConfiguration(desired, [])).toThrow();
        expect(store.configurationChanges()).toHaveLength(0);
      } finally { store.close(); }
    });

  it('does not accept a different stored projection under an identical revision', async () => {
    const desired = await loadConfiguration(process.cwd());
    const store = openPersistence(':memory:');
    try {
      const inconsistent = structuredClone(desired);
      inconsistent.skills[0]!.description = 'Inconsistent stored content';
      initialize(store, inconsistent, 'synthetic@example.com', 'synthetic-hash', join(directory, 'initial'), 'synthetic-only');
      expect(() => store.reconcileConfiguration(desired, [])).toThrow('snapshot mismatch');
      expect(store.configurationChanges()).toHaveLength(0);
    } finally { store.close(); }
  });
});
