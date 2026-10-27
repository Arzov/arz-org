import { z } from 'zod';

const text = z.string().refine((value) => value.trim().length > 0, 'Must not be blank');
const skillName = z.string().regex(/^(arz|stg)-(str|tch|grw|dsn|lgl|fin)-[a-z0-9]+(?:-[a-z0-9]+)*$/);
const skillKey = z.string().regex(/^arzov\/(arz|stg)-(str|tch|grw|dsn|lgl|fin)-[a-z0-9]+(?:-[a-z0-9]+)*$/);
const agentKey = z.enum(['ceo', 'worker']);
const runtimePolicy = z.enum(['selected', 'inherit_parent']);
const unique = <T>(items: T[]) => new Set(items).size === items.length;
const paths = z.array(text).min(1).refine(unique, 'Duplicate source path');

export const instanceSchema = z.strictObject({
  schemaVersion: z.literal(1),
  sources: z.strictObject({
    organization: z.literal('organization/organization.yaml'),
    projects: paths.length(2),
    agents: z.array(z.enum(['agents/ceo/agent.yaml', 'agents/worker/agent.yaml'])).length(2).refine(unique, 'Duplicate source path'),
    skills: paths,
    registry: z.literal('projects/registry.yaml'),
  }),
});

export const organizationSchema = z.strictObject({
  key: z.literal('arzov'),
  name: z.literal('Arzov'),
});

export const projectSchema = z.discriminatedUnion('key', [
  z.strictObject({ key: z.literal('arzov'), name: z.literal('Arzov'), acronym: z.literal('ARZ') }),
  z.strictObject({ key: z.literal('streeling'), name: z.literal('Streeling'), acronym: z.literal('STG') }),
]);

const repository = z.object({ github: z.string().regex(/^Arzov\/[a-z0-9-]+$/), layer: text, purpose: text });
/** Registry fields the catalog shows; workspace and clone fields stay for project-context resolution. */
export const registrySchema = z.object({
  central_repository: repository,
  projects: z.object({ arzov: z.object({ repositories: z.array(repository) }), streeling: z.object({ repositories: z.array(repository) }) }),
});
export type ProjectRepository = z.infer<typeof repository>;
/** Descriptive project fields: shown in the catalog, compared as content, never as identity. */
export interface ProjectDetails { description?: string; repositories?: ProjectRepository[] }

export const agentSchema = z.strictObject({
  key: agentKey,
  name: text,
  role: z.enum(['ceo', 'general']),
  reportsTo: agentKey.optional(),
  /** What the agent does, for people choosing or reviewing it. */
  description: text,
  skills: z.array(skillKey).min(1).refine(unique, 'Duplicate skill reference'),
  // Library capabilities only: no account, credentials, session or provider runtime IDs.
  profiles: z.array(z.enum(['claude', 'codex', 'opencode'])).length(3).refine(unique, 'Duplicate profile'),
  runtimePolicy,
  instructions: paths,
});

export const agentFrontmatterSchema = z.strictObject({
  name: text,
  slug: agentKey,
  role: z.enum(['ceo', 'general']),
  reportsTo: agentKey.optional(),
  runtimePolicy,
  skills: z.array(skillKey).min(1).refine(unique, 'Duplicate skill reference'),
});

export const skillSchema = z.strictObject({
  key: skillKey,
  name: skillName,
  description: text,
});

export type AgentDefinition = z.infer<typeof agentSchema>;

export interface SeedConfiguration {
  revision: string;
  organization: z.infer<typeof organizationSchema>;
  projects: (z.infer<typeof projectSchema> & ProjectDetails)[];
  agents: (Omit<AgentDefinition, 'instructions'> & { instructionHash: string })[];
  skills: (z.infer<typeof skillSchema> & {
    project: 'arzov' | 'streeling';
    contentHash: string;
  })[];
}
