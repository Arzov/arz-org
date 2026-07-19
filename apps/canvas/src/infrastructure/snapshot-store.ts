import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";
import {
  CANVAS_SNAPSHOT_VERSION,
  type CanvasIssue,
  type CanvasMetadataError,
  type CanvasSnapshot,
} from "../domain/canvas";
import type { CanvasSnapshotStore as CanvasSnapshotStorePort } from "../application/load-canvas";

export interface SnapshotFileSystem {
  readFile(path: string, encoding: "utf8"): Promise<string>;
  mkdir(path: string, options: { recursive: true }): Promise<unknown>;
  writeFile(path: string, data: string, options: { encoding: "utf8"; mode: number }): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  rm(path: string, options: { force: true }): Promise<void>;
}

const nodeFileSystem: SnapshotFileSystem = { readFile, mkdir, writeFile, rename, rm };

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIssue(value: unknown): value is CanvasIssue {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    Number.isSafeInteger(value.number) &&
    typeof value.title === "string" &&
    typeof value.url === "string" &&
    (value.state === "OPEN" || value.state === "CLOSED") &&
    typeof value.updatedAt === "string" &&
    Array.isArray(value.labels) &&
    Array.isArray(value.assignees) &&
    Array.isArray(value.childIds) &&
    Array.isArray(value.linkedPullRequests)
  );
}

function isMetadataError(value: unknown): value is CanvasMetadataError {
  return isRecord(value) && typeof value.issue === "string" && typeof value.message === "string";
}

function parseSnapshot(value: unknown): CanvasSnapshot | null {
  if (!isRecord(value) || value.schemaVersion !== CANVAS_SNAPSHOT_VERSION) return null;
  const sync = isRecord(value.sync) ? value.sync : null;
  if (
    typeof value.repository !== "string" ||
    !Array.isArray(value.issues) ||
    !value.issues.every(isIssue) ||
    !Array.isArray(value.errors) ||
    !value.errors.every(isMetadataError) ||
    sync === null ||
    !["live", "cache", "none"].includes(String(sync.source)) ||
    !(typeof sync.lastSyncedAt === "string" || sync.lastSyncedAt === null) ||
    typeof sync.stale !== "boolean" ||
    typeof sync.offline !== "boolean" ||
    !(typeof sync.message === "string" || sync.message === null)
  ) {
    return null;
  }
  return publicSnapshot(value as unknown as CanvasSnapshot);
}

function publicSnapshot(snapshot: CanvasSnapshot): CanvasSnapshot {
  return {
    schemaVersion: CANVAS_SNAPSHOT_VERSION,
    repository: snapshot.repository,
    issues: snapshot.issues.map((issue) => ({
      id: issue.id,
      number: issue.number,
      title: issue.title,
      url: issue.url,
      state: issue.state,
      updatedAt: issue.updatedAt,
      labels: issue.labels.map((label) => ({ name: label.name, color: label.color })),
      milestone:
        issue.milestone === null
          ? null
          : {
              title: issue.milestone.title,
              state: issue.milestone.state,
              dueOn: issue.milestone.dueOn,
            },
      assignees: issue.assignees.map((assignee) => ({ login: assignee.login })),
      parent:
        issue.parent === null
          ? null
          : {
              id: issue.parent.id,
              number: issue.parent.number,
              title: issue.parent.title,
              url: issue.parent.url,
            },
      childIds: [...issue.childIds],
      linkedPullRequests: issue.linkedPullRequests.map((pullRequest) => ({
        id: pullRequest.id,
        number: pullRequest.number,
        title: pullRequest.title,
        url: pullRequest.url,
        state: pullRequest.state,
        isDraft: pullRequest.isDraft,
        repository: pullRequest.repository,
      })),
    })),
    errors: snapshot.errors.map((error) => ({ issue: error.issue, message: error.message })),
    sync: {
      source: snapshot.sync.source,
      lastSyncedAt: snapshot.sync.lastSyncedAt,
      stale: snapshot.sync.stale,
      offline: snapshot.sync.offline,
      message: snapshot.sync.message,
    },
  };
}

function isMissingFile(error: unknown): boolean {
  return isRecord(error) && error.code === "ENOENT";
}

export class SnapshotStore implements CanvasSnapshotStorePort {
  constructor(
    private readonly path: string,
    private readonly fileSystem: SnapshotFileSystem = nodeFileSystem,
    private readonly createId: () => string = randomUUID,
  ) {}

  async read(): Promise<CanvasSnapshot | null> {
    try {
      const serialized = await this.fileSystem.readFile(this.path, "utf8");
      return parseSnapshot(JSON.parse(serialized) as unknown);
    } catch (error) {
      if (isMissingFile(error) || error instanceof SyntaxError) return null;
      throw error;
    }
  }

  async write(snapshot: CanvasSnapshot): Promise<void> {
    const temporaryPath = `${this.path}.${this.createId()}.tmp`;
    await this.fileSystem.mkdir(dirname(this.path), { recursive: true });
    try {
      await this.fileSystem.writeFile(temporaryPath, `${JSON.stringify(publicSnapshot(snapshot), null, 2)}\n`, {
        encoding: "utf8",
        mode: 0o600,
      });
      await this.fileSystem.rename(temporaryPath, this.path);
    } catch (error) {
      try {
        await this.fileSystem.rm(temporaryPath, { force: true });
      } catch {
        // The original filesystem error remains authoritative.
      }
      throw error;
    }
  }
}
