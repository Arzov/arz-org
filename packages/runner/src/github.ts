import type { CommandRunner } from './command.ts';

export class GitHubError extends Error {
  constructor(public readonly statusCode: 400 | 404 | 503, message: string) { super(message); }
}
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
type Json = Record<string, unknown>;

const repositoryDTO = (repo: Json) => ({
  name: repo.name as string, description: (repo.description as string | null) ?? null, private: repo.private === true,
  defaultBranch: repo.default_branch as string, updatedAt: repo.updated_at as string, url: repo.html_url as string,
  language: (repo.language as string | null) ?? null, archived: repo.archived === true,
});

export interface LinkedPullRequest { repository: string; number: number; title: string; url: string; state: 'open' | 'draft' | 'merged' | 'closed'; branch: string | null; updatedAt: string }
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Read-only GitHub access through the signed-in `gh` CLI: only GET requests, never writes. */
export function createGitHub(options: { run: CommandRunner; owner: string; ttlMs?: number }) {
  const { run, owner } = options;
  const ttlMs = options.ttlMs ?? 60_000;
  const recent = new Map<string, { at: number; value: Promise<Json[]> }>();
  if (!NAME.test(owner)) throw new Error('Invalid GitHub owner');
  async function api(args: string[], notFound?: GitHubError): Promise<unknown> {
    const result = await run('gh', ['api', ...args]);
    if (!result) throw new GitHubError(503, 'GitHub CLI is not installed');
    if (result.code !== 0) throw notFound ?? new GitHubError(503, 'GitHub is not connected or the organization is not accessible');
    try { return JSON.parse(result.stdout); } catch { throw new Error('Unreadable GitHub response'); }
  }
  /** The 100 most recently updated pull requests of a repository, any state; cached briefly. */
  function pulls(name: string) {
    const cached = recent.get(name);
    if (cached && Date.now() - cached.at <= ttlMs) return cached.value;
    const value = api([`/repos/${owner}/${name}/pulls?state=all&sort=updated&direction=desc&per_page=100`]) as Promise<Json[]>;
    recent.set(name, { at: Date.now(), value });
    value.catch(() => recent.delete(name));
    return value;
  }
  return {
    /**
     * Pull requests that mention a task identifier (for example ARZ-12) in their branch, title or body,
     * by identifier. Branches follow `type/arz-12-topic`, so matching ignores case.
     */
    async linkedPullRequests(repositories: string[], identifiers: string[]): Promise<Record<string, LinkedPullRequest[]>> {
      const names = [...new Set(repositories)].filter((name) => NAME.test(name));
      const patterns = identifiers.map((identifier) => [identifier, new RegExp(`(^|[^a-z0-9])${escape(identifier)}(?![0-9])`, 'i')] as const);
      const linked: Record<string, LinkedPullRequest[]> = Object.fromEntries(identifiers.map((identifier) => [identifier, []]));
      for (const [index, list] of (await Promise.all(names.map(pulls))).entries()) {
        for (const pull of list) {
          const branch = ((pull.head as Json | null)?.ref as string | undefined) ?? null;
          const haystack = [branch ?? '', pull.title, pull.body ?? ''].join('\n');
          for (const [identifier, pattern] of patterns) {
            if (!pattern.test(haystack)) continue;
            linked[identifier]!.push({
              repository: names[index]!, number: pull.number as number, title: pull.title as string, url: pull.html_url as string, branch,
              state: pull.merged_at ? 'merged' : pull.state === 'closed' ? 'closed' : pull.draft === true ? 'draft' : 'open', updatedAt: pull.updated_at as string,
            });
          }
        }
      }
      return linked;
    },
    async repositories() {
      const pages = await api(['--paginate', '--slurp', `/orgs/${owner}/repos?per_page=100&sort=updated`]) as Json[][];
      return pages.flat().map(repositoryDTO);
    },
    async repository(name: string) {
      if (!NAME.test(name)) throw new GitHubError(400, 'Invalid repository name');
      const path = `/repos/${owner}/${name}`;
      const repository = repositoryDTO(await api([path], new GitHubError(404, 'Repository not found')) as Json);
      const readme = await run('gh', ['api', `${path}/readme`, '-H', 'Accept: application/vnd.github.raw']);
      const [branches, pulls] = await Promise.all([api([`${path}/branches?per_page=50`]), api([`${path}/pulls?state=open&per_page=20`])]) as [Json[], Json[]];
      return {
        repository,
        readme: readme?.code === 0 ? readme.stdout : null,
        branches: branches.map((branch) => ({ name: branch.name as string, protected: branch.protected === true })),
        pullRequests: pulls.map((pull) => ({
          number: pull.number as number, title: pull.title as string, author: (pull.user as Json | null)?.login as string ?? null,
          url: pull.html_url as string, draft: pull.draft === true, branch: (pull.head as Json | null)?.ref as string ?? null, updatedAt: pull.updated_at as string,
        })),
      };
    },
  };
}
