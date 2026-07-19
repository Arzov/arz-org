import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GITHUB_GRAPHQL_ENDPOINT,
  GITHUB_ISSUES_QUERY,
  GitHubClient,
} from "../../src/infrastructure/github-client";

function page(nodes: readonly unknown[], hasNextPage = false, endCursor: string | null = null): Response {
  return Response.json({
    data: {
      repository: {
        issues: { nodes, pageInfo: { hasNextPage, endCursor } },
      },
    },
  });
}

describe("GitHubClient", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("paginates a read-only GraphQL query and keeps the token only in Authorization", async () => {
    const token = "test-secret-value";
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(page([{ id: "one" }], true, "cursor-1"))
      .mockResolvedValueOnce(page([{ id: "two" }]));
    const client = new GitHubClient({
      token,
      repository: "Arzov/arz-workspace",
      fetch: fetchMock,
    });

    await expect(client.fetchIssueNodes()).resolves.toEqual([{ id: "one" }, { id: "two" }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(GITHUB_ISSUES_QUERY).toMatch(/^\s*query\s/u);
    expect(GITHUB_ISSUES_QUERY).not.toMatch(/\bmutation\b/iu);
    expect(GITHUB_ISSUES_QUERY).toContain("parent { id number title url }");
    expect(GITHUB_ISSUES_QUERY).toContain("subIssues(first: 100)");
    expect(GITHUB_ISSUES_QUERY).toContain("includeClosedPrs: true");

    const firstRequest = fetchMock.mock.calls[0];
    const secondRequest = fetchMock.mock.calls[1];
    expect(firstRequest?.[0]).toBe(GITHUB_GRAPHQL_ENDPOINT);
    expect(firstRequest?.[1]?.method).toBe("POST");
    expect(new Headers(firstRequest?.[1]?.headers).get("Authorization")).toBe(`Bearer ${token}`);
    expect(firstRequest?.[1]?.body).not.toContain(token);
    expect(JSON.parse(String(firstRequest?.[1]?.body))).toMatchObject({
      variables: { owner: "Arzov", name: "arz-workspace", cursor: null },
    });
    expect(JSON.parse(String(secondRequest?.[1]?.body))).toMatchObject({
      variables: { cursor: "cursor-1" },
    });
  });

  it("returns malformed nodes for domain-level per-item isolation", async () => {
    const client = new GitHubClient({
      token: "secret",
      repository: "Arzov/arz-workspace",
      fetch: vi.fn<typeof fetch>().mockResolvedValue(page([null, { number: 1 }])),
    });

    await expect(client.fetchIssueNodes()).resolves.toEqual([null, { number: 1 }]);
  });

  it.each([
    ["GraphQL errors", Response.json({ errors: [{ message: "test-secret-value" }] })],
    ["invalid envelope", Response.json({ data: { repository: null } })],
    [
      "invalid cursor",
      Response.json({
        data: {
          repository: {
            issues: { nodes: [], pageInfo: { hasNextPage: true, endCursor: "" } },
          },
        },
      }),
    ],
    ["HTTP failure", new Response("test-secret-value", { status: 500 })],
  ])("redacts token-bearing %s responses", async (_name, response) => {
    const client = new GitHubClient({
      token: "test-secret-value",
      repository: "Arzov/arz-workspace",
      fetch: vi.fn<typeof fetch>().mockResolvedValue(response),
    });

    const error = await client.fetchIssueNodes().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toContain("test-secret-value");
  });

  it("redacts transport and JSON parsing failures", async () => {
    const transport = new GitHubClient({
      token: "transport-secret",
      repository: "Arzov/arz-workspace",
      fetch: vi.fn<typeof fetch>().mockRejectedValue(new Error("transport-secret")),
    });
    const invalidJson = new GitHubClient({
      token: "json-secret",
      repository: "Arzov/arz-workspace",
      fetch: vi.fn<typeof fetch>().mockResolvedValue(new Response("not json")),
    });

    await expect(transport.fetchIssueNodes()).rejects.toThrow("GitHub GraphQL read failed.");
    await expect(invalidJson.fetchIssueNodes()).rejects.toThrow("GitHub GraphQL read failed.");
  });

  it("aborts a request at the configured timeout without exposing the token", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn<typeof fetch>((_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("timeout-secret")));
      }),
    );
    const client = new GitHubClient({
      token: "timeout-secret",
      repository: "Arzov/arz-workspace",
      timeoutMs: 5,
      fetch: fetchMock,
    });

    const request = client.fetchIssueNodes();
    const rejection = expect(request).rejects.toThrow("GitHub GraphQL read timed out.");
    await vi.advanceTimersByTimeAsync(5);
    await rejection;
  });

  it.each([
    [{ token: "", repository: "Arzov/arz-workspace" }, "CANVAS_GITHUB_TOKEN is required"],
    [{ token: "secret", repository: "missing-slash" }, "owner/name"],
    [{ token: "secret", repository: "Arzov/invalid repo" }, "owner/name"],
    [{ token: "secret", repository: "Arzov/arz-workspace", timeoutMs: 0 }, "positive finite"],
    [{ token: "secret", repository: "Arzov/arz-workspace", timeoutMs: Infinity }, "positive finite"],
  ])("rejects invalid configuration", (options, message) => {
    expect(() => new GitHubClient(options)).toThrow(message);
  });
});
