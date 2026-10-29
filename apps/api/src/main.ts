import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import { writePrivateFile } from '../../../packages/persistence/src/index.ts';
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
  const dataDirectory = resolve(process.env.ARZ_DATA_DIR ?? './var');
  await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
  const databasePath = resolve(dataDirectory, 'app.sqlite');
  const secretFile = resolve(process.env.ARZ_AUTH_SECRET_FILE ?? resolve(dataDirectory, 'auth-secret'));
  let authSecret = process.env.ARZ_AUTH_SECRET;
  if (!authSecret) {
    if (!existsSync(secretFile)) {
      if (existsSync(databasePath)) throw new Error('Authentication secret missing for an existing database; restore its original secret instead of generating a replacement.');
      writePrivateFile(secretFile, randomBytes(48).toString('base64url'));
    }
    const metadata = await stat(secretFile);
    if (!metadata.isFile() || (metadata.mode & 0o077) !== 0) throw new Error('Authentication secret file must be a private file (mode 0600).');
    authSecret = (await readFile(secretFile, 'utf8')).trim();
  }
  const port = Number(process.env.ARZ_PORT ?? '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('ARZ_PORT must be an integer between 1 and 65535.');
  const home = process.env.HOME ?? '/home/node';
  const homes = createUserHomes(resolve(home, 'users'));
  // The organization's shared, read-only repository mirrors; each person clones from them into their own home.
  const reposRoot = resolve(process.env.ARZ_REPOS_DIR ?? resolve(dataDirectory, 'repos'));
  await mkdir(reposRoot, { recursive: true, mode: 0o755 });
  // Every organization's worktrees, per person, in their own volume: never next to the logins kept in the homes.
  const workspacesRoot = resolve(process.env.ARZ_WORKSPACES_DIR ?? resolve(dataDirectory, '..', 'workspaces'));
  await mkdir(workspacesRoot, { recursive: true, mode: 0o700 });
  const personal = createPersonalServices({ homes, reposRoot, workspacesRoot });
  const workspaceSocketDir = resolve(process.env.ARZ_WORKSPACE_SOCKET_DIR ?? resolve(dataDirectory, '..', 'workspace-socket'));
  // Whether runs can get a private view of the filesystem is proven once, at startup.
  const sandbox = probeSandbox(createCommandRunner());
  void sandbox.then((result) => console.info(`Isolation self-test: ${result.available ? 'available' : 'unavailable'}. ${result.detail}`));
  const app = await createApp({
    databasePath,
    baseUrl: process.env.ARZ_BASE_URL ?? 'http://localhost:3000',
    authSecret,
    // A server without accounts waits for first-run setup, protected by this one-time token.
    setupTokenFile: resolve(dataDirectory, 'setup-token'),
    agentRunner: createProcessRunner(),
    connections: personal.connections,
    // In the container set, visitors (and the tunnel) come in through the front service.
    publisher: createPublisher({ dataDirectory, port, origin: process.env.ARZ_PUBLISH_ORIGIN || undefined }),
    proxied: process.env.ARZ_BEHIND_PROXY === 'true',
    sandbox: () => sandbox,
    environment: personal.environment,
    workspacesRoot,
    // The workspace container, when it runs, answers on a socket in a folder shared with it.
    workspace: createWorkspaceClient({ socket: resolve(workspaceSocketDir, 'workspace.sock'), token: () => { try { return readFileSync(resolve(workspaceSocketDir, 'token'), 'utf8').trim() || undefined; } catch { return undefined; } } }),
    // Agents run inside this runtime and reach the MCP endpoint over loopback.
    mcpUrl: `http://127.0.0.1:${port}/api/mcp`,
  });
  try {
    // Run on its own (no front service), the api serves the built web app too. Fixed build output only: never point static
    // serving at an environment-selected directory.
    const webRoot = fileURLToPath(new URL('../../web/dist', import.meta.url));
    if (existsSync(resolve(webRoot, 'index.html'))) {
      await app.register(fastifyStatic, { root: webRoot, dotfiles: 'deny', index: ['index.html'], serveDotFiles: false });
    }
    const container = process.env.ARZ_CONTAINER === 'true';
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
  console.error('Arzov Org failed to start. Check private data-file permissions, persistent secret, configured source revision, and port configuration.');
  process.exitCode = 1;
});
