import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import type { Transactions } from './database.ts';
import { avatarCatalog } from '../../domain/src/avatars.ts';
import type { CustomBranchModel } from '../../domain/src/branch-model.ts';
import { TaskError, closesTask, type Task, type TaskActor } from '../../domain/src/tasks.ts';
import {
  AGENT_KEY, assertAgentGraph, assertSkillName, BUILTIN_SKILLS, DEFAULT_AGENT, DefinitionError, PROJECT_KEY, PROJECT_PREFIX, RESERVED_PREFIX, validateSkillFiles,
} from '../../definitions/src/index.ts';
import * as schema from './schema.ts';
import { SYSTEM_PROJECT, type createTaskStore } from './tasks.ts';

type Tasks = ReturnType<typeof createTaskStore>;
type Actor = TaskActor & { name?: string };
export interface AgentInput { name: string; description: string; reportsTo: string | null; skills: string[]; instructions: string; note?: string; avatar?: string }
export interface SkillInput { description: string; files: Record<string, string>; note?: string }
export interface ProjectInput { name: string; prefix: string; description: string }
/** An omitted branch model keeps what an existing repository had; a new one starts without it. */
export interface RepositoryInput { github: string; purpose: string; branchModel?: CustomBranchModel | null }
export interface VersionSummary { number: number; authorName: string; note: string; createdAt: string; task: string | null }

const GITHUB = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
const iso = (value: Date) => value.toISOString();
const text = (value: string, max: number, label: string) => {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) throw new DefinitionError(400, `Invalid ${label}`);
  return trimmed;
};
const checkVersion = (expected: number, current: number) => {
  if (!Number.isSafeInteger(expected) || expected < 1) throw new DefinitionError(400, 'A positive integer version is required');
  if (expected !== current) throw new DefinitionError(409, 'Definition version conflict');
};

/**
 * Organization definitions in the database. Admin changes apply directly and are recorded as closed `ORG` tasks;
 * a collaborator's skill publication is an `ORG` task in review, applied when an admin closes it as done.
 */
export function createDefinitionStore(transactions: Transactions, tasks: Tasks) {
  const db = transactions.use;
  const transaction = transactions.transaction;
  const userName = async (id: string) => (await db().select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, id)))[0]?.name ?? 'Unknown';
  const identifier = async (taskId: string | null) => taskId ? (await db().select({ identifier: schema.task.identifier }).from(schema.task).where(eq(schema.task.id, taskId)))[0]?.identifier ?? null : null;
  const admin = (actor: Actor) => { if (actor.role !== 'admin') throw new DefinitionError(403, 'Administrator required'); };
  const summaries = (rows: { number: number; authorId: string; note: string; createdAt: Date; taskId: string | null }[]): Promise<VersionSummary[]> => Promise.all(rows.map(async (version) => (
    { number: version.number, authorName: await userName(version.authorId), note: version.note, createdAt: iso(version.createdAt), task: await identifier(version.taskId) })));

  function scoped(organizationId: string) {
    const orgTasks = tasks.in(organizationId);
    /** A direct admin change, recorded on the board as a closed ORG task. */
    const record = (actor: Actor, title: string, description: string, now: Date): Promise<Task> => orgTasks.create({
      title: title.slice(0, 180), description, projectKey: SYSTEM_PROJECT.key, status: 'done', resolution: 'Applied directly by an administrator.',
    }, actor, now);

    // Agents ----------------------------------------------------------------------------------------------------------
    function agentRows() {
      return db().select().from(schema.agent).where(and(eq(schema.agent.organizationId, organizationId), isNull(schema.agent.archivedAt)));
    }
    async function latestAgent(agentId: string) {
      const version = (await db().select().from(schema.agentVersion).where(eq(schema.agentVersion.agentId, agentId)).orderBy(desc(schema.agentVersion.number)).limit(1))[0]!;
      // Retired characters revert to automatic assignment without rewriting version history.
      if (version.avatar && !avatarCatalog.some(avatar => avatar.id === version.avatar)) version.avatar = null;
      return version;
    }
    async function agents() {
      const listed = await Promise.all((await agentRows()).map(async (row) => {
        const version = await latestAgent(row.id);
        return { key: row.key, name: version.name, description: version.description, reportsTo: version.reportsTo, skills: version.skills, instructions: version.instructions,
          version: version.number, ...version.avatar ? { avatar: version.avatar } : {} };
      }));
      return listed.sort((a, b) => a.key.localeCompare(b.key));
    }
    async function findAgent(key: string) {
      const row = (await agentRows()).find((entry) => entry.key === key);
      if (!row) throw new DefinitionError(404, 'Agent not found');
      return row;
    }
    async function checkAgent(key: string, input: AgentInput, others: { key: string; reportsTo: string | null }[]) {
      text(input.name, 60, 'name');
      text(input.description, 400, 'description');
      text(input.instructions, 20000, 'instructions');
      const names = new Set((await skillRows()).filter((row) => !row.ownerUserId).map((row) => row.name));
      if (input.skills.some((name) => !names.has(name))) throw new DefinitionError(400, 'Agents use organization skills only');
      if (new Set(input.skills).size !== input.skills.length) throw new DefinitionError(400, 'Duplicate skill');
      assertAgentGraph([...others, { key, reportsTo: input.reportsTo }]);
    }
    async function addAgentVersion(agentId: string, number: number, input: AgentInput, actor: Actor, taskId: string | null, now: Date) {
      await db().insert(schema.agentVersion).values({
        id: randomUUID(), agentId, number, name: input.name.trim(), description: input.description.trim(), reportsTo: input.reportsTo,
        skills: input.skills, instructions: input.instructions.trim(), avatar: input.avatar, authorId: actor.id, taskId, note: input.note?.trim() ?? '', createdAt: now,
      });
    }
    const agentSummary = async (key: string) => { const { instructions: _instructions, ...agent } = (await agents()).find((entry) => entry.key === key)!; return agent; };

    // Skills ----------------------------------------------------------------------------------------------------------
    function skillRows(includeArchived = false) {
      return db().select().from(schema.skill).where(and(eq(schema.skill.organizationId, organizationId), includeArchived ? undefined : isNull(schema.skill.archivedAt)));
    }
    async function latestSkill(skillId: string) {
      return (await db().select().from(schema.skillVersion).where(eq(schema.skillVersion.skillId, skillId)).orderBy(desc(schema.skillVersion.number)).limit(1))[0]!;
    }
    async function pendingFor(skillId: string) {
      return (await db().select().from(schema.skillPublication).where(and(eq(schema.skillPublication.sourceSkillId, skillId), eq(schema.skillPublication.status, 'pending'))))[0];
    }
    async function skillView(row: typeof schema.skill.$inferSelect) {
      const version = await latestSkill(row.id);
      const pending = await pendingFor(row.id);
      const target = row.ownerUserId ? await organizationSkill(row.publishedFrom, row.name) : undefined;
      return {
        id: row.id, key: row.name, name: row.name, description: version.description, scope: row.ownerUserId ? 'personal' as const : 'organization' as const,
        ...row.ownerUserId ? { ownerId: row.ownerUserId } : {}, version: version.number, updatedAt: iso(row.updatedAt),
        ...target ? { publishedTo: target.id } : {}, ...pending ? { pendingTask: await identifier(pending.taskId) ?? undefined } : {},
      };
    }
    const skillById = async (id: string) => skillView((await skillRows()).find((row) => row.id === id)!);
    /** The organization skill a personal one maps to: the one it was forked from, else the one with its name. */
    async function organizationSkill(forkedFrom: string | null, name: string) {
      const rows = (await skillRows()).filter((row) => !row.ownerUserId);
      return rows.find((row) => row.id === forkedFrom) ?? rows.find((row) => row.name === name);
    }
    async function publicationTarget(source: typeof schema.skill.$inferSelect) {
      const rows = (await skillRows(true)).filter((row) => !row.ownerUserId);
      const target = rows.find((row) => row.id === source.publishedFrom) ?? rows.find((row) => row.name === source.name);
      if (target?.archivedAt) throw new DefinitionError(409, 'The publication target is archived');
      return target;
    }
    async function readableSkill(id: string, viewer: Actor) {
      const row = (await skillRows()).find((entry) => entry.id === id);
      if (!row || (row.ownerUserId && row.ownerUserId !== viewer.id)) throw new DefinitionError(404, 'Skill not found');
      return row;
    }
    async function addSkillVersion(skillId: string, input: SkillInput, authorId: string, taskId: string | null, now: Date) {
      const contentHash = validateSkillFiles(input.files);
      const number = ((await db().select({ number: schema.skillVersion.number }).from(schema.skillVersion).where(eq(schema.skillVersion.skillId, skillId)).orderBy(desc(schema.skillVersion.number)).limit(1))[0]?.number ?? 0) + 1;
      await db().insert(schema.skillVersion).values({
        id: randomUUID(), skillId, number, description: text(input.description, 1024, 'description'), files: input.files, contentHash, authorId, taskId, note: input.note?.trim() ?? '', createdAt: now,
      });
      await db().update(schema.skill).set({ updatedAt: now }).where(eq(schema.skill.id, skillId));
    }
    async function insertSkill(name: string, ownerUserId: string | null, publishedFrom: string | null, now: Date) {
      assertSkillName(name);
      const clash = (await skillRows(true)).find((row) => row.name === name && row.ownerUserId === ownerUserId);
      if (clash) throw new DefinitionError(409, 'A skill with this name already exists');
      const id = randomUUID();
      await db().insert(schema.skill).values({ id, organizationId, ownerUserId, name, publishedFrom, createdAt: now, updatedAt: now });
      return id;
    }
    /** Publishes a version's content to the organization skill it maps to (creating it if needed). */
    async function applyPublication(source: typeof schema.skill.$inferSelect, version: typeof schema.skillVersion.$inferSelect, authorId: string, taskId: string, now: Date) {
      const target = await publicationTarget(source);
      const targetId = target?.id ?? await insertSkill(source.name, null, null, now);
      await addSkillVersion(targetId, { description: version.description, files: version.files, note: version.note }, authorId, taskId, now);
      if (!source.publishedFrom) await db().update(schema.skill).set({ publishedFrom: targetId }).where(eq(schema.skill.id, source.id));
      return targetId;
    }

    // Projects --------------------------------------------------------------------------------------------------------
    function projectRows() {
      return db().select().from(schema.taskProject).where(eq(schema.taskProject.organizationId, organizationId));
    }
    function repositoryRows() {
      return db().select().from(schema.repository).where(eq(schema.repository.organizationId, organizationId)).orderBy(asc(schema.repository.github));
    }
    async function findProject(key: string) {
      const row = (await projectRows()).find((entry) => entry.key === key);
      if (!row) throw new DefinitionError(404, 'Project not found');
      return row;
    }
    async function checkProject(input: ProjectInput, key: string) {
      const name = text(input.name, 80, 'name');
      if (!PROJECT_PREFIX.test(input.prefix)) throw new DefinitionError(400, 'Prefixes are 3 uppercase letters');
      if (input.prefix === RESERVED_PREFIX) throw new DefinitionError(400, 'ORG is reserved for organization and app changes');
      if ((await projectRows()).some((row) => row.prefix === input.prefix && row.key !== key)) throw new DefinitionError(409, 'Another project uses this prefix');
      if (input.description.length > 2000) throw new DefinitionError(400, 'Invalid description');
      return { name, prefix: input.prefix, description: input.description.trim() };
    }
    async function checkRepository(input: RepositoryInput, id?: string, current?: typeof schema.repository.$inferSelect) {
      if (!GITHUB.test(input.github)) throw new DefinitionError(400, 'Repositories are owner/name');
      if ((await repositoryRows()).some((row) => row.github.toLowerCase() === input.github.toLowerCase() && row.id !== id)) throw new DefinitionError(409, 'This repository is already registered');
      if (input.branchModel && !input.branchModel.description?.trim()) throw new DefinitionError(400, 'A custom branch model needs a description');
      return { github: input.github, purpose: text(input.purpose, 400, 'purpose'), branchModel: input.branchModel === undefined ? current?.branchModel ?? null : input.branchModel };
    }
    const repositoryView = (row: typeof schema.repository.$inferSelect) => ({ id: row.id, github: row.github, purpose: row.purpose, ...row.branchModel ? { branchModel: row.branchModel } : {} });
    async function projectViews(rows: (typeof schema.taskProject.$inferSelect)[]) {
      const repositories = await repositoryRows();
      return rows.map((row) => ({
        key: row.key, name: row.name, acronym: row.prefix, description: row.description, system: row.system,
        repositories: repositories.filter((repository) => repository.projectKey === row.key).map(repositoryView),
      }));
    }
    const projectView = async (row: typeof schema.taskProject.$inferSelect) => (await projectViews([row]))[0]!;
    async function findRepository(projectKey: string, id: string) {
      const row = (await repositoryRows()).find((entry) => entry.id === id && entry.projectKey === projectKey);
      if (!row) throw new DefinitionError(404, 'Repository not found');
      return row;
    }

    return {
      // Catalog ---------------------------------------------------------------------------------------------------------
      /** Everything a member sees: projects (with the ORG scope), agents, built-in + organization skills and their own. */
      async catalog(viewer: Actor) {
        const [organization] = await db().select().from(schema.organization).where(eq(schema.organization.id, organizationId));
        const skills = await Promise.all((await skillRows()).filter((row) => !row.ownerUserId || row.ownerUserId === viewer.id).map(skillView));
        const listedAgents = (await agents()).map(({ instructions: _instructions, ...agent }) => agent);
        const revision = [...listedAgents.map((agent) => `${agent.key}@${agent.version}`), ...skills.map((skill) => `${skill.id}@${skill.version}`)].join(',');
        return {
          revision, organization: { id: organization!.id, key: organization!.key, name: organization!.name },
          projects: await projectViews((await projectRows()).sort((a, b) => Number(a.system) - Number(b.system) || a.key.localeCompare(b.key))),
          agents: listedAgents,
          /** The organization's task label vocabulary. */
          labels: await orgTasks.labels.list(),
          /** Who can be responsible for a task. */
          members: await db().select({ id: schema.user.id, name: schema.user.name }).from(schema.membership).innerJoin(schema.user, eq(schema.user.id, schema.membership.userId))
            .where(eq(schema.membership.organizationId, organizationId)).orderBy(schema.user.name),
          skills: [...BUILTIN_SKILLS.map((skill) => ({ id: skill.id, key: skill.name, name: skill.name, description: skill.description, scope: 'builtin' as const, version: 1 })), ...skills],
        };
      },
      // Agents ----------------------------------------------------------------------------------------------------------
      agents,
      async agent(key: string) {
        const row = await findAgent(key);
        const { instructions, ...agent } = (await agents()).find((entry) => entry.key === row.key)!;
        const versions = await summaries(await db().select().from(schema.agentVersion).where(eq(schema.agentVersion.agentId, row.id)).orderBy(desc(schema.agentVersion.number)));
        return { agent, instructions, versions };
      },
      /** The default agent every new organization starts with (no task: the organization itself is new). */
      async seedDefaultAgent(actorId: string, now: Date) {
        if ((await agentRows()).length) return;
        const id = randomUUID();
        await db().insert(schema.agent).values({ id, organizationId, key: DEFAULT_AGENT.key, createdAt: now, updatedAt: now });
        await addAgentVersion(id, 1, { ...DEFAULT_AGENT, note: 'Default agent' }, { id: actorId, role: 'admin', organizationId }, null, now);
      },
      async createAgent(key: string, input: AgentInput, actor: Actor, now: Date) {
        admin(actor);
        if (!AGENT_KEY.test(key)) throw new DefinitionError(400, 'Agent keys are lowercase slugs');
        return transaction(async () => {
          if ((await db().select().from(schema.agent).where(and(eq(schema.agent.organizationId, organizationId), eq(schema.agent.key, key)))).length) throw new DefinitionError(409, 'An agent with this key already exists');
          await checkAgent(key, input, await agents());
          const task = await record(actor, `Create agent ${input.name.trim()}`, `## Objective\nAdd the agent \`${key}\`: ${input.description.trim()}\n\n${input.note?.trim() ?? ''}`.trim(), now);
          const id = randomUUID();
          await db().insert(schema.agent).values({ id, organizationId, key, createdAt: now, updatedAt: now });
          await addAgentVersion(id, 1, input, actor, task.id, now);
          return { agent: await agentSummary(key), task };
        });
      },
      async updateAgent(key: string, input: AgentInput & { version: number }, actor: Actor, now: Date) {
        admin(actor);
        return transaction(async () => {
          const row = await findAgent(key);
          const current = await latestAgent(row.id);
          checkVersion(input.version, current.number);
          await checkAgent(key, input, (await agents()).filter((agent) => agent.key !== key));
          const task = await record(actor, `Update agent ${input.name.trim()}`, `## Objective\nNew version of the agent \`${key}\`.\n\n${input.note?.trim() ?? ''}`.trim(), now);
          await addAgentVersion(row.id, current.number + 1, { ...input, avatar: input.avatar ?? current.avatar ?? undefined }, actor, task.id, now);
          await db().update(schema.agent).set({ updatedAt: now }).where(eq(schema.agent.id, row.id));
          return { agent: await agentSummary(key), task };
        });
      },
      /** Archives an agent: never the last one, never the last primary, never one with subagents. */
      async removeAgent(key: string, actor: Actor, now: Date) {
        admin(actor);
        return transaction(async () => {
          const row = await findAgent(key);
          const remaining = (await agents()).filter((agent) => agent.key !== key);
          if (remaining.some((agent) => agent.reportsTo === key)) throw new DefinitionError(409, 'Reassign its subagents first.');
          assertAgentGraph(remaining);
          const task = await record(actor, `Remove agent ${(await latestAgent(row.id)).name}`, `## Objective\nRemove the agent \`${key}\`.`, now);
          await db().update(schema.agent).set({ archivedAt: now, updatedAt: now }).where(eq(schema.agent.id, row.id));
          return { removed: true as const, task };
        });
      },

      // Skills ----------------------------------------------------------------------------------------------------------
      async skill(id: string, viewer: Actor) {
        const builtin = BUILTIN_SKILLS.find((skill) => skill.id === id);
        if (builtin) return { skill: { id: builtin.id, key: builtin.name, name: builtin.name, description: builtin.description, scope: 'builtin' as const, version: 1 }, files: builtin.files, versions: [] as VersionSummary[] };
        const row = await readableSkill(id, viewer);
        const versions = await summaries(await db().select().from(schema.skillVersion).where(eq(schema.skillVersion.skillId, row.id)).orderBy(desc(schema.skillVersion.number)));
        return { skill: await skillView(row), files: (await latestSkill(row.id)).files, versions };
      },
      /** Files for agent runs: the latest version of each named organization skill plus the person's own skills. */
      async runtimeSkills(viewerId: string) {
        return Promise.all((await skillRows()).filter((row) => !row.ownerUserId || row.ownerUserId === viewerId).map(async (row) => {
          const version = await latestSkill(row.id);
          return { name: row.name, description: version.description, files: version.files, personal: !!row.ownerUserId };
        }));
      },
      async createSkill(name: string, input: SkillInput, scope: 'personal' | 'organization', actor: Actor, now: Date) {
        if (scope === 'organization') admin(actor);
        return transaction(async () => {
          const id = await insertSkill(name, scope === 'personal' ? actor.id : null, null, now);
          const task = scope === 'organization' ? await record(actor, `Create skill ${name}`, `## Objective\nAdd the organization skill \`${name}\`: ${input.description.trim()}`, now) : undefined;
          await addSkillVersion(id, input, actor.id, task?.id ?? null, now);
          return { skill: await skillById(id), ...task ? { task } : {} };
        });
      },
      updateSkill(id: string, input: SkillInput & { version: number }, actor: Actor, now: Date) {
        return transaction(async () => {
          const row = await readableSkill(id, actor);
          if (!row.ownerUserId) admin(actor);
          checkVersion(input.version, (await latestSkill(row.id)).number);
          const task = row.ownerUserId ? undefined : await record(actor, `Update skill ${row.name}`, `## Objective\nNew version of the organization skill \`${row.name}\`.\n\n${input.note?.trim() ?? ''}`.trim(), now);
          await addSkillVersion(row.id, input, actor.id, task?.id ?? null, now);
          return { skill: await skillById(row.id), ...task ? { task } : {} };
        });
      },
      removeSkill(id: string, actor: Actor, now: Date) {
        return transaction(async () => {
          const row = await readableSkill(id, actor);
          let task: Task | undefined;
          if (!row.ownerUserId) {
            admin(actor);
            if ((await agents()).some((agent) => agent.skills.includes(row.name))) throw new DefinitionError(409, 'Remove it from agents first.');
            task = await record(actor, `Remove skill ${row.name}`, `## Objective\nRemove the organization skill \`${row.name}\`.`, now);
          }
          await db().update(schema.skill).set({ archivedAt: now, updatedAt: now }).where(eq(schema.skill.id, row.id));
          return { removed: true as const, ...task ? { task } : {} };
        });
      },
      /** Personal → organization: admins publish directly; collaborators open an ORG task in review. */
      publishSkill(id: string, actor: Actor, now: Date): Promise<{ status: 'published'; skill: Awaited<ReturnType<typeof skillView>>; task: Task } | { status: 'pending'; task: Task }> {
        return transaction(async () => {
          const row = await readableSkill(id, actor);
          if (!row.ownerUserId) throw new DefinitionError(400, 'Only personal skills are published');
          if (await pendingFor(row.id)) throw new DefinitionError(409, 'A publication of this skill is already waiting for review');
          const version = await latestSkill(row.id);
          const target = await publicationTarget(row);
          const summary = `## Objective\nPublish the personal skill \`${row.name}\` (version ${version.number}) to the organization${target ? `, as a new version of \`${target.name}\`` : ''}.\n\n${version.description}`;
          if (actor.role === 'admin') {
            const task = await record(actor, `Publish skill ${row.name}`, summary, now);
            const targetId = await applyPublication(row, version, actor.id, task.id, now);
            return { status: 'published' as const, skill: await skillById(targetId), task };
          }
          const task = await orgTasks.create({ title: `Publish skill ${row.name}`, description: `${summary}\n\n## Tasks\n- [ ] An admin reviews and approves or rejects it in Skills (Pending publications). This task only tracks it.`, projectKey: SYSTEM_PROJECT.key, status: 'in_review' }, actor, now);
          await db().insert(schema.skillPublication).values({
            id: randomUUID(), organizationId, sourceSkillId: row.id, sourceVersionId: version.id,
            targetSkillId: target?.id ?? null, targetVersion: target ? (await latestSkill(target.id)).number : 0,
            taskId: task.id, createdAt: now,
          });
          return { status: 'pending' as const, task };
        });
      },
      /** An organization skill copied into a personal one, to propose changes through publication. */
      forkSkill(id: string, actor: Actor, now: Date) {
        return transaction(async () => {
          const row = await readableSkill(id, actor);
          if (row.ownerUserId) throw new DefinitionError(400, 'Only organization skills are forked');
          const version = await latestSkill(row.id);
          const copy = await insertSkill(row.name, actor.id, row.id, now);
          await addSkillVersion(copy, { description: version.description, files: version.files, note: `Forked from version ${version.number}` }, actor.id, null, now);
          return { skill: await skillById(copy) };
        });
      },
      /** Submitted content only: administrators review it without access to the evolving private draft. */
      async publication(taskId: string, viewer: Actor) {
        const [publication] = await db().select().from(schema.skillPublication).where(and(eq(schema.skillPublication.organizationId, organizationId), eq(schema.skillPublication.taskId, taskId)));
        if (!publication) return null;
        const [source] = await db().select().from(schema.skill).where(and(eq(schema.skill.organizationId, organizationId), eq(schema.skill.id, publication.sourceSkillId)));
        if (!source || (viewer.role !== 'admin' && source.ownerUserId !== viewer.id)) return null;
        const [version] = await db().select().from(schema.skillVersion).where(and(eq(schema.skillVersion.skillId, source.id), eq(schema.skillVersion.id, publication.sourceVersionId)));
        if (!version) return null;
        return { name: source.name, description: version.description, files: version.files, sourceVersion: version.number, targetVersion: publication.targetVersion > 0 ? publication.targetVersion : null, status: publication.status };
      },
      /** Pending proposals: an admin sees every one, anyone else only their own. */
      async pendingPublications(viewer: Actor) {
        const pending = await db().select().from(schema.skillPublication)
          .where(and(eq(schema.skillPublication.organizationId, organizationId), eq(schema.skillPublication.status, 'pending'))).orderBy(asc(schema.skillPublication.createdAt));
        return (await Promise.all(pending.map(async (publication) => {
          const [source] = await db().select().from(schema.skill).where(eq(schema.skill.id, publication.sourceSkillId));
          const [version] = await db().select().from(schema.skillVersion).where(eq(schema.skillVersion.id, publication.sourceVersionId));
          if (!source || !version || (viewer.role !== 'admin' && source.ownerUserId !== viewer.id)) return [];
          return [{
            id: publication.id, name: source.name, description: version.description, files: version.files, sourceVersion: version.number,
            targetVersion: publication.targetVersion > 0 ? publication.targetVersion : null, legacy: publication.targetVersion < 0,
            proposedBy: { id: version.authorId, name: await userName(version.authorId) }, task: await identifier(publication.taskId), createdAt: iso(publication.createdAt),
          }];
        }))).flat();
      },
      /**
       * An admin approves (the content becomes the organization skill) or rejects a proposal. The task that tracks it is a plain
       * record: it is closed here for traceability, but closing or deleting it by hand never changes the publication.
       */
      async decidePublication(id: string, decision: 'approve' | 'reject', actor: Actor, now: Date) {
        admin(actor);
        return transaction(async () => {
          const [publication] = await db().select().from(schema.skillPublication).where(and(eq(schema.skillPublication.organizationId, organizationId), eq(schema.skillPublication.id, id), eq(schema.skillPublication.status, 'pending')));
          if (!publication) throw new DefinitionError(404, 'Publication not found, or already decided.');
          if (decision === 'approve') {
            // Legacy proposals have no trustworthy target snapshot; reject and ask for a resubmission rather than infer it.
            if (publication.targetVersion < 0) throw new DefinitionError(409, 'Reject this legacy publication and ask for a resubmission.');
            const [source] = await db().select().from(schema.skill).where(eq(schema.skill.id, publication.sourceSkillId));
            const [version] = await db().select().from(schema.skillVersion).where(eq(schema.skillVersion.id, publication.sourceVersionId));
            const target = await publicationTarget(source!);
            if ((target?.id ?? null) !== publication.targetSkillId || (target ? (await latestSkill(target.id)).number : 0) !== publication.targetVersion) {
              throw new DefinitionError(409, 'The organization skill changed after this was proposed. Reject it and ask for a resubmission.');
            }
            await applyPublication(source!, version!, version!.authorId, publication.taskId, now);
          }
          await db().update(schema.skillPublication).set({ status: decision === 'approve' ? 'published' : 'rejected', decidedAt: now }).where(eq(schema.skillPublication.id, publication.id));
          const approved = decision === 'approve';
          try {
            const tracking = await orgTasks.get(publication.taskId);
            if (!closesTask(tracking.status) && !tracking.archivedAt) {
              await orgTasks.patch(tracking.id, { version: tracking.version, status: approved ? 'done' : 'cancelled', confirmation: approved ? 'accept' : 'cancel', resolution: `${approved ? 'Approved' : 'Rejected'} by ${await userName(actor.id)}.` }, actor, now);
            }
          } catch (error) { if (!(error instanceof TaskError)) throw error; }
          return { status: approved ? 'published' as const : 'rejected' as const, task: await identifier(publication.taskId) };
        });
      },

      // Projects --------------------------------------------------------------------------------------------------------
      projects: async () => projectViews(await projectRows()),
      async createProject(key: string, input: ProjectInput, actor: Actor, now: Date) {
        admin(actor);
        if (!PROJECT_KEY.test(key)) throw new DefinitionError(400, 'Project keys are 3 uppercase letters');
        if (key === RESERVED_PREFIX) throw new DefinitionError(400, 'ORG is reserved for organization and app changes');
        return transaction(async () => {
          if ((await projectRows()).some((row) => row.key === key)) throw new DefinitionError(409, 'A project with this key already exists');
          const values = await checkProject(input, key);
          const task = await record(actor, `Create project ${values.name}`, `## Objective\nAdd the project \`${key}\` with the prefix \`${values.prefix}\`.`, now);
          await db().insert(schema.taskProject).values({ organizationId, key, ...values });
          return { project: await projectView(await findProject(key)), task };
        });
      },
      async updateProject(key: string, input: ProjectInput, actor: Actor, now: Date) {
        admin(actor);
        return transaction(async () => {
          const row = await findProject(key);
          if (row.system) throw new DefinitionError(400, 'The ORG scope cannot be edited');
          const values = await checkProject(input, key);
          const task = await record(actor, `Update project ${values.name}`, `## Objective\nUpdate the project \`${key}\`${values.prefix !== row.prefix ? `; new tasks use the prefix \`${values.prefix}\` (issued identifiers keep \`${row.prefix}\`)` : ''}.`, now);
          await db().update(schema.taskProject).set(values).where(and(eq(schema.taskProject.organizationId, organizationId), eq(schema.taskProject.key, key)));
          return { project: await projectView(await findProject(key)), task };
        });
      },
      async deleteProject(key: string, actor: Actor, now: Date) {
        admin(actor);
        return transaction(async () => {
          const row = await findProject(key);
          if (row.system) throw new DefinitionError(400, 'The ORG scope cannot be deleted');
          // Deleting a project would cascade its repository registrations and orphan the work that points at it.
          const [existingTask] = await db().select({ id: schema.task.id }).from(schema.task)
            .where(and(eq(schema.task.organizationId, organizationId), eq(schema.task.projectKey, key))).limit(1);
          if (existingTask) throw new DefinitionError(409, 'This project still has tasks; archive or move them before deleting it');
          const [chat] = await db().select({ id: schema.chatSession.id }).from(schema.chatSession)
            .where(and(eq(schema.chatSession.organizationId, organizationId), eq(schema.chatSession.projectKey, key))).limit(1);
          if (chat) throw new DefinitionError(409, 'A chat uses this project; delete or move those chats before deleting it');
          const [artifact] = await db().select({ id: schema.chatArtifact.id }).from(schema.chatArtifact)
            .where(and(eq(schema.chatArtifact.organizationId, organizationId), eq(schema.chatArtifact.projectKey, key))).limit(1);
          const [runContext] = await db().select({ id: schema.artifactRunContext.runId }).from(schema.artifactRunContext)
            .where(and(eq(schema.artifactRunContext.organizationId, organizationId), eq(schema.artifactRunContext.projectKey, key))).limit(1);
          if (artifact || runContext) throw new DefinitionError(409, 'This project has artifacts or pending artifact runs; move its artifacts and finish recovery before deleting it');
          const task = await record(actor, `Delete project ${row.name || key}`, `## Objective\nDelete the project \`${key}\` and its repository registrations.`, now);
          await db().delete(schema.taskProject).where(and(eq(schema.taskProject.organizationId, organizationId), eq(schema.taskProject.key, key)));
          return { deleted: true as const, task };
        });
      },
      async addRepository(projectKey: string, input: RepositoryInput, actor: Actor, now: Date) {
        admin(actor);
        return transaction(async () => {
          await findProject(projectKey);
          const values = await checkRepository(input);
          const task = await record(actor, `Add repository ${values.github}`, `## Objective\nRegister \`${values.github}\` in the project \`${projectKey}\`: ${values.purpose}`, now);
          const id = randomUUID();
          await db().insert(schema.repository).values({ id, organizationId, projectKey, ...values, createdAt: now });
          return { repository: repositoryView(await findRepository(projectKey, id)), task };
        });
      },
      async updateRepository(projectKey: string, id: string, input: RepositoryInput, actor: Actor, now: Date) {
        admin(actor);
        return transaction(async () => {
          const current = await findRepository(projectKey, id);
          const values = await checkRepository(input, id, current);
          const task = await record(actor, `Update repository ${values.github}`, `## Objective\nUpdate \`${values.github}\` in the project \`${projectKey}\`.`, now);
          await db().update(schema.repository).set(values).where(eq(schema.repository.id, id));
          return { repository: repositoryView(await findRepository(projectKey, id)), task };
        });
      },
      async removeRepository(projectKey: string, id: string, actor: Actor, now: Date) {
        admin(actor);
        return transaction(async () => {
          const row = await findRepository(projectKey, id);
          const task = await record(actor, `Remove repository ${row.github}`, `## Objective\nUnregister \`${row.github}\` from the project \`${projectKey}\`.`, now);
          await db().delete(schema.repository).where(eq(schema.repository.id, id));
          return { removed: true as const, task };
        });
      },
      /** Import support: insert or version definitions without recording one task per item. */
      importRaw: {
        async agent(key: string, input: AgentInput, actorId: string, taskId: string | null, now: Date) {
          const [existing] = await db().select().from(schema.agent).where(and(eq(schema.agent.organizationId, organizationId), eq(schema.agent.key, key)));
          const id = existing?.id ?? randomUUID();
          if (!existing) await db().insert(schema.agent).values({ id, organizationId, key, createdAt: now, updatedAt: now });
          else await db().update(schema.agent).set({ archivedAt: null, updatedAt: now }).where(eq(schema.agent.id, id));
          await addAgentVersion(id, existing ? (await latestAgent(id)).number + 1 : 1, input, { id: actorId, role: 'admin', organizationId }, taskId, now);
        },
        async skill(name: string, input: SkillInput, actorId: string, taskId: string | null, now: Date) {
          const existing = (await skillRows()).find((row) => row.name === name && !row.ownerUserId);
          await addSkillVersion(existing?.id ?? await insertSkill(name, null, null, now), input, actorId, taskId, now);
        },
        async project(key: string, input: ProjectInput) {
          const values = await checkProject(input, key);
          await db().insert(schema.taskProject).values({ organizationId, key, ...values }).onConflictDoUpdate({ target: [schema.taskProject.organizationId, schema.taskProject.key], set: values });
        },
        async repository(projectKey: string, input: RepositoryInput, now: Date) {
          const existing = (await repositoryRows()).find((row) => row.github.toLowerCase() === input.github.toLowerCase());
          const values = await checkRepository(input, existing?.id);
          if (existing) await db().update(schema.repository).set({ ...values, projectKey }).where(eq(schema.repository.id, existing.id));
          else await db().insert(schema.repository).values({ id: randomUUID(), organizationId, projectKey, ...values, createdAt: now });
        },
        async assertAgents() { assertAgentGraph(await agents()); },
        transaction,
        record: (actor: Actor, title: string, description: string, now: Date) => record(actor, title, description, now),
      },
    };
  }

  return {
    in: scoped,
  };
}
