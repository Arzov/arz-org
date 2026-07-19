import { describe, expect, it } from "vitest";
import { normalizeCanvasSnapshot, normalizeIssue } from "../../src/domain/canvas";

function issue(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "ISSUE_1",
    number: 1,
    title: "Agentic Operations",
    url: "https://github.com/Arzov/arz-workspace/issues/1",
    state: "OPEN",
    updatedAt: "2026-07-18T12:00:00.000Z",
    labels: { nodes: [{ name: "work:feature", color: "1A7F37" }] },
    milestone: { title: "Operations", state: "OPEN", dueOn: "2026-08-01T00:00:00Z" },
    assignees: { nodes: [{ login: "octocat" }] },
    parent: {
      id: "ISSUE_PARENT",
      number: 10,
      title: "Initiative",
      url: "https://github.com/Arzov/arz-workspace/issues/10",
    },
    subIssues: { nodes: [{ id: "ISSUE_CHILD", number: 2, title: "Child" }] },
    closedByPullRequestsReferences: {
      nodes: [
        {
          id: "PR_2",
          number: 2,
          title: "Implement Canvas",
          url: "https://github.com/Arzov/arz-workspace/pull/2",
          state: "MERGED",
          isDraft: false,
          repository: { nameWithOwner: "Arzov/arz-workspace" },
        },
      ],
    },
    ...overrides,
  };
}

describe("Canvas Issue normalization", () => {
  it("normalizes hierarchy, labels, assignees, milestone, and linked PR state", () => {
    const normalized = normalizeIssue(issue());

    expect(normalized).toMatchObject({
      id: "ISSUE_1",
      number: 1,
      state: "OPEN",
      labels: [{ name: "work:feature", color: "1a7f37" }],
      milestone: { title: "Operations", state: "OPEN", dueOn: "2026-08-01T00:00:00Z" },
      assignees: [{ login: "octocat" }],
      parent: { id: "ISSUE_PARENT", number: 10 },
      childIds: ["ISSUE_CHILD"],
      linkedPullRequests: [
        {
          number: 2,
          state: "MERGED",
          isDraft: false,
          repository: "Arzov/arz-workspace",
        },
      ],
    });
  });

  it("accepts null optional metadata and a null linked-PR connection", () => {
    const normalized = normalizeIssue(
      issue({
        milestone: null,
        parent: null,
        labels: { nodes: [] },
        assignees: { nodes: [] },
        subIssues: { nodes: [] },
        closedByPullRequestsReferences: null,
      }),
    );

    expect(normalized).toMatchObject({
      milestone: null,
      parent: null,
      labels: [],
      assignees: [],
      childIds: [],
      linkedPullRequests: [],
    });
  });

  it("isolates each malformed Issue and preserves valid items", () => {
    const snapshot = normalizeCanvasSnapshot(
      "Arzov/arz-workspace",
      [issue({ parent: null }), issue({ number: 22, title: "" }), null],
      "2026-07-18T12:00:00.000Z",
    );

    expect(snapshot.issues).toHaveLength(1);
    expect(snapshot.errors).toEqual([
      {
        issue: "#22",
        message: "Issue metadata is invalid: issue.title must be a non-empty string.",
      },
      {
        issue: "Issue item 3",
        message: "Issue metadata is invalid: issue must be an object.",
      },
    ]);
    expect(snapshot.sync).toEqual({
      source: "live",
      lastSyncedAt: "2026-07-18T12:00:00.000Z",
      stale: false,
      offline: false,
      message: null,
    });
  });

  it.each([
    ["non-object Issue", null],
    ["non-string ID", issue({ id: 1 })],
    ["invalid number", issue({ number: 0 })],
    ["invalid URL", issue({ url: "javascript:alert(1)" })],
    ["unparseable URL", issue({ url: "not a url" })],
    ["unsupported state", issue({ state: "PENDING" })],
    ["invalid update date", issue({ updatedAt: "not-a-date" })],
    ["invalid labels connection", issue({ labels: null })],
    ["invalid label nodes", issue({ labels: { nodes: null } })],
    ["invalid label node", issue({ labels: { nodes: [null] } })],
    ["invalid label color", issue({ labels: { nodes: [{ name: "label", color: "xyz" }] } })],
    ["invalid milestone", issue({ milestone: [] })],
    ["invalid milestone date", issue({ milestone: { title: "M", state: "OPEN", dueOn: false } })],
    ["invalid assignee", issue({ assignees: { nodes: [{ login: "" }] } })],
    ["invalid parent", issue({ parent: "parent" })],
    ["invalid child", issue({ subIssues: { nodes: [{}] } })],
    ["invalid PR", issue({ closedByPullRequestsReferences: { nodes: [{}] } })],
    [
      "invalid PR repository",
      issue({
        closedByPullRequestsReferences: {
          nodes: [
            {
              id: "PR",
              number: 1,
              title: "PR",
              url: "https://github.com/Arzov/arz-workspace/pull/1",
              state: "OPEN",
              isDraft: true,
              repository: null,
            },
          ],
        },
      }),
    ],
    [
      "invalid PR draft flag",
      issue({
        closedByPullRequestsReferences: {
          nodes: [
            {
              id: "PR",
              number: 1,
              title: "PR",
              url: "https://github.com/Arzov/arz-workspace/pull/1",
              state: "OPEN",
              isDraft: "no",
              repository: { nameWithOwner: "Arzov/arz-workspace" },
            },
          ],
        },
      }),
    ],
  ])("rejects %s metadata", (_name, value) => {
    expect(() => normalizeIssue(value)).toThrow();
  });

  it("validates snapshot-level repository and sync date fields", () => {
    expect(() => normalizeCanvasSnapshot("", [], "2026-07-18T12:00:00Z")).toThrow(
      "repository must be a non-empty string",
    );
    expect(() => normalizeCanvasSnapshot("Arzov/arz-workspace", [], "never")).toThrow(
      "syncedAt must be an ISO date",
    );
  });
});
