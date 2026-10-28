import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type { CustomBranchModel } from '../../domain/src/branch-model.ts';
import { TaskError, closesTask, type Task, type TaskActor } from '../../domain/src/tasks.ts';
import {
  AGENT_KEY, assertAgentGraph, assertSkillName, BUILTIN_SKILLS, DEFAULT_AGENT, DefinitionError, PROJECT_KEY, PROJECT_PREFIX, RESERVED_PREFIX, validateSkillFiles,
} from '../../definitions/src/index.ts';
import * as schema from './schema.ts';
import { SYSTEM_PROJECT, type createTaskStore } from './tasks.ts';

type Tasks = ReturnType<typeof createTaskStore>;
type Actor = TaskActor & { name?: string };
export interface AgentInput { name: string; description: string; reportsTo: string | null; skills: string[]; instructions: string; note?: string }
export interface SkillInput { description: string; files: Record<string, string>; note?: string }
export interface ProjectInput { name: string; prefix: string; description: string }
export interface RepositoryInput { github: string; layer: string; purpose: string; branchModel?: CustomBranchModel | null }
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
export function createDefinitionStore(sqlite: Database.Database, db: BetterSQLite3Database<typeof schema>, tasks: Tasks) {
  const userName = (id: string) => db.select({ name: schema.user.name }).from(schema.user).where(eq(schema.user.id, id)).get()?.name ?? 'Unknown';
  const identifier = (taskId: string | null) => taskId ? db.select({ identifier: schema.task.identifier }).from(schema.task).where(eq(schema.task.id, taskId)).get()?.identifier ?? null : null;
  const admin = (actor: Actor) => { if (actor.role !== 'admin') throw new DefinitionError(403, 'Administrator required'); };

  function scoped(organizationId: string) {
    const orgTasks = tasks.in(organizationId);
    /** A direct admin change, recorded on the board as a closed ORG task. */
    const record = (actor: Actor, title: string, description: string, now: Date): Task => orgTasks.create({
      title: title.slice(0, 180), description, projectKey: SYSTEM_PROJECT.key, status: 'done', resolution: 'Applied directly by an administrator.',
    }, actor, now);

    // Agents ----------------------------------------------------------------------------------------------------------
    function agentRows() {
      return db.select().from(schema.agent).where(and(eq(schema.agent.organizationId, organizationId), isNull(schema.agent.archivedAt))).all();
    }
    function latestAgent(agentId: string) {
      return db.select().from(schema.agentVersion).where(eq(schema.agentVersion.agentId, agentId)).orderBy(desc(schema.agentVersion.number)).limit(1).get()!;
    }
    function agents() {
      return agentRows().map((row) => {
        const version = latestAgent(row.id);
        return { key: row.key, name: version.name, description: version.description, reportsTo: version.reportsTo, skills: version.skills, instructions: version.instructions, version: version.number };
      }).sort((a, b) => a.key.localeCompare(b.key));
    }
    function findAgent(key: string) {
      const row = agentRows().find((entry) => entry.key === key);
      if (!row) throw new DefinitionError(404, 'Agent not found');
      return row;
    }
    function checkAgent(key: string, input: AgentInput, others: { key: string; reportsTo: string | null }[]) {
      text(input.name, 60, 'name');
      text(input.description, 400, 'description');
      text(input.instructions, 20000, 'instructions');
      const names = new Set(skillRows().filter((row) => !row.ownerUserId).map((row) => row.name));
      if (input.skills.some((name) => !names.has(name))) throw new DefinitionError(400, 'Agents use organization skills only');
      if (new Set(input.skills).size !== input.skills.length) throw new DefinitionError(400, 'Duplicate skill');
      assertAgentGraph([...others, { key, reportsTo: input.reportsTo }]);
    }
    function addAgentVersion(agentId: string, number: number, input: AgentInput, actor: Actor, taskId: string | null, now: Date) {
      db.insert(schema.agentVersion).values({
        id: randomUUID(), agentId, number, name: input.name.trim(), description: input.description.trim(), reportsTo: input.reportsTo,
        skills: input.skills, instructions: input.instructions.trim(), authorId: actor.id, taskId, note: input.note?.trim() ?? '', createdAt: now,
      }).run();
    }
    const agentSummary = (key: string) => { const { instructions: _instructions, ...agent } = agents().find((entry) => entry.key === key)!; return agent; };

    // Skills ----------------------------------------------------------------------------------------------------------
    function skillRows(includeArchived = false) {
      return db.select().from(schema.skill).where(and(eq(schema.skill.organizationId, organizationId), includeArchived ? undefined : isNull(schema.skill.archivedAt))).all();
    }
    function latestSkill(skillId: string) {
      return db.select().from(schema.skillVersion).where(eq(schema.skillVersion.skillId, skillId)).orderBy(desc(schema.skillVersion.number)).limit(1).get()!;
    }
    function pendingFor(skillId: string) {
      return db.select().from(schema.skillPublication).where(and(eq(schema.skillPublication.sourceSkillId, skillId), eq(schema.skillPublication.status, 'pending'))).get();
    }
    function skillView(row: typeof schema.skill.$inferSelect) {
      const version = latestSkill(row.id);
      const pending = pendingFor(row.id);
      const target = row.ownerUserId ? organizationSkill(row.publishedFrom, row.name) : undefined;
      return {
        id: row.id, key: row.name, name: row.name, description: version.description, scope: row.ownerUserId ? 'personal' as const : 'organization' as const,
        ...row.ownerUserId ? { ownerId: row.ownerUserId } : {}, version: version.number, updatedAt: iso(row.updatedAt),
        ...target ? { publishedTo: target.id } : {}, ...pending ? { pendingTask: identifier(pending.taskId) ?? undefined } : {},
      };
    }
    /** The organization skill a personal one maps to: the one it was forked from, else the one with its name. */
    function organizationSkill(forkedFrom: string | null, name: string) {
      const rows = skillRows().filter((row) => !row.ownerUserId);
      return rows.find((row) => row.id === forkedFrom) ?? rows.find((row) => row.name === name);
    }
    function publicationTarget(source: typeof schema.skill.$inferSelect) {
      const rows = skillRows(true).filter((row) => !row.ownerUserId);
      const target = rows.find((row) => row.id === source.publishedFrom) ?? rows.find((row) => row.name === source.name);
      if (target?.archivedAt) throw new DefinitionError(409, 'The publication target is archived');
      return target;
    }
    function readableSkill(id: string, viewer: Actor) {
      const row = skillRows().find((entry) => entry.id === id);
      if (!row || (row.ownerUserId && row.ownerUserId !== viewer.id)) throw new DefinitionError(404, 'Skill not found');
      return row;
    }
    function addSkillVersion(skillId: string, input: SkillInput, authorId: string, taskId: string | null, now: Date) {
      const contentHash = validateSkillFiles(input.files);
      const number = (db.select({ number: schema.skillVersion.number }).from(schema.skillVersion).where(eq(schema.skillVersion.skillId, skillId)).orderBy(desc(schema.skillVersion.number)).limit(1).get()?.number ?? 0) + 1;
      db.insert(schema.skillVersion).values({
        id: randomUUID(), skillId, number, description: text(input.description, 1024, 'description'), files: input.files, contentHash, authorId, taskId, note: input.note?.trim() ?? '', createdAt: now,
      }).run();
      db.update(schema.skill).set({ updatedAt: now }).where(eq(schema.skill.id, skillId)).run();
    }
    function insertSkill(name: string, ownerUserId: string | null, publishedFrom: string | null, now: Date) {
      assertSkillName(name);
      const clash = skillRows(true).find((row) => row.name === name && row.ownerUserId === ownerUserId);
      if (clash) throw new DefinitionError(409, 'A skill with this name already exists');
      const id = randomUUID();
      db.insert(schema.skill).values({ id, organizationId, ownerUserId, name, publishedFrom, createdAt: now, updatedAt: now }).run();
      return id;
    }
    /** Publishes a version's content to the organization skill it maps to (creating it if needed). */
    function applyPublication(source: typeof schema.skill.$inferSelect, version: typeof schema.skillVersion.$inferSelect, authorId: string, taskId: string, now: Date) {
      const target = publicationTarget(source);
      const targetId = target?.id ?? insertSkill(source.name, null, null, now);
      addSkillVersion(targetId, { description: version.description, files: version.files, note: version.note }, authorId, taskId, now);
      if (!source.publishedFrom) db.update(schema.skill).set({ publishedFrom: targetId }).where(eq(schema.skill.id, source.id)).run();
      return targetId;
    }

    // Projects --------------------------------------------------------------------------------------------------------
    function projectRows() {
      return db.select().from(schema.taskProject).where(eq(schema.taskProject.organizationId, organizationId)).all();
    }
    function repositoryRows() {
      return db.select().from(schema.repository).where(eq(schema.repository.organizationId, organizationId)).orderBy(asc(schema.repository.github)).all();
    }
    function findProject(key: string) {
      const row = projectRows().find((entry) => entry.key === key);
      if (!row) throw new DefinitionError(404, 'Project not found');
      return row;
    }
    function checkProject(input: ProjectInput, key: string) {
      const name = text(input.name, 80, 'name');
      if (!PROJECT_PREFIX.test(input.prefix)) throw new DefinitionError(400, 'Prefixes are 3 uppercase letters');
      if (input.prefix === RESERVED_PREFIX) throw new DefinitionError(400, 'ORG is reserved for organization and app changes');
      if (projectRows().some((row) => row.prefix === input.prefix && row.key !== key)) throw new DefinitionError(409, 'Another project uses this prefix');
      if (input.description.length > 2000) throw new DefinitionError(400, 'Invalid description');
      return { name, prefix: input.prefix, description: input.description.trim() };
    }
    function checkRepository(input: RepositoryInput, id?: string) {
      if (!GITHUB.test(input.github)) throw new DefinitionError(400, 'Repositories are owner/name');
      if (repositoryRows().some((row) => row.github.toLowerCase() === input.github.toLowerCase() && row.id !== id)) throw new DefinitionError(409, 'This repository is already registered');
      if (input.branchModel && !input.branchModel.description?.trim()) throw new DefinitionError(400, 'A custom branch model needs a description');
      return { github: input.github, layer: text(input.layer, 60, 'layer'), purpose: text(input.purpose, 400, 'purpose'), branchModel: input.branchModel ?? null };
    }
    const repositoryView = (row: typeof schema.repository.$inferSelect) => ({ id: row.id, github: row.github, layer: row.layer, purpose: row.purpose, ...row.branchModel ? { branchModel: row.branchModel } : {} });
    const projectView = (row: typeof schema.taskProject.$inferSelect) => ({
      key: row.key, name: row.name, acronym: row.prefix, description: row.description, system: row.system,
      repositories: repositoryRows().filter((repository) => repository.projectKey === row.key).map(repositoryView),
    });
    function findRepository(projectKey: string, id: string) {
      const row = repositoryRows().find((entry) => entry.id === id && entry.projectKey === projectKey);
      if (!row) throw new DefinitionError(404, 'Repository not found');
      return row;
    }

    const transaction = <T>(operation: () => T) => sqlite.transaction(operation).immediate();

    return {
      // Catalog ---------------------------------------------------------------------------------------------------------
      /** Everything a member sees: projects (with the ORG scope), agents, built-in + organization skills and their own. */
      catalog(viewer: Actor) {
        const organization = db.select().from(schema.organization).where(eq(schema.organization.id, organizationId)).get()!;
        const skills = skillRows().filter((row) => !row.ownerUserId || row.ownerUserId === viewer.id).map(skillView);
        const listedAgents = agents().map(({ instructions: _instructions, ...agent }) => agent);
        const revision = [...listedAgents.map((agent) => `${agent.key}@${agent.version}`), ...skills.map((skill) => `${skill.id}@${skill.version}`)].join(',');
        return {
          revision, organization: { id: organization.id, key: organization.key, name: organization.name },
          projects: projectRows().sort((a, b) => Number(a.system) - Number(b.system) || a.key.localeCompare(b.key)).map(projectView),
          agents: listedAgents,
          /** The organization's task label vocabulary. */
          labels: orgTasks.labels.list(),
          /** Who can be responsible for a task. */
          members: db.select({ id: schema.user.id, name: schema.user.name }).from(schema.membership).innerJoin(schema.user, eq(schema.user.id, schema.membership.userId))
            .where(eq(schema.membership.organizationId, organizationId)).orderBy(schema.user.name).all(),
          skills: [...BUILTIN_SKILLS.map((skill) => ({ id: skill.id, key: skill.name, name: skill.name, description: skill.description, scope: 'builtin' as const, version: 1 })), ...skills],
        };
      },
      // Agents ----------------------------------------------------------------------------------------------------------
      agents,
      agent(key: string) {
        const row = findAgent(key);
        const { instructions, ...agent } = agents().find((entry) => entry.key === row.key)!;
        const versions: VersionSummary[] = db.select().from(schema.agentVersion).where(eq(schema.agentVersion.agentId, row.id)).orderBy(desc(schema.agentVersion.number)).all()
          .map((version) => ({ number: version.number, authorName: userName(version.authorId), note: version.note, createdAt: iso(version.createdAt), task: identifier(version.taskId) }));
        return { agent, instructions, versions };
      },
      /** The default agent every new organization starts with (no task: the organization itself is new). */
      seedDefaultAgent(actorId: string, now: Date) {
        if (agentRows().length) return;
        const id = randomUUID();
        db.insert(schema.agent).values({ id, organizationId, key: DEFAULT_AGENT.key, createdAt: now, updatedAt: now }).run();
        addAgentVersion(id, 1, { ...DEFAULT_AGENT, note: 'Default agent' }, { id: actorId, role: 'admin', organizationId }, null, now);
      },
      createAgent(key: string, input: AgentInput, actor: Actor, now: Date) {
        admin(actor);
        if (!AGENT_KEY.test(key)) throw new DefinitionError(400, 'Agent keys are lowercase slugs');
        return transaction(() => {
          if (db.select().from(schema.agent).where(and(eq(schema.agent.organizationId, organizationId), eq(schema.agent.key, key))).get()) throw new DefinitionError(409, 'An agent with this key already exists');
          checkAgent(key, input, agents());
          const task = record(actor, `Create agent ${input.name.trim()}`, `## Objective\nAdd the agent \`${key}\`: ${input.description.trim()}\n\n${input.note?.trim() ?? ''}`.trim(), now);
          const id = randomUUID();
          db.insert(schema.agent).values({ id, organizationId, key, createdAt: now, updatedAt: now }).run();
          addAgentVersion(id, 1, input, actor, task.id, now);
          return { agent: agentSummary(key), task };
        });
      },
      updateAgent(key: string, input: AgentInput & { version: number }, actor: Actor, now: Date) {
        admin(actor);
        return transaction(() => {
          const row = findAgent(key);
          const current = latestAgent(row.id);
          checkVersion(input.version, current.number);
          checkAgent(key, input, agents().filter((agent) => agent.key !== key));
          const task = record(actor, `Update agent ${input.name.trim()}`, `## Objective\nNew version of the agent \`${key}\`.\n\n${input.note?.trim() ?? ''}`.trim(), now);
          addAgentVersion(row.id, current.number + 1, input, actor, task.id, now);
          db.update(schema.agent).set({ updatedAt: now }).where(eq(schema.agent.id, row.id)).run();
          return { agent: agentSummary(key), task };
        });
      },
      /** Archives an agent: never the last one, never the last primary, never one with subagents. */
      removeAgent(key: string, actor: Actor, now: Date) {
        admin(actor);
        return transaction(() => {
          const row = findAgent(key);
          const remaining = agents().filter((agent) => agent.key !== key);
          if (remaining.some((agent) => agent.reportsTo === key)) throw new DefinitionError(409, 'Reassign its subagents first.');
          assertAgentGraph(remaining);
          const task = record(actor, `Remove agent ${latestAgent(row.id).name}`, `## Objective\nRemove the agent \`${key}\`.`, now);
          db.update(schema.agent).set({ archivedAt: now, updatedAt: now }).where(eq(schema.agent.id, row.id)).run();
          return { removed: true as const, task };
        });
      },

      // Skills ----------------------------------------------------------------------------------------------------------
      skill(id: string, viewer: Actor) {
        const builtin = BUILTIN_SKILLS.find((skill) => skill.id === id);
        if (builtin) return { skill: { id: builtin.id, key: builtin.name, name: builtin.name, description: builtin.description, scope: 'builtin' as const, version: 1 }, files: builtin.files, versions: [] as VersionSummary[] };
        const row = readableSkill(id, viewer);
        const versions: VersionSummary[] = db.select().from(schema.skillVersion).where(eq(schema.skillVersion.skillId, row.id)).orderBy(desc(schema.skillVersion.number)).all()
          .map((version) => ({ number: version.number, authorName: userName(version.authorId), note: version.note, createdAt: iso(version.createdAt), task: identifier(version.taskId) }));
        return { skill: skillView(row), files: latestSkill(row.id).files, versions };
      },
      /** Files for agent runs: the latest version of each named organization skill plus the person's own skills. */
      runtimeSkills(viewerId: string) {
        return skillRows().filter((row) => !row.ownerUserId || row.ownerUserId === viewerId).map((row) => {
          const version = latestSkill(row.id);
          return { name: row.name, description: version.description, files: version.files, personal: !!row.ownerUserId };
        });
      },
      createSkill(name: string, input: SkillInput, scope: 'personal' | 'organization', actor: Actor, now: Date) {
        if (scope === 'organization') admin(actor);
        return transaction(() => {
          const id = insertSkill(name, scope === 'personal' ? actor.id : null, null, now);
          const task = scope === 'organization' ? record(actor, `Create skill ${name}`, `## Objective\nAdd the organization skill \`${name}\`: ${input.description.trim()}`, now) : undefined;
          addSkillVersion(id, input, actor.id, task?.id ?? null, now);
          return { skill: skillView(skillRows().find((row) => row.id === id)!), ...task ? { task } : {} };
        });
      },
      updateSkill(id: string, input: SkillInput & { version: number }, actor: Actor, now: Date) {
        return transaction(() => {
          const row = readableSkill(id, actor);
          if (!row.ownerUserId) admin(actor);
          checkVersion(input.version, latestSkill(row.id).number);
          const task = row.ownerUserId ? undefined : record(actor, `Update skill ${row.name}`, `## Objective\nNew version of the organization skill \`${row.name}\`.\n\n${input.note?.trim() ?? ''}`.trim(), now);
          addSkillVersion(row.id, input, actor.id, task?.id ?? null, now);
          return { skill: skillView(skillRows().find((entry) => entry.id === row.id)!), ...task ? { task } : {} };
        });
      },
      removeSkill(id: string, actor: Actor, now: Date) {
        return transaction(() => {
          const row = readableSkill(id, actor);
          let task: Task | undefined;
          if (!row.ownerUserId) {
            admin(actor);
            if (agents().some((agent) => agent.skills.includes(row.name))) throw new DefinitionError(409, 'Remove it from agents first.');
            task = record(actor, `Remove skill ${row.name}`, `## Objective\nRemove the organization skill \`${row.name}\`.`, now);
          }
          db.update(schema.skill).set({ archivedAt: now, updatedAt: now }).where(eq(schema.skill.id, row.id)).run();
          return { removed: true as const, ...task ? { task } : {} };
        });
      },
      /** Personal → organization: admins publish directly; collaborators open an ORG task in review. */
      publishSkill(id: string, actor: Actor, now: Date): { status: 'published'; skill: ReturnType<typeof skillView>; task: Task } | { status: 'pending'; task: Task } {
        return transaction(() => {
          const row = readableSkill(id, actor);
          if (!row.ownerUserId) throw new DefinitionError(400, 'Only personal skills are published');
          if (pendingFor(row.id)) throw new DefinitionError(409, 'A publication of this skill is already waiting for review');
          const version = latestSkill(row.id);
          const target = publicationTarget(row);
          const summary = `## Objective\nPublish the personal skill \`${row.name}\` (version ${version.number}) to the organization${target ? `, as a new version of \`${target.name}\`` : ''}.\n\n${version.description}`;
          if (actor.role === 'admin') {
            const task = record(actor, `Publish skill ${row.name}`, summary, now);
            const targetId = applyPublication(row, version, actor.id, task.id, now);
            return { status: 'published' as const, skill: skillView(skillRows().find((entry) => entry.id === targetId)!), task };
          }
          const task = orgTasks.create({ title: `Publish skill ${row.name}`, description: `${summary}\n\n## Tasks\n- [ ] An admin reviews and approves or rejects it in Skills (Pending publications). This task only tracks it.`, projectKey: SYSTEM_PROJECT.key, status: 'in_review' }, actor, now);
          db.insert(schema.skillPublication).values({
            id: randomUUID(), organizationId, sourceSkillId: row.id, sourceVersionId: version.id,
            targetSkillId: target?.id ?? null, targetVersion: target ? latestSkill(target.id).number : 0,
            taskId: task.id, createdAt: now,
          }).run();
          return { status: 'pending' as const, task };
        });
      },
      /** An organization skill copied into a personal one, to propose changes through publication. */
      forkSkill(id: string, actor: Actor, now: Date) {
        return transaction(() => {
          const row = readableSkill(id, actor);
          if (row.ownerUserId) throw new DefinitionError(400, 'Only organization skills are forked');
          const version = latestSkill(row.id);
          const copy = insertSkill(row.name, actor.id, row.id, now);
          addSkillVersion(copy, { description: version.description, files: version.files, note: `Forked from version ${version.number}` }, actor.id, null, now);
          return { skill: skillView(skillRows().find((entry) => entry.id === copy)!) };
        });
      },
      /** Submitted content only: administrators review it without access to the evolving private draft. */
      publication(taskId: string, viewer: Actor) {
        const publication = db.select().from(schema.skillPublication).where(and(eq(schema.skillPublication.organizationId, organizationId), eq(schema.skillPublication.taskId, taskId))).get();
        if (!publication) return null;
        const source = db.select().from(schema.skill).where(and(eq(schema.skill.organizationId, organizationId), eq(schema.skill.id, publication.sourceSkillId))).get();
        if (!source || (viewer.role !== 'admin' && source.ownerUserId !== viewer.id)) return null;
        const version = db.select().from(schema.skillVersion).where(and(eq(schema.skillVersion.skillId, source.id), eq(schema.skillVersion.id, publication.sourceVersionId))).get();
        if (!version) return null;
        return { name: source.name, description: version.description, files: version.files, sourceVersion: version.number, targetVersion: publication.targetVersion > 0 ? publication.targetVersion : null, status: publication.status };
      },
      /** Pending proposals: an admin sees every one, anyone else only their own. */
      pendingPublications(viewer: Actor) {
        const pending = db.select().from(schema.skillPublication)
          .where(and(eq(schema.skillPublication.organizationId, organizationId), eq(schema.skillPublication.status, 'pending'))).orderBy(asc(schema.skillPublication.createdAt)).all();
        return pending.flatMap((publication) => {
          const source = db.select().from(schema.skill).where(eq(schema.skill.id, publication.sourceSkillId)).get();
          const version = db.select().from(schema.skillVersion).where(eq(schema.skillVersion.id, publication.sourceVersionId)).get();
          if (!source || !version || (viewer.role !== 'admin' && source.ownerUserId !== viewer.id)) return [];
          return [{
            id: publication.id, name: source.name, description: version.description, files: version.files, sourceVersion: version.number,
            targetVersion: publication.targetVersion > 0 ? publication.targetVersion : null, legacy: publication.targetVersion < 0,
            proposedBy: { id: version.authorId, name: userName(version.authorId) }, task: identifier(publication.taskId), createdAt: iso(publication.createdAt),
          }];
        });
      },
      /**
       * An admin approves (the content becomes the organization skill) or rejects a proposal. The task that tracks it is a plain
       * record: it is closed here for traceability, but closing or deleting it by hand never changes the publication.
       */
      decidePublication(id: string, decision: 'approve' | 'reject', actor: Actor, now: Date) {
        admin(actor);
        return transaction(() => {
          const publication = db.select().from(schema.skillPublication).where(and(eq(schema.skillPublication.organizationId, organizationId), eq(schema.skillPublication.id, id), eq(schema.skillPublication.status, 'pending'))).get();
          if (!publication) throw new DefinitionError(404, 'Publication not found, or already decided.');
          if (decision === 'approve') {
            // Legacy proposals have no trustworthy target snapshot; reject and ask for a resubmission rather than infer it.
            if (publication.targetVersion < 0) throw new DefinitionError(409, 'Reject this legacy publication and ask for a resubmission.');
            const source = db.select().from(schema.skill).where(eq(schema.skill.id, publication.sourceSkillId)).get()!;
            const version = db.select().from(schema.skillVersion).where(eq(schema.skillVersion.id, publication.sourceVersionId)).get()!;
            const target = publicationTarget(source);
            if ((target?.id ?? null) !== publication.targetSkillId || (target ? latestSkill(target.id).number : 0) !== publication.targetVersion) {
              throw new DefinitionError(409, 'The organization skill changed after this was proposed. Reject it and ask for a resubmission.');
            }
            applyPublication(source, version, version.authorId, publication.taskId, now);
          }
          db.update(schema.skillPublication).set({ status: decision === 'approve' ? 'published' : 'rejected', decidedAt: now }).where(eq(schema.skillPublication.id, publication.id)).run();
          const approved = decision === 'approve';
          try {
            const tracking = orgTasks.get(publication.taskId);
            if (!closesTask(tracking.status) && !tracking.archivedAt) {
              orgTasks.patch(tracking.id, { version: tracking.version, status: approved ? 'done' : 'cancelled', confirmation: approved ? 'accept' : 'cancel', resolution: `${approved ? 'Approved' : 'Rejected'} by ${userName(actor.id)}.` }, actor, now);
            }
          } catch (error) { if (!(error instanceof TaskError)) throw error; }
          return { status: approved ? 'published' as const : 'rejected' as const, task: identifier(publication.taskId) };
        });
      },

      // Projects --------------------------------------------------------------------------------------------------------
      projects: () => projectRows().map(projectView),
      createProject(key: string, input: ProjectInput, actor: Actor, now: Date) {
        admin(actor);
        if (!PROJECT_KEY.test(key)) throw new DefinitionError(400, 'Project keys are 3 uppercase letters');
        if (key === RESERVED_PREFIX) throw new DefinitionError(400, 'ORG is reserved for organization and app changes');
        return transaction(() => {
          if (projectRows().some((row) => row.key === key)) throw new DefinitionError(409, 'A project with this key already exists');
          const values = checkProject(input, key);
          const task = record(actor, `Create project ${values.name}`, `## Objective\nAdd the project \`${key}\` with the prefix \`${values.prefix}\`.`, now);
          db.insert(schema.taskProject).values({ organizationId, key, ...values }).run();
          return { project: projectView(findProject(key)), task };
        });
      },
      updateProject(key: string, input: ProjectInput, actor: Actor, now: Date) {
        admin(actor);
        return transaction(() => {
          const row = findProject(key);
          if (row.system) throw new DefinitionError(400, 'The ORG scope cannot be edited');
          const values = checkProject(input, key);
          const task = record(actor, `Update project ${values.name}`, `## Objective\nUpdate the project \`${key}\`${values.prefix !== row.prefix ? `; new tasks use the prefix \`${values.prefix}\` (issued identifiers keep \`${row.prefix}\`)` : ''}.`, now);
          db.update(schema.taskProject).set(values).where(and(eq(schema.taskProject.organizationId, organizationId), eq(schema.taskProject.key, key))).run();
          return { project: projectView(findProject(key)), task };
        });
      },
      addRepository(projectKey: string, input: RepositoryInput, actor: Actor, now: Date) {
        admin(actor);
        return transaction(() => {
          findProject(projectKey);
          const values = checkRepository(input);
          const task = record(actor, `Add repository ${values.github}`, `## Objective\nRegister \`${values.github}\` (${values.layer}) in the project \`${projectKey}\`: ${values.purpose}`, now);
          const id = randomUUID();
          db.insert(schema.repository).values({ id, organizationId, projectKey, ...values, createdAt: now }).run();
          return { repository: repositoryView(findRepository(projectKey, id)), task };
        });
      },
      updateRepository(projectKey: string, id: string, input: RepositoryInput, actor: Actor, now: Date) {
        admin(actor);
        return transaction(() => {
          findRepository(projectKey, id);
          const values = checkRepository(input, id);
          const task = record(actor, `Update repository ${values.github}`, `## Objective\nUpdate \`${values.github}\` in the project \`${projectKey}\`.`, now);
          db.update(schema.repository).set(values).where(eq(schema.repository.id, id)).run();
          return { repository: repositoryView(findRepository(projectKey, id)), task };
        });
      },
      removeRepository(projectKey: string, id: string, actor: Actor, now: Date) {
        admin(actor);
        return transaction(() => {
          const row = findRepository(projectKey, id);
          const task = record(actor, `Remove repository ${row.github}`, `## Objective\nUnregister \`${row.github}\` from the project \`${projectKey}\`.`, now);
          db.delete(schema.repository).where(eq(schema.repository.id, id)).run();
          return { removed: true as const, task };
        });
      },
      /** Import support: insert or version definitions without recording one task per item. */
      importRaw: {
        agent(key: string, input: AgentInput, actorId: string, taskId: string | null, now: Date) {
          const existing = db.select().from(schema.agent).where(and(eq(schema.agent.organizationId, organizationId), eq(schema.agent.key, key))).get();
          const id = existing?.id ?? randomUUID();
          if (!existing) db.insert(schema.agent).values({ id, organizationId, key, createdAt: now, updatedAt: now }).run();
          else db.update(schema.agent).set({ archivedAt: null, updatedAt: now }).where(eq(schema.agent.id, id)).run();
          addAgentVersion(id, existing ? latestAgent(id).number + 1 : 1, input, { id: actorId, role: 'admin', organizationId }, taskId, now);
        },
        skill(name: string, input: SkillInput, actorId: string, taskId: string | null, now: Date) {
          const existing = skillRows().find((row) => row.name === name && !row.ownerUserId);
          addSkillVersion(existing?.id ?? insertSkill(name, null, null, now), input, actorId, taskId, now);
        },
        project(key: string, input: ProjectInput) {
          const values = checkProject(input, key);
          db.insert(schema.taskProject).values({ organizationId, key, ...values }).onConflictDoUpdate({ target: [schema.taskProject.organizationId, schema.taskProject.key], set: values }).run();
        },
        repository(projectKey: string, input: RepositoryInput, now: Date) {
          const existing = repositoryRows().find((row) => row.github.toLowerCase() === input.github.toLowerCase());
          const values = checkRepository(input, existing?.id);
          if (existing) db.update(schema.repository).set({ ...values, projectKey }).where(eq(schema.repository.id, existing.id)).run();
          else db.insert(schema.repository).values({ id: randomUUID(), organizationId, projectKey, ...values, createdAt: now }).run();
        },
        assertAgents() { assertAgentGraph(agents()); },
        transaction,
        record: (actor: Actor, title: string, description: string, now: Date) => record(actor, title, description, now),
      },
    };
  }

  return {
    in: scoped,
  };
}
