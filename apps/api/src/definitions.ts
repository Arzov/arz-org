import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { TaskError } from '../../../packages/domain/src/tasks.ts';
import { DefinitionError, OrganizationError, ORGANIZATION_KEY, type openPersistence } from '../../../packages/persistence/src/index.ts';
import type { Actor } from './organizations.ts';

type Persistence = Awaited<ReturnType<typeof openPersistence>>;
export const slug = z.string().min(1).max(64);
export const agentInput = z.strictObject({
  name: z.string().max(60), description: z.string().max(400), reportsTo: z.string().max(40).nullable(),
  skills: z.array(slug).max(50), instructions: z.string().max(20000), note: z.string().max(800).optional(),
});
const files = z.record(z.string().max(300), z.string()).refine((value) => Object.keys(value).length <= 100, 'Too many files');
export const skillInput = z.strictObject({ description: z.string().max(1024), files, note: z.string().max(800).optional() });
export const version = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER - 1);
/** A change to part of a skill: only what is sent changes, the rest of its files stay as they are. */
export const skillPatchInput = z.strictObject({
  version,
  description: z.string().max(1024).optional(),
  files: files.optional(),
  edits: z.array(z.strictObject({ path: z.string().min(1).max(300), find: z.string().min(1).max(200_000), replace: z.string().max(1_000_000) })).max(100).optional(),
  remove: z.array(z.string().min(1).max(300)).max(100).optional(),
  note: z.string().max(800).optional(),
});
// JSON may escape each content character to six bytes; include bounded keys and metadata too.
const agentBodyLimit = 256 * 1024;
const skillBodyLimit = 6_000_000 + 256 * 1024;
export const projectInput = z.strictObject({ name: z.string().max(80), prefix: z.string().max(5), description: z.string().max(2000) });
// A new project's key is its first prefix unless one is given.
export const newProjectInput = projectInput.extend({ key: z.string().max(5), prefix: z.string().max(5).optional() });
const branchModel = z.strictObject({
  description: z.string().max(2000),
  branches: z.array(z.strictObject({ pattern: z.string().min(1).max(120), purpose: z.string().max(200).optional(), base: z.string().max(120).optional(), target: z.string().max(120).optional() })).max(30),
  mergeStrategy: z.enum(['no-ff', 'squash', 'rebase', 'fast-forward', 'direct']).optional(),
  neverDelete: z.array(z.string().min(1).max(120)).max(30),
});
export const repositoryInput = z.strictObject({ github: z.string().max(140), purpose: z.string().max(400), branchModel: branchModel.nullable().optional() });
const keyParams = z.strictObject({ key: slug });
const idParams = z.strictObject({ id: z.string().min(1).max(80) });
const repositoryParams = z.strictObject({ key: slug, id: z.string().min(1).max(80) });
const organizationInput = z.strictObject({ name: z.string().trim().min(1).max(80), key: z.string().regex(ORGANIZATION_KEY) });

/** Agents, skills, projects and repositories of the active organization, and creating organizations. */
export function registerDefinitionRoutes(server: FastifyInstance, options: {
  persistence: Persistence;
  authorize: (request: FastifyRequest, reply: FastifyReply) => Promise<Actor | undefined>;
  now: () => Date;
}): void {
  const { persistence, now } = options;
  const route = (operation: (request: FastifyRequest, reply: FastifyReply, actor: Actor, definitions: ReturnType<Persistence['definitions']['in']>) => unknown) =>
    async (request: FastifyRequest, reply: FastifyReply) => {
      const actor = await options.authorize(request, reply);
      if (!actor) return;
      try { return await operation(request, reply, actor, persistence.definitions.in(actor.organizationId)); }
      catch (error) {
        if (error instanceof DefinitionError || error instanceof TaskError || error instanceof OrganizationError) return reply.code(error.statusCode).send({ error: error.message });
        if (error instanceof z.ZodError) return reply.code(400).send({ error: 'Invalid request' });
        throw error;
      }
    };
  const task = (value: { identifier: string } | undefined) => value && { identifier: value.identifier };

  server.get('/api/catalog', route((_request, _reply, actor, definitions) => definitions.catalog(actor)));

  server.get('/api/agents/:key', route((request, _reply, _actor, definitions) => definitions.agent(keyParams.parse(request.params).key)));
  server.post('/api/agents', { bodyLimit: agentBodyLimit }, route(async (request, reply, actor, definitions) => {
    const { key, ...input } = agentInput.extend({ key: slug }).parse(request.body);
    const result = await definitions.createAgent(key, input, actor, now());
    return reply.code(201).send({ agent: result.agent, task: task(result.task) });
  }));
  server.put('/api/agents/:key', { bodyLimit: agentBodyLimit }, route(async (request, _reply, actor, definitions) => {
    const result = await definitions.updateAgent(keyParams.parse(request.params).key, agentInput.extend({ version }).parse(request.body), actor, now());
    return { agent: result.agent, task: task(result.task) };
  }));
  server.delete('/api/agents/:key', route(async (request, _reply, actor, definitions) => {
    const result = await definitions.removeAgent(keyParams.parse(request.params).key, actor, now());
    return { removed: true, task: task(result.task) };
  }));

  // Publishing a personal skill to the organization is approved here, on the skill: it never depends on a task.
  server.get('/api/publications', route(async (_request, _reply, actor, definitions) => ({ publications: await definitions.pendingPublications(actor) })));
  server.post('/api/publications/:id/decision', route((request, _reply, actor, definitions) => {
    const { id } = idParams.parse(request.params);
    const { decision } = z.strictObject({ decision: z.enum(['approve', 'reject']) }).parse(request.body);
    return definitions.decidePublication(id, decision, actor, now());
  }));

  server.get('/api/skills/:id', route((request, _reply, actor, definitions) => definitions.skill(idParams.parse(request.params).id, actor)));
  server.post('/api/skills', { bodyLimit: skillBodyLimit }, route(async (request, reply, actor, definitions) => {
    const { name, scope, ...input } = skillInput.extend({ name: slug, scope: z.enum(['personal', 'organization']).default('personal') }).parse(request.body);
    const result = await definitions.createSkill(name, input, scope, actor, now());
    return reply.code(201).send({ skill: result.skill, ...result.task ? { task: task(result.task) } : {} });
  }));
  server.put('/api/skills/:id', { bodyLimit: skillBodyLimit }, route(async (request, _reply, actor, definitions) => {
    const result = await definitions.updateSkill(idParams.parse(request.params).id, skillInput.extend({ version }).parse(request.body), actor, now());
    return { skill: result.skill, ...result.task ? { task: task(result.task) } : {} };
  }));
  server.delete('/api/skills/:id', route(async (request, _reply, actor, definitions) => {
    const result = await definitions.removeSkill(idParams.parse(request.params).id, actor, now());
    return { removed: true, ...result.task ? { task: task(result.task) } : {} };
  }));
  server.post('/api/skills/:id/publish', route(async (request, reply, actor, definitions) => {
    const result = await definitions.publishSkill(idParams.parse(request.params).id, actor, now());
    return result.status === 'published' ? { skill: result.skill, task: task(result.task) } : reply.code(202).send({ task: task(result.task) });
  }));
  server.post('/api/skills/:id/fork', route(async (request, reply, actor, definitions) => reply.code(201).send(await definitions.forkSkill(idParams.parse(request.params).id, actor, now()))));

  server.post('/api/projects', route(async (request, reply, actor, definitions) => {
    const { key, prefix, ...input } = newProjectInput.parse(request.body);
    const result = await definitions.createProject(key, { ...input, prefix: prefix ?? key }, actor, now());
    return reply.code(201).send({ project: result.project, task: task(result.task) });
  }));
  server.put('/api/projects/:key', route(async (request, _reply, actor, definitions) => {
    const result = await definitions.updateProject(keyParams.parse(request.params).key, projectInput.parse(request.body), actor, now());
    return { project: result.project, task: task(result.task) };
  }));
  server.delete('/api/projects/:key', route(async (request, _reply, actor, definitions) => {
    const result = await definitions.deleteProject(keyParams.parse(request.params).key, actor, now());
    return { deleted: true, task: task(result.task) };
  }));
  server.post('/api/projects/:key/repositories', route(async (request, reply, actor, definitions) => {
    const result = await definitions.addRepository(keyParams.parse(request.params).key, repositoryInput.parse(request.body), actor, now());
    return reply.code(201).send({ repository: result.repository, task: task(result.task) });
  }));
  server.put('/api/projects/:key/repositories/:id', route(async (request, _reply, actor, definitions) => {
    const params = repositoryParams.parse(request.params);
    const result = await definitions.updateRepository(params.key, params.id, repositoryInput.parse(request.body), actor, now());
    return { repository: result.repository, task: task(result.task) };
  }));
  server.delete('/api/projects/:key/repositories/:id', route(async (request, _reply, actor, definitions) => {
    const params = repositoryParams.parse(request.params);
    const result = await definitions.removeRepository(params.key, params.id, actor, now());
    return { removed: true, task: task(result.task) };
  }));

  // Admins of any organization (or the instance owner) create organizations; the creator administers the new one.
  server.post('/api/organizations', route(async (request, reply, actor) => {
    const input = organizationInput.parse(request.body);
    const isAdminSomewhere = (await persistence.organizations.of(actor.id)).some((membership) => membership.role === 'admin');
    if (!actor.instanceOwner && !isAdminSomewhere) throw new OrganizationError(403, 'Administrator required');
    const organization = await persistence.organizations.create({ ...input, createdBy: actor.id }, now());
    return reply.code(201).send({ organization: { id: organization.id, key: organization.key, name: organization.name } });
  }));
}
