import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { runnerEnvironment } from './claude.ts';

const USER_ID = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * One private home per user under `root`, so every person's runtime logins, sessions and GitHub access stay theirs.
 * Directory isolation only: CLIs run as the same OS user (see README, per-user connections).
 */
export function createUserHomes(root: string, base: NodeJS.ProcessEnv = process.env) {
  const shared = runnerEnvironment(base);
  const path = (userId: string) => {
    if (!USER_ID.test(userId)) throw new Error('Invalid user id');
    return join(root, userId);
  };
  return {
    root,
    path,
    /** Every other person's home that exists: what this person's agents may never read. */
    others(userId: string): string[] {
      if (!existsSync(root)) return [];
      return readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name !== userId).map((entry) => join(root, entry.name)).sort();
    },
    /** Environment for a CLI acting for this user; creates the private home on first use. */
    env(userId: string): Record<string, string> {
      const home = path(userId);
      mkdirSync(home, { recursive: true, mode: 0o700 });
      // Codex refuses to start when its home folder does not exist yet.
      mkdirSync(join(home, '.codex'), { recursive: true, mode: 0o700 });
      return { ...shared, HOME: home, CLAUDE_CONFIG_DIR: join(home, '.claude'), CODEX_HOME: join(home, '.codex'), GH_CONFIG_DIR: join(home, '.config/gh'), CLOUDSDK_CONFIG: join(home, '.config/gcloud'), CLOUDSDK_CORE_DISABLE_PROMPTS: '1', GIT_TERMINAL_PROMPT: '0' };
    },
  };
}
