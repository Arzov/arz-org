import { createHash, randomBytes } from 'node:crypto';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { hashPassword } from 'better-auth/crypto';
import { z } from 'zod';
import { loadReconciliations } from '../../../packages/configuration/src/reconciliation.ts';
import { openPersistence, schema } from '../../../packages/persistence/src/index.ts';
import { createCredentialLock } from './credential-lock.ts';
import type { AgentRunner } from '../../../packages/runner/src/claude.ts';
import { registerChatRoutes } from './chat.ts';
import { createRunTokens, mcpRunContext, registerMcpRoutes } from './mcp.ts';
import { registerConnectionRoutes, type UserConnections } from './connections.ts';
import { registerTaskRoutes } from './tasks.ts';
import { registerAgentRoutes } from './agents.ts';
import { openOrganization, type OrganizationOptions } from './organization.ts';

export interface AppOptions {
  databasePath: string;
  configRoot: string;
  baseUrl: string;
  authSecret: string;
  bootstrapEmail?: string;
  bootstrapPasswordFile: string;
  now?: () => Date;
  /** Absent: chat history stays readable, but new agent runs answer 503. */
  agentRunner?: AgentRunner;
  /** Each person's Claude, Codex and GitHub logins, OpenCode credentials, runtime catalog, usage and GitHub access. Absent: 503. */
  connections?: UserConnections;
  /** Each person's runtime environment for agent runs, and paths their agents must not read. */
  environment?: (userId: string) => { env: Record<string, string>; deniedPaths: string[] };
  /** Called once with the bootstrap administrator's id, to hand over logins from a former shared installation. */
  adoptSharedLogins?: (adminId: string) => Promise<unknown>;
  /** URL agents use to reach this API's MCP endpoint from inside the runtime. */
  mcpUrl?: string;
  /** Central organization repository. Absent: configuration comes only from `configRoot` and sync answers 503. */
  organization?: OrganizationOptions;
}

const email = z.email().max(254).transform((value) => value.toLowerCase());
const password = z.string().min(12).max(128);
const signInInput = z.strictObject({ email, password: z.string().min(1).max(128) });
const passwordInput = z.strictObject({ currentPassword: z.string().min(1).max(128), newPassword: password });
const invitationInput = z.strictObject({ email, name: z.string().trim().min(1).max(120) });
const acceptInput = z.strictObject({ token: z.string().min(32).max(256), password });
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

function fail(reply: FastifyReply, status: number, error: string) {
  return reply.code(status).send({ error });
}

/** Forward only authentication inputs, never Host or proxy identity headers. */
function authHeaders(request: FastifyRequest): Headers {
  const headers = new Headers();
  if (request.headers.cookie) headers.set('cookie', request.headers.cookie);
  if (request.headers.origin) headers.set('origin', request.headers.origin);
  return headers;
}

function copyCookies(response: Response, reply: FastifyReply): void {
  const cookies = response.headers.getSetCookie();
  if (cookies.length) reply.header('set-cookie', cookies);
}

export async function createApp(options: AppOptions): Promise<FastifyInstance> {
  const base = new URL(options.baseUrl);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.pathname !== '/' || base.search || base.hash) {
    throw new Error('ARZ_BASE_URL must be an HTTP(S) origin without credentials, path, query or fragment.');
  }
  if (options.authSecret.length < 32) throw new Error('A persistent authentication secret of at least 32 characters is required.');
  const bootstrapEmail = email.parse(options.bootstrapEmail ?? 'admin@arzov.local');
  const organization = await openOrganization(options.configRoot, options.organization);
  const reconciliations = await loadReconciliations(options.configRoot);
  const now = options.now ?? (() => new Date());
  const persistence = openPersistence(options.databasePath);
  let app: FastifyInstance | undefined;
  try {
    const { checkout } = organization;
    const configuration = checkout?.configuration ?? organization.image;
    let initialized: boolean;
    // Repository revisions were approved through pull requests: any valid one applies.
    if (checkout) initialized = persistence.applyRepositoryConfiguration(checkout.configuration, checkout.commit, now()) || persistence.assertSnapshot(configuration);
    // The image gate only guards image-sourced snapshots; a synced snapshot is kept until the checkout is usable again.
    else if (persistence.sourceCommit() !== null) initialized = true;
    else {
      persistence.reconcileConfiguration(configuration, reconciliations);
      initialized = persistence.assertSnapshot(configuration);
    }
    if (!initialized) {
      const temporaryPassword = randomBytes(32).toString('base64url');
      const hash = await hashPassword(temporaryPassword);
      persistence.initialize(configuration, bootstrapEmail, hash, options.bootstrapPasswordFile, temporaryPassword, checkout?.commit ?? null);
    }
    persistence.tasks.initializeCatalog();
    const admin = persistence.findUser(bootstrapEmail);
    if (admin) await options.adoptSharedLogins?.(admin.id);

    const auth = betterAuth({
      appName: 'Arzov Control',
      baseURL: base.origin,
      basePath: '/api/auth',
      secret: options.authSecret,
      database: drizzleAdapter(persistence.db, { provider: 'sqlite', schema }),
      emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12, maxPasswordLength: 128 },
      trustedOrigins: [base.origin],
      user: {
        additionalFields: {
          role: { type: 'string', required: true, defaultValue: 'collaborator', input: false },
          mustChangePassword: { type: 'boolean', required: true, defaultValue: false, input: false },
        },
      },
      session: { expiresIn: 60 * 60 * 24, cookieCache: { enabled: false } },
      advanced: {
        useSecureCookies: base.protocol === 'https:',
        defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', secure: base.protocol === 'https:' },
        ipAddress: { disableIpTracking: true },
      },
      logger: { disabled: true },
    });
    // Fail startup rather than deferring invalid auth configuration to a login request.
    await auth.$context;
    app = Fastify({ logger: false, trustProxy: false, bodyLimit: 16 * 1024 });
    const server = app;
    // One shared fence for verification/session issuance and password rotation.
    // Only one backend process/application instance may access this database.
    const credentialLock = createCredentialLock();
    server.addHook('onClose', async () => { persistence.close(); });
    server.addHook('onRequest', async (request, reply) => {
      reply.header('cache-control', 'no-store');
      reply.header('x-content-type-options', 'nosniff');
      reply.header('x-frame-options', 'DENY');
      reply.header('referrer-policy', 'no-referrer');
      reply.header('permissions-policy', 'camera=(), microphone=(), geolocation=()');
      reply.header('content-security-policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'");
      if (base.protocol === 'https:') reply.header('strict-transport-security', 'max-age=31536000');
      // The MCP endpoint is bearer-authenticated and cookie-free, so browser same-origin rules do not apply.
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && request.headers.origin !== base.origin && request.url !== '/api/mcp') {
        return fail(reply, 403, 'Same-origin request required');
      }
    });
    await server.register(rateLimit, { global: true, max: 100, timeWindow: '1 minute' });
    server.setErrorHandler((error, _request, reply) => {
      const code = error instanceof Error && 'statusCode' in error && typeof error.statusCode === 'number' ? error.statusCode : 500;
      const status = code === 429 ? 429 : code >= 400 && code < 500 ? 400 : 500;
      return fail(reply, status, status === 500 ? 'Request failed' : status === 429 ? 'Too many requests' : 'Invalid request');
    });

    function publicUser(user: NonNullable<ReturnType<typeof persistence.findUserById>>) {
      return { id: user.id, email: user.email, name: user.name, role: user.role, mustChangePassword: user.mustChangePassword };
    }

    async function authorize(request: FastifyRequest, reply: FastifyReply, rotated = false, admin = false) {
      const session = await auth.api.getSession({ headers: authHeaders(request) });
      const user = session ? persistence.findUserById(session.user.id) : undefined;
      if (!user) { fail(reply, 401, 'Authentication required'); return; }
      if ((rotated && user.mustChangePassword) || (admin && user.role !== 'admin')) {
        fail(reply, 403, 'Access forbidden'); return;
      }
      return user;
    }

    registerTaskRoutes(server, {
      tasks: persistence.tasks, authorize: (request, reply) => authorize(request, reply, true), now, catalog: () => persistence.catalog(),
      github: (userId) => {
        const repositories = options.connections?.(userId).repositories;
        return repositories?.linkedPullRequests ? { linkedPullRequests: repositories.linkedPullRequests } : undefined;
      },
    });
    registerAgentRoutes(server, { root: organization.root, catalog: () => persistence.catalog(), tasks: persistence.tasks, authorize: (request, reply) => authorize(request, reply, true), now });
    registerConnectionRoutes(server, { connections: options.connections, authorize: (request, reply) => authorize(request, reply, true) });
    const runTokens = createRunTokens();
    registerMcpRoutes(server, { tasks: persistence.tasks, repositories: (userId) => options.connections?.(userId).repositories, tokens: runTokens, now });
    registerChatRoutes(server, { persistence, runContext: mcpRunContext(runTokens, options.mcpUrl ?? `${base.origin}/api/mcp`), runner: options.agentRunner, prompts: () => { const prompts = organization.prompts(); return { ceo: { system: prompts.ceo, subagents: { worker: prompts.worker } } }; }, cwd: organization.root, environment: options.environment, authorize: (request, reply) => authorize(request, reply, true), now });
    organization.register(server, { persistence, now, authorizeUser: (request, reply) => authorize(request, reply, true), authorizeAdmin: (request, reply) => authorize(request, reply, true, true) });
    server.get('/api/health', async () => ({ status: 'ok' }));
    const sessionHandler = async (request: FastifyRequest, reply: FastifyReply) => {
      const user = await authorize(request, reply);
      if (user) return { user: publicUser(user) };
    };
    server.get('/api/session', sessionHandler);
    server.get('/api/auth/get-session', sessionHandler);

    server.post('/api/auth/sign-in/email', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (request, reply) => {
      const input = signInInput.safeParse(request.body);
      if (!input.success) return fail(reply, 400, 'Invalid request');
      return credentialLock.run(input.data.email, async () => {
        const response = await auth.api.signInEmail({ headers: authHeaders(request), body: input.data, asResponse: true });
        if (!response.ok) return fail(reply, response.status === 429 ? 429 : 401, 'Authentication failed');
        copyCookies(response, reply);
        return { success: true };
      });
    });
    server.post('/api/auth/sign-out', async (request, reply) => {
      const input = z.strictObject({}).safeParse(request.body ?? {});
      if (!input.success) return fail(reply, 400, 'Invalid request');
      const response = await auth.api.signOut({ headers: authHeaders(request), asResponse: true });
      if (!response.ok) return fail(reply, 401, 'Authentication failed');
      copyCookies(response, reply);
      return { success: true };
    });
    // Never expose the general Better Auth router: only the three routes above are public.
    server.all('/api/auth/*', async (_request, reply) => fail(reply, 403, 'Authentication operation forbidden'));

    server.post('/api/account/password', async (request, reply) => {
      const user = await authorize(request, reply);
      if (!user) return;
      const input = passwordInput.safeParse(request.body);
      if (!input.success) return fail(reply, 400, 'Password must contain 12–128 characters');
      return credentialLock.run(user.email, async () => {
        // The cookie may have been revoked while this rotation waited for the fence.
        if (!await authorize(request, reply)) return;
        // Better Auth hashes NFKC-normalized passwords; raw inequality is insufficient.
        if (input.data.currentPassword.normalize('NFKC') === input.data.newPassword.normalize('NFKC')) {
          return fail(reply, 400, 'Choose a different password');
        }
        const response = await auth.api.changePassword({
          headers: authHeaders(request), body: { ...input.data, revokeOtherSessions: true }, asResponse: true,
        });
        if (!response.ok) return fail(reply, 400, 'Password change failed');
        persistence.finishPasswordRotation(user.id);
        copyCookies(response, reply);
        return { success: true };
      });
    });
    server.get('/api/catalog', async (request, reply) => {
      if (!await authorize(request, reply, true)) return;
      return persistence.catalog();
    });
    server.post('/api/organizations', async (_request, reply) => fail(reply, 403, 'Additional organizations are disabled'));
    server.post('/api/invitations', async (request, reply) => {
      const user = await authorize(request, reply, true, true);
      if (!user) return;
      const input = invitationInput.safeParse(request.body);
      if (!input.success) return fail(reply, 400, 'Invalid invitation');
      const invitationToken = randomBytes(32).toString('base64url');
      const expiresAt = new Date(now().getTime() + 24 * 60 * 60 * 1000);
      if (!persistence.issueInvitation(input.data.email, input.data.name, digest(invitationToken), expiresAt, user.id)) {
        return fail(reply, 400, 'Cannot invite an existing user');
      }
      return reply.code(201).send({ invitationToken, expiresAt: expiresAt.toISOString() });
    });
    server.post('/api/invitations/accept', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
      const input = acceptInput.safeParse(request.body);
      if (!input.success) return fail(reply, 400, 'Invalid invitation or password');
      // Hash before claiming. A failed hash or weak password must not consume the invitation.
      const hash = await hashPassword(input.data.password);
      if (!persistence.acceptInvitation(digest(input.data.token), hash, now())) {
        return fail(reply, 400, 'Invalid or expired invitation');
      }
      return reply.code(201).send({ success: true });
    });
    return server;
  } catch (error) {
    if (app) await app.close();
    else persistence.close();
    throw error;
  }
}
