import type { CanvasIssueSource } from "../application/load-canvas";

export const GITHUB_GRAPHQL_ENDPOINT = "https://api.github.com/graphql";
export const GITHUB_ISSUES_QUERY = `
  query CanvasIssues($owner: String!, $name: String!, $cursor: String) {
    repository(owner: $owner, name: $name) {
      issues(first: 100, after: $cursor, orderBy: { field: UPDATED_AT, direction: DESC }) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          id
          number
          title
          url
          state
          updatedAt
          labels(first: 100) {
            nodes { name color }
          }
          milestone { title state dueOn }
          assignees(first: 100) {
            nodes { login }
          }
          parent { id number title url }
          subIssues(first: 100) {
            nodes { id number title url }
          }
          closedByPullRequestsReferences(first: 100, includeClosedPrs: true) {
            nodes {
              id
              number
              title
              url
              state
              isDraft
              repository { nameWithOwner }
            }
          }
        }
      }
    }
  }
`;

export interface GitHubClientOptions {
  readonly token: string;
  readonly repository: string;
  readonly timeoutMs?: number;
  readonly fetch?: typeof globalThis.fetch;
}

interface GitHubPage {
  readonly nodes: readonly unknown[];
  readonly hasNextPage: boolean;
  readonly endCursor: string | null;
}

type UnknownRecord = Record<string, unknown>;

export class GitHubReadError extends Error {
  override readonly name = "GitHubReadError";
}

function record(value: unknown): UnknownRecord | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function parsePage(payload: unknown): GitHubPage {
  const root = record(payload);
  if (root === null || (Array.isArray(root.errors) && root.errors.length > 0)) {
    throw new GitHubReadError("GitHub GraphQL returned an error.");
  }
  const data = record(root.data);
  const repository = record(data?.repository);
  const issues = record(repository?.issues);
  const pageInfo = record(issues?.pageInfo);
  if (
    !Array.isArray(issues?.nodes) ||
    typeof pageInfo?.hasNextPage !== "boolean" ||
    !(typeof pageInfo.endCursor === "string" || pageInfo.endCursor === null)
  ) {
    throw new GitHubReadError("GitHub GraphQL returned an invalid response.");
  }
  if (pageInfo.hasNextPage && (pageInfo.endCursor === null || pageInfo.endCursor.length === 0)) {
    throw new GitHubReadError("GitHub GraphQL pagination metadata is invalid.");
  }
  return {
    nodes: issues.nodes,
    hasNextPage: pageInfo.hasNextPage,
    endCursor: pageInfo.endCursor,
  };
}

function splitRepository(repository: string): readonly [string, string] {
  const parts = repository.split("/");
  if (parts.length !== 2 || parts.some((part) => !/^[a-z0-9_.-]+$/iu.test(part))) {
    throw new GitHubReadError("CANVAS_REPOSITORY must use the owner/name format.");
  }
  return [parts[0] as string, parts[1] as string];
}

export class GitHubClient implements CanvasIssueSource {
  private readonly token: string;
  private readonly owner: string;
  private readonly name: string;
  private readonly timeoutMs: number;
  private readonly fetchImplementation: typeof globalThis.fetch;

  constructor(options: GitHubClientOptions) {
    if (options.token.trim().length === 0) {
      throw new GitHubReadError("CANVAS_GITHUB_TOKEN is required.");
    }
    const [owner, name] = splitRepository(options.repository);
    const timeoutMs = options.timeoutMs ?? 10_000;
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
      throw new GitHubReadError("GitHub timeout must be a positive finite number.");
    }
    this.token = options.token;
    this.owner = owner;
    this.name = name;
    this.timeoutMs = timeoutMs;
    this.fetchImplementation = options.fetch ?? globalThis.fetch;
  }

  async fetchIssueNodes(): Promise<readonly unknown[]> {
    const nodes: unknown[] = [];
    let cursor: string | null = null;
    do {
      const page = await this.fetchPage(cursor);
      nodes.push(...page.nodes);
      cursor = page.hasNextPage ? page.endCursor : null;
    } while (cursor !== null);
    return nodes;
  }

  private async fetchPage(cursor: string | null): Promise<GitHubPage> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImplementation(GITHUB_GRAPHQL_ENDPOINT, {
        method: "POST",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
          "User-Agent": "arzov-local-canvas",
        },
        body: JSON.stringify({
          query: GITHUB_ISSUES_QUERY,
          variables: { owner: this.owner, name: this.name, cursor },
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new GitHubReadError(`GitHub GraphQL read failed with status ${String(response.status)}.`);
      }
      return parsePage(await response.json());
    } catch (error) {
      if (controller.signal.aborted) {
        throw new GitHubReadError("GitHub GraphQL read timed out.");
      }
      if (error instanceof GitHubReadError) throw error;
      throw new GitHubReadError("GitHub GraphQL read failed.");
    } finally {
      clearTimeout(timeout);
    }
  }
}
