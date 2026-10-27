import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { agentSchema, organizationSchema, projectSchema, registrySchema, skillSchema } from './schema.ts';
import { SourceReader } from './sources.ts';

const fromRevision = '467f09771cbd513dfd68bd415a9bd5a1de52c47113cc45513c8e1bf2afaa40d4';
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const changeSchema = z.strictObject({
  key: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  kind: z.literal('consolidate-workers'),
  fromRevision: sha256,
  toRevision: sha256,
}).refine((change) => change.fromRevision !== change.toRevision, 'Reconciliation must change revision');
const changesSchema = z.array(changeSchema).superRefine((changes, context) => {
  for (const field of ['key', 'fromRevision', 'toRevision'] as const) {
    if (new Set(changes.map((change) => change[field])).size !== changes.length) {
      context.addIssue({ code: 'custom', message: `Duplicate reconciliation ${field}` });
    }
  }
});
const manifestSchema = z.strictObject({ schemaVersion: z.literal(1), changes: changesSchema });

export type RegisteredConfigurationChange = z.infer<typeof changeSchema>;

/** Separate reader: reconciliation registration never changes the desired source hash. */
export async function loadReconciliations(root: string): Promise<RegisteredConfigurationChange[]> {
  const reader = await SourceReader.at(root);
  let manifest: unknown;
  try { manifest = await reader.yaml('config/reconciliations.yaml'); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  return manifestSchema.parse(manifest).changes;
}

export function validateRegisteredChanges(changes: unknown): RegisteredConfigurationChange[] {
  return changesSchema.parse(changes);
}

const uniqueKeys = (items: { key: string }[]) => new Set(items.map((item) => item.key)).size === items.length;
// Snapshots stored before descriptions and repositories existed lack them; both are descriptive content.
const repositories = registrySchema.shape.central_repository.strict().array().optional();
const details = { description: z.string().optional(), repositories };
const snapshotProject = z.discriminatedUnion('key', [projectSchema.options[0].extend(details), projectSchema.options[1].extend(details)]);
const projectIdentity = <T extends { description?: unknown; repositories?: unknown }>({ description: _description, repositories: _repositories, ...project }: T) => project;
const snapshotFields = {
  revision: sha256,
  organization: organizationSchema,
  projects: z.array(snapshotProject).length(2).refine(uniqueKeys, 'Duplicate project'),
  skills: z.array(skillSchema.extend({ project: z.enum(['arzov', 'streeling']), contentHash: sha256 })
    .refine((skill) => skill.key === `arzov/${skill.name}`, 'Skill key/name mismatch')
    .refine((skill) => skill.project === (skill.name.startsWith('stg-') ? 'streeling' : 'arzov'), 'Skill project mismatch'))
    .min(1).refine(uniqueKeys, 'Duplicate skill'),
};
const desiredSchema = z.strictObject({
  ...snapshotFields,
  agents: z.array(agentSchema.omit({ instructions: true }).extend({ description: z.string().optional(), instructionHash: sha256 }))
    .length(2).refine(uniqueKeys, 'Duplicate agent'),
});
// Legacy snapshots predate the two-agent enum and may predate runtimePolicy.
// Parse their runtime shape independently rather than casting them to the current catalog.
const legacySchema = z.strictObject({
  ...snapshotFields,
  agents: z.array(z.strictObject({
    key: z.enum(['ceo', 'worker-claude', 'worker-codex', 'worker-opencode']),
    name: z.string().trim().min(1),
    role: z.string().trim().min(1),
    reportsTo: z.literal('ceo').optional(),
    description: z.string().optional(),
    skills: z.array(z.string().min(1)).min(1),
    profiles: z.array(z.enum(['claude', 'codex', 'opencode'])).min(1).max(3)
      .refine((items) => new Set(items).size === items.length, 'Duplicate profile'),
    runtimePolicy: z.enum(['selected', 'inherit_parent']).optional(),
    instructionHash: sha256,
  })).length(4).refine(uniqueKeys, 'Duplicate legacy agent'),
});

/** This is one approved forward transition, not a general catalog synchronization API. */
export function assertWorkerConsolidation(beforeSnapshot: unknown, desired: unknown): void {
  const before = legacySchema.parse(beforeSnapshot);
  const after = desiredSchema.parse(desired);
  function fail(): never { throw new Error('Configuration reconciliation is not the approved Worker consolidation'); }
  // The registered pair in config/reconciliations.yaml pins the target revision.
  if (before.revision !== fromRevision) fail();
  const byKey = <T extends { key: string }>(items: T[]) => [...items].sort((a, b) => a.key.localeCompare(b.key));
  if (!isDeepStrictEqual(before.organization, after.organization)
    || !isDeepStrictEqual(byKey(before.projects).map(projectIdentity), byKey(after.projects).map(projectIdentity))) fail();
  // Revision labels do not authenticate persisted JSON. This assumes a trusted stored
  // projection; compare its semantic inventory and every unchanged source bundle.
  const changedBundles = new Set(['arzov/arz-str-core', 'arzov/arz-str-worker']);
  const desiredSkills = new Map(after.skills.map((skill) => [skill.key, skill]));
  for (const snapshot of [before, after]) {
    if (snapshot.skills.some((skill) => !snapshot.projects.some((project) => project.key === skill.project))) fail();
  }
  for (const skill of before.skills) {
    const desiredSkill = desiredSkills.get(skill.key);
    if (!desiredSkill) fail();
    if (changedBundles.has(skill.key)) {
      const { contentHash: _beforeHash, ...beforeMetadata } = skill;
      const { contentHash: _afterHash, ...afterMetadata } = desiredSkill;
      if (!isDeepStrictEqual(beforeMetadata, afterMetadata)) fail();
    } else if (!isDeepStrictEqual(skill, desiredSkill)) fail();
  }
  for (const agent of before.agents) {
    if (agent.skills.some((key) => !before.skills.some((skill) => skill.key === key))) fail();
    if (agent.key === 'ceo') {
      if (agent.role !== 'ceo' || agent.reportsTo !== undefined) fail();
    } else if (agent.role === 'ceo' || agent.reportsTo !== 'ceo'
      || agent.profiles.length !== 1 || agent.key !== `worker-${agent.profiles[0]}`) fail();
  }
  for (const agent of after.agents) {
    if (agent.key === 'ceo') {
      if (agent.role !== 'ceo' || agent.reportsTo !== undefined || agent.runtimePolicy !== 'selected') fail();
    } else if (agent.role !== 'general' || agent.reportsTo !== 'ceo' || agent.runtimePolicy !== 'inherit_parent'
      || !agent.skills.includes('arzov/arz-str-worker')) fail();
    if (agent.skills.some((key) => !after.skills.some((skill) => skill.key === key))) fail();
  }
}

/**
 * Automatic changes: organization, projects and agents identical; every existing skill keeps its identity.
 * Descriptions, project repositories and other text may differ (`content-only`), or new skills were added (`skills-added`). Anything else fails closed.
 */
export function classifyAutomaticChange(beforeSnapshot: unknown, desired: unknown): 'content-only' | 'skills-added' {
  const before = desiredSchema.parse(beforeSnapshot);
  const after = desiredSchema.parse(desired);
  const shape = ({ revision: _revision, agents, projects, skills: _skills, ...rest }: z.infer<typeof desiredSchema>) => ({
    ...rest, projects: projects.map(projectIdentity), agents: agents.map(({ instructionHash: _hash, description: _description, ...agent }) => agent),
  });
  const identity = ({ contentHash: _hash, description: _description, ...skill }: z.infer<typeof desiredSchema>['skills'][number]) => skill;
  const desiredSkills = new Map(after.skills.map((skill) => [skill.key, identity(skill)]));
  if (!isDeepStrictEqual(shape(before), shape(after))
    || before.skills.some((skill) => !isDeepStrictEqual(identity(skill), desiredSkills.get(skill.key)))) {
    throw new Error('Configuration revision mismatch: definitions changed beyond content; register an approved reconciliation');
  }
  return after.skills.length > before.skills.length ? 'skills-added' : 'content-only';
}
