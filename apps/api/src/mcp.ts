import { createHash, randomBytes } from 'node:crypto';
import { rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { TASK_STATUSES, TaskError, isCalendarDate, type Task, type TaskActor } from '../../../packages/domain/src/tasks.ts';
import type { openPersistence } from '../../../packages/persistence/src/index.ts';
import { MCP_SERVER } from '../../../packages/runner/src/claude.ts';
import { GitHubError } from '../../../packages/runner/src/github.ts';
import type { Connections } from './connections.ts';
import type { RunContext } from './chat.ts';

type Tasks = ReturnType<typeof openPersistence>['tasks'];
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

/** Bearer tokens that exist only while one agent run is active. */
export function createRunTokens() {
  const active = new Map<string, TaskActor>();
  return {
    issue(actor: TaskActor) {
      const token = randomBytes(32).toString('base64url');
      active.set(digest(token), actor);
      return { token, revoke: () => { active.delete(digest(token)); } };
    },
    resolve: (token: string) => active.get(digest(token)),
  };
}
type RunTokens = ReturnType<typeof createRunTokens>;

/** Gives each run a private MCP config file pointing at this API with its own token. */
export function mcpRunContext(tokens: RunTokens, url: string): RunContext {
  return (run, actor) => {
    // Agents act for the human with collaborator authority: they never accept, cancel or reopen work.
    const { token, revoke } = tokens.issue({ id: actor.id, role: 'collaborator', organizationId: actor.organizationId, agentKey: run.agentKey });
    // Claude Code reads MCP servers from a file; Codex and OpenCode receive the token through their run environment.
    const path = run.harness === 'claude' ? join(tmpdir(), `arz-mcp-${run.runId}.json`) : undefined;
    if (path) writeFileSync(path, JSON.stringify({ mcpServers: { [MCP_SERVER]: { type: 'http', url, headers: { Authorization: `Bearer ${token}` } } } }), { mode: 0o600, flag: 'wx' });
    return { mcp: { url, token, claudeConfigPath: path }, release: () => { revoke(); if (path) rmSync(path, { force: true }); } };
  };
}

const text = (max: number) => z.string().trim().min(1).max(max);
const date = z.string().refine(isCalendarDate, 'Invalid date');
const editable = {
  description: z.string().max(8000).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(), targetDate: date.nullable().optional(),
  repositories: z.array(z.string().min(1).max(140)).max(20).optional().describe('Registered owner/name identities, for example Arzov/stg-api; unambiguous legacy short names are accepted'),
  labels: z.array(z.string()).max(20).optional().describe('Organization labels only (see list_labels); normalized and deduplicated. Only admins add labels, in the app.'),
  pullRequests: z.array(z.strictObject({ repository: z.string().min(1).max(140), number: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER) })).max(20).optional().describe('Explicit PR numbers in repositories attached to the task'),
};
const tools = {
  list_tasks: {
    description: 'List Arzov Org tasks, newest first. Filter by project key (three letters, e.g. ARZ; ORG for organization and app changes), status, exact normalized label or text.',
    input: z.strictObject({
      projectKey: z.string().optional(), status: z.enum(TASK_STATUSES).optional(),
      label: z.string().optional(),
      search: z.string().max(200).optional(), limit: z.number().int().min(1).max(100).optional(),
    }),
  },
  list_labels: { description: 'List the organization labels a task may carry. Only administrators add labels, in the app; you cannot create them.', input: z.strictObject({}) },
  get_task: { description: 'Read one task by identifier (for example ARZ-12), including its markdown description and checklist.', input: z.strictObject({ identifier: text(32) }) },
  create_task: {
    description: 'Create a task in Backlog. Only when the person asks you to create one or to work on something as a task; never for greetings, questions or conversation. Description is markdown with an Objective and a Tasks checklist.',
    input: z.strictObject({ title: text(180), projectKey: z.string(), ...editable }),
  },
  update_task: {
    description: 'Update a task (requires its current version). You may move status up to in_review; only a human administrator accepts or cancels.',
    input: z.strictObject({ identifier: text(32), version: z.number().int().min(1), title: text(180).optional(), status: z.enum(TASK_STATUSES).optional(), resolution: z.string().optional(), ...editable }),
  },
  list_repositories: { description: 'List the organization GitHub repositories (read-only).', input: z.strictObject({}) },
  get_repository: { description: 'Read one GitHub repository: metadata, README, branches and open pull requests (read-only).', input: z.strictObject({ name: text(100) }) },
} as const;
type ToolName = keyof typeof tools;
const summary = ({ id: _id, description: _description, createdBy: _by, ...task }: Task) => task;

export function registerMcpRoutes(server: FastifyInstance, options: { tasks: Tasks; repositories?: (userId: string) => Connections['repositories']; tokens: RunTokens; now: () => Date }): void {
  const { tasks, now } = options;
  const handlers: { [name in ToolName]: (input: z.infer<typeof tools[name]['input']>, actor: TaskActor) => unknown } = {
    list_tasks: ({ limit, ...query }, actor) => {
      const result = tasks.in(actor.organizationId).list({ ...query, limit: limit ?? 50, offset: 0 });
      return { total: result.total, tasks: result.tasks.map(summary) };
    },
    list_labels: (_input, actor) => ({ labels: tasks.in(actor.organizationId).labels.list() }),
    get_task: ({ identifier }, actor) => tasks.in(actor.organizationId).byIdentifier(identifier),
    create_task: (input, actor) => tasks.in(actor.organizationId).create(input, actor, now()),
    update_task: ({ identifier, ...patch }, actor) => { const scope = tasks.in(actor.organizationId); return scope.patch(scope.byIdentifier(identifier).id, patch, actor, now()); },
    list_repositories: (_input, actor) => github(actor).repositories(),
    get_repository: ({ name }, actor) => github(actor).repository(name),
  };
  // Agents read GitHub with the person's own login, so they see exactly what that person may see.
  function github(actor: TaskActor) {
    const repositories = options.repositories?.(actor.id);
    if (!repositories) throw new GitHubError(503, 'GitHub is not configured');
    return repositories;
  }

  server.get('/api/mcp', async (_request, reply) => reply.code(405).send({ error: 'Streaming is not supported' }));
  server.post('/api/mcp', { bodyLimit: 128 * 1024, config: { rateLimit: { max: 600, timeWindow: '1 minute' } } }, async (request, reply) => {
    if (!LOOPBACK.has(request.ip)) return reply.code(403).send({ error: 'Loopback only' });
    const header = request.headers.authorization;
    const actor = header?.startsWith('Bearer ') ? options.tokens.resolve(header.slice(7)) : undefined;
    if (!actor) return reply.code(401).send({ error: 'Authentication required' });
    const message = request.body as { id?: string | number; method?: unknown; params?: { name?: string; arguments?: unknown; protocolVersion?: string } } | unknown[];
    if (!message || typeof message !== 'object' || Array.isArray(message)) {
      return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } };
    }
    if (message.id === undefined) return reply.code(202).send();
    const respond = (result: unknown) => ({ jsonrpc: '2.0', id: message.id, result });
    const fail = (code: number, text: string) => ({ jsonrpc: '2.0', id: message.id, error: { code, message: text } });
    switch (message.method) {
      case 'initialize':
        return respond({ protocolVersion: message.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'arzov-org', version: '0.1.0' } });
      case 'ping':
        return respond({});
      case 'tools/list':
        return respond({ tools: Object.entries(tools).map(([name, tool]) => ({ name, description: tool.description, inputSchema: z.toJSONSchema(tool.input) })) });
      case 'tools/call': {
        const name = message.params?.name as ToolName;
        if (!Object.hasOwn(tools, name)) return fail(-32602, 'Unknown tool');
        const output = (data: unknown, isError = false) => respond({ content: [{ type: 'text', text: JSON.stringify(data) }], ...(isError ? { isError } : {}) });
        const input = tools[name].input.safeParse(message.params?.arguments ?? {});
        if (!input.success) return output({ error: 'Invalid arguments' }, true);
        try { return output(await handlers[name](input.data as never, actor)); }
        catch (error) {
          if (error instanceof TaskError || error instanceof GitHubError) return output({ error: error.message }, true);
          throw error;
        }
      }
      default:
        return fail(-32601, 'Method not found');
    }
  });
}
