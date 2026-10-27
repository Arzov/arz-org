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

/** Runtime adapters bind the CEO (primary) and the Worker (its subagent) by key; any other agent is catalog-only for now. */
const CEO_INSTRUCTIONS = ['AGENTS.md', 'SOUL.md', 'HEARTBEAT.md', 'TOOLS.md'];
const WORKER_SKILL = 'arzov/arz-str-worker';

function validateTopology(agents: AgentDefinition[]): void {
  uniqueKeys(agents, 'agent');
  const byKey = new Map(agents.map((agent) => [agent.key, agent]));
  assert(byKey.has('ceo'), 'the ceo agent is required');
  assert(byKey.has('worker'), 'the worker agent is required');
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
    assert(agent.role === (agent.key === 'ceo' ? 'ceo' : 'general'), `invalid role for ${agent.key}`);
    if (agent.key === 'ceo') assert(!agent.reportsTo, 'the ceo agent is a primary agent');
    if (agent.key === 'worker') {
      assert(agent.reportsTo === 'ceo', 'the worker agent reports to ceo');
      assert(agent.skills.includes(WORKER_SKILL), 'Worker requires shared Worker skill');
    }
    // Primary agents have their runtime selected by people; subordinates inherit their manager's.
    assert(agent.runtimePolicy === (agent.reportsTo ? 'inherit_parent' : 'selected'), `invalid runtime policy for ${agent.key}`);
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
    assert(/^projects\/[a-z0-9-]+\/project\.yaml$/.test(path), `invalid project source ${path}`);
    const project = projectSchema.parse(await reader.yaml(path));
    assert(path === `projects/${project.key}/project.yaml`, `project key/path mismatch: ${path}`);
    const context = `projects/${project.key}/README.md`;
    const description = summary(await reader.text(context));
    assert(description, `missing project summary in ${context}`);
    // The organization's central repository belongs to the project named like the organization.
    const repositories = [...project.key === organization.key ? [registry.central_repository] : [], ...registry.projects[project.key]?.repositories ?? []]
      .map(({ github, layer, purpose, branch_model }) => ({ github, layer, purpose, ...branch_model ? { branchModel: branch_model } : {} }));
    projects.push({ ...project, description, repositories });
  }
  uniqueKeys(projects, 'project');
  assert(new Set(projects.map((project) => project.acronym)).size === projects.length, 'duplicate project acronym');
  const byAcronym = new Map(projects.map((project) => [project.acronym.toLowerCase(), project.key]));

  const skills: SeedConfiguration['skills'] = [];
  for (const path of [...sources.skills].sort()) {
    assert(/^skills\/[a-z0-9-]+\/[^/]+\/SKILL\.md$/.test(path), `invalid skill source ${path}`);
    const skill = skillSchema.parse(frontmatter(await reader.text(path), path));
    assert(posix.basename(posix.dirname(path)) === skill.name, `skill name/folder mismatch: ${path}`);
    assert(skill.key === `${organization.key}/${skill.name}`, `skill key/name mismatch: ${path}`);
    assert(path === `skills/${skill.key}/SKILL.md`, `skill key/path mismatch: ${path}`);
    const project = byAcronym.get(skill.name.split('-')[0]!);
    assert(project, `unknown skill project: ${skill.key}`);
    const bundle = await reader.skillBundle(posix.dirname(path));
    skills.push({ ...skill, project, contentHash: reader.hash(bundle) });
  }
  uniqueKeys(skills, 'skill');
  const skillKeys = new Set(skills.map((skill) => skill.key));

  const definitions: AgentDefinition[] = [];
  const agents: SeedConfiguration['agents'] = [];
  for (const path of [...sources.agents].sort()) {
    assert(/^agents\/[a-z0-9-]+\/agent\.yaml$/.test(path), `invalid agent source ${path}`);
    const definition = agentSchema.parse(await reader.yaml(path));
    assert(path === `agents/${definition.key}/agent.yaml`, `agent key/path mismatch: ${path}`);
    for (const key of definition.skills) assert(skillKeys.has(key), `unknown skill ${key} for ${definition.key}`);
    const directory = `agents/${definition.key}/`;
    const instructionPath = `${directory}AGENTS.md`;
    const instructions = [...definition.instructions].sort();
    assert(definition.key === 'ceo'
      ? JSON.stringify(instructions) === JSON.stringify(CEO_INSTRUCTIONS.map((name) => directory + name).sort())
      : instructions.includes(instructionPath) && instructions.every((source) => source.startsWith(directory)), `incomplete instruction bundle for ${definition.key}`);
    for (const source of instructions) await reader.text(source);
    const header = agentFrontmatterSchema.parse(frontmatter(await reader.text(instructionPath), instructionPath));
    assert(header.slug === definition.key && header.name === definition.name && header.role === definition.role
      && header.reportsTo === definition.reportsTo
      && header.runtimePolicy === definition.runtimePolicy
      && JSON.stringify([...header.skills].sort()) === JSON.stringify([...definition.skills].sort()), `agent definition/instruction mismatch: ${definition.key}`);
    const { instructions: _instructions, ...agent } = definition;
    agents.push({ ...agent, skills: [...agent.skills].sort(), profiles: [...agent.profiles].sort(), instructionHash: reader.hash(instructions) });
    definitions.push(definition);
  }
  validateTopology(definitions);
  return { revision: reader.hash(), organization, projects: sorted(projects), agents: sorted(agents), skills: sorted(skills) };
}
