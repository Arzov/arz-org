import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseDocument } from 'yaml';

/** Skill names: lowercase slug. `org-` is reserved for the built-in skills shipped with the app. */
export const SKILL_NAME = /^[a-z][a-z0-9-]{1,63}$/;
export const AGENT_KEY = /^[a-z][a-z0-9-]{1,39}$/;
/** Project keys are three uppercase letters; a new project's key is also its first task prefix. */
export const PROJECT_KEY = /^[A-Z]{3}$/;
export const PROJECT_PREFIX = /^[A-Z]{3}$/;
export const RESERVED_PREFIX = 'ORG';
const FILE_PATH = /^(?!\.)[A-Za-z0-9._-]+(?:\/(?!\.)[A-Za-z0-9._-]+)*$/;
export const FILE_LIMITS = { files: 100, fileBytes: 100_000, totalBytes: 1_000_000 } as const;

export class DefinitionError extends Error {
  constructor(readonly statusCode: 400 | 403 | 404 | 409, message: string) { super(message); }
}

/** A portable file tree cannot contain duplicate destinations or a file used as a directory. */
export function assertFileTree(paths: string[]): void {
  const files = new Set<string>();
  for (const path of paths) {
    const key = path.toLowerCase();
    if (files.has(key)) throw new DefinitionError(400, `File path conflict: ${path}`);
    files.add(key);
  }
  for (const path of files) {
    const segments = path.split('/');
    for (let length = 1; length < segments.length; length++) {
      if (files.has(segments.slice(0, length).join('/'))) throw new DefinitionError(400, `File ancestor conflict: ${path}`);
    }
  }
}

/** Skill files: `SKILL.md` required, safe relative paths, bounded sizes. Returns a deterministic content hash. */
export function validateSkillFiles(files: Record<string, string>): string {
  const paths = Object.keys(files);
  if (!paths.includes('SKILL.md') || !files['SKILL.md']!.trim()) throw new DefinitionError(400, 'A skill needs a SKILL.md');
  if (paths.length > FILE_LIMITS.files) throw new DefinitionError(400, `A skill can have at most ${FILE_LIMITS.files} files`);
  let total = 0;
  for (const path of paths) {
    if (!FILE_PATH.test(path) || path.split('/').includes('..')) throw new DefinitionError(400, `Invalid file path: ${path}`);
    const size = Buffer.byteLength(files[path]!, 'utf8');
    if (size > FILE_LIMITS.fileBytes) throw new DefinitionError(400, `File too large: ${path}`);
    total += size;
  }
  if (total > FILE_LIMITS.totalBytes) throw new DefinitionError(400, 'Skill files are too large');
  assertFileTree(paths);
  return createHash('sha256').update(JSON.stringify(paths.sort().map((path) => [path, files[path]]))).digest('hex');
}

export function assertSkillName(name: string): void {
  if (!SKILL_NAME.test(name) || name.startsWith('org-')) throw new DefinitionError(400, 'Skill names are lowercase slugs and cannot start with org-');
}

export interface AgentShape { key: string; reportsTo: string | null }
/** At least one primary, known managers, no reporting cycles, and only direct nondelegating subagents. */
export function assertAgentGraph(agents: AgentShape[]): void {
  if (!agents.length) throw new DefinitionError(409, 'The organization needs at least one agent.');
  if (!agents.some((agent) => !agent.reportsTo)) throw new DefinitionError(409, 'The organization needs at least one primary agent.');
  const byKey = new Map(agents.map((agent) => [agent.key, agent]));
  for (const agent of agents) {
    if (agent.reportsTo && !byKey.has(agent.reportsTo)) throw new DefinitionError(400, `Unknown manager: ${agent.reportsTo}`);
    const seen = new Set<string>();
    for (let current: AgentShape | undefined = agent; current?.reportsTo; current = byKey.get(current.reportsTo)) {
      if (seen.has(current.key)) throw new DefinitionError(400, 'Reporting lines cannot form a cycle');
      seen.add(current.key);
    }
  }
  // Check depth only after cycle detection so a cycle is never misreported as unsupported nesting.
  for (const agent of agents) {
    if (agent.reportsTo && byKey.get(agent.reportsTo)!.reportsTo) throw new DefinitionError(400, 'Subagents must report directly to a primary agent');
  }
}

/** `description` from a SKILL.md's YAML header, when present. */
export function skillDescription(markdown: string): string | undefined {
  const header = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)?.[1];
  const value = header ? (parseDocument(header).toJS() as { description?: unknown } | null)?.description : undefined;
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

const root = fileURLToPath(new URL('../builtins/', import.meta.url));
function readTree(directory: string, prefix = ''): Record<string, string> {
  const files: Record<string, string> = {};
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) Object.assign(files, readTree(`${directory}/${entry.name}`, path));
    else files[path] = readFileSync(`${directory}/${entry.name}`, 'utf8');
  }
  return files;
}

export interface BuiltinSkill { id: string; name: string; description: string; files: Record<string, string> }
/** System skills shipped with this version of the app: read-only and always active on every agent. */
export const BUILTIN_SKILLS: BuiltinSkill[] = readdirSync(`${root}skills`).sort().map((name) => {
  const files = readTree(`${root}skills/${name}`);
  return { id: `builtin:${name}`, name, description: skillDescription(files['SKILL.md']!) ?? name, files };
});

/** The agent every new organization starts with. */
export const DEFAULT_AGENT = {
  key: 'ceo', name: 'CEO', reportsTo: null, skills: [] as string[],
  description: "The organization's lead agent: plans and prioritizes work, keeps tasks current, delegates bounded packages and reports evidence and decisions back to people.",
  instructions: readFileSync(`${root}agents/ceo.md`, 'utf8'),
};
