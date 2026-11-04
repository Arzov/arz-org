import { readdir, readFile, realpath } from 'node:fs/promises';
import { join, posix, resolve, sep } from 'node:path';
import { parse } from 'yaml';
import { loadConfiguration } from '../../../packages/configuration/src/index.ts';
import { DefinitionError, type openPersistence } from '../../../packages/persistence/src/index.ts';

type Persistence = Awaited<ReturnType<typeof openPersistence>>;

async function tree(directory: string, prefix = ''): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) Object.assign(files, await tree(join(directory, entry.name), path));
    else files[path] = await readFile(join(directory, entry.name), 'utf8');
  }
  return files;
}
const body = (markdown: string) => markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();

/**
 * Loads a definitions folder (the former organization repository layout: `config/instance.yaml`, `agents/`, `skills/`,
 * `projects/`) into an organization, validated first. Existing definitions get a new version; one closed ORG task records it.
 */
/** `seed`: the organization is being created, so like its default agent the import is not recorded as a task. */
export async function importDefinitions(persistence: Persistence, input: { root: string; organizationId: string; actorId: string; now: Date; seed?: boolean }) {
  const configuration = await loadConfiguration(input.root);
  const instance = parse(await readFile(join(input.root, 'config/instance.yaml'), 'utf8')) as { sources: { skills: string[]; agents: string[] } };
  const definitions = persistence.definitions.in(input.organizationId);
  const skills = await Promise.all(configuration.skills.map(async (skill) => {
    const source = instance.sources.skills.find((path) => posix.basename(posix.dirname(path)) === skill.name)!;
    return { name: skill.name, description: skill.description, files: await tree(join(input.root, posix.dirname(source))) };
  }));
  const agents = await Promise.all(configuration.agents.map(async (agent) => {
    const definition = parse(await readFile(join(input.root, `agents/${agent.key}/agent.yaml`), 'utf8')) as { instructions: string[] };
    // AGENTS.md first; companion files (SOUL, HEARTBEAT, TOOLS…) follow under their own names.
    const sources = [...definition.instructions].sort((a, b) => Number(!a.endsWith('/AGENTS.md')) - Number(!b.endsWith('/AGENTS.md')) || a.localeCompare(b));
    const parts = await Promise.all(sources.map(async (path) => body(await readFile(join(input.root, path), 'utf8'))));
    return {
      key: agent.key, name: agent.name, description: agent.description, reportsTo: agent.reportsTo ?? null,
      skills: agent.skills.map((key) => key.split('/').pop()!), instructions: parts.join('\n\n'),
    };
  }));
  const actor = { id: input.actorId, role: 'admin' as const, organizationId: input.organizationId };
  return definitions.importRaw.transaction(async () => {
    const task = input.seed ? undefined : await definitions.importRaw.record(actor, `Import definitions from ${configuration.organization.name}`, [
      '## Objective', `Load the organization definitions from \`${input.root}\`.`, '',
      `- Projects: ${configuration.projects.map((project) => project.acronym).join(', ')}`,
      `- Agents: ${agents.map((agent) => agent.key).join(', ')}`,
      `- Skills: ${skills.length}`,
    ].join('\n'), input.now);
    for (const project of configuration.projects) {
      // Project keys are their three-letter acronym (for example WEB); the folder's lowercase keys are file names only.
      await definitions.importRaw.project(project.acronym, { name: project.name, prefix: project.acronym, description: project.description ?? '' });
      for (const repository of project.repositories ?? []) await definitions.importRaw.repository(project.acronym, repository, input.now);
    }
    for (const skill of skills) await definitions.importRaw.skill(skill.name, { description: skill.description, files: skill.files, note: 'Imported' }, input.actorId, task?.id ?? null, input.now);
    for (const agent of agents) await definitions.importRaw.agent(agent.key, { ...agent, note: 'Imported' }, input.actorId, task?.id ?? null, input.now);
    await definitions.importRaw.assertAgents();
    return { task, projects: configuration.projects.length, agents: agents.length, skills: skills.length };
  });
}

/**
 * Import on behalf of an agent run: the folder must really lie inside the acting person's own home (symbolic links resolved), so an
 * agent cannot feed the organization files from the app's data or from other people's homes.
 */
export async function importFromHome(persistence: Persistence, actor: { id: string; organizationId: string }, folder: string, home: string | undefined, now: Date) {
  const outside = new DefinitionError(400, 'The folder must be inside your own home (for example a repository you cloned under ~/repos or ~/work).');
  if (!home) throw outside;
  const root = await realpath(resolve(home)).catch(() => undefined);
  const target = await realpath(resolve(folder)).catch(() => undefined);
  if (!root || !target) throw new DefinitionError(400, 'That folder does not exist.');
  if (target !== root && !target.startsWith(root + sep)) throw outside;
  try { return await importDefinitions(persistence, { root: target, organizationId: actor.organizationId, actorId: actor.id, now }); }
  catch (error) { throw new DefinitionError(400, `The folder is not a valid definitions folder: ${(error as Error).message}`); }
}
