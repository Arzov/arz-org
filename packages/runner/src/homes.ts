import { cp, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { runnerEnvironment } from './claude.ts';

const USER_ID = /^[A-Za-z0-9_-]{1,128}$/;
/** CLI login and session locations inside a home, as each CLI finds them from `HOME`. */
export const CLI_STATE = ['.claude', '.codex', '.local/share/opencode', '.local/state/opencode', '.config/gh'] as const;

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
    /** Environment for a CLI acting for this user; creates the private home on first use. */
    env(userId: string): Record<string, string> {
      const home = path(userId);
      mkdirSync(home, { recursive: true, mode: 0o700 });
      return { ...shared, HOME: home, CLAUDE_CONFIG_DIR: join(home, '.claude'), CODEX_HOME: join(home, '.codex'), GH_CONFIG_DIR: join(home, '.config/gh') };
    },
  };
}

const exists = (target: string) => stat(target).then(() => true, () => false);
const empty = async (target: string) => !(await readdir(target).catch(() => [])).length;

/**
 * Moves logins from the former shared home into one user's home, once: entries the user already has are kept.
 * Contents are copied then removed, because a former location may be a mounted volume that cannot move.
 */
export async function adoptSharedLogins(sharedHome: string, userHome: string, sharedClaudeDir = join(sharedHome, '.claude')): Promise<string[]> {
  const marker = join(userHome, '.arzov-adopted-shared-logins');
  if (await exists(marker)) return [];
  const adopted: string[] = [];
  for (const entry of CLI_STATE) {
    const source = entry === '.claude' ? sharedClaudeDir : join(sharedHome, entry);
    const target = join(userHome, entry);
    if (await empty(source) || !(await empty(target))) continue;
    await mkdir(target, { recursive: true, mode: 0o700 });
    await cp(source, target, { recursive: true, force: false, errorOnExist: false });
    for (const name of await readdir(source)) await rm(join(source, name), { recursive: true, force: true });
    adopted.push(entry);
  }
  await mkdir(userHome, { recursive: true, mode: 0o700 });
  await writeFile(marker, `${adopted.join('\n')}\n`, { mode: 0o600 });
  return adopted;
}
