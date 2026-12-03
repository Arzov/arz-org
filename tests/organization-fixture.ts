import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { DEFINITIONS } from './definitions-fixture.ts';

/** Configuration sources the loader reads; copied so tests can edit a private organization. */
const SOURCES = ['config', 'organization', 'projects', 'agents', 'skills'];

export async function copyConfiguration(root: string): Promise<void> {
  for (const directory of SOURCES) await cp(join(DEFINITIONS, directory), join(root, directory), { recursive: true });
}

export async function editYaml(root: string, path: string, edit: (value: Record<string, any>) => void): Promise<void> {
  const file = join(root, path);
  const value = parse(await readFile(file, 'utf8')) as Record<string, any>;
  edit(value);
  await writeFile(file, stringify(value));
}

export async function addAgent(root: string, agent: { key: string; name: string; reportsTo?: string; role?: string; runtimePolicy?: string; skills?: string[] }): Promise<void> {
  const skills = agent.skills ?? ['aurora/aur-str-worker'];
  const role = agent.role ?? 'general';
  const runtimePolicy = agent.runtimePolicy ?? (agent.reportsTo ? 'inherit_parent' : 'selected');
  await mkdir(join(root, 'agents', agent.key), { recursive: true });
  await writeFile(join(root, 'agents', agent.key, 'agent.yaml'), stringify({
    key: agent.key, name: agent.name, role, ...agent.reportsTo ? { reportsTo: agent.reportsTo } : {},
    description: `${agent.name} reviews bounded packages for the organization.`, skills, profiles: ['claude'], runtimePolicy,
    instructions: [`agents/${agent.key}/AGENTS.md`],
  }));
  await writeFile(join(root, 'agents', agent.key, 'AGENTS.md'), `---\n${stringify({
    name: agent.name, slug: agent.key, role, ...agent.reportsTo ? { reportsTo: agent.reportsTo } : {}, runtimePolicy, skills,
  })}---\n\n# ${agent.name}\n\n${agent.name} instructions.\n`);
  await editYaml(root, 'config/instance.yaml', (instance) => { instance.sources.agents.push(`agents/${agent.key}/agent.yaml`); });
}

export async function addProject(root: string, project: { key: string; name: string; acronym: string; repositories?: object[] }): Promise<void> {
  await mkdir(join(root, 'projects', project.key), { recursive: true });
  await writeFile(join(root, 'projects', project.key, 'project.yaml'), stringify({ key: project.key, name: project.name, acronym: project.acronym }));
  await writeFile(join(root, 'projects', project.key, 'README.md'), `# ${project.name}\n${project.name} is a synthetic project.\n`);
  await editYaml(root, 'config/instance.yaml', (instance) => { instance.sources.projects.push(`projects/${project.key}/project.yaml`); });
  if (project.repositories) {
    await editYaml(root, 'projects/registry.yaml', (registry) => { registry.projects[project.key] = { repositories: project.repositories }; });
  }
}

export async function addSkill(root: string, name: string): Promise<void> {
  await mkdir(join(root, 'skills/aurora', name), { recursive: true });
  await writeFile(join(root, 'skills/aurora', name, 'SKILL.md'), `---\nname: ${name}\nkey: aurora/${name}\ndescription: Synthetic ${name} capability.\n---\n\n# ${name}\n`);
  await editYaml(root, 'config/instance.yaml', (instance) => { instance.sources.skills.push(`skills/aurora/${name}/SKILL.md`); });
}

const identity = ['-c', 'user.name=Synthetic', '-c', 'user.email=synthetic@example.com', '-c', 'commit.gpgsign=false'];
