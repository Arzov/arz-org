import { z } from 'zod';
import type { CustomBranchModel } from '../../domain/src/branch-model.ts';
/** Department codes of the skill naming convention (`<acronym>-<department>-<capability>`) used by importable folders. */
const SKILL_DEPARTMENTS = ['str', 'tch', 'grw', 'dsn', 'lgl', 'fin'] as const;

const text = z.string().refine((value) => value.trim().length > 0, 'Must not be blank');
/** Lowercase kebab-case identifier for organizations, projects and agents. */
export const slug = z.string().max(40).regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/);
/** `<project acronym>-<department>-<capability>`; the acronym must belong to a declared project (checked by the loader). */
export const skillName = z.string().regex(new RegExp(`^[a-z]{2,5}-(${SKILL_DEPARTMENTS.join('|')})-[a-z0-9]+(?:-[a-z0-9]+)*$`));
/** `<organization key>/<skill name>`. */
const skillKey = z.string().refine((key) => {
  const [organization, name, ...rest] = key.split('/');
  return !rest.length && slug.safeParse(organization).success && skillName.safeParse(name).success;
}, 'Invalid skill key');
const runtimePolicy = z.enum(['selected', 'inherit_parent']);
const unique = <T>(items: T[]) => new Set(items).size === items.length;
const paths = z.array(text).min(1).refine(unique, 'Duplicate source path');

export const instanceSchema = z.strictObject({
  schemaVersion: z.literal(1),
  sources: z.strictObject({
    organization: z.literal('organization/organization.yaml'),
    projects: paths,
    agents: paths,
    skills: paths,
    registry: z.literal('projects/registry.yaml'),
  }),
});

export const organizationSchema = z.strictObject({ key: slug, name: text });

export const projectSchema = z.strictObject({ key: slug, name: text, acronym: z.string().regex(/^[A-Z]{2,5}$/) });

const branchRule = z.strictObject({ pattern: text, purpose: text.optional(), base: text.optional(), target: text.optional() });
/** Registry `branch_model`: optional; absent means the repository has no registered model. */
const branchModel = z.strictObject({
  description: text,
  branches: z.array(branchRule).default([]),
  merge_strategy: z.enum(['no-ff', 'squash', 'rebase', 'fast-forward', 'direct']).optional(),
  never_delete: z.array(text).refine(unique, 'Duplicate branch').default([]),
}).transform(({ description, branches, merge_strategy, never_delete }): CustomBranchModel => ({
  description, branches, ...merge_strategy ? { mergeStrategy: merge_strategy } : {}, neverDelete: never_delete,
}));
// Registries written before layers were dropped may still list one; it is ignored.
const repository = z.object({ github: z.string().regex(/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/), purpose: text, branch_model: branchModel.optional() });
/** Registry fields the catalog shows; workspace and clone fields stay for project-context resolution. */
export const registrySchema = z.object({
  central_repository: repository,
  projects: z.record(slug, z.object({ repositories: z.array(repository).default([]) })),
});
/** Snapshot shape of a registry repository; snapshots stored before branch models existed lack them. */
export const snapshotRepository = z.strictObject({
  github: z.string().min(1), purpose: text,
  branchModel: z.strictObject({
    description: text, branches: z.array(branchRule), mergeStrategy: z.string().optional(), neverDelete: z.array(text),
  }).optional(),
});
export type ProjectRepository = z.infer<typeof snapshotRepository>;
/** Descriptive project fields: shown in the catalog, compared as content, never as identity. */
export interface ProjectDetails { description?: string; repositories?: ProjectRepository[] }

export const agentSchema = z.strictObject({
  key: slug,
  name: text,
  role: z.enum(['ceo', 'general']),
  reportsTo: slug.optional(),
  /** What the agent does, for people choosing or reviewing it. */
  description: text,
  skills: z.array(skillKey).min(1).refine(unique, 'Duplicate skill reference'),
  // Library capabilities only: no account, credentials, session or provider runtime IDs.
  profiles: z.array(z.enum(['claude', 'codex', 'opencode'])).min(1).refine(unique, 'Duplicate profile'),
  runtimePolicy,
  instructions: paths,
});

export const agentFrontmatterSchema = z.strictObject({
  name: text,
  slug,
  role: z.enum(['ceo', 'general']),
  reportsTo: slug.optional(),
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
    /** Project whose acronym prefixes the skill name. */
    project: string;
    contentHash: string;
  })[];
}
