import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { ClaudeAuthError, type ClaudeAuth } from '../../../packages/runner/src/claude-auth.ts';

const codeInput = z.strictObject({ code: z.string().max(4096) });

/** Administrator-only Claude Code login; the authorization code is passed to the CLI and never stored. */
export function registerRuntimeRoutes(server: FastifyInstance, options: {
  auth?: ClaudeAuth;
  authorize: (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
}): void {
  const route = (operation: (auth: ClaudeAuth, request: FastifyRequest) => Promise<unknown>) =>
    async (request: FastifyRequest, reply: FastifyReply) => {
      if (!await options.authorize(request, reply)) return;
      if (!options.auth) return reply.code(503).send({ error: 'Agent runtime unavailable' });
      try { return await operation(options.auth, request); }
      catch (error) {
        if (error instanceof ClaudeAuthError) return reply.code(error.statusCode).send({ error: error.message });
        if (error instanceof z.ZodError) return reply.code(400).send({ error: 'Invalid request' });
        throw error;
      }
    };

  // Never leave an orphaned login process waiting for a code after shutdown.
  server.addHook('onClose', async () => { options.auth?.cancel(); });
  server.get('/api/runtime/claude', route(async (auth) => ({ status: await auth.status() })));
  server.post('/api/runtime/claude/login', route((auth) => auth.startLogin()));
  server.post('/api/runtime/claude/login/code', route(async (auth, request) => ({ status: await auth.submitCode(codeInput.parse(request.body).code) })));
  server.post('/api/runtime/claude/login/cancel', route(async (auth) => { auth.cancel(); return { status: await auth.status() }; }));
  server.post('/api/runtime/claude/logout', route(async (auth) => ({ status: await auth.logout() })));
}
