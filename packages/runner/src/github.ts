import type { CommandRunner } from './command.ts';
import { validValidationBranch } from '../../domain/src/local-validation.ts';

export class GitHubError extends Error {
  constructor(public readonly statusCode: 400 | 403 | 404 | 409 | 503, message: string) { super(message); }
}
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
type Json = Record<string, unknown>;
type ManualPullRequest = { repository: string; number: number };
type RepositoryScope = { repository: string; fullName: string; key: string };
type CacheEntry<T> = { at: number; value: Promise<T> };
interface BranchComparison { base: string; reference: string; files: { path: string; status: string; patch?: string; previousPath?: string }[]; truncated: boolean }
const MAX_REPOSITORIES = 100;
const MAX_IDENTIFIERS = 100;
const MAX_MANUAL_REFS = 20;
const MAX_CACHE_ENTRIES = 500;
const READ_CONCURRENCY = 5;
const isObject = (value: unknown): value is Json => value !== null && typeof value === 'object' && !Array.isArray(value);
const validNumber = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const unreadable = () => new GitHubError(503, 'Unreadable GitHub response');

function validatePull(value: unknown): Json {
  if (!isObject(value) || !validNumber(value.number) || typeof value.title !== 'string' || typeof value.html_url !== 'string'
    || !['open', 'closed'].includes(value.state as string) || typeof value.updated_at !== 'string'
    || typeof value.draft !== 'boolean' || !(value.body === null || typeof value.body === 'string')
    || !(value.merged_at === null || typeof value.merged_at === 'string')
    || !(value.head === null || (isObject(value.head) && typeof value.head.ref === 'string'))) throw unreadable();
  return value;
}

function linkedDTO(repository: string, pull: Json): LinkedPullRequest {
  return {
    repository, number: pull.number as number, title: pull.title as string, url: pull.html_url as string,
    branch: (pull.head as Json | null)?.ref as string ?? null,
    state: pull.merged_at ? 'merged' : pull.state === 'closed' ? 'closed' : pull.draft === true ? 'draft' : 'open', updatedAt: pull.updated_at as string,
  };
}

const repositoryDTO = (repo: Json) => ({
  fullName: (repo.full_name as string | undefined) ?? new URL(repo.html_url as string, 'https://github.com').pathname.slice(1), name: repo.name as string, description: (repo.description as string | null) ?? null, private: repo.private === true,
  defaultBranch: repo.default_branch as string, updatedAt: repo.updated_at as string, url: repo.html_url as string,
  language: (repo.language as string | null) ?? null, archived: repo.archived === true,
});

export interface LinkedPullRequest { repository: string; number: number; title: string; url: string; state: 'open' | 'draft' | 'merged' | 'closed'; branch: string | null; updatedAt: string }
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Read-only GitHub access through the signed-in `gh` CLI: only GET requests, never writes. It assumes no company: repositories
 * are always `owner/name`, and a listing is a GitHub organization's or else everything the person reaches.
 */
export function createGitHub(options: { run: CommandRunner; ttlMs?: number; identity?: () => Promise<string | null> }) {
  const { run, identity } = options;
  const ttlMs = options.ttlMs ?? 60_000;
  const recent = new Map<string, CacheEntry<Json[]>>();
  const explicit = new Map<string, CacheEntry<Json>>();
  const comparisons = new Map<string, CacheEntry<BranchComparison>>();
  let account: string | null = null;
  let generation = 0;
  let identityChecks = Promise.resolve();
  const identityError = () => new GitHubError(503, 'GitHub connection changed or is unavailable. Try again.');
  function clearCaches(nextAccount: string | null) {
    recent.clear();
    explicit.clear();
    comparisons.clear();
    account = nextAccount;
    generation++;
  }
  function assertGeneration(expected: number) {
    if (expected !== generation) throw identityError();
  }
  function checkIdentity(): Promise<number> {
    if (!identity) return Promise.resolve(generation);
    // Serialize status reads so a slower, older check cannot restore an earlier account.
    const check = identityChecks.then(async () => {
      let current: string | null;
      try { current = await identity(); }
      catch { clearCaches(null); throw identityError(); }
      if (typeof current !== 'string' || !current.trim()) { clearCaches(null); throw identityError(); }
      if (current !== account) clearCaches(current);
      return generation;
    });
    identityChecks = check.then(() => {}, () => {});
    return check;
  }
  function scope(repository: string): RepositoryScope {
    if (typeof repository !== 'string') throw new GitHubError(400, 'Invalid repository name');
    const parts = repository.split('/');
    if (parts.length !== 2 || !parts.every((part) => NAME.test(part))) throw new GitHubError(400, 'Use owner/name for a repository.');
    return { repository, fullName: repository, key: repository.toLowerCase() };
  }
  function cached<T>(cache: Map<string, CacheEntry<T>>, key: string, expected: number, load: () => Promise<T>): Promise<T> {
    assertGeneration(expected);
    const now = Date.now();
    const entry = cache.get(key);
    if (entry && now - entry.at <= ttlMs) return entry.value;
    for (const [cachedKey, candidate] of cache) if (now - candidate.at > ttlMs) cache.delete(cachedKey);
    // A late response remains owned by its original generation, never the new account's cache.
    const value = load().then((result) => { assertGeneration(expected); return result; });
    cache.delete(key);
    while (cache.size >= MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value!);
    cache.set(key, { at: now, value });
    void value.catch(() => { if (cache.get(key)?.value === value) cache.delete(key); });
    return value;
  }
  /** Requests run with the person's own GitHub login, so failures name what that person lacks. */
  async function api(args: string[], subject = 'these repositories', missingIsUnavailable = false): Promise<unknown> {
    const result = await run('gh', ['api', ...args]).catch(() => { throw new GitHubError(503, 'GitHub could not be reached. Try again later.'); });
    if (!result) throw new GitHubError(503, 'GitHub CLI is not installed');
    if (result.code !== 0) {
      const detail = `${result.stderr ?? ''}\n${result.stdout}`;
      if (/not logged in|gh auth login|authentication required|HTTP 401/i.test(detail)) throw new GitHubError(503, 'Connect GitHub in Connectors to see repositories.');
      if (/rate.?limit|secondary limit|abuse detection|retry-after|HTTP (429|5\d\d)/i.test(detail)) throw new GitHubError(503, 'GitHub could not be reached. Try again later.');
      if (missingIsUnavailable && /HTTP 404|Not Found/i.test(detail)) throw new GitHubError(404, `Pull request unavailable in ${subject} on GitHub.`);
      // GitHub answers 404 for private repositories a person cannot see.
      if (/HTTP 40[34]|Not Found|Resource not accessible/i.test(detail)) throw new GitHubError(403, `You don't have access to ${subject} on GitHub.`);
      throw new GitHubError(503, 'GitHub could not be reached. Try again later.');
    }
    try { return JSON.parse(result.stdout); } catch { throw unreadable(); }
  }
  /** The 100 most recently updated pull requests of a repository, any state; cached briefly. */
  function pulls(repository: RepositoryScope, expected: number) {
    return cached(recent, repository.key, expected, async () => {
      const value = await api([`/repos/${repository.fullName}/pulls?state=all&sort=updated&direction=desc&per_page=100`], repository.fullName);
      if (!Array.isArray(value) || value.length > 100) throw unreadable();
      return value.map(validatePull);
    });
  }
  function exactPull(repository: RepositoryScope, number: number, expected: number) {
    return cached(explicit, `${repository.key}#${number}`, expected, async () => {
      const value = validatePull(await api([`/repos/${repository.fullName}/pulls/${number}`], repository.fullName, true));
      if (value.number !== number) throw unreadable();
      return value;
    });
  }
  return {
    /** Opaque generation token for one multi-request validation read; never exposes the account identity. */
    validationIdentity(): Promise<number> { return checkIdentity(); },
    /** Reject a multi-request response if the connected account changed at any point. */
    async assertValidationIdentity(expected: number): Promise<void> {
      await checkIdentity();
      assertGeneration(expected);
    },
    /** Fresh minimal repository access; no pull-request or repository-detail cache. */
    async validationAccess(repository: string): Promise<void> {
      const target = scope(repository);
      const expected = await checkIdentity();
      const value = await api([`/repos/${target.fullName}`], 'this repository');
      await checkIdentity();
      assertGeneration(expected);
      if (!isObject(value) || typeof value.full_name !== 'string' || value.full_name.toLowerCase() !== target.key) throw unreadable();
    },
    /** A small regular text file from the exact pinned commit, for a user-requested agent analysis. */
    async readRevisionFile(repository: string, sha: string, path: string): Promise<string> {
      const target = scope(repository);
      if (!/^[a-f0-9]{40}$/i.test(sha) || typeof path !== 'string' || path.length > 256 || !path.split('/').every(part => part && part !== '.' && part !== '..' && !/[\p{Cc}\p{Cf}]/u.test(part)) ||
        /(^|\/)(?:\.env(?:\.|$)|\.npmrc$|\.pypirc$|\.netrc$|\.gitconfig$|id_(?:rsa|ed25519)(?:\.|$)|(?:secrets?|credentials?)(?:\.|$))|\.(?:pem|key|p12|pfx|jks|keystore|mobileprovision)$/i.test(path)) throw new GitHubError(400, 'Invalid revision file path');
      const expected = await checkIdentity();
      const encoded = path.split('/').map(encodeURIComponent).join('/');
      const value = await api([`/repos/${target.fullName}/contents/${encoded}?ref=${sha}`], target.fullName);
      await checkIdentity();
      assertGeneration(expected);
      if (!isObject(value) || value.type !== 'file' || value.path !== path || value.encoding !== 'base64' || !Number.isInteger(value.size) || (value.size as number) > 8192 || (value.size as number) < 0 || typeof value.content !== 'string' || value.content.length > 16_000) throw unreadable();
      const bytes = Buffer.from(value.content.replace(/\s/g, ''), 'base64');
      if (bytes.length !== value.size || bytes.includes(0)) throw unreadable();
      const content = bytes.toString('utf8');
      if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:password|api[_-]?key|auth[_-]?token|private[_-]?key)\s*[:=]\s*["']?\S{12,}/i.test(content)) throw new GitHubError(400, 'Potential credential content; do not share through Chat');
      return content;
    },
    /** Resolve exactly one published branch, never a search, local ref, or abbreviated SHA. */
    async validationBranch(repository: string, branch: string): Promise<{ repository: string; branch: string; commitSha: string }> {
      const target = scope(repository);
      if (!validValidationBranch(branch)) throw new GitHubError(400, 'Invalid branch');
      const expected = await checkIdentity();
      let value: unknown;
      try { value = await api([`/repos/${target.fullName}/branches/${encodeURIComponent(branch)}`], 'this repository', true); }
      catch (error) {
        if (error instanceof GitHubError && error.statusCode === 404) throw new GitHubError(404, 'Branch unavailable');
        throw error;
      }
      await checkIdentity();
      assertGeneration(expected);
      if (!isObject(value) || value.name !== branch || !isObject(value.commit) || typeof value.commit.sha !== 'string' || !/^[a-f0-9]{40}$/i.test(value.commit.sha)) throw unreadable();
      return { repository, branch, commitSha: value.commit.sha };
    },
    /**
     * Pull requests that mention a task identifier (for example WEB-12) in their branch, title or body,
     * by identifier. Branches follow `type/web-12-topic`, so matching ignores case.
     */
    async linkedPullRequests(repositories: string[], identifiers: string[], manualByIdentifier: Record<string, ManualPullRequest[]> = {}): Promise<{ linked: Record<string, LinkedPullRequest[]>; inaccessible: string[]; limited?: string[]; unavailable?: string[] }> {
      // Validate the entire request before any provider read, including references for later tasks.
      if (!Array.isArray(repositories) || repositories.length > MAX_REPOSITORIES || !Array.isArray(identifiers) || identifiers.length > MAX_IDENTIFIERS
        || identifiers.some((identifier) => typeof identifier !== 'string' || !identifier.trim() || identifier.length > 100 || /[\p{Cc}\p{Cf}]/u.test(identifier))
        || !isObject(manualByIdentifier) || Object.keys(manualByIdentifier).length > MAX_IDENTIFIERS) throw new GitHubError(400, 'Invalid pull request lookup');
      const supplied = repositories.map(scope);
      const names = [...new Map(supplied.map((repository) => [repository.key, repository])).values()];
      const byKey = new Map(names.map((repository) => [repository.key, repository]));
      const patterns = [...new Set(identifiers)].map((identifier) => [identifier, new RegExp(`(^|[^a-z0-9])${escape(identifier)}(?![0-9])`, 'i')] as const);
      const manual = new Map<string, { repository: RepositoryScope; number: number }[]>();
      for (const [identifier, refs] of Object.entries(manualByIdentifier)) {
        if (!identifiers.includes(identifier) || !Array.isArray(refs) || refs.length > MAX_MANUAL_REFS) throw new GitHubError(400, 'Invalid manual pull request references');
        manual.set(identifier, refs.map((ref: unknown) => {
          if (!isObject(ref) || typeof ref.repository !== 'string' || !validNumber(ref.number)) throw new GitHubError(400, 'Invalid manual pull request reference');
          const reference = scope(ref.repository);
          const repository = byKey.get(reference.key);
          if (!repository) throw new GitHubError(400, 'Pull request repository is outside the supplied scope');
          return { repository, number: ref.number };
        }));
      }
      const requestGeneration = await checkIdentity();
      const linked: Record<string, LinkedPullRequest[]> = Object.fromEntries(patterns.map(([identifier]) => [identifier, []]));
      const inaccessible: string[] = [];
      const limited: string[] = [];
      const unavailable = new Set<string>();
      const denied = new Set<string>();
      const available = new Map<string, Json>();
      const seen = new Map(patterns.map(([identifier]) => [identifier, new Set<string>()]));
      const append = (identifier: string, repository: RepositoryScope, pull: Json) => {
        const key = `${repository.key}#${pull.number}`;
        if (seen.get(identifier)!.has(key)) return;
        seen.get(identifier)!.add(key);
        linked[identifier]!.push(linkedDTO(repository.repository, pull));
      };
      // A repository this person cannot read is reported, not fatal: other repositories still link.
      for (let offset = 0; patterns.length && offset < names.length; offset += READ_CONCURRENCY) {
        const batch = names.slice(offset, offset + READ_CONCURRENCY);
        const lists = await Promise.all(batch.map((repository) => pulls(repository, requestGeneration).catch((error: unknown) => {
          if (error instanceof GitHubError && error.statusCode === 403) return null;
          throw error;
        })));
        for (const [index, list] of lists.entries()) {
          const repository = batch[index]!;
          if (list === null) { inaccessible.push(repository.repository); denied.add(repository.key); continue; }
          if (list.length === 100) limited.push(repository.repository);
          for (const pull of list) {
            available.set(`${repository.key}#${pull.number}`, pull);
            const haystack = [(pull.head as Json | null)?.ref ?? '', pull.title, pull.body ?? ''].join('\n');
            for (const [identifier, pattern] of patterns) if (pattern.test(haystack)) append(identifier, repository, pull);
          }
        }
      }
      // Automatic matches always precede explicit references, including across repositories.
      for (const [identifier] of patterns) {
        for (const { repository, number } of manual.get(identifier) ?? []) {
          if (denied.has(repository.key)) continue;
          const key = `${repository.key}#${number}`;
          if (seen.get(identifier)!.has(key) || unavailable.has(key)) continue;
          try {
            const pull = available.get(key) ?? await exactPull(repository, number, requestGeneration);
            available.set(key, pull);
            append(identifier, repository, pull);
          } catch (error) {
            if (!(error instanceof GitHubError) || error.statusCode !== 404) throw error;
            unavailable.add(key);
          }
        }
      }
      const unavailableRefs = [...unavailable].map((key) => {
        const [repository, number] = key.split('#');
        return `${byKey.get(repository!)!.fullName}#${number}`;
      });
      await checkIdentity();
      assertGeneration(requestGeneration);
      return { linked, inaccessible, ...(limited.length ? { limited } : {}), ...(unavailableRefs.length ? { unavailable: unavailableRefs } : {}) };
    },
    /** Lists the repositories visible to this person's own GitHub login. */
    async repositories() {
      const path = '/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member';
      const pages = await api(['--paginate', '--slurp', path], 'your repositories') as Json[][];
      return pages.flat().map(repositoryDTO);
    },
    /** Every branch name of a repository, for browsing it without a worktree. */
    async branches(fullName: string): Promise<string[]> {
      const { fullName: name } = scope(fullName);
      const pages = await api(['--paginate', '--slurp', `/repos/${name}/branches?per_page=100`], name);
      if (!Array.isArray(pages)) throw unreadable();
      return pages.flat().flatMap((branch: unknown) => isObject(branch) && typeof branch.name === 'string' ? [branch.name] : []);
    },
    /** GitHub's branch diff against the repository's default branch; the API caps its changed-file list at 300. */
    async branchChanges(fullName: string, ref: string): Promise<BranchComparison> {
      const { fullName: name } = scope(fullName);
      if (!validValidationBranch(ref)) throw new GitHubError(400, 'Invalid branch');
      const expected = await checkIdentity();
      return cached(comparisons, `${name}:${ref}`, expected, async () => {
        const repository = await api([`/repos/${name}`], name);
        if (!isObject(repository) || typeof repository.default_branch !== 'string') throw unreadable();
        const reference = repository.default_branch;
        const result = await api([`/repos/${name}/compare/${encodeURIComponent(reference)}...${encodeURIComponent(ref)}?per_page=1`], name);
        if (!isObject(result) || !Array.isArray(result.files) || !isObject(result.merge_base_commit) || typeof result.merge_base_commit.sha !== 'string') throw unreadable();
        const files = result.files.flatMap((file: unknown) => {
          if (!isObject(file) || typeof file.filename !== 'string' || typeof file.status !== 'string') return [];
          return [{ path: file.filename, status: file.status === 'removed' ? 'deleted' : file.status === 'added' ? 'added' : file.status === 'renamed' ? 'renamed' : 'modified',
            ...(typeof file.patch === 'string' ? { patch: file.patch } : {}), ...(typeof file.previous_filename === 'string' ? { previousPath: file.previous_filename } : {}) }];
        });
        return { base: result.merge_base_commit.sha, reference, files, truncated: result.files.length >= 300 };
      });
    },
    /** One folder (folders first) or one file's bytes at a branch; read-only, through the person's own login. */
    async contents(fullName: string, ref: string, path: string): Promise<{ type: 'dir'; entries: { name: string; path: string; type: 'dir' | 'file' | 'symlink' | 'other'; size: number | null }[] } | { type: 'file'; bytes: Buffer }> {
      const { fullName: name } = scope(fullName);
      if (!validValidationBranch(ref)) throw new GitHubError(400, 'Invalid branch');
      if (typeof path !== 'string' || path.length > 512 || (path && !path.split('/').every(part => part && part !== '.' && part !== '..' && !/[\p{Cc}\p{Cf}]/u.test(part)))) throw new GitHubError(400, 'Invalid path');
      const encoded = path.split('/').map(encodeURIComponent).join('/');
      const value = await api([`/repos/${name}/contents/${encoded}?ref=${encodeURIComponent(ref)}`], name);
      if (Array.isArray(value)) {
        const entries = value.flatMap((entry: unknown) => {
          if (!isObject(entry) || typeof entry.name !== 'string' || typeof entry.path !== 'string') return [];
          const type: 'dir' | 'file' | 'symlink' | 'other' = entry.type === 'dir' || entry.type === 'file' || entry.type === 'symlink' ? entry.type : 'other';
          return [{ name: entry.name, path: entry.path, type, size: type === 'file' && Number.isInteger(entry.size) ? entry.size as number : null }];
        });
        const rank = (type: string) => type === 'dir' ? 0 : type === 'other' ? 2 : 1;
        return { type: 'dir', entries: entries.sort((left, right) => rank(left.type) - rank(right.type) || left.name.localeCompare(right.name)) };
      }
      if (!isObject(value) || value.type !== 'file') throw new GitHubError(409, 'Not a file or folder');
      // GitHub inlines files up to 1 MB; larger ones come back without content.
      if (value.encoding !== 'base64' || typeof value.content !== 'string') throw new GitHubError(409, 'File is too large to preview from GitHub');
      return { type: 'file', bytes: Buffer.from(value.content.replace(/\s/g, ''), 'base64') };
    },
    async repository(fullName: string) {
      const { fullName: name } = scope(fullName);
      const path = `/repos/${name}`;
      const repository = repositoryDTO(await api([path], name) as Json);
      const readme = await run('gh', ['api', `${path}/readme`, '-H', 'Accept: application/vnd.github.raw']);
      const [branches, pulls] = await Promise.all([api([`${path}/branches?per_page=50`], name), api([`${path}/pulls?state=open&per_page=20`], name)]) as [Json[], Json[]];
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
