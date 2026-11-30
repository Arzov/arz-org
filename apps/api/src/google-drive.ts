import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { openPersistence } from '../../../packages/persistence/src/index.ts';
import { createSealer } from './sealer.ts';

type Persistence = Awaited<ReturnType<typeof openPersistence>>;

const AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const REVOKE = 'https://oauth2.googleapis.com/revoke';
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
const SCOPES = ['openid', 'email', DRIVE_SCOPE];
const STATE_TTL = 10 * 60 * 1000;
const CLIENT_ID = /^[A-Za-z0-9._-]{8,200}\.apps\.googleusercontent\.com$/;

export class GoogleDriveError extends Error {
  constructor(readonly statusCode: number, message: string) { super(message); }
}

/** `instanceOwner`: the owner of the whole instance, the only one who sets the Google OAuth client (a server-wide setting, like publishing). */
export interface GoogleDriveActor { id: string; organizationId: string; role: string; instanceOwner?: boolean }

/**
 * Each organization brings its own Google OAuth client, so Zorg ships no Google credentials and ties nobody to a Google project.
 * An operator may set one instance-wide default in the environment; an organization's own client always wins. Connections are
 * personal: each person authorizes with their own Google account, so Google decides what they can see and change.
 */
export function createGoogleDrive(options: {
  persistence: Persistence; authSecret: string; baseUrl: string; now: () => Date;
  /** Every address this server is reachable at (its base URL and a running publication); a sign-in may only return to one of these. */
  origins?: () => string[];
  instanceClient?: { clientId?: string; clientSecret?: string };
  fetch?: typeof fetch;
}) {
  const store = options.persistence.googleDrive;
  const { seal, open } = createSealer(options.authSecret, 'zorg-google-drive');
  const call = options.fetch ?? fetch;
  const baseOrigin = new URL(options.baseUrl).origin;
  const redirectFor = (origin: string) => `${origin}/api/connections/google-drive/callback`;
  /** The address the person is using, only when this server is known to answer there; any other value falls back to the base URL. */
  const resolveOrigin = (candidate?: string) => {
    if (!candidate) return baseOrigin;
    return [baseOrigin, ...options.origins?.() ?? []].find((origin) => origin === candidate) ?? baseOrigin;
  };
  const pending = new Map<string, { organizationId: string; userId: string; verifier: string; origin: string; expires: number }>();
  const tokens = new Map<string, { token: string; expires: number }>();
  const key = (organizationId: string, userId: string) => `${organizationId}:${userId}`;
  const instance = options.instanceClient?.clientId && options.instanceClient.clientSecret ? { clientId: options.instanceClient.clientId, clientSecret: options.instanceClient.clientSecret } : undefined;

  async function resolveClient(organizationId: string) {
    const row = await store.client(organizationId);
    if (row) return { clientId: row.clientId, clientSecret: open(row.clientSecretSealed), source: 'organization' as const, updatedAt: row.updatedAt };
    return instance ? { ...instance, source: 'instance' as const, updatedAt: null } : undefined;
  }
  const form = (values: Record<string, string>) => new URLSearchParams(values);
  async function token(values: Record<string, string>): Promise<{ ok: boolean; body: Record<string, unknown> }> {
    const response = await call(TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form(values) });
    return { ok: response.ok, body: await response.json().catch(() => ({})) as Record<string, unknown> };
  }
  const needOwner = (actor: GoogleDriveActor) => { if (!actor.instanceOwner) throw new GoogleDriveError(403, 'Only the owner of this instance can change the Google OAuth client'); };

  return {
    resolveOrigin,
    redirectFor,
    /** What the person sees about Drive here; the instance owner also gets what they need to set the client up. */
    async status(actor: GoogleDriveActor, origin?: string) {
      const redirectUri = redirectFor(resolveOrigin(origin));
      const client = await resolveClient(actor.organizationId);
      const connection = await store.connection(actor.organizationId, actor.id);
      return {
        configured: !!client,
        connected: !!connection && !connection.needsReconnect,
        needsReconnect: !!connection?.needsReconnect,
        account: connection?.accountEmail ?? null,
        ...actor.instanceOwner ? { admin: { source: client?.source ?? null, clientId: client?.clientId ?? null, updatedAt: client?.updatedAt?.toISOString() ?? null, redirectUri,
          // Every address this server answers on (local and published): Google only accepts a redirect it has registered, one per address.
          redirectUris: [...new Set([baseOrigin, ...options.origins?.() ?? []])].map(redirectFor), scopes: SCOPES.filter((scope) => scope.startsWith('https://')) } } : {},
      };
    },
    /** Saves the organization's client after asking Google whether it recognizes it: a wrong ID or secret is refused, an unreachable Google is not. */
    async saveClient(actor: GoogleDriveActor, input: { clientId: string; clientSecret: string }, origin?: string) {
      needOwner(actor);
      const clientId = input.clientId.trim();
      const clientSecret = input.clientSecret.trim();
      if (!CLIENT_ID.test(clientId)) throw new GoogleDriveError(400, 'The client ID looks wrong: it ends with .apps.googleusercontent.com.');
      if (clientSecret.length < 8 || /\s/.test(clientSecret) || clientSecret.length > 300) throw new GoogleDriveError(400, 'The client secret looks wrong.');
      let validated = true;
      try {
        // A client Google knows answers a made-up code with invalid_grant; one it does not know answers invalid_client.
        const { body } = await token({ grant_type: 'authorization_code', code: 'zorg-validation', redirect_uri: redirectFor(resolveOrigin(origin)), client_id: clientId, client_secret: clientSecret });
        if (body.error === 'invalid_client') throw new GoogleDriveError(400, 'Google did not accept that client ID and secret. Copy them again from Google Cloud.');
      } catch (error) {
        if (error instanceof GoogleDriveError) throw error;
        validated = false;
      }
      const existing = await store.client(actor.organizationId);
      // Tokens belong to the client that issued them: another client invalidates every connection.
      if (existing && existing.clientId !== clientId) { await store.removeClient(actor.organizationId); tokens.clear(); }
      await store.saveClient({ organizationId: actor.organizationId, clientId, clientSecretSealed: seal(clientSecret), configuredBy: actor.id, updatedAt: options.now() });
      return { validated };
    },
    async removeClient(actor: GoogleDriveActor) {
      needOwner(actor);
      await store.removeClient(actor.organizationId);
      tokens.clear();
      return { removed: true };
    },
    /** The Google sign-in address for this person. PKCE and a one-time state tie the answer to this person and organization. */
    async startConnect(actor: GoogleDriveActor, origin?: string) {
      const returnOrigin = resolveOrigin(origin);
      const client = await resolveClient(actor.organizationId);
      if (!client) throw new GoogleDriveError(409, 'Google Drive is not set up for this organization. The owner of this instance has to add its Google OAuth client first.');
      const now = options.now().getTime();
      for (const [state, entry] of pending) if (entry.expires < now) pending.delete(state);
      if (pending.size > 1000) throw new GoogleDriveError(429, 'Too many pending sign-ins');
      const state = randomBytes(24).toString('base64url');
      const verifier = randomBytes(48).toString('base64url');
      pending.set(state, { organizationId: actor.organizationId, userId: actor.id, verifier, origin: returnOrigin, expires: now + STATE_TTL });
      const url = new URL(AUTHORIZE);
      for (const [name, value] of Object.entries({
        client_id: client.clientId, redirect_uri: redirectFor(returnOrigin), response_type: 'code', scope: SCOPES.join(' '), access_type: 'offline', prompt: 'select_account consent',
        include_granted_scopes: 'true', state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
      })) url.searchParams.set(name, value);
      return { url: url.toString() };
    },
    /** Finishes the sign-in Google sent the browser back from. Only the person who started it can finish it. */
    async complete(input: { state: string; code: string }, userId: string) {
      const entry = pending.get(input.state);
      pending.delete(input.state);
      if (!entry || entry.expires < options.now().getTime() || entry.userId !== userId) throw new GoogleDriveError(400, 'This sign-in expired. Start again.');
      const client = await resolveClient(entry.organizationId);
      if (!client) throw new GoogleDriveError(409, 'Google Drive is no longer set up for this organization.');
      const { ok, body } = await token({ grant_type: 'authorization_code', code: input.code, redirect_uri: redirectFor(entry.origin), client_id: client.clientId, client_secret: client.clientSecret, code_verifier: entry.verifier });
      if (!ok || typeof body.refresh_token !== 'string') throw new GoogleDriveError(502, 'Google did not complete the sign-in.');
      const scope = typeof body.scope === 'string' ? body.scope : '';
      // Google lets people untick what an app asks for; without Drive there is nothing to connect.
      if (!scope.split(' ').includes(DRIVE_SCOPE)) throw new GoogleDriveError(400, 'Drive access was not allowed. Connect again and allow it.');
      let account = 'your Google account';
      try {
        // The token came straight from Google over TLS, so its identity claims can be read without checking a signature.
        const claims = JSON.parse(Buffer.from(String(body.id_token).split('.')[1] ?? '', 'base64url').toString('utf8')) as { email?: unknown };
        if (typeof claims.email === 'string' && claims.email) account = claims.email;
      } catch { /* The account name is a label only. */ }
      await store.saveConnection({ organizationId: entry.organizationId, userId, refreshTokenSealed: seal(body.refresh_token), scope, accountEmail: account, needsReconnect: false, connectedAt: options.now() });
      if (typeof body.access_token === 'string') tokens.set(key(entry.organizationId, userId), { token: body.access_token, expires: options.now().getTime() + (Number(body.expires_in) || 3600) * 1000 - 60_000 });
      return { account, origin: entry.origin };
    },
    async disconnect(actor: GoogleDriveActor) {
      const connection = await store.connection(actor.organizationId, actor.id);
      if (connection) {
        // Best effort: the connection is gone here either way.
        await call(REVOKE, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form({ token: open(connection.refreshTokenSealed) }) }).catch(() => undefined);
        await store.removeConnection(actor.organizationId, actor.id);
      }
      tokens.delete(key(actor.organizationId, actor.id));
      return { connected: false };
    },
    /** Drops the cached access token, for when Google answered 401 to it. */
    forgetToken(actor: GoogleDriveActor) { tokens.delete(key(actor.organizationId, actor.id)); },
    /** A current access token for this person's Drive; a revoked or expired grant marks the connection for reconnecting. */
    async accessToken(actor: GoogleDriveActor) {
      const cached = tokens.get(key(actor.organizationId, actor.id));
      if (cached && cached.expires > options.now().getTime()) return cached.token;
      const connection = await store.connection(actor.organizationId, actor.id);
      const client = await resolveClient(actor.organizationId);
      if (!connection || !client) throw new GoogleDriveError(409, 'Google Drive is not connected.');
      if (connection.needsReconnect) throw new GoogleDriveError(409, 'Google Drive needs to be connected again.');
      const { ok, body } = await token({ grant_type: 'refresh_token', refresh_token: open(connection.refreshTokenSealed), client_id: client.clientId, client_secret: client.clientSecret });
      if (!ok || typeof body.access_token !== 'string') {
        if (body.error === 'invalid_grant') { await store.markNeedsReconnect(actor.organizationId, actor.id); throw new GoogleDriveError(409, 'Google Drive needs to be connected again.'); }
        throw new GoogleDriveError(502, 'Google Drive is not reachable right now.');
      }
      tokens.set(key(actor.organizationId, actor.id), { token: body.access_token, expires: options.now().getTime() + (Number(body.expires_in) || 3600) * 1000 - 60_000 });
      return body.access_token;
    },
  };
}
export type GoogleDrive = ReturnType<typeof createGoogleDrive>;

export function registerGoogleDriveRoutes(server: FastifyInstance, options: {
  drive: GoogleDrive;
  /** Signed in, in an organization; with `admin`, as its administrator. */
  authorize: (request: FastifyRequest, reply: FastifyReply, admin: boolean) => Promise<GoogleDriveActor | undefined>;
  /** Signed in, whatever the organization: Google's redirect carries no organization header. */
  authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<{ id: string } | undefined>;
  baseUrl: string;
}) {
  const { drive } = options;
  /** The address the browser is on: its Origin, or the page that made the request. Only a known address of this server is honored. */
  const originOf = (request: FastifyRequest) => {
    const referer = (() => { try { return request.headers.referer ? new URL(request.headers.referer).origin : undefined; } catch { return undefined; } })();
    return drive.resolveOrigin(request.headers.origin ?? referer);
  };
  const route = (admin: boolean, operation: (request: FastifyRequest, reply: FastifyReply, actor: GoogleDriveActor) => Promise<unknown>) => async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = await options.authorize(request, reply, admin);
    if (!actor) return;
    try { return await operation(request, reply, actor); }
    catch (error) {
      if (error instanceof GoogleDriveError) return reply.code(error.statusCode).send({ error: error.message });
      if (error instanceof z.ZodError) return reply.code(400).send({ error: 'Invalid request' });
      throw error;
    }
  };
  const clientInput = z.strictObject({ clientId: z.string().min(1).max(300), clientSecret: z.string().min(1).max(300) });
  server.get('/api/connections/google-drive', route(false, async (request, reply, actor) => { reply.header('Cache-Control', 'no-store'); return drive.status(actor, originOf(request)); }));
  server.put('/api/connections/google-drive/client', route(false, async (request, _reply, actor) => drive.saveClient(actor, clientInput.parse(request.body), originOf(request))));
  server.delete('/api/connections/google-drive/client', route(false, async (_request, _reply, actor) => drive.removeClient(actor)));
  server.post('/api/connections/google-drive/connect', route(false, async (request, _reply, actor) => drive.startConnect(actor, originOf(request))));
  server.post('/api/connections/google-drive/disconnect', route(false, async (_request, _reply, actor) => drive.disconnect(actor)));
  // Google sends the browser here: back to Connectors, with what happened in the address for the page to show once.
  server.get('/api/connections/google-drive/callback', async (request, reply) => {
    const user = await options.authenticate(request, reply);
    if (!user) return;
    const back = (outcome: string, origin = new URL(options.baseUrl).origin) => reply.header('Cache-Control', 'no-store').redirect(`${origin}/?google=${encodeURIComponent(outcome)}#connectors`);
    const query = z.object({ state: z.string().max(200).optional(), code: z.string().max(2048).optional(), error: z.string().max(100).optional() }).safeParse(request.query);
    if (!query.success || !query.data.state) return back('error');
    if (query.data.error || !query.data.code) return back(query.data.error === 'access_denied' ? 'denied' : 'error');
    try { const done = await drive.complete({ state: query.data.state, code: query.data.code }, user.id); return back('connected', done.origin); }
    catch (error) {
      if (error instanceof GoogleDriveError) return back(error.statusCode === 400 && /allow/i.test(error.message) ? 'denied' : 'error');
      throw error;
    }
  });
}
