import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { assertAgentGraph, assertFileTree, BUILTIN_SKILLS, DefinitionError, validateSkillFiles } from '../../../packages/definitions/src/index.ts';
import type { Subagent } from '../../../packages/runner/src/claude.ts';

export interface RunAgent { key: string; name: string; description: string; reportsTo: string | null; skills: string[]; instructions: string }
export interface RunSkill { name: string; description: string; files: Record<string, string>; personal: boolean }
export interface PreparedRun { cwd: string; systemPrompt: string; subagents: Subagent[]; release: () => Promise<void> }

const index = (skills: { name: string; description: string }[], directory = 'skills') => skills.map((skill) => `- \`${skill.name}\` (${directory}/${skill.name}/SKILL.md): ${skill.description}`).join('\n');

/** Instructions for one agent: who it is, where its skills are, and its own definition. */
function prompt(agent: RunAgent, organization: string, skills: RunSkill[], primary: boolean): string {
  const own = skills.filter((skill) => !skill.personal && agent.skills.includes(skill.name));
  const personal = primary ? skills.filter((skill) => skill.personal) : [];
  return [
    `# Arzov Org`,
    `You are ${agent.name}, ${primary ? 'a primary agent' : 'a subagent'} of ${organization} in Arzov Org. Skills live under \`skills/{name}/SKILL.md\` in your working directory; read the ones that apply before acting.`,
    `Always active:\n${index(BUILTIN_SKILLS)}`,
    ...BUILTIN_SKILLS.map((skill) => skill.files['SKILL.md']!),
    ...own.length ? [`Your skills:\n${index(own)}`] : [],
    ...personal.length ? [`The person's own skills (use when they apply):\n${index(personal, 'skills/personal')}`] : [],
    ...primary ? ['Tasks live in Arzov Org: read and update them with the `arzov` MCP tools (`list_tasks`, `get_task`, `create_task`, `update_task`, `list_labels`; an admin can manage vocabulary with `create_label`/`remove_label`; `list_repositories`, `get_repository` for read-only GitHub). Tools act with the initiating user current membership and role; use listed management tools instead of requiring manual interface steps when supported. Destructive operations still need explicit human intent and confirmations. Create or edit a task only when the person asks you to create, edit or work on one. Greetings, questions and conversation never create a task: just answer. If a request might be work worth tracking, ask whether they want a task instead of creating one.'] : [],
    '---',
    agent.instructions,
  ].join('\n\n');
}

/**
 * One private, throwaway directory per agent run with the definitions the run may use: built-in, organization and
 * the sender's personal skills, the primary agent's AGENTS.md and a Codex role file per subagent.
 */
export function createRunWorkspaces(root: string) {
  return {
    /** Workspaces of runs interrupted by a restart are never resumed. */
    clear: () => rm(root, { recursive: true, force: true }),
    async prepare(input: { runId: string; organization: string; agents: RunAgent[]; primaryKey: string; skills: RunSkill[] }): Promise<PreparedRun> {
      assertAgentGraph(input.agents);
      const primary = input.agents.find((agent) => agent.key === input.primaryKey);
      if (!primary || primary.reportsTo !== null) throw new DefinitionError(400, 'The selected agent must be an existing primary agent');
      const skills = [...BUILTIN_SKILLS.map((skill) => ({ ...skill, personal: false })), ...input.skills];
      const files: [string, string][] = [];
      for (const skill of skills) {
        validateSkillFiles(skill.files);
        // Legacy organization aliases never share a destination with personal files or another skill.
        const directories = skill.personal ? [`skills/personal/${skill.name}`] : [`skills/${skill.name}`, `skills/arzov/${skill.name}`];
        for (const directory of directories) for (const [path, content] of Object.entries(skill.files)) files.push([`${directory}/${path}`, content]);
      }
      assertFileTree(files.map(([path]) => path));
      const cwd = join(root, input.runId);
      await mkdir(cwd, { recursive: true, mode: 0o700 });
      // The runtime's own temp folder: OpenCode unpacks a native library there on every run, and it goes away with the workspace.
      await mkdir(join(cwd, 'tmp'), { recursive: true, mode: 0o700 });
      const write = async (path: string, content: string) => {
        await mkdir(dirname(join(cwd, path)), { recursive: true, mode: 0o700 });
        await writeFile(join(cwd, path), content, { mode: 0o600 });
      };
      for (const [path, content] of files) await write(path, content);
      const subagents = input.agents.filter((agent) => agent.reportsTo === primary.key).map((agent): Subagent => ({
        key: agent.key, description: `${agent.name}: ${agent.description}`, prompt: prompt(agent, input.organization, input.skills, false),
      }));
      await write('AGENTS.md', primary.instructions);
      // Codex reads each subagent's role from a TOML file; a JSON string is a valid TOML basic string.
      for (const agent of subagents) await write(`.codex/agents/${agent.key}.toml`, `name = ${JSON.stringify(agent.key)}\ndescription = ${JSON.stringify(agent.description)}\ndeveloper_instructions = ${JSON.stringify(agent.prompt)}\n`);
      return {
        cwd, subagents, systemPrompt: prompt(primary, input.organization, input.skills, true),
        release: () => rm(cwd, { recursive: true, force: true }),
      };
    },
  };
}
