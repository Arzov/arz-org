import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createClaudeAuth } from '../../../packages/runner/src/claude-auth.ts';
import { createRuntimeCatalog } from '../../../packages/runner/src/catalog.ts';
import type { SpawnProcess } from '../../../packages/runner/src/claude.ts';
import { createCommandRunner, createLimiter } from '../../../packages/runner/src/command.ts';
import { codexLogin, githubLogin } from '../../../packages/runner/src/device-login.ts';
import { createClones, createMirrors } from '../../../packages/runner/src/clones.ts';
import { createGcloudAuth } from '../../../packages/runner/src/gcloud-auth.ts';
import { createGitIdentity } from '../../../packages/runner/src/git-identity.ts';
import { createRepositoryAccess } from '../../../packages/runner/src/repository-access.ts';
import { createWorktrees } from '../../../packages/runner/src/worktrees.ts';
import { createGitHub } from '../../../packages/runner/src/github.ts';
import type { createUserHomes } from '../../../packages/runner/src/homes.ts';
import { createOpenCodeCredentials } from '../../../packages/runner/src/opencode-auth.ts';
import { createUsageReader } from '../../../packages/runner/src/usage.ts';
import type { Connections, UserConnections } from './connections.ts';

/** Every other person's worktree folder, in every organization. */
function othersWorkspaces(root: string, userId: string): string[] {
  const entries = (path: string) => { try { return readdirSync(path, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name); } catch { return []; } };
  return entries(root).flatMap((organization) => entries(join(root, organization)).filter((person) => person !== userId).map((person) => join(root, organization, person))).sort();
}

/**
 * Personal services: every CLI a person's requests start runs with that person's home, so logins,
 * runtime sessions, usage and GitHub permissions are theirs. Services are created once per user.
 */
export function createPersonalServices(options: { homes: ReturnType<typeof createUserHomes>; reposRoot?: string; workspacesRoot?: string; spawn?: SpawnProcess }) {
  // Every organization's worktrees, per person: /workspaces/<ORG>/<person>/<owner>/<repo>/<id>.
  const workspaces = options.workspacesRoot ?? join(options.homes.root, '..', 'workspaces');
  const services = new Map<string, Connections>();
  const statusReads = createLimiter(2);
  // The organization's shared, read-only mirrors; every person clones from them into their own home.
  const mirrors = options.reposRoot ? createMirrors({ root: options.reposRoot }) : undefined;
  const connections: UserConnections = (userId) => {
    let mine = services.get(userId);
    if (!mine) {
      const env = options.homes.env(userId);
      const run = createCommandRunner({ env, spawn: options.spawn });
      // Reading which runtimes are signed in and how much is used starts heavy CLIs; two at a time, for everyone, keeps agent runs their processes.
      const statusRun = createCommandRunner({ env, spawn: options.spawn, limiter: statusReads });
      // Last known runtimes and usage, in the person's own home, so they show at once even right after a restart.
      const cacheDir = join(env.HOME!, '.cache', 'zorg');
      const openCodeCredentials = createOpenCodeCredentials(env.HOME!);
      const github = githubLogin({ env, spawn: options.spawn });
      mine = {
        claude: createClaudeAuth({ env, spawn: options.spawn }), catalog: createRuntimeCatalog({ run: statusRun, cacheDir, openCodeConfig: async () => {
          const provider = await openCodeCredentials.providers();
          return Object.keys(provider).length ? JSON.stringify({ provider }) : undefined;
        } }),
        codex: codexLogin({ env, spawn: options.spawn }), github, gcloud: createGcloudAuth({ env, spawn: options.spawn }), gitIdentity: createGitIdentity({ run }), access: createRepositoryAccess({ run }),
        opencode: openCodeCredentials, repositories: createGitHub({ run, identity: async () => {
          const status = await github.status();
          return status.connected ? status.account : null;
        } }), usage: createUsageReader({ run: statusRun, cacheDir, openCodeGoKey: () => openCodeCredentials.getApiKey('opencode-go') }),
        // Copying a large repository takes far longer than a status check.
        ...mirrors ? (() => {
          const long = createCommandRunner({ env, spawn: options.spawn, timeoutMs: 15 * 60_000 });
          const clones = createClones({ mirrors, run: long, home: env.HOME! });
          return { clones, worktrees: createWorktrees({ run: long, workspaces, person: userId, legacyRoot: join(env.HOME!, 'work'), clones }) };
        })() : {},
      };
      services.set(userId, mine);
    }
    return mine;
  };
  return {
    connections,
    /** Agent runs use the person's home; file tools may not read any other person's home or worktrees, but their own stay readable. */
    environment: (userId: string) => ({ env: options.homes.env(userId), deniedPaths: [...options.homes.others(userId), ...othersWorkspaces(workspaces, userId)] }),
  };
}
