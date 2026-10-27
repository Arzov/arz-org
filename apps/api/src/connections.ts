import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { RuntimeOption, RuntimeUsage } from '../../../packages/domain/src/runtimes.ts';
import { ConnectionError, type DeviceLogin } from '../../../packages/runner/src/device-login.ts';
import { GitHubError, type createGitHub } from '../../../packages/runner/src/github.ts';
import type { createOpenCodeCredentials } from '../../../packages/runner/src/opencode-auth.ts';

/** Runtime and connector services; each one is optional so tests and minimal installs can omit it. */
export interface Connections {
  catalog?: { options(): Promise<RuntimeOption[]>; invalidate(): void };
  codex?: DeviceLogin;
  github?: DeviceLogin;
  opencode?: Pick<ReturnType<typeof createOpenCodeCredentials>, 'list' | 'setApiKey' | 'remove'>;
  repositories?: Pick<ReturnType<typeof createGitHub>, 'repositories' | 'repository'> & Partial<Pick<ReturnType<typeof createGitHub>, 'linkedPullRequests'>>;
  usage?: { usage(refresh?: boolean): Promise<RuntimeUsage[]> };
}

const providerInput = z.strictObject({ provider: z.string().min(1).max(64) });
const keyInput = z.strictObject({ apiKey: z.string().min(1).max(512) });
const nameInput = z.strictObject({ name: z.string().min(1).max(128) });
type Authorize = (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;

export function registerConnectionRoutes(server: FastifyInstance, options: {
  connections?: Connections; authorizeAdmin: Authorize; authorizeUser: Authorize;
}): void {
  const connections = options.connections ?? {};
  function route<T>(authorize: Authorize, service: T | undefined, operation: (service: T, request: FastifyRequest) => Promise<unknown>) {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      if (!await authorize(request, reply)) return;
      if (!service) return reply.code(503).send({ error: 'Runtime connection unavailable' });
      try { return await operation(service, request); }
      catch (error) {
        if (error instanceof ConnectionError || error instanceof GitHubError) return reply.code(error.statusCode).send({ error: error.message });
        if (error instanceof z.ZodError) return reply.code(400).send({ error: 'Invalid request' });
        if (error instanceof Error && error.message === 'Invalid provider or API key') return reply.code(400).send({ error: error.message });
        throw error;
      }
    };
  }
  const changed = () => connections.catalog?.invalidate();

  server.addHook('onClose', async () => { connections.codex?.cancel(); connections.github?.cancel(); });
  server.get('/api/runtime/usage', route(options.authorizeAdmin, connections.usage, async (reader, request) =>
    ({ usage: await reader.usage((request.query as { refresh?: unknown }).refresh === 'true') })));
  server.get('/api/runtime/options', route(options.authorizeUser, connections.catalog, async (catalog) => ({ runtimes: await catalog.options() })));
  for (const name of ['codex', 'github'] as const) {
    const login = connections[name];
    server.get(`/api/runtime/${name}`, route(options.authorizeAdmin, login, async (service) => ({ status: await service.status() })));
    server.post(`/api/runtime/${name}/login`, route(options.authorizeAdmin, login, (service) => service.start()));
    server.post(`/api/runtime/${name}/login/cancel`, route(options.authorizeAdmin, login, async (service) => { service.cancel(); changed(); return { status: await service.status() }; }));
    server.post(`/api/runtime/${name}/logout`, route(options.authorizeAdmin, login, async (service) => { const status = await service.logout(); changed(); return { status }; }));
  }
  server.get('/api/runtime/opencode', route(options.authorizeAdmin, connections.opencode, async (credentials) => ({ providers: await credentials.list() })));
  server.put('/api/runtime/opencode/providers/:provider', route(options.authorizeAdmin, connections.opencode, async (credentials, request) => {
    await credentials.setApiKey(providerInput.parse(request.params).provider, keyInput.parse(request.body).apiKey);
    changed();
    return { providers: await credentials.list() };
  }));
  server.delete('/api/runtime/opencode/providers/:provider', route(options.authorizeAdmin, connections.opencode, async (credentials, request) => {
    await credentials.remove(providerInput.parse(request.params).provider);
    changed();
    return { providers: await credentials.list() };
  }));
  server.get('/api/repositories', route(options.authorizeUser, connections.repositories, async (github) => ({ repositories: await github.repositories() })));
  server.get('/api/repositories/:name', route(options.authorizeUser, connections.repositories, (github, request) => github.repository(nameInput.parse(request.params).name)));
}
