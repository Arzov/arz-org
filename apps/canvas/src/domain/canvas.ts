export const CANVAS_SNAPSHOT_VERSION = 1 as const;

export type CanvasIssueState = "OPEN" | "CLOSED";
export type CanvasPullRequestState = "OPEN" | "CLOSED" | "MERGED";
export type CanvasSyncSource = "live" | "cache" | "none";

export interface CanvasLabel {
  readonly name: string;
  readonly color: string;
}

export interface CanvasMilestone {
  readonly title: string;
  readonly state: CanvasIssueState;
  readonly dueOn: string | null;
}

export interface CanvasAssignee {
  readonly login: string;
}

export interface CanvasIssueReference {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly url: string;
}

export interface CanvasPullRequest {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly url: string;
  readonly state: CanvasPullRequestState;
  readonly isDraft: boolean;
  readonly repository: string;
}

export interface CanvasIssue extends CanvasIssueReference {
  readonly state: CanvasIssueState;
  readonly updatedAt: string;
  readonly labels: readonly CanvasLabel[];
  readonly milestone: CanvasMilestone | null;
  readonly assignees: readonly CanvasAssignee[];
  readonly parent: CanvasIssueReference | null;
  readonly childIds: readonly string[];
  readonly linkedPullRequests: readonly CanvasPullRequest[];
}

export interface CanvasMetadataError {
  readonly issue: string;
  readonly message: string;
}

export interface CanvasSyncStatus {
  readonly source: CanvasSyncSource;
  readonly lastSyncedAt: string | null;
  readonly stale: boolean;
  readonly offline: boolean;
  readonly message: string | null;
}

export interface CanvasSnapshot {
  readonly schemaVersion: typeof CANVAS_SNAPSHOT_VERSION;
  readonly repository: string;
  readonly issues: readonly CanvasIssue[];
  readonly errors: readonly CanvasMetadataError[];
  readonly sync: CanvasSyncStatus;
}

type UnknownRecord = Record<string, unknown>;

class ItemMetadataError extends Error {}

function asRecord(value: unknown, field: string): UnknownRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ItemMetadataError(`${field} must be an object.`);
  }
  return value as UnknownRecord;
}

function asString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ItemMetadataError(`${field} must be a non-empty string.`);
  }
  return value;
}

function asInteger(value: unknown, field: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 1) {
    throw new ItemMetadataError(`${field} must be a positive integer.`);
  }
  return value as number;
}

function asBoolean(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") {
    throw new ItemMetadataError(`${field} must be a boolean.`);
  }
  return value;
}

function asDate(value: unknown, field: string): string {
  const date = asString(value, field);
  if (Number.isNaN(Date.parse(date))) {
    throw new ItemMetadataError(`${field} must be an ISO date.`);
  }
  return date;
}

function asGithubUrl(value: unknown, field: string): string {
  const candidate = asString(value, field);
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new ItemMetadataError(`${field} must be a GitHub URL.`);
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "github.com") {
    throw new ItemMetadataError(`${field} must be a GitHub URL.`);
  }
  return parsed.toString();
}

function asState<T extends string>(value: unknown, field: string, states: readonly T[]): T {
  if (typeof value !== "string" || !states.includes(value as T)) {
    throw new ItemMetadataError(`${field} has an unsupported state.`);
  }
  return value as T;
}

function connectionNodes(value: unknown, field: string): readonly unknown[] {
  const connection = asRecord(value, field);
  if (!Array.isArray(connection.nodes)) {
    throw new ItemMetadataError(`${field}.nodes must be an array.`);
  }
  return connection.nodes;
}

function normalizeReference(value: unknown, field: string): CanvasIssueReference {
  const record = asRecord(value, field);
  return {
    id: asString(record.id, `${field}.id`),
    number: asInteger(record.number, `${field}.number`),
    title: asString(record.title, `${field}.title`),
    url: asGithubUrl(record.url, `${field}.url`),
  };
}

function normalizeLabels(value: unknown): readonly CanvasLabel[] {
  return connectionNodes(value, "labels").map((node, index) => {
    const label = asRecord(node, `labels.nodes[${index}]`);
    const color = asString(label.color, `labels.nodes[${index}].color`);
    if (!/^[0-9a-f]{6}$/iu.test(color)) {
      throw new ItemMetadataError(`labels.nodes[${index}].color must be a six-digit hex color.`);
    }
    return {
      name: asString(label.name, `labels.nodes[${index}].name`),
      color: color.toLowerCase(),
    };
  });
}

function normalizeMilestone(value: unknown): CanvasMilestone | null {
  if (value === null) return null;
  const milestone = asRecord(value, "milestone");
  return {
    title: asString(milestone.title, "milestone.title"),
    state: asState(milestone.state, "milestone.state", ["OPEN", "CLOSED"]),
    dueOn: milestone.dueOn === null ? null : asDate(milestone.dueOn, "milestone.dueOn"),
  };
}

function normalizeAssignees(value: unknown): readonly CanvasAssignee[] {
  return connectionNodes(value, "assignees").map((node, index) => {
    const assignee = asRecord(node, `assignees.nodes[${index}]`);
    return { login: asString(assignee.login, `assignees.nodes[${index}].login`) };
  });
}

function normalizeParent(value: unknown): CanvasIssueReference | null {
  return value === null ? null : normalizeReference(value, "parent");
}

function normalizeChildren(value: unknown): readonly string[] {
  return connectionNodes(value, "subIssues").map((node, index) =>
    asString(asRecord(node, `subIssues.nodes[${index}]`).id, `subIssues.nodes[${index}].id`),
  );
}

function normalizePullRequests(value: unknown): readonly CanvasPullRequest[] {
  if (value === null) return [];
  return connectionNodes(value, "closedByPullRequestsReferences").map((node, index) => {
    const field = `closedByPullRequestsReferences.nodes[${index}]`;
    const pullRequest = asRecord(node, field);
    const repository = asRecord(pullRequest.repository, `${field}.repository`);
    return {
      id: asString(pullRequest.id, `${field}.id`),
      number: asInteger(pullRequest.number, `${field}.number`),
      title: asString(pullRequest.title, `${field}.title`),
      url: asGithubUrl(pullRequest.url, `${field}.url`),
      state: asState(pullRequest.state, `${field}.state`, ["OPEN", "CLOSED", "MERGED"]),
      isDraft: asBoolean(pullRequest.isDraft, `${field}.isDraft`),
      repository: asString(repository.nameWithOwner, `${field}.repository.nameWithOwner`),
    };
  });
}

function issueReferenceForError(value: unknown, index: number): string {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const number = (value as UnknownRecord).number;
    if (Number.isSafeInteger(number) && (number as number) > 0) return `#${String(number)}`;
  }
  return `Issue item ${String(index + 1)}`;
}

export function normalizeIssue(value: unknown): CanvasIssue {
  const issue = asRecord(value, "issue");
  const reference = normalizeReference(issue, "issue");
  return {
    ...reference,
    state: asState(issue.state, "issue.state", ["OPEN", "CLOSED"]),
    updatedAt: asDate(issue.updatedAt, "issue.updatedAt"),
    labels: normalizeLabels(issue.labels),
    milestone: normalizeMilestone(issue.milestone),
    assignees: normalizeAssignees(issue.assignees),
    parent: normalizeParent(issue.parent),
    childIds: normalizeChildren(issue.subIssues),
    linkedPullRequests: normalizePullRequests(issue.closedByPullRequestsReferences),
  };
}

export function normalizeCanvasSnapshot(
  repository: string,
  issueNodes: readonly unknown[],
  syncedAt: string,
): CanvasSnapshot {
  const issues: CanvasIssue[] = [];
  const errors: CanvasMetadataError[] = [];

  issueNodes.forEach((node, index) => {
    try {
      issues.push(normalizeIssue(node));
    } catch (error) {
      const detail = error instanceof ItemMetadataError ? error.message : "Unexpected metadata failure.";
      errors.push({
        issue: issueReferenceForError(node, index),
        message: `Issue metadata is invalid: ${detail}`,
      });
    }
  });

  return {
    schemaVersion: CANVAS_SNAPSHOT_VERSION,
    repository: asString(repository, "repository"),
    issues,
    errors,
    sync: {
      source: "live",
      lastSyncedAt: asDate(syncedAt, "syncedAt"),
      stale: false,
      offline: false,
      message: null,
    },
  };
}
