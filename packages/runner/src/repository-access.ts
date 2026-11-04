import type { CommandRunner } from './command.ts';

/** What a person may do in a repository: GitHub decides, the app only shows it. */
export type RepositoryAccess = 'write' | 'read' | 'none' | 'disconnected' | 'unknown';

/** Asks GitHub, with the person's own login, what they may do in each repository; answers are kept for a few minutes. */
export function createRepositoryAccess(options: { run: CommandRunner; ttlMs?: number; now?: () => number }) {
  const { run } = options;
  const ttlMs = options.ttlMs ?? 5 * 60_000;
  const now = options.now ?? Date.now;
  const known = new Map<string, { access: RepositoryAccess; at: number }>();

  async function ask(full: string): Promise<RepositoryAccess> {
    const result = await run('gh', ['api', `repos/${full}`, '--jq', '.permissions | "\\(.pull) \\(.push)"']);
    if (!result) return 'unknown';
    if (result.code !== 0) {
      const detail = `${result.stderr ?? ''}\n${result.stdout}`;
      if (/not logged in|gh auth login|authentication required|HTTP 401/i.test(detail)) return 'disconnected';
      return /HTTP 40[34]|Not Found/i.test(detail) ? 'none' : 'unknown';
    }
    const [pull, push] = result.stdout.trim().split(' ').map((value) => value === 'true');
    return push ? 'write' : pull ? 'read' : 'none';
  }

  return {
    async check(repositories: string[], refresh = false): Promise<Record<string, RepositoryAccess>> {
      const entries = await Promise.all(repositories.map(async (full) => {
        const key = full.toLowerCase();
        const cached = known.get(key);
        if (!refresh && cached && now() - cached.at <= ttlMs) return [full, cached.access] as const;
        const access = await ask(full);
        // A GitHub that could not answer is asked again next time.
        if (access === 'unknown') known.delete(key); else known.set(key, { access, at: now() });
        return [full, access] as const;
      }));
      return Object.fromEntries(entries);
    },
  };
}
