import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfiguration } from '../../packages/configuration/src/index.ts';
import { effectiveBranchModel, GITFLOW } from '../../packages/domain/src/branch-model.ts';
import { addAgent, addProject, addSkill, copyConfiguration, editYaml } from '../organization-fixture.ts';

describe('dynamic organization definitions', () => {
  let root: string;
  beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'arz-dynamic-test-')); await copyConfiguration(root); });
  afterEach(async () => { await rm(root, { recursive: true, force: true }); });

  it('loads any number of agents in any reporting hierarchy', async () => {
    await addAgent(root, { key: 'reviewer', name: 'Reviewer', reportsTo: 'ceo' });
    await addAgent(root, { key: 'qa-lead', name: 'QA lead', reportsTo: 'reviewer' });
    await addAgent(root, { key: 'researcher', name: 'Researcher' });
    const config = await loadConfiguration(root);
    expect(config.agents.map((agent) => agent.key)).toEqual(['ceo', 'qa-lead', 'researcher', 'reviewer', 'worker']);
    expect(config.agents.find((agent) => agent.key === 'qa-lead')).toMatchObject({ reportsTo: 'reviewer', runtimePolicy: 'inherit_parent', profiles: ['claude'] });
    expect(config.agents.find((agent) => agent.key === 'researcher')).toMatchObject({ runtimePolicy: 'selected' });
    expect(config.agents.find((agent) => agent.key === 'researcher')).not.toHaveProperty('reportsTo');
  });

  it.each([
    ['unknown manager', { key: 'reviewer', name: 'Reviewer', reportsTo: 'nobody' }, 'unknown manager nobody'],
    ['self manager', { key: 'reviewer', name: 'Reviewer', reportsTo: 'reviewer' }, 'reporting cycle'],
    ['second CEO role', { key: 'chief', name: 'Chief', role: 'ceo' }, 'role'],
    ['wrong runtime policy', { key: 'reviewer', name: 'Reviewer', reportsTo: 'ceo', runtimePolicy: 'selected' }, 'runtime policy'],
    ['unsafe key', { key: 'Re_viewer', name: 'Reviewer', reportsTo: 'ceo' }, ''],
  ])('rejects an agent with %s', async (_case, agent, message) => {
    await addAgent(root, agent);
    await expect(loadConfiguration(root)).rejects.toThrow(message);
  });

  it('rejects reporting cycles, duplicate keys and a missing CEO', async () => {
    await addAgent(root, { key: 'alpha', name: 'Alpha', reportsTo: 'beta' });
    await addAgent(root, { key: 'beta', name: 'Beta', reportsTo: 'alpha' });
    await expect(loadConfiguration(root)).rejects.toThrow('reporting cycle');
    await rm(root, { recursive: true, force: true });
    await copyConfiguration(root);
    await editYaml(root, 'config/instance.yaml', (instance) => { instance.sources.agents.push('agents/worker/agent.yaml'); });
    await expect(loadConfiguration(root)).rejects.toThrow();
    await editYaml(root, 'config/instance.yaml', (instance) => { instance.sources.agents = ['agents/worker/agent.yaml']; });
    await expect(loadConfiguration(root)).rejects.toThrow('ceo');
  });

  it('loads additional projects with their own acronym, repositories and skill prefix', async () => {
    await addProject(root, { key: 'website', name: 'Website', acronym: 'WEB', repositories: [{ github: 'Arzov/web-site', layer: 'Website', purpose: 'Public site.' }] });
    await addSkill(root, 'web-tch-publishing');
    const config = await loadConfiguration(root);
    expect(config.projects.map((project) => project.key)).toEqual(['arzov', 'streeling', 'website']);
    expect(config.projects.find((project) => project.key === 'website')).toMatchObject({
      acronym: 'WEB', description: 'Website is a synthetic project.', repositories: [{ github: 'Arzov/web-site', layer: 'Website', purpose: 'Public site.' }],
    });
    expect(config.skills.find((skill) => skill.name === 'web-tch-publishing')).toMatchObject({ project: 'website', key: 'arzov/web-tch-publishing' });
    expect(config.skills.find((skill) => skill.name === 'stg-tch-deployment')?.project).toBe('streeling');
  });

  it('lists a project without registry repositories as having none', async () => {
    await addProject(root, { key: 'labs', name: 'Labs', acronym: 'LABS' });
    expect((await loadConfiguration(root)).projects.find((project) => project.key === 'labs')?.repositories).toEqual([]);
  });

  it.each([['W'], ['web'], ['TOOLONG']])('rejects project acronym %s', async (acronym) => {
    await addProject(root, { key: 'website', name: 'Website', acronym });
    await expect(loadConfiguration(root)).rejects.toThrow();
  });

  it('rejects duplicate acronyms and skills whose prefix is not a project acronym', async () => {
    await addProject(root, { key: 'other', name: 'Other', acronym: 'STG' });
    await expect(loadConfiguration(root)).rejects.toThrow('duplicate project acronym');
    await rm(root, { recursive: true, force: true });
    await copyConfiguration(root);
    await addSkill(root, 'xyz-tch-orphan');
    await expect(loadConfiguration(root)).rejects.toThrow('unknown skill project');
  });

  it('projects the arz-credentials custom branch model and leaves other repositories on GitFlow', async () => {
    const config = await loadConfiguration(root);
    const arzov = config.projects.find((project) => project.key === 'arzov')!;
    const credentials = arzov.repositories!.find((repository) => repository.github === 'Arzov/arz-credentials')!;
    expect(credentials.branchModel).toMatchObject({
      description: expect.stringMatching(/Fastlane Match/),
      neverDelete: ['main', '{project}-dev', '{project}-prd'],
      branches: expect.arrayContaining([expect.objectContaining({ pattern: '{project}-dev' }), expect.objectContaining({ pattern: '{project}-prd' })]),
    });
    expect(effectiveBranchModel(credentials.branchModel)).toMatchObject({ kind: 'custom' });
    const api = config.projects.find((project) => project.key === 'streeling')!.repositories![0]!;
    expect(api.branchModel).toBeUndefined();
    expect(effectiveBranchModel(api.branchModel)).toBe(GITFLOW);
    expect(GITFLOW).toMatchObject({ kind: 'gitflow', mergeStrategy: 'no-ff', neverDelete: ['main', 'dev'] });
    expect(GITFLOW.branches.map((branch) => branch.pattern)).toEqual(['main', 'dev', 'feat/{scope}-{task}-{slug}', 'fix/{scope}-{task}-{slug}', 'chore/{scope}-{task}-{slug}', 'rel/{scope}-{task}-{version}-{slug}', 'hfx/{scope}-{task}-{version}-{slug}']);
  });

  it('requires a description for a custom branch model and rejects unknown fields', async () => {
    await editYaml(root, 'projects/registry.yaml', (registry) => { delete registry.projects.arzov.repositories[0].branch_model.description; });
    await expect(loadConfiguration(root)).rejects.toThrow();
    await rm(root, { recursive: true, force: true });
    await copyConfiguration(root);
    await editYaml(root, 'projects/registry.yaml', (registry) => { registry.projects.streeling.repositories[0].branch_model = { description: 'Trunk', surprise: true }; });
    await expect(loadConfiguration(root)).rejects.toThrow();
  });

  it('ties skill keys to the organization key', async () => {
    await writeFile(join(root, 'organization/organization.yaml'), 'key: acme\nname: Acme\n');
    await expect(loadConfiguration(root)).rejects.toThrow('skill key/name mismatch');
  });
});
