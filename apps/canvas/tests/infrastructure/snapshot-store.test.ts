import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeCanvasSnapshot, type CanvasSnapshot } from "../../src/domain/canvas";
import { SnapshotStore, type SnapshotFileSystem } from "../../src/infrastructure/snapshot-store";

const temporaryDirectories: string[] = [];

function fullSnapshot(): CanvasSnapshot {
  return normalizeCanvasSnapshot(
    "Arzov/arz-workspace",
    [
      {
        id: "ISSUE_1",
        number: 1,
        title: "Canvas",
        url: "https://github.com/Arzov/arz-workspace/issues/1",
        state: "OPEN",
        updatedAt: "2026-07-18T12:00:00Z",
        labels: { nodes: [{ name: "work:feature", color: "123abc" }] },
        milestone: { title: "Operations", state: "OPEN", dueOn: null },
        assignees: { nodes: [{ login: "octocat" }] },
        parent: {
          id: "ISSUE_9",
          number: 9,
          title: "Initiative",
          url: "https://github.com/Arzov/arz-workspace/issues/9",
        },
        subIssues: { nodes: [{ id: "ISSUE_2" }] },
        closedByPullRequestsReferences: {
          nodes: [
            {
              id: "PR_1",
              number: 1,
              title: "Canvas PR",
              url: "https://github.com/Arzov/arz-workspace/pull/1",
              state: "OPEN",
              isDraft: true,
              repository: { nameWithOwner: "Arzov/arz-workspace" },
            },
          ],
        },
      },
      { number: 99, title: "" },
    ],
    "2026-07-18T12:00:00Z",
  );
}

function fileSystem(overrides: Partial<SnapshotFileSystem> = {}): SnapshotFileSystem {
  return {
    readFile: vi.fn().mockRejectedValue(Object.assign(new Error("missing"), { code: "ENOENT" })),
    mkdir: vi.fn().mockResolvedValue(undefined),
    writeFile: vi.fn().mockResolvedValue(undefined),
    rename: vi.fn().mockResolvedValue(undefined),
    rm: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe("SnapshotStore", () => {
  afterEach(async () => {
    await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true })));
  });

  it("atomically persists and reads a token-free normalized snapshot", async () => {
    const directory = await mkdtemp(join(tmpdir(), "arzov-canvas-"));
    temporaryDirectories.push(directory);
    const path = join(directory, "nested", "snapshot.json");
    const store = new SnapshotStore(path, undefined, () => "atomic-id");
    const snapshot = fullSnapshot();
    const valueWithAccidentalSecret = Object.assign({}, snapshot, { token: "must-not-be-written" });

    await store.write(valueWithAccidentalSecret);

    const serialized = await readFile(path, "utf8");
    expect(serialized).not.toContain("must-not-be-written");
    expect(serialized).not.toContain('"token"');
    expect(await readdir(join(directory, "nested"))).toEqual(["snapshot.json"]);
    await expect(store.read()).resolves.toEqual(snapshot);
  });

  it("drops unknown token-bearing fields from an otherwise valid cache", async () => {
    const cached = Object.assign({}, fullSnapshot(), { token: "cached-secret" });
    const store = new SnapshotStore(
      "/cache.json",
      fileSystem({ readFile: vi.fn().mockResolvedValue(JSON.stringify(cached)) }),
    );

    const result = await store.read();
    expect(JSON.stringify(result)).not.toContain("cached-secret");
    expect(result).toEqual(fullSnapshot());
  });

  it("uses a restrictive file mode and rename-based atomic replacement", async () => {
    const fs = fileSystem();
    const store = new SnapshotStore("/cache/snapshot.json", fs, () => "fixed");

    await store.write(fullSnapshot());

    expect(fs.mkdir).toHaveBeenCalledWith("/cache", { recursive: true });
    expect(fs.writeFile).toHaveBeenCalledWith(
      "/cache/snapshot.json.fixed.tmp",
      expect.not.stringContaining("CANVAS_GITHUB_TOKEN"),
      { encoding: "utf8", mode: 0o600 },
    );
    expect(fs.rename).toHaveBeenCalledWith("/cache/snapshot.json.fixed.tmp", "/cache/snapshot.json");
  });

  it("allowlists null and empty optional Issue metadata", async () => {
    const fs = fileSystem();
    const source = fullSnapshot();
    const sourceIssue = source.issues[0];
    if (sourceIssue === undefined) throw new Error("Expected a normalized Issue fixture.");
    const minimalSnapshot: CanvasSnapshot = {
      ...source,
      issues: [
        {
          ...sourceIssue,
          labels: [],
          milestone: null,
          assignees: [],
          parent: null,
          childIds: [],
          linkedPullRequests: [],
        },
      ],
      errors: [],
    };
    const store = new SnapshotStore("/cache.json", fs, () => "minimal");

    await store.write(minimalSnapshot);

    const serialized = String(vi.mocked(fs.writeFile).mock.calls[0]?.[1]);
    expect(JSON.parse(serialized)).toMatchObject({
      issues: [{ labels: [], milestone: null, assignees: [], parent: null, linkedPullRequests: [] }],
    });
  });

  it.each([
    ["missing", Object.assign(new Error("missing"), { code: "ENOENT" })],
    ["corrupt JSON", "{not-json"],
    ["wrong schema", JSON.stringify({ schemaVersion: 2 })],
    ["invalid structure", JSON.stringify({ schemaVersion: 1, repository: "repo" })],
    [
      "invalid Issue",
      JSON.stringify({
        ...fullSnapshot(),
        issues: [{ id: null }],
      }),
    ],
    [
      "invalid metadata error",
      JSON.stringify({
        ...fullSnapshot(),
        errors: [{ issue: 1, message: null }],
      }),
    ],
    [
      "invalid sync",
      JSON.stringify({
        ...fullSnapshot(),
        sync: { source: "remote", lastSyncedAt: false, stale: "yes", offline: null, message: 1 },
      }),
    ],
  ])("returns null for a %s cache", async (_name, cachedValue) => {
    const readFileMock =
      cachedValue instanceof Error
        ? vi.fn().mockRejectedValue(cachedValue)
        : vi.fn().mockResolvedValue(cachedValue);
    const store = new SnapshotStore("/cache.json", fileSystem({ readFile: readFileMock }));

    await expect(store.read()).resolves.toBeNull();
  });

  it("propagates non-missing read errors", async () => {
    const store = new SnapshotStore(
      "/cache.json",
      fileSystem({ readFile: vi.fn().mockRejectedValue(Object.assign(new Error("denied"), { code: "EACCES" })) }),
    );

    await expect(store.read()).rejects.toThrow("denied");
  });

  it("removes a temporary file and preserves the original write error", async () => {
    const fs = fileSystem({ rename: vi.fn().mockRejectedValue(new Error("rename failed")) });
    const store = new SnapshotStore("/cache.json", fs, () => "failed");

    await expect(store.write(fullSnapshot())).rejects.toThrow("rename failed");
    expect(fs.rm).toHaveBeenCalledWith("/cache.json.failed.tmp", { force: true });
  });

  it("preserves the original error when temporary cleanup also fails", async () => {
    const fs = fileSystem({
      writeFile: vi.fn().mockRejectedValue(new Error("disk full")),
      rm: vi.fn().mockRejectedValue(new Error("cleanup failed")),
    });
    const store = new SnapshotStore("snapshot.json", fs, () => "failed");

    await expect(store.write(fullSnapshot())).rejects.toThrow("disk full");
  });

  it("propagates directory creation errors before writing", async () => {
    const fs = fileSystem({ mkdir: vi.fn().mockRejectedValue(new Error("read-only")) });
    const store = new SnapshotStore("/cache/snapshot.json", fs);

    await expect(store.write(fullSnapshot())).rejects.toThrow("read-only");
    expect(fs.writeFile).not.toHaveBeenCalled();
  });
});
