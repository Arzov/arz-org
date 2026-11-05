import { chownSync } from 'node:fs';

/** True when this process was started with root privileges (for example `sudo node runner.mjs`). */
export function isElevated(running: NodeJS.Process = process): boolean {
  return running.platform !== 'win32' && typeof running.getuid === 'function' && running.getuid() === 0;
}

/**
 * The account that invoked `sudo`. Preparation steps (gh, git) must run as that person so they keep their own
 * credentials and configuration; only explicitly approved actions run with the elevated process.
 */
export function elevatedUser(env: NodeJS.ProcessEnv = process.env, platform = process.platform): { uid: number; gid: number; home?: string } | null {
  const uid = Number(env.SUDO_UID);
  const gid = Number(env.SUDO_GID);
  if (!Number.isInteger(uid) || !Number.isInteger(gid) || uid <= 0 || gid < 0) return null;
  const name = env.SUDO_USER;
  const home = name ? (platform === 'darwin' ? `/Users/${name}` : `/home/${name}`) : undefined;
  return { uid, gid, ...(home ? { home } : {}) };
}

/** Spawn options for preparation tools (gh, git): under sudo they run as the invoking person, with their HOME, so they find that person's sign-in. */
export function asInvokingPerson(env: NodeJS.ProcessEnv, running: NodeJS.Process = process): { env: NodeJS.ProcessEnv; uid?: number; gid?: number } {
  const owner = isElevated(running) ? elevatedUser(running.env, running.platform) : null;
  if (!owner) return { env };
  return { env: owner.home ? { ...env, HOME: owner.home } : env, uid: owner.uid, gid: owner.gid };
}

/** Gives a temporary directory to the invoking person so their own tools can write inside it. */
export function ownForUser(path: string, user: { uid: number; gid: number } | null): void {
  if (!user) return;
  try { chownSync(path, user.uid, user.gid); } catch { /* Best effort: the action itself still runs. */ }
}
