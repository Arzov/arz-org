import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { SeedConfiguration } from '../../../packages/configuration/src/index.ts';
import { TaskError, type Task, type TaskActor } from '../../../packages/domain/src/tasks.ts';
import type { openPersistence } from '../../../packages/persistence/src/index.ts';

const keyInput = z.strictObject({ key: z.string().regex(/^[a-z0-9-]{1,40}$/) });
const proposalInput = z.strictObject({
  /** Agent being changed; absent proposes a new agent. */
  baseKey: z.string().regex(/^[a-z0-9-]{1,40}$/).optional(),
  key: z.string().regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/).max(40),
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().min(1).max(400),
  reportsTo: z.string().regex(/^[a-z0-9-]{1,40}$/).nullable(),
  skills: z.array(z.string().min(1).max(120)).max(30).refine((skills) => new Set(skills).size === skills.length, 'Duplicate skill'),
  // Bounded so the whole proposal fits a task description (8000 characters).
  instructions: z.string().trim().min(1).max(4500),
  rationale: z.string().trim().max(800).default(''),
});
type Proposal = z.infer<typeof proposalInput>;
type Agent = SeedConfiguration['agents'][number];

/** Instruction body without the YAML header the loader already validates. */
const body = (markdown: string) => markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
const cell = (value: string) => value.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');

function proposalTask(input: Proposal, current: Agent | undefined) {
  const changed = current ? [
    current.name !== input.name && 'name',
    current.description !== input.description && 'description',
    (current.reportsTo ?? null) !== input.reportsTo && 'reports to',
    [...current.skills].sort().join() !== [...input.skills].sort().join() && 'skills',
  ].filter(Boolean) : [];
  const fence = input.instructions.includes('```') ? '~~~~' : '```';
  const description = [
    '## Objective',
    current ? `Update the ${current.name} agent as proposed below.` : `Add a new ${input.name} agent as proposed below.`,
    'Approving this task approves the change. Agents are versioned in Git, so it takes effect once merged into `agents/' + input.key + '/` on the organization repository\'s tracked branch and an administrator syncs Arzov Org.',
    ...input.rationale ? ['', '## Why', input.rationale] : [],
    '', '## Proposed definition', '',
    '| Field | Value |', '|---|---|',
    `| Name | ${cell(input.name)} |`, `| Key | \`${input.key}\` |`,
    `| Reports to | ${input.reportsTo ? `\`${input.reportsTo}\`` : 'Nobody (primary agent)'} |`,
    `| Description | ${cell(input.description)} |`,
    `| Skills | ${input.skills.length ? input.skills.map((skill) => `\`${skill}\``).join(', ') : 'None'} |`,
    ...current ? ['', `Fields changed: ${changed.length ? changed.join(', ') : 'none'}; instructions are compared on review.`] : [],
    '', '### Instructions (AGENTS.md)', '', fence + 'markdown', input.instructions, fence,
    '', '## Tasks', '',
    `- [ ] Apply the definition to \`agents/${input.key}/agent.yaml\` and \`agents/${input.key}/AGENTS.md\``,
    ...current ? [] : ['- [ ] Register the agent in `config/instance.yaml`'],
    '- [ ] Sync the organization in Arzov Org and confirm the agent in the catalog',
  ].join('\n');
  return { title: `Agent change: ${current ? `update ${current.name}` : `add ${input.name}`}`, description };
}

/**
 * Agents are read from versioned files; changes are proposals. Saving creates a Task in review:
 * an administrator approves it (done) or cancels it, and the change is applied through Git.
 */
export function registerAgentRoutes(server: FastifyInstance, options: {
  /** Active configuration root (central repository checkout or image). */
  root: () => string;
  catalog: () => SeedConfiguration;
  tasks: ReturnType<typeof openPersistence>['tasks'];
  authorize: (request: FastifyRequest, reply: FastifyReply) => Promise<TaskActor | undefined>;
  now: () => Date;
}): void {
  const route = (operation: (request: FastifyRequest, reply: FastifyReply, actor: TaskActor) => unknown) =>
    async (request: FastifyRequest, reply: FastifyReply) => {
      const actor = await options.authorize(request, reply);
      if (!actor) return;
      try { return await operation(request, reply, actor); }
      catch (error) {
        if (error instanceof TaskError) return reply.code(error.statusCode).send({ error: error.message });
        if (error instanceof z.ZodError) return reply.code(400).send({ error: 'Invalid request' });
        throw error;
      }
    };

  const find = (key: string) => {
    const agent = options.catalog().agents.find((entry) => entry.key === key);
    if (!agent) throw new TaskError(404, 'Agent not found');
    return agent;
  };

  server.get('/api/agents/:key', route(async (request) => {
    const agent = find(keyInput.parse(request.params).key);
    return { agent, instructions: body(await readFile(join(options.root(), 'agents', agent.key, 'AGENTS.md'), 'utf8')) };
  }));

  server.post('/api/agents/proposals', route((request, reply, actor) => {
    const input = proposalInput.parse(request.body);
    const catalog = options.catalog();
    const current = input.baseKey === undefined ? undefined : find(input.baseKey);
    if (current && current.key !== input.key) throw new TaskError(400, 'An agent key cannot change');
    if (!current && catalog.agents.some((agent) => agent.key === input.key)) throw new TaskError(409, 'An agent with this key already exists');
    if (input.reportsTo !== null && (input.reportsTo === input.key || !catalog.agents.some((agent) => agent.key === input.reportsTo))) {
      throw new TaskError(400, 'Unknown manager');
    }
    if (input.skills.some((key) => !catalog.skills.some((skill) => skill.key === key))) throw new TaskError(400, 'Unknown skill');
    const { title, description } = proposalTask(input, current);
    const task: Task = options.tasks.in(actor.organizationId).create({ title, description, projectKey: 'org', type: 'chore', department: 'str', status: 'in_review' }, actor, options.now());
    return reply.code(201).send({ task });
  }));
}
