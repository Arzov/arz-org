import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import { writePrivateFile } from '../../../packages/persistence/src/index.ts';
import { parse as parseYaml } from 'yaml';
import { createProcessRunner } from '../../../packages/runner/src/claude.ts';
import { adoptSharedLogins, createUserHomes } from '../../../packages/runner/src/homes.ts';
import { organizationSource } from '../../../packages/runner/src/git.ts';
import { createApp } from './app.ts';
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
  const configRoot = resolve(process.env.ARZ_CONFIG_ROOT ?? process.cwd());
  // The GitHub owner comes from the central repository in the project registry (for example `Arzov/arz-org`).
  const registry = parseYaml(await readFile(resolve(configRoot, 'projects/registry.yaml'), 'utf8')) as { central_repository?: { github?: string } };
  const owner = registry.central_repository?.github?.split('/')[0] ?? 'Arzov';
  const home = process.env.HOME ?? '/home/node';
  const homes = createUserHomes(resolve(home, 'users'));
  const personal = createPersonalServices({ homes, owner });
  const app = await createApp({
    databasePath,
    configRoot,
    baseUrl: process.env.ARZ_BASE_URL ?? 'http://localhost:3000',
    authSecret,
    bootstrapEmail: process.env.ARZ_BOOTSTRAP_EMAIL ?? 'admin@arzov.local',
    bootstrapPasswordFile: resolve(process.env.ARZ_BOOTSTRAP_PASSWORD_FILE ?? resolve(dataDirectory, 'initial-password')),
    agentRunner: createProcessRunner(),
    connections: personal.connections,
    environment: personal.environment,
    // Logins from the former shared installation belong to the bootstrap administrator.
    adoptSharedLogins: (adminId) => adoptSharedLogins(home, homes.path(adminId), process.env.CLAUDE_CONFIG_DIR ?? resolve(home, '.claude')),
    // Central organization repository checked out under the data volume; an administrator syncs it with their own GitHub login.
    organization: { directory: resolve(dataDirectory, 'orgs'), ...organizationSource(process.env), gitEnv: (user) => ({ HOME: homes.env(user.id).HOME!, GH_CONFIG_DIR: homes.env(user.id).GH_CONFIG_DIR! }) },
    // Agents run inside this runtime and reach the MCP endpoint over loopback.
    mcpUrl: `http://127.0.0.1:${port}/api/mcp`,
  });
  try {
    // Fixed build output only: never point static serving at an environment-selected directory.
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
  console.error('Arzov Control failed to start. Check private data-file permissions, persistent secret, configured source revision, and port configuration.');
  process.exitCode = 1;
});
