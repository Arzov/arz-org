import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { CHAT_MODELS } from '../../../packages/domain/src/chat.ts';
import { inheritRuntimeSelection } from '../../../packages/domain/src/runtime-selection.ts';
import { TaskError, type Task, type TaskActor } from '../../../packages/domain/src/tasks.ts';
import type { openPersistence } from '../../../packages/persistence/src/index.ts';
import type { BegunRun } from '../../../packages/persistence/src/chat.ts';
import { buildClaudeInvocation, type AgentRunner, type ClaudeEvent } from '../../../packages/runner/src/claude.ts';

const messageInput = z.strictObject({ body: z.string().trim().min(1).max(8000), model: z.enum(CHAT_MODELS) });
const idInput = z.strictObject({ id: z.string().min(1).max(128) });
// Claude Code logins in the container are shared; the reference names the source, never a credential.
const ACCOUNT_REF = 'container-claude-login';

type Persistence = ReturnType<typeof openPersistence>;

function taskPrompt(task: Task, author: string, body: string, includeTask: boolean): string {
  const context = includeTask
    ? `Arzov Control task ${task.identifier} (project ${task.projectKey}, status ${task.status})\nTitle: ${task.title}\nDescription:\n${task.description || '(none)'}\n\n`
    : '';
  return `${context}Message from ${author}:\n${body}`;
}

export function registerChatRoutes(server: FastifyInstance, options: {
  persistence: Persistence;
  runner?: AgentRunner;
  prompts: { ceo: string; worker: string };
  cwd: string;
  authorize: (request: FastifyRequest, reply: FastifyReply) => Promise<(TaskActor & { email: string }) | undefined>;
  now: () => Date;
}): void {
  const { persistence, now } = options;
  persistence.chat.failInterrupted(now());
  const route = (operation: (request: FastifyRequest, reply: FastifyReply, actor: TaskActor & { email: string }) => unknown) =>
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

  async function execute(run: BegunRun, model: typeof CHAT_MODELS[number], prompt: string, runner: AgentRunner) {
    const { chat } = persistence;
    let resultError: string | null = null;
    const onEvent = (event: ClaudeEvent) => {
      if (event.kind === 'session') chat.markSessionStarted(run.conversationId);
      else if (event.kind === 'text') chat.append(run.conversationId, event.agent, event.text, run.runId, null, now());
      else if (event.kind === 'delegation-started' && event.agentType === 'worker') {
        const inherited = inheritRuntimeSelection({ harness: 'claude', model, accountRef: ACCOUNT_REF, conversationId: run.conversationId }, ['claude']);
        chat.startDelegation(run, { ref: event.ref, description: event.description, model: inherited.model, origin: inherited.origin, now: now() });
      } else if (event.kind === 'delegation-finished') chat.finishDelegation(run.runId, event.ref, event.succeeded, now());
      else if (event.kind === 'result') resultError = event.isError ? event.text || 'Claude Code reported an error' : null;
    };
    try {
      const invocation = buildClaudeInvocation({ model, sessionId: run.sessionId, resume: run.resume, cwd: options.cwd, ceoPrompt: options.prompts.ceo, workerPrompt: options.prompts.worker });
      const outcome = await runner.run({ invocation, prompt, onEvent });
      chat.finish(run.runId, resultError ?? outcome.failure, now());
    } catch {
      // Persistence may already be closed during shutdown; startup then marks the run interrupted.
      try { chat.finish(run.runId, 'Agent run failed unexpectedly', now()); } catch { /* see above */ }
    }
  }

  server.get('/api/tasks/:id/chat', route((request) => {
    const { id } = idInput.parse(request.params);
    persistence.tasks.get(id);
    return persistence.chat.thread(id);
  }));
  server.post('/api/tasks/:id/chat', route((request, reply, actor) => {
    const { id } = idInput.parse(request.params);
    const input = messageInput.parse(request.body);
    const task = persistence.tasks.get(id);
    if (!options.runner) return reply.code(503).send({ error: 'Agent runtime unavailable' });
    const run = persistence.chat.begin({ taskId: id, model: input.model, actorId: actor.id, body: input.body, now: now() });
    void execute(run, input.model, taskPrompt(task, actor.email, input.body, !run.resume), options.runner);
    return reply.code(202).send({ thread: persistence.chat.thread(id) });
  }));
}
