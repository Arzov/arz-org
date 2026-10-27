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

/** Read-only GitHub access through the signed-in `gh` CLI: only GET requests, never writes. */
export function createGitHub(options: { run: CommandRunner; owner: string }) {
  const { run, owner } = options;
  if (!NAME.test(owner)) throw new Error('Invalid GitHub owner');
  async function api(args: string[], notFound?: GitHubError): Promise<unknown> {
    const result = await run('gh', ['api', ...args]);
    if (!result) throw new GitHubError(503, 'GitHub CLI is not installed');
    if (result.code !== 0) throw notFound ?? new GitHubError(503, 'GitHub is not connected or the organization is not accessible');
    try { return JSON.parse(result.stdout); } catch { throw new Error('Unreadable GitHub response'); }
  }
  return {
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
