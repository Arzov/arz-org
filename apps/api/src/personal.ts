import { join } from 'node:path';
import { createClaudeAuth } from '../../../packages/runner/src/claude-auth.ts';
import { createRuntimeCatalog } from '../../../packages/runner/src/catalog.ts';
import type { SpawnProcess } from '../../../packages/runner/src/claude.ts';
import { createCommandRunner } from '../../../packages/runner/src/command.ts';
import { codexLogin, githubLogin } from '../../../packages/runner/src/device-login.ts';
import { createClones, createMirrors } from '../../../packages/runner/src/clones.ts';
import { createGitIdentity } from '../../../packages/runner/src/git-identity.ts';
import { createRepositoryAccess } from '../../../packages/runner/src/repository-access.ts';
import { createWorktrees } from '../../../packages/runner/src/worktrees.ts';
import { createGitHub, createGitHubMembership } from '../../../packages/runner/src/github.ts';
import type { createUserHomes } from '../../../packages/runner/src/homes.ts';
import { createOpenCodeCredentials } from '../../../packages/runner/src/opencode-auth.ts';
import { createUsageReader } from '../../../packages/runner/src/usage.ts';
import type { Connections, UserConnections } from './connections.ts';

/**
 * Personal services: every CLI a person's requests start runs with that person's home, so logins,
 * runtime sessions, usage and GitHub permissions are theirs. Services are created once per user.
 */
export function createPersonalServices(options: { homes: ReturnType<typeof createUserHomes>; owner: string; reposRoot?: string; spawn?: SpawnProcess }) {
  const services = new Map<string, Connections>();
  // The organization's shared, read-only mirrors; every person clones from them into their own home.
  const mirrors = options.reposRoot ? createMirrors({ root: options.reposRoot }) : undefined;
  const connections: UserConnections = (userId) => {
    let mine = services.get(userId);
    if (!mine) {
      const env = options.homes.env(userId);
      const run = createCommandRunner({ env, spawn: options.spawn });
      // Last known runtimes and usage, in the person's own home, so they show at once even right after a restart.
      const cacheDir = join(env.HOME!, '.cache', 'arzov-org');
      const github = githubLogin({ env, spawn: options.spawn });
      mine = {
        claude: createClaudeAuth({ env, spawn: options.spawn }), catalog: createRuntimeCatalog({ run, cacheDir }),
        codex: codexLogin({ env, spawn: options.spawn }), github, gitIdentity: createGitIdentity({ run }), access: createRepositoryAccess({ run }), githubMembership: createGitHubMembership({ run }),
        opencode: createOpenCodeCredentials(env.HOME!), repositories: createGitHub({ run, owner: options.owner, identity: async () => {
          const status = await github.status();
          return status.connected ? status.account : null;
        } }), usage: createUsageReader({ run, cacheDir }),
        // Copying a large repository takes far longer than a status check.
        ...mirrors ? (() => {
          const long = createCommandRunner({ env, spawn: options.spawn, timeoutMs: 15 * 60_000 });
          const clones = createClones({ mirrors, run: long, home: env.HOME! });
          return { clones, worktrees: createWorktrees({ run: long, home: env.HOME!, clones }) };
        })() : {},
      };
      services.set(userId, mine);
    }
    return mine;
  };
  return {
    connections,
    /** Agent runs use the person's home; file tools may not read any other person's home, but their own stays readable. */
    environment: (userId: string) => ({ env: options.homes.env(userId), deniedPaths: options.homes.others(userId) }),
  };
}
