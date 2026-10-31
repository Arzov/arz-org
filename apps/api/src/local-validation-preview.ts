import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';
import { hashPassword } from 'better-auth/crypto';
import { eq, sql } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { connectPostgres, openPersistence, schema, type Connection } from '../../../packages/persistence/src/index.ts';
import { createGitHub } from '../../../packages/runner/src/github.ts';
import type { CommandRunner } from '../../../packages/runner/src/command.ts';
import { ConnectionError, type DeviceLogin } from '../../../packages/runner/src/device-login.ts';
import { createApp } from './app.ts';
import { databaseUrl, loadAuthSecret } from './database-startup.ts';

/** Public, deliberately synthetic demo credentials; never installation credentials. */
export const LOCAL_VALIDATION_PREVIEW = {
  origin: 'http://localhost:3001',
  email: 'preview@example.invalid',
  password: 'Preview-Only-2026!',
  repository: 'Demo/local-validation',
  branches: ['preview/v1', 'preview/v2'],
} as const;

const REVISION = 'local-validation-preview-v1';
const OWNER_NAME = 'Synthetic preview owner';
const SNAPSHOT = JSON.stringify({ synthetic: true, github: 'simulated', email: LOCAL_VALIDATION_PREVIEW.email, repository: LOCAL_VALIDATION_PREVIEW.repository });
const COMMITS = ['a'.repeat(40), 'b'.repeat(40)];
const APPLICATION_TABLES = new Set(Object.values(schema).map(table => getTableConfig(table as never).name));
const WARNING = 'SIMULATED GitHub metadata and synthetic data only. Demo/local-validation is a fake repository. Do not run generated Git commands for this demo repository. No shell commands or provider access are required: inspect the two revisions and submit browser feedback here.';

/** Refuse a normal application DSN before opening the preview database. */
export function previewDatabaseUrl(value: string | undefined): string {
  const url = databaseUrl(value, false);
  const target = new URL(url);
  if (target.hostname !== 'db' || target.port !== '5432' || target.pathname !== '/preview' || target.username !== 'preview' || target.search) {
    throw new Error('Synthetic preview requires its dedicated synthetic preview database.');
  }
  return url;
}

/** Only metadata and minimal identity reads are permitted before this fence. */
async function inspect(database: Connection): Promise<boolean> {
  // Both supported adapters (node-postgres and PGlite) return the query's rows here.
  const identity = await database.db.execute(sql`select to_regclass('public.user')::text as users, to_regclass('public.installation')::text as installation`) as { rows: { users: string | null; installation: string | null }[] };
  const relations = await database.db.execute(sql`select n.nspname as schema, c.relname as name, c.relkind as kind, dep_owner.schema as owner_schema, dep_owner.name as owner_name
    from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    left join lateral (
      select owner_namespace.nspname as schema, owner_table.relname as name
      from pg_catalog.pg_depend d join pg_catalog.pg_class owner_table on owner_table.oid = d.refobjid
        join pg_catalog.pg_namespace owner_namespace on owner_namespace.oid = owner_table.relnamespace
      where d.classid = 'pg_catalog.pg_class'::regclass and d.objid = c.oid
        and d.refclassid = 'pg_catalog.pg_class'::regclass and d.deptype in ('a', 'i')
      limit 1
    ) dep_owner on true
    where n.nspname not in ('pg_catalog', 'information_schema') and n.nspname not like 'pg_toast%'
      and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S') limit 257`) as { rows: { schema: string; name: string; kind: string; owner_schema: string | null; owner_name: string | null }[] };
  const tables = identity.rows[0];
  if (!tables) throw new Error('Cannot verify an empty synthetic preview database.');
  const knownRelation = (row: { schema: string; name: string; kind: string; owner_schema: string | null; owner_name: string | null }) => {
    if (row.kind === 'S') return (row.schema === 'public' && row.owner_schema === 'public' && APPLICATION_TABLES.has(row.owner_name ?? ''))
      || (row.schema === row.owner_schema && row.owner_name === '__drizzle_migrations' && (row.schema === 'public' || row.schema === 'drizzle'));
    if (row.name === '__drizzle_migrations' && row.kind === 'r') return row.schema === 'public' || row.schema === 'drizzle';
    return row.schema === 'public' && ['r', 'p'].includes(row.kind) && APPLICATION_TABLES.has(row.name);
  };
  if (relations.rows.length > 256 || relations.rows.some(row => !knownRelation(row))) {
    throw new Error('Preview refuses an unknown pre-existing database schema.');
  }
  if (!tables.users && !tables.installation && relations.rows.length === 0) return false;
  if (!tables.users || !tables.installation) throw new Error('Preview refuses an unknown pre-existing database schema.');
  const users = await database.db.select({ id: schema.user.id, email: schema.user.email, name: schema.user.name, owner: schema.user.instanceOwner }).from(schema.user).limit(1001);
  const markers = await database.db.select().from(schema.installation).limit(2);
  if (!users.length && !markers.length) throw new Error('Preview refuses a migrated but unmarked application database.');
  const owner = users.find(user => user.email === LOCAL_VALIDATION_PREVIEW.email);
  if (users.length > 1000 || !owner || owner.name !== OWNER_NAME || !owner.owner
    || users.some(user => user.id !== owner.id && (user.owner || !user.email.toLowerCase().endsWith('.invalid')))
    || markers.length !== 1 || markers[0]!.id !== 1 || markers[0]!.revision !== REVISION || markers[0]!.snapshot !== SNAPSHOT) {
    throw new Error('Preview requires an empty database or its known synthetic owner and preview marker.');
  }
  return true;
}

/** A closed in-memory response table: no process execution, provider request, or fallback. */
function simulatedGitHub(github: DeviceLogin) {
  const repository = {
    full_name: LOCAL_VALIDATION_PREVIEW.repository, name: 'local-validation', description: 'SIMULATED GitHub — synthetic preview only',
    private: false, default_branch: 'preview/v2', updated_at: '2026-01-01T00:00:00Z',
    html_url: 'https://github.com/Demo/local-validation', language: null, archived: false,
  };
  const branches = LOCAL_VALIDATION_PREVIEW.branches.map((name, index) => ({ name, protected: false, commit: { sha: COMMITS[index] } }));
  const run: CommandRunner = async (command, args) => {
    const denied = { code: 1, stdout: '', stderr: 'HTTP 403: SIMULATED preview only' };
    if (command !== 'gh' || args[0] !== 'api') return denied;
    const path = args[1] === '--paginate' && args[2] === '--slurp' && args.length === 4 ? args[3] : args.length === 2 ? args[1] : undefined;
    if (!path) return denied;
    const base = `/repos/${LOCAL_VALIDATION_PREVIEW.repository}`;
    let value: unknown;
    if (path === '/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member') value = [[repository]];
    else if (path === base) value = repository;
    else if (path === `${base}/branches?per_page=50`) value = branches;
    else if (path === `${base}/pulls?state=all&sort=updated&direction=desc&per_page=100` || path === `${base}/pulls?state=open&per_page=20`) value = [];
    else if (path.startsWith(`${base}/branches/`)) {
      value = branches.find(branch => path === `${base}/branches/${encodeURIComponent(branch.name)}`);
      if (!value) return { code: 1, stdout: '', stderr: 'HTTP 404: SIMULATED branch unavailable' };
    } else return denied;
    return { code: 0, stdout: JSON.stringify(value) };
  };
  return createGitHub({ run, identity: async () => (await github.status()).account });
}

/** Validate the dedicated DSN before opening a database; an injectable connector is a unit-test seam only. */
export async function createLocalValidationPreview(value: string | undefined, dataDirectory: string, connect: (url: string) => Promise<Connection> = connectPostgres): Promise<FastifyInstance> {
  const database = await connect(previewDatabaseUrl(value));
  return createLocalValidationPreviewWithConnection(database, dataDirectory);
}

/** Owns only the connection opened for the isolated preview and its dedicated data directory. */
async function createLocalValidationPreviewWithConnection(database: Connection, dataDirectory: string): Promise<FastifyInstance> {
  let closing: Promise<void> | undefined;
  const owned: Connection = { ...database, close: () => closing ??= Promise.resolve().then(() => database.close()) };
  try {
    const existing = await inspect(owned);
    const store = await openPersistence(owned);
    await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
    const authSecret = await loadAuthSecret(join(dataDirectory, 'auth-secret'), undefined, existing);
    if (!existing) {
      const passwordHash = await hashPassword(LOCAL_VALIDATION_PREVIEW.password);
      // All store writes share the definitions store's transaction context. A missing final marker fails closed on restart.
      await store.definitions.in('preview-bootstrap').importRaw.transaction(async () => {
        const organization = await store.setup({ email: LOCAL_VALIDATION_PREVIEW.email, name: OWNER_NAME, passwordHash,
          organization: { key: 'PRV', name: 'PREVIEW — synthetic data, GitHub simulated' } }, new Date());
        if (!organization) throw new Error('Preview database is no longer empty.');
        const owner = (await store.findUser(LOCAL_VALIDATION_PREVIEW.email))!;
        const definitions = store.definitions.in(organization.id).importRaw;
        await definitions.project('WEB', { name: 'Synthetic web preview', prefix: 'WEB', description: WARNING });
        await definitions.repository('WEB', { github: LOCAL_VALIDATION_PREVIEW.repository, layer: 'web', purpose: WARNING }, new Date());
        const task = await store.tasks.in(organization.id).create({ projectKey: 'WEB', title: 'Try local validation — synthetic demo', description: WARNING, repositories: [LOCAL_VALIDATION_PREVIEW.repository] }, { id: owner.id, organizationId: organization.id, role: 'admin' }, new Date());
        const validation = store.localValidation.in(organization.id);
        for (const [index, branch] of LOCAL_VALIDATION_PREVIEW.branches.entries()) {
          const revision = await validation.createRevision(task.id, { requestId: randomUUID(), repository: LOCAL_VALIDATION_PREVIEW.repository, branch, instructions: WARNING }, COMMITS[index]!, owner.id, new Date());
          if (index === 0) await validation.createReport(task.id, revision.id, { requestId: randomUUID(), outcome: 'changes_requested', feedback: 'Synthetic example: improve the preview instructions.', environment: 'SIMULATED browser review' }, owner.id, new Date());
        }
      });
      await owned.db.insert(schema.installation).values({ id: 1, revision: REVISION, snapshot: SNAPSHOT, initializedAt: new Date() });
    }
    const owner = (await store.findUser(LOCAL_VALIDATION_PREVIEW.email))!;
    const organization = (await store.organizations.of(owner.id)).find(row => row.key === 'PRV');
    if (organization && (await store.definitions.in(organization.id).projects()).some(row => row.key === 'WEB')) {
      const actor = { id: owner.id, organizationId: organization.id };
      const example = (await store.tasks.in(organization.id).list({ projectKey: 'WEB', limit: 100, offset: 0 })).tasks.find(row => !row.archivedAt && row.repositories.includes(LOCAL_VALIDATION_PREVIEW.repository));
      if (example && !(await store.chat.list(actor)).some(row => row.taskId === example.id)) {
        const session = await store.chat.create({ owner: actor, agentKey: 'ceo', harness: 'claude', model: 'sonnet', effort: null, projectKey: 'WEB', taskId: example.id, now: new Date() });
        await owned.db.update(schema.chatSession).set({ title: 'Try the chat-first testing flow', titled: true }).where(eq(schema.chatSession.id, session.id));
      }
    }
    let connected = true;
    const status: DeviceLogin['status'] = async () => ({ installed: true, connected, account: connected ? 'SIMULATED' : null, loginPending: false });
    const github: DeviceLogin = {
      status,
      start: async () => { throw new ConnectionError(503, 'SIMULATED preview: provider login is disabled.'); },
      cancel: () => {},
      logout: async () => { connected = false; return status(); },
    };
    const connections = { github, repositories: simulatedGitHub(github) };
    return await createApp({
      database: owned, dataDirectory, baseUrl: LOCAL_VALIDATION_PREVIEW.origin, authSecret, authCookiePrefix: 'arzov-validation-preview', proxied: true,
      connections: userId => userId === owner.id ? connections : {},
      beforeReady: async server => {
        server.get('/api/preview-info', async () => ({ synthetic: true, github: 'simulated', branches: LOCAL_VALIDATION_PREVIEW.branches }));
        const webRoot = fileURLToPath(new URL('../../web/dist', import.meta.url));
        if (existsSync(join(webRoot, 'index.html'))) await server.register(fastifyStatic, { root: webRoot, dotfiles: 'deny', index: ['index.html'], serveDotFiles: false });
      },
    });
  } catch (error) {
    await owned.close();
    throw error;
  }
}
