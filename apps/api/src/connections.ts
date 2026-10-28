import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { RuntimeOption, RuntimeUsage } from '../../../packages/domain/src/runtimes.ts';
import { ConnectionError, type DeviceLogin } from '../../../packages/runner/src/device-login.ts';
import { GitHubError, type createGitHub, type createGitHubMembership } from '../../../packages/runner/src/github.ts';
import type { createOpenCodeCredentials } from '../../../packages/runner/src/opencode-auth.ts';
import { ClaudeAuthError, type ClaudeAuth } from '../../../packages/runner/src/claude-auth.ts';

/** One person's runtime and connector services; each one is optional so tests and minimal installs can omit it. */
export interface Connections {
  claude?: ClaudeAuth;
  catalog?: { options(): Promise<RuntimeOption[]>; invalidate(): void };
  codex?: DeviceLogin;
  github?: DeviceLogin;
  githubMembership?: ReturnType<typeof createGitHubMembership>;
  opencode?: Pick<ReturnType<typeof createOpenCodeCredentials>, 'list' | 'setApiKey' | 'remove'>;
  repositories?: Pick<ReturnType<typeof createGitHub>, 'repositories' | 'repository'> & Partial<Pick<ReturnType<typeof createGitHub>, 'linkedPullRequests'>>;
  usage?: { usage(refresh?: boolean): Promise<RuntimeUsage[]> };
}
/** Connections are personal: every signed-in user connects and uses their own subscriptions and GitHub. */
export type UserConnections = (userId: string) => Connections;

const providerInput = z.strictObject({ provider: z.string().min(1).max(64) });
const keyInput = z.strictObject({ apiKey: z.string().min(1).max(512) });
const nameInput = z.strictObject({ name: z.string().min(1).max(128) });
const codeInput = z.strictObject({ code: z.string().max(4096) });
type Authorize = (request: FastifyRequest, reply: FastifyReply) => Promise<{ id: string; organizationId?: string; role?: string } | undefined>;
type Service = keyof Connections;

export function registerConnectionRoutes(server: FastifyInstance, options: {
  connections?: UserConnections; authorize: Authorize;
  /** A message when the person may not read the organization's GitHub repositories, otherwise nothing. */
  githubBlock?: (actor: { id: string; organizationId?: string }) => Promise<string | undefined>;
  /** A message when the person may not start their personal GitHub sign-in yet, otherwise nothing. */
  githubLoginBlock?: (actor: { id: string; organizationId?: string; role?: string }) => string | undefined;
}): void {
  // Everyone whose services were used, so shutdown can stop their pending logins.
  const used = new Set<Connections>();
  function route<K extends Service>(name: K, operation: (service: NonNullable<Connections[K]>, request: FastifyRequest, mine: Connections) => Promise<unknown>) {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      const user = await options.authorize(request, reply);
      if (!user) return;
      const mine = options.connections?.(user.id);
      const service = mine?.[name];
      if (!mine || !service) return reply.code(503).send({ error: 'Runtime connection unavailable' });
      used.add(mine);
      try { return await operation(service as NonNullable<Connections[K]>, request, mine); }
      catch (error) {
        if (error instanceof ConnectionError || error instanceof GitHubError || error instanceof ClaudeAuthError) return reply.code(error.statusCode).send({ error: error.message });
        if (error instanceof z.ZodError) return reply.code(400).send({ error: 'Invalid request' });
        if (error instanceof Error && error.message === 'Invalid provider or API key') return reply.code(400).send({ error: error.message });
        throw error;
      }
    };
  }
  const changed = (mine: Connections) => mine.catalog?.invalidate();

  server.addHook('onClose', async () => { for (const mine of used) { mine.claude?.cancel(); mine.codex?.cancel(); mine.github?.cancel(); } });
  server.get('/api/runtime/claude', route('claude', async (auth) => ({ status: await auth.status() })));
  server.post('/api/runtime/claude/login', route('claude', (auth) => auth.startLogin()));
  server.post('/api/runtime/claude/login/code', route('claude', async (auth, request, mine) => { const status = await auth.submitCode(codeInput.parse(request.body).code); changed(mine); return { status }; }));
  server.post('/api/runtime/claude/login/cancel', route('claude', async (auth) => { auth.cancel(); return { status: await auth.status() }; }));
  server.post('/api/runtime/claude/logout', route('claude', async (auth, _request, mine) => { const status = await auth.logout(); changed(mine); return { status }; }));
  server.get('/api/runtime/usage', route('usage', async (reader, request) =>
    ({ usage: await reader.usage((request.query as { refresh?: unknown }).refresh === 'true') })));
  server.get('/api/runtime/options', route('catalog', async (catalog) => ({ runtimes: await catalog.options() })));
  for (const name of ['codex', 'github'] as const) {
    server.get(`/api/runtime/${name}`, route(name, async (service) => ({ status: await service.status() })));
    const start = route(name, (service) => service.start());
    // Members connect their own GitHub only after an admin has linked the organization's.
    server.post(`/api/runtime/${name}/login`, name !== 'github' ? start : async (request, reply) => {
      const user = await options.authorize(request, reply);
      if (!user) return;
      const message = options.githubLoginBlock?.(user);
      return message ? reply.code(409).send({ error: message }) : start(request, reply);
    });
    server.post(`/api/runtime/${name}/login/cancel`, route(name, async (service, _request, mine) => { service.cancel(); changed(mine); return { status: await service.status() }; }));
    server.post(`/api/runtime/${name}/logout`, route(name, async (service, _request, mine) => { const status = await service.logout(); changed(mine); return { status }; }));
  }
  server.get('/api/runtime/opencode', route('opencode', async (credentials) => ({ providers: await credentials.list() })));
  server.put('/api/runtime/opencode/providers/:provider', route('opencode', async (credentials, request, mine) => {
    await credentials.setApiKey(providerInput.parse(request.params).provider, keyInput.parse(request.body).apiKey);
    changed(mine);
    return { providers: await credentials.list() };
  }));
  server.delete('/api/runtime/opencode/providers/:provider', route('opencode', async (credentials, request, mine) => {
    await credentials.remove(providerInput.parse(request.params).provider);
    changed(mine);
    return { providers: await credentials.list() };
  }));
  // Repositories are the linked GitHub organization's: members outside it, or without GitHub, are blocked.
  const blocked = (handler: (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>) => async (request: FastifyRequest, reply: FastifyReply) => {
    const user = await options.authorize(request, reply);
    if (!user) return;
    const message = await options.githubBlock?.(user);
    if (message) return reply.code(403).send({ error: message });
    return handler(request, reply);
  };
  server.get('/api/repositories', blocked(route('repositories', async (github) => ({ repositories: await github.repositories() }))));
  server.get('/api/repositories/:name', blocked(route('repositories', (github, request) => github.repository(nameInput.parse(request.params).name))));
}
