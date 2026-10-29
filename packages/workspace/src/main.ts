import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createConnection, createServer } from 'node:net';
import { join } from 'node:path';
import { createCommandRunner } from '../../runner/src/command.ts';
import type { SpawnProcess } from '../../runner/src/claude.ts';
import { createEnvironments } from './environments.ts';
import { createIsolator } from './isolation.ts';
import { createWorkspaceServer } from './server.ts';

/** The workspace process: environments for building and testing worktrees, served on a Unix socket shared with the API. */
process.umask(0o077);
const root = process.env.ARZ_WORKSPACES_DIR ?? '/workspaces';
const tools = process.env.ARZ_TOOLS_DIR ?? '/tools';
const socketDir = process.env.ARZ_WORKSPACE_SOCKET_DIR ?? '/run/arzov-workspace';
const pixi = process.env.ARZ_PIXI ?? '/opt/workspace/bin/pixi';
// pixi keeps its package cache under HOME, in the tools volume, so installs are shared and survive restarts.
const home = join(tools, 'home');
mkdirSync(home, { recursive: true });
const freePort = () => new Promise<number>((resolve, reject) => {
  const probe = createServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => { const { port } = probe.address() as { port: number }; probe.close(() => resolve(port)); });
});
const listening = (port: number) => new Promise<boolean>((resolve) => {
  const socket = createConnection({ host: '127.0.0.1', port });
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('error', () => resolve(false));
});
// Each environment its own sandbox and private network when the host offers the network tunnel device; otherwise every command
// gets a sandbox of its own and services share the workspace's loopback.
const pasta = '/usr/bin/pasta';
const isolated = existsSync('/dev/net/tun') && existsSync(pasta);
const isolate = isolated ? createIsolator({
  spawn: spawn as unknown as SpawnProcess, root, cache: tools, sockets: join(tools, 'ns'), pasta, node: process.execPath,
  supervisor: fileURLToPath(new URL('./supervisor.ts', import.meta.url)), uid: process.getuid?.() ?? 1000, gid: process.getgid?.() ?? 1000,
}) : undefined;
console.info(isolated ? 'Environments: one sandbox and private network each.' : 'Environments: no network tunnel device, so services share the workspace loopback.');
const environments = createEnvironments({
  isolate,
  root, cache: tools, pixi, platform: process.arch === 'arm64' ? 'linux-aarch64' : 'linux-64',
  run: createCommandRunner({ env: { PATH: '/usr/bin:/bin', HOME: home, TMPDIR: '/tmp' }, timeoutMs: 30 * 60_000 }),
  spawn: spawn as unknown as SpawnProcess, freePort, listening, uid: process.getuid?.() ?? 1000, gid: process.getgid?.() ?? 1000,
});
// A new token on every start: only processes that can read the shared socket folder (the API) can call.
mkdirSync(socketDir, { recursive: true });
const token = randomBytes(32).toString('base64url');
writeFileSync(join(socketDir, 'token'), token, { mode: 0o600 });
const socket = join(socketDir, 'workspace.sock');
rmSync(socket, { force: true });
const server = createWorkspaceServer(environments, token);
server.listen(socket, () => console.info(`Workspace ready on ${socket}.`));
setInterval(() => environments.sweep(), 60_000).unref();
const shutdown = () => server.close(() => process.exit(0));
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
