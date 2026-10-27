import { posix } from 'node:path';
import {
  agentFrontmatterSchema,
  agentSchema,
  instanceSchema,
  organizationSchema,
  projectSchema,
  registrySchema,
  skillSchema,
  type AgentDefinition,
  type SeedConfiguration,
} from './schema.ts';
import { frontmatter, SourceReader } from './sources.ts';

export type { SeedConfiguration } from './schema.ts';

/** First paragraph after the title: the README's one-line summary. */
function summary(markdown: string): string {
  return markdown.split(/\r?\n\s*\r?\n|\r?\n(?=#)/).map((block) => block.replace(/^#.*$/m, '').trim()).find(Boolean) ?? '';
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Invalid configuration: ${message}`);
}

function uniqueKeys(items: { key: string }[], kind: string): void {
  assert(new Set(items.map((item) => item.key)).size === items.length, `duplicate ${kind} key`);
}

function sorted<T extends { key: string }>(items: T[]): T[] {
  return items.sort((left, right) => left.key < right.key ? -1 : left.key > right.key ? 1 : 0);
}

function validateTopology(agents: AgentDefinition[]): void {
  uniqueKeys(agents, 'agent');
  assert(agents.length === 2 && agents.some((agent) => agent.key === 'ceo')
    && agents.some((agent) => agent.key === 'worker'), 'exactly one CEO and one Worker required');
  const byKey = new Map(agents.map((agent) => [agent.key, agent]));
  assert(agents.filter((agent) => agent.role === 'ceo').length === 1, 'exactly one CEO required');
  for (const agent of agents) {
    const visited = new Set<string>();
    let current: AgentDefinition | undefined = agent;
    while (current) {
      assert(!visited.has(current.key), `reporting cycle at ${current.key}`);
      visited.add(current.key);
      if (!current.reportsTo) break;
      const manager: AgentDefinition | undefined = byKey.get(current.reportsTo);
      assert(manager, `unknown manager ${current.reportsTo}`);
      current = manager;
    }
    assert(agent.key === 'ceo'
      ? agent.role === 'ceo' && !agent.reportsTo
      : agent.role === 'general' && agent.reportsTo === 'ceo', `invalid role/manager for ${agent.key}`);
    assert(agent.runtimePolicy === (agent.key === 'ceo' ? 'selected' : 'inherit_parent'), `invalid runtime policy for ${agent.key}`);
    if (agent.key === 'worker') assert(agent.skills.includes('arzov/arz-str-worker'), 'Worker requires shared Worker skill');
  }
}

/** Load versioned shared definitions only; no runtime identities or external connections. */
export async function loadConfiguration(root: string): Promise<SeedConfiguration> {
  const reader = await SourceReader.at(root);
  const { sources } = instanceSchema.parse(await reader.yaml('config/instance.yaml'));
  const organization = organizationSchema.parse(await reader.yaml(sources.organization));
  const registry = registrySchema.parse(await reader.yaml(sources.registry));
  const projects: SeedConfiguration['projects'] = [];
  for (const path of [...sources.projects].sort()) {
    assert(/^projects\/(arzov|streeling)\/project\.yaml$/.test(path), `invalid project source ${path}`);
    const project = projectSchema.parse(await reader.yaml(path));
    assert(path === `projects/${project.key}/project.yaml`, `project key/path mismatch: ${path}`);
    const context = `projects/${project.key}/README.md`;
    const description = summary(await reader.text(context));
    assert(description, `missing project summary in ${context}`);
    // The organization's central repository belongs to the Arzov project.
    const repositories = [...project.key === 'arzov' ? [registry.central_repository] : [], ...registry.projects[project.key].repositories]
      .map(({ github, layer, purpose }) => ({ github, layer, purpose }));
    projects.push({ ...project, description, repositories });
  }
  uniqueKeys(projects, 'project');

  const skills: SeedConfiguration['skills'] = [];
  for (const path of [...sources.skills].sort()) {
    assert(/^skills\/arzov\/[^/]+\/SKILL\.md$/.test(path), `invalid skill source ${path}`);
    const skill = skillSchema.parse(frontmatter(await reader.text(path), path));
    assert(posix.basename(posix.dirname(path)) === skill.name, `skill name/folder mismatch: ${path}`);
    assert(skill.key === `arzov/${skill.name}`, `skill key/name mismatch: ${path}`);
    const project = skill.name.startsWith('stg-') ? 'streeling' : 'arzov';
    assert(projects.some((entry) => entry.key === project), `unknown skill project: ${skill.key}`);
    const bundle = await reader.skillBundle(posix.dirname(path));
    skills.push({ ...skill, project, contentHash: reader.hash(bundle) });
  }
  uniqueKeys(skills, 'skill');
  const skillKeys = new Set(skills.map((skill) => skill.key));

  const definitions: AgentDefinition[] = [];
  const agents: SeedConfiguration['agents'] = [];
  for (const path of [...sources.agents].sort()) {
    assert(/^agents\/(ceo|worker)\/agent\.yaml$/.test(path), `invalid agent source ${path}`);
    const definition = agentSchema.parse(await reader.yaml(path));
    assert(path === `agents/${definition.key}/agent.yaml`, `agent key/path mismatch: ${path}`);
    for (const key of definition.skills) assert(skillKeys.has(key), `unknown skill ${key} for ${definition.key}`);
    const expected = (definition.key === 'ceo'
      ? ['AGENTS.md', 'SOUL.md', 'HEARTBEAT.md', 'TOOLS.md']
      : ['AGENTS.md']).map((name) => `agents/${definition.key}/${name}`).sort();
    assert(JSON.stringify([...definition.instructions].sort()) === JSON.stringify(expected), `incomplete instruction bundle for ${definition.key}`);
    for (const source of expected) await reader.text(source);
    const instructionPath = `agents/${definition.key}/AGENTS.md`;
    const header = agentFrontmatterSchema.parse(frontmatter(await reader.text(instructionPath), instructionPath));
    assert(header.slug === definition.key && header.name === definition.name && header.role === definition.role
      && header.reportsTo === definition.reportsTo
      && header.runtimePolicy === definition.runtimePolicy
      && JSON.stringify([...header.skills].sort()) === JSON.stringify([...definition.skills].sort()), `agent definition/instruction mismatch: ${definition.key}`);
    const { instructions, ...agent } = definition;
    agents.push({ ...agent, skills: [...agent.skills].sort(), profiles: [...agent.profiles].sort(), instructionHash: reader.hash(instructions) });
    definitions.push(definition);
  }
  validateTopology(definitions);
  return { revision: reader.hash(), organization, projects: sorted(projects), agents: sorted(agents), skills: sorted(skills) };
}
