import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { type openPersistence } from '../../../packages/persistence/src/index.ts';
import type { createPublisher } from '../../../packages/runner/src/publisher.ts';

type Persistence = Awaited<ReturnType<typeof openPersistence>>;
export type Publisher = ReturnType<typeof createPublisher>;
type Owner = { id: string; instanceOwner: boolean };

const input = z.strictObject({
  mode: z.enum(['off', 'cloudflare', 'ngrok']),
  // A pasted address (https://zorg.example.com/) is accepted: only the hostname is kept.
  hostname: z.string().trim().transform(value => value.toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/\.$/, ''))
    .pipe(z.string().regex(/^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/)).nullable().optional(),
  secret: z.string().max(512).optional(),
});

/** Publishing is a server-wide matter, so only the instance owner may read or change it. */
export function registerPublicationRoutes(server: FastifyInstance, options: {
  persistence: Persistence; publisher?: Publisher; now: () => Date;
  authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<Owner | undefined>;
}): void {
  const { persistence, publisher, now } = options;
  const fail = (reply: FastifyReply, status: number, error: string, extra: object = {}) => reply.code(status).send({ error, ...extra });
  const view = async (publishing: Publisher, user: Owner) => ({
    ...await persistence.security.publication.get(), status: publishing.status(), secrets: { cloudflare: await publishing.hasSecret('cloudflare'), ngrok: await publishing.hasSecret('ngrok') },
    // Two-step verification is recommended on a public server, never required: the page warns with these numbers.
    mfa: { you: await persistence.security.mfa.enabled(user.id), missing: await persistence.security.mfa.missing() },
    // What the tunnel's route must point at.
    origin: publishing.origin,
  });
  async function owner(request: FastifyRequest, reply: FastifyReply) {
    const user = await options.authenticate(request, reply);
    if (!user) return;
    if (!user.instanceOwner) { fail(reply, 403, 'Access forbidden'); return; }
    if (!publisher) { fail(reply, 503, 'Publishing is unavailable on this server'); return; }
    return { user, publisher };
  }

  server.get('/api/publication', async (request, reply) => {
    const context = await owner(request, reply);
    return context && view(context.publisher, context.user);
  });

  server.put('/api/publication', async (request, reply) => {
    const context = await owner(request, reply);
    if (!context) return;
    const parsed = input.safeParse(request.body);
    if (!parsed.success) return fail(reply, 400, 'Invalid publication settings');
    const { mode, secret } = parsed.data;
    const hostname = mode === 'off' ? null : parsed.data.hostname ?? null;
    if (secret && mode !== 'off') {
      try { await context.publisher.saveSecret(mode, secret); }
      catch (error) { return fail(reply, 400, error instanceof Error ? error.message : 'Invalid key or token'); }
    }
    const status = await context.publisher.apply({ mode, hostname });
    // What is recorded is what is actually running: a failed start leaves publishing off.
    await persistence.security.publication.set({ mode: status.state === 'error' ? 'off' : mode, hostname: status.state === 'error' ? null : hostname }, context.user.id, now());
    if (status.state === 'error') return fail(reply, 502, status.error ?? 'Publishing failed', { status });
    return view(context.publisher, context.user);
  });
}
