import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import { connectPostgres, openPersistence, type Connection } from '../../../packages/persistence/src/index.ts';
import { databaseUrl, loadAuthSecret } from './database-startup.ts';
import { createProcessRunner } from '../../../packages/runner/src/claude.ts';
import { createCommandRunner } from '../../../packages/runner/src/command.ts';
import { probeSandbox } from '../../../packages/runner/src/sandbox.ts';
import { createPublisher } from '../../../packages/runner/src/publisher.ts';
import { createUserHomes } from '../../../packages/runner/src/homes.ts';
import { createApp } from './app.ts';
import { createWorkspaceClient } from '../../../packages/workspace/src/client.ts';
import { createPersonalServices } from './personal.ts';

async function main() {
  process.umask(0o077);
  const dataDirectory = resolve(process.env.ZORG_DATA_DIR ?? './var');
  const url = databaseUrl(process.env.DATABASE_URL);
  await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
  const secretFile = resolve(process.env.ZORG_AUTH_SECRET_FILE ?? resolve(dataDirectory, 'auth-secret'));
  const port = Number(process.env.ZORG_PORT ?? '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('ZORG_PORT must be an integer between 1 and 65535.');
  const database = await connectPostgres(url);
  try {
    await start(database, dataDirectory, secretFile, port);
  } catch (error) {
    await database.close();
    throw error;
  }
}

async function start(database: Connection, dataDirectory: string, secretFile: string, port: number) {
  const store = await openPersistence(database);
  const authSecret = await loadAuthSecret(secretFile, process.env.ZORG_AUTH_SECRET, !await store.needsSetup());
  const home = process.env.HOME ?? '/home/node';
  const homes = createUserHomes(resolve(home, 'users'));
  // The organization's shared, read-only repository mirrors; each person clones from them into their own home.
  const reposRoot = resolve(process.env.ZORG_REPOS_DIR ?? resolve(dataDirectory, 'repos'));
  await mkdir(reposRoot, { recursive: true, mode: 0o755 });
  // Every organization's worktrees, per person, in their own volume: never next to the logins kept in the homes.
  const workspacesRoot = resolve(process.env.ZORG_WORKSPACES_DIR ?? resolve(dataDirectory, '..', 'workspaces'));
  await mkdir(workspacesRoot, { recursive: true, mode: 0o700 });
  const personal = createPersonalServices({ homes, reposRoot, workspacesRoot });
  const workspaceSocketDir = resolve(process.env.ZORG_WORKSPACE_SOCKET_DIR ?? resolve(dataDirectory, '..', 'workspace-socket'));
  // Whether runs can get a private view of the filesystem is proven once, at startup.
  const sandbox = probeSandbox(createCommandRunner());
  void sandbox.then((result) => console.info(`Isolation self-test: ${result.available ? 'available' : 'unavailable'}. ${result.detail}`));
  const app = await createApp({
    database,
    dataDirectory,
    baseUrl: process.env.ZORG_BASE_URL ?? 'http://localhost:3000',
    googleDrive: { clientId: process.env.ZORG_GOOGLE_CLIENT_ID || undefined, clientSecret: process.env.ZORG_GOOGLE_CLIENT_SECRET || undefined },
    authSecret,
    // A server without accounts waits for first-run setup, protected by this one-time token.
    setupTokenFile: resolve(dataDirectory, 'setup-token'),
    agentRunner: createProcessRunner(),
    connections: personal.connections,
    // In the container set, visitors (and the tunnel) come in through the front service.
    publisher: createPublisher({ dataDirectory, port, origin: process.env.ZORG_PUBLISH_ORIGIN || undefined }),
    proxied: process.env.ZORG_BEHIND_PROXY === 'true',
    sandbox: () => sandbox,
    environment: personal.environment,
    workspacesRoot,
    // The workspace container, when it runs, answers on a socket in a folder shared with it.
    workspace: createWorkspaceClient({ socket: resolve(workspaceSocketDir, 'workspace.sock'), token: () => { try { return readFileSync(resolve(workspaceSocketDir, 'token'), 'utf8').trim() || undefined; } catch { return undefined; } } }),
    // Agents run inside this runtime and reach the MCP endpoint over loopback.
    mcpUrl: `http://127.0.0.1:${port}/api/mcp`,
    beforeReady: async (server) => {
      // Fixed build output only; register before the server's plugin graph is sealed.
      const webRoot = fileURLToPath(new URL('../../web/dist', import.meta.url));
      if (existsSync(resolve(webRoot, 'index.html'))) {
        await server.register(fastifyStatic, { root: webRoot, dotfiles: 'deny', index: ['index.html'], serveDotFiles: false });
      }
    },
  });
  try {
    const container = process.env.ZORG_CONTAINER === 'true';
    await app.listen({ host: container ? '0.0.0.0' : '127.0.0.1', port });
    const shutdown = () => { void app.close().catch(() => { process.exitCode = 1; }); };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
  } catch (error) {
    await app.close();
    throw error;
  }
}

// Never serialize startup errors: provider errors can contain SQL inputs or secrets.
void main().catch(() => {
  console.error('Zorg failed to start. Check DATABASE_URL, PostgreSQL availability, private files, persistent secret, and port configuration.');
  process.exitCode = 1;
});
