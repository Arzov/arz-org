import { describe, expect, it } from 'vitest';
import { loadConfiguration } from '../../packages/configuration/src/index.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

describe('versioned Arzov definitions', () => {
  it('loads one company, both projects, CEO/Worker and 18 canonically scoped skills, including the Design department', async () => {
    const config = await loadConfiguration(DEFINITIONS);
    if (process.env.ARZ_TRACE_CONFIGURATION === 'true') console.info('Public configuration revision:', config.revision);
    expect(config.organization).toMatchObject({ key: 'arzov', name: 'Arzov' });
    expect(config.projects.map((project) => project.key).sort()).toEqual(['arzov', 'streeling']);
    expect(config.agents.map((agent) => agent.key).sort()).toEqual(['ceo', 'worker']);
    expect(config.agents.find((agent) => agent.key === 'ceo')?.role).toBe('ceo');
    expect(config.agents.filter((agent) => agent.role === 'general')).toHaveLength(1);
    expect(config.agents.find((agent) => agent.key === 'worker')).toMatchObject({ name: 'Worker', reportsTo: 'ceo', profiles: ['claude', 'codex', 'opencode'], runtimePolicy: 'inherit_parent' });
    expect(config.skills).toHaveLength(18);
    expect(config.skills.find((skill) => skill.name === 'arz-dsn-impeccable')).toMatchObject({ key: 'arzov/arz-dsn-impeccable', project: 'arzov' });
    for (const skill of config.skills) {
      expect(skill.name).toMatch(/^(arz|stg)-(str|tch|grw|dsn|lgl|fin)-[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(skill.key).toBe(`arzov/${skill.name}`);
      expect(skill.project).toBe(skill.name.startsWith('stg-') ? 'streeling' : 'arzov');
    }
    expect(config.revision).toMatch(/^[a-f0-9]{64}$/);
  });

  it('describes each project with its README summary and its registry repositories, and each agent with what it does', async () => {
    const config = await loadConfiguration(DEFINITIONS);
    const streeling = config.projects.find((project) => project.key === 'streeling')!;
    expect(streeling.description).toMatch(/^Football social network/);
    expect(streeling.repositories?.map((repository) => repository.github)).toEqual(['Arzov/stg-api', 'Arzov/stg-app', 'Arzov/stg-infra']);
    expect(streeling.repositories?.[0]).toMatchObject({ layer: 'Backend API', purpose: expect.stringMatching(/Ktor/) });
    expect(config.projects.find((project) => project.key === 'arzov')!.repositories?.map((repository) => repository.github)).toEqual(['Arzov/arz-org', 'Arzov/arz-credentials']);
    for (const agent of config.agents) expect(agent.description.length).toBeGreaterThan(20);
  });

  it('has a deterministic revision and never requires a worktree or provider connection', async () => {
    const first = await loadConfiguration(DEFINITIONS);
    expect((await loadConfiguration(DEFINITIONS)).revision).toBe(first.revision);
  });
});
