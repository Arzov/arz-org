import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfiguration, type SeedConfiguration } from '../../packages/configuration/src/index.ts';
import { classifyAutomaticChange } from '../../packages/configuration/src/reconciliation.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';

describe('repository-sourced configuration snapshots', () => {
  let directory: string;
  beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'arz-org-db-test-')); });
  afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

  function withAgent(config: SeedConfiguration): SeedConfiguration {
    const next = structuredClone(config);
    next.revision = 'e'.repeat(64);
    next.agents.push({ ...structuredClone(next.agents[1]!), key: 'reviewer', name: 'Reviewer' });
    next.projects.push({ key: 'website', name: 'Website', acronym: 'WEB', description: 'Site', repositories: [] });
    return next;
  }

  it('applies any valid repository revision, records it with its commits, and is idempotent', async () => {
    const config = await loadConfiguration(process.cwd());
    const store = openPersistence(':memory:');
    try {
      expect(store.applyRepositoryConfiguration(config, 'a'.repeat(40), new Date())).toBe(false);
      store.initialize(config, 'admin@example.com', 'synthetic-hash', join(directory, 'initial'), 'synthetic-only', 'a'.repeat(40));
      expect(store.sourceCommit()).toBe('a'.repeat(40));
      const next = withAgent(config);
      expect(store.applyRepositoryConfiguration(next, 'b'.repeat(40), new Date())).toBe(true);
      expect(store.catalog()).toEqual(next);
      expect(store.sourceCommit()).toBe('b'.repeat(40));
      expect(store.configurationChanges()).toEqual([expect.objectContaining({
        kind: 'repository-sync', fromRevision: config.revision, toRevision: next.revision, fromCommit: 'a'.repeat(40), toCommit: 'b'.repeat(40),
      })]);
      // A new commit with the same configuration only moves the source commit.
      expect(store.applyRepositoryConfiguration(next, 'c'.repeat(40), new Date())).toBe(false);
      expect(store.sourceCommit()).toBe('c'.repeat(40));
      expect(store.configurationChanges()).toHaveLength(1);
      store.tasks.initializeCatalog();
      const admin = store.findUser('admin@example.com')!;
      expect(store.tasks.create({ title: 'Launch', projectKey: 'website' }, { id: admin.id, role: 'admin' }, new Date()).identifier).toBe('WEB-1');
    } finally { store.close(); }
  });

  it('replaces a different projection stored under the same revision when it comes from the repository', async () => {
    const config = await loadConfiguration(process.cwd());
    const store = openPersistence(':memory:');
    try {
      const stale = structuredClone(config);
      stale.skills[0]!.description = 'Projection from an older release';
      store.initialize(stale, 'admin@example.com', 'synthetic-hash', join(directory, 'initial'), 'synthetic-only');
      expect(store.sourceCommit()).toBeNull();
      expect(store.applyRepositoryConfiguration(config, 'd'.repeat(40), new Date())).toBe(true);
      expect(store.catalog()).toEqual(config);
      expect(store.configurationChanges()[0]).toMatchObject({ kind: 'repository-sync', fromCommit: null, toCommit: 'd'.repeat(40) });
    } finally { store.close(); }
  });

  it('persists the last sync attempt and its outcome', () => {
    const store = openPersistence(':memory:');
    try {
      expect(store.syncState()).toBeUndefined();
      const first = new Date('2026-10-27T10:00:00Z');
      store.recordSync({ at: first, error: null });
      expect(store.syncState()).toEqual({ lastAttemptAt: first, lastSyncAt: first, error: null });
      const second = new Date('2026-10-27T11:00:00Z');
      store.recordSync({ at: second, error: 'Branch dev does not exist' });
      expect(store.syncState()).toEqual({ lastAttemptAt: second, lastSyncAt: first, error: 'Branch dev does not exist' });
    } finally { store.close(); }
  });

  it('keeps the image-source gate for content-only changes over dynamic catalogs', async () => {
    const config = await loadConfiguration(process.cwd());
    const prior = structuredClone(config);
    prior.revision = 'a'.repeat(64);
    expect(classifyAutomaticChange(prior, config)).toBe('content-only');
    expect(() => classifyAutomaticChange(prior, withAgent(config))).toThrow('register an approved reconciliation');
    // Snapshots stored before branch models existed still parse.
    for (const project of prior.projects) for (const repository of project.repositories ?? []) delete repository.branchModel;
    expect(classifyAutomaticChange(prior, config)).toBe('content-only');
  });
});
