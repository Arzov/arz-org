import { describe, expect, it, vi } from "vitest";
import { LoadCanvas, type CanvasSnapshotStore } from "../../src/application/load-canvas";
import { normalizeCanvasSnapshot, type CanvasSnapshot } from "../../src/domain/canvas";

const NOW = new Date("2026-07-18T12:00:00.000Z");

function issue(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "ISSUE_1",
    number: 1,
    title: "Canvas",
    url: "https://github.com/Arzov/arz-workspace/issues/1",
    state: "OPEN",
    updatedAt: "2026-07-18T11:00:00.000Z",
    labels: { nodes: [] },
    milestone: null,
    assignees: { nodes: [] },
    parent: null,
    subIssues: { nodes: [] },
    closedByPullRequestsReferences: { nodes: [] },
    ...overrides,
  };
}

function snapshot(syncedAt = "2026-07-18T11:59:30.000Z"): CanvasSnapshot {
  return normalizeCanvasSnapshot("Arzov/arz-workspace", [issue()], syncedAt);
}

function store(overrides: Partial<CanvasSnapshotStore> = {}): CanvasSnapshotStore {
  return {
    read: vi.fn().mockResolvedValue(null),
    write: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function createLoadCanvas(options: {
  nodes?: readonly unknown[];
  sourceError?: Error;
  snapshotStore?: CanvasSnapshotStore;
  staleAfterMs?: number;
} = {}): LoadCanvas {
  const fetchIssueNodes = options.sourceError
    ? vi.fn().mockRejectedValue(options.sourceError)
    : vi.fn().mockResolvedValue(options.nodes ?? [issue()]);
  return new LoadCanvas({
    repository: "Arzov/arz-workspace",
    staleAfterMs: options.staleAfterMs ?? 60_000,
    source: { fetchIssueNodes },
    store: options.snapshotStore ?? store(),
    clock: { now: () => NOW },
  });
}

describe("LoadCanvas", () => {
  it("loads live data first and atomically delegates snapshot persistence", async () => {
    const snapshotStore = store();
    const useCase = createLoadCanvas({ snapshotStore });

    const result = await useCase.execute();

    expect(result.sync).toMatchObject({ source: "live", offline: false, stale: false });
    expect(result.issues).toHaveLength(1);
    expect(snapshotStore.write).toHaveBeenCalledWith(result);
    expect(snapshotStore.read).not.toHaveBeenCalled();
  });

  it("isolates partial malformed live metadata", async () => {
    const result = await createLoadCanvas({ nodes: [issue(), issue({ number: 2, title: "" })] }).execute();

    expect(result.issues).toHaveLength(1);
    expect(result.errors).toEqual([
      expect.objectContaining({ issue: "#2", message: expect.stringContaining("metadata is invalid") }),
    ]);
  });

  it("returns live data with a visible cache warning when persistence fails", async () => {
    const snapshotStore = store({ write: vi.fn().mockRejectedValue(new Error("read-only")) });

    const result = await createLoadCanvas({ snapshotStore }).execute();

    expect(result.sync.source).toBe("live");
    expect(result.sync.message).toContain("could not be updated");
  });

  it("performs a fresh source read on every manual-style execution", async () => {
    const fetchIssueNodes = vi.fn().mockResolvedValue([issue()]);
    const useCase = new LoadCanvas({
      repository: "Arzov/arz-workspace",
      staleAfterMs: 60_000,
      source: { fetchIssueNodes },
      store: store(),
      clock: { now: () => NOW },
    });

    await useCase.execute();
    await useCase.execute();

    expect(fetchIssueNodes).toHaveBeenCalledTimes(2);
  });

  it("uses a fresh cache while visibly offline", async () => {
    const result = await createLoadCanvas({
      sourceError: new Error("offline"),
      snapshotStore: store({ read: vi.fn().mockResolvedValue(snapshot()) }),
    }).execute();

    expect(result.sync).toEqual({
      source: "cache",
      lastSyncedAt: "2026-07-18T11:59:30.000Z",
      stale: false,
      offline: true,
      message: "GitHub is unavailable. Showing the latest local snapshot.",
    });
  });

  it.each([
    ["old", snapshot("2026-07-18T10:00:00.000Z")],
    [
      "missing sync date",
      {
        ...snapshot(),
        sync: { ...snapshot().sync, lastSyncedAt: null },
      },
    ],
    [
      "invalid sync date",
      {
        ...snapshot(),
        sync: { ...snapshot().sync, lastSyncedAt: "invalid" },
      },
    ],
  ])("marks a %s cached snapshot stale", async (_name, cached) => {
    const result = await createLoadCanvas({
      sourceError: new Error("offline"),
      snapshotStore: store({ read: vi.fn().mockResolvedValue(cached) }),
    }).execute();

    expect(result.sync).toMatchObject({ source: "cache", stale: true, offline: true });
    expect(result.sync.message).toContain("stale local snapshot");
  });

  it.each([
    ["missing", vi.fn().mockResolvedValue(null)],
    ["unreadable", vi.fn().mockRejectedValue(new Error("denied"))],
  ])("returns an offline empty board when the cache is %s", async (_name, read) => {
    const result = await createLoadCanvas({
      sourceError: new Error("offline"),
      snapshotStore: store({ read }),
    }).execute();

    expect(result).toMatchObject({
      repository: "Arzov/arz-workspace",
      issues: [],
      errors: [],
      sync: { source: "none", lastSyncedAt: null, stale: true, offline: true },
    });
  });

  it("uses the system clock when no clock is injected", async () => {
    const result = await new LoadCanvas({
      repository: "Arzov/arz-workspace",
      staleAfterMs: 60_000,
      source: { fetchIssueNodes: vi.fn().mockResolvedValue([]) },
      store: store(),
    }).execute();

    expect(Date.parse(result.sync.lastSyncedAt ?? "")).not.toBeNaN();
  });

  it.each([-1, Infinity, Number.NaN])("rejects an invalid stale threshold: %s", (staleAfterMs) => {
    expect(
      () =>
        new LoadCanvas({
          repository: "Arzov/arz-workspace",
          staleAfterMs,
          source: { fetchIssueNodes: vi.fn() },
          store: store(),
        }),
    ).toThrow("staleAfterMs must be a non-negative finite number");
  });
});
