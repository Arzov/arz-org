import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { CHAT_MODELS, type ChatModel } from '../../../packages/domain/src/chat.ts';
import { inheritRuntimeSelection } from '../../../packages/domain/src/runtime-selection.ts';
import { TaskError, type TaskActor } from '../../../packages/domain/src/tasks.ts';
import type { openPersistence } from '../../../packages/persistence/src/index.ts';
import type { BegunRun } from '../../../packages/persistence/src/chat.ts';
import { buildClaudeInvocation, type AgentRunner, type ClaudeEvent } from '../../../packages/runner/src/claude.ts';

const sessionInput = z.strictObject({ agentKey: z.string().min(1).max(64), model: z.enum(CHAT_MODELS) });
const messageInput = z.strictObject({ body: z.string().trim().min(1).max(8000), model: z.enum(CHAT_MODELS) });
const idInput = z.strictObject({ id: z.string().min(1).max(128) });
// Claude Code logins in the container are shared; the reference names the source, never a credential.
const ACCOUNT_REF = 'container-claude-login';

type Persistence = ReturnType<typeof openPersistence>;
export type ChatActor = TaskActor & { email: string };
/** Extra CLI wiring for one run (for example its MCP configuration) and its cleanup. */
export type RunContext = (run: BegunRun, actor: ChatActor) => { mcpConfigPath?: string; release: () => void };

export function registerChatRoutes(server: FastifyInstance, options: {
  persistence: Persistence;
  runner?: AgentRunner;
  /** Instructions for each primary agent; subagents only appear inside a primary agent's run. */
  prompts: Record<string, { system: string; subagents: Record<string, string> }>;
  runContext?: RunContext;
  cwd: string;
  authorize: (request: FastifyRequest, reply: FastifyReply) => Promise<ChatActor | undefined>;
  now: () => Date;
}): void {
  const { persistence, now } = options;
  persistence.chat.failInterrupted(now());
  const route = (operation: (request: FastifyRequest, reply: FastifyReply, actor: ChatActor) => unknown) =>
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

  function primaryAgent(key: string) {
    const agent = persistence.catalog().agents.find((entry) => entry.key === key);
    if (!agent || agent.reportsTo || !options.prompts[key]) throw new TaskError(400, 'Only primary agents can be selected');
  }

  async function execute(run: BegunRun, model: ChatModel, prompt: string, actor: ChatActor, runner: AgentRunner) {
    const { chat } = persistence;
    const prompts = options.prompts[run.agentKey]!;
    let resultError: string | null = null;
    const onEvent = (event: ClaudeEvent) => {
      if (event.kind === 'session') chat.markSessionStarted(run.sessionId);
      else if (event.kind === 'text') chat.append(run.sessionId, event.agent, event.text, run.runId, null, now());
      else if (event.kind === 'delegation-started' && prompts.subagents[event.agentType]) {
        const inherited = inheritRuntimeSelection({ harness: 'claude', model, accountRef: ACCOUNT_REF, conversationId: run.sessionId }, ['claude']);
        chat.startDelegation(run, { ref: event.ref, agentKey: event.agentType, description: event.description, model: inherited.model, origin: inherited.origin, now: now() });
      } else if (event.kind === 'delegation-finished') chat.finishDelegation(run.runId, event.ref, event.succeeded, now());
      else if (event.kind === 'result') resultError = event.isError ? event.text || 'Claude Code reported an error' : null;
    };
    const context = options.runContext?.(run, actor);
    try {
      const invocation = buildClaudeInvocation({
        model, sessionId: run.claudeSessionId, resume: run.resume, cwd: options.cwd,
        ceoPrompt: prompts.system, workerPrompt: prompts.subagents.worker!, mcpConfigPath: context?.mcpConfigPath,
      });
      const outcome = await runner.run({ invocation, prompt, onEvent });
      chat.finish(run.runId, resultError ?? outcome.failure, now());
    } catch {
      // Persistence may already be closed during shutdown; startup then marks the run interrupted.
      try { chat.finish(run.runId, 'Agent run failed unexpectedly', now()); } catch { /* see above */ }
    } finally { context?.release(); }
  }

  server.get('/api/chat/sessions', route((_request, _reply, actor) => ({ sessions: persistence.chat.list(actor.id) })));
  server.post('/api/chat/sessions', route((request, reply, actor) => {
    const input = sessionInput.parse(request.body);
    primaryAgent(input.agentKey);
    return reply.code(201).send({ session: persistence.chat.create({ ...input, ownerId: actor.id, now: now() }) });
  }));
  server.get('/api/chat/sessions/:id', route((request, _reply, actor) => persistence.chat.thread(idInput.parse(request.params).id, actor.id)));
  server.post('/api/chat/sessions/:id/messages', route((request, reply, actor) => {
    const { id } = idInput.parse(request.params);
    const input = messageInput.parse(request.body);
    persistence.chat.thread(id, actor.id);
    if (!options.runner) return reply.code(503).send({ error: 'Agent runtime unavailable' });
    const run = persistence.chat.begin({ id, model: input.model, actorId: actor.id, body: input.body, now: now() });
    void execute(run, input.model, `Message from ${actor.email}:\n${input.body}`, actor, options.runner);
    return reply.code(202).send({ thread: persistence.chat.thread(id, actor.id) });
  }));
}
