import {
  CANVAS_SNAPSHOT_VERSION,
  normalizeCanvasSnapshot,
  type CanvasSnapshot,
} from "../domain/canvas";

export interface CanvasIssueSource {
  fetchIssueNodes(): Promise<readonly unknown[]>;
}

export interface CanvasSnapshotStore {
  read(): Promise<CanvasSnapshot | null>;
  write(snapshot: CanvasSnapshot): Promise<void>;
}

export interface CanvasClock {
  now(): Date;
}

export interface LoadCanvasDependencies {
  readonly repository: string;
  readonly staleAfterMs: number;
  readonly source: CanvasIssueSource;
  readonly store: CanvasSnapshotStore;
  readonly clock?: CanvasClock;
}

const systemClock: CanvasClock = { now: () => new Date() };

function offlineSnapshot(repository: string): CanvasSnapshot {
  return {
    schemaVersion: CANVAS_SNAPSHOT_VERSION,
    repository,
    issues: [],
    errors: [],
    sync: {
      source: "none",
      lastSyncedAt: null,
      stale: true,
      offline: true,
      message: "GitHub is unavailable and no valid local snapshot exists.",
    },
  };
}

export class LoadCanvas {
  private readonly repository: string;
  private readonly staleAfterMs: number;
  private readonly source: CanvasIssueSource;
  private readonly store: CanvasSnapshotStore;
  private readonly clock: CanvasClock;

  constructor(dependencies: LoadCanvasDependencies) {
    if (!Number.isFinite(dependencies.staleAfterMs) || dependencies.staleAfterMs < 0) {
      throw new Error("staleAfterMs must be a non-negative finite number.");
    }
    this.repository = dependencies.repository;
    this.staleAfterMs = dependencies.staleAfterMs;
    this.source = dependencies.source;
    this.store = dependencies.store;
    this.clock = dependencies.clock ?? systemClock;
  }

  async execute(): Promise<CanvasSnapshot> {
    const now = this.clock.now();
    try {
      const issueNodes = await this.source.fetchIssueNodes();
      const liveSnapshot = normalizeCanvasSnapshot(this.repository, issueNodes, now.toISOString());
      try {
        await this.store.write(liveSnapshot);
      } catch {
        return {
          ...liveSnapshot,
          sync: {
            ...liveSnapshot.sync,
            message: "Live data loaded, but the local snapshot could not be updated.",
          },
        };
      }
      return liveSnapshot;
    } catch {
      let cachedSnapshot: CanvasSnapshot | null;
      try {
        cachedSnapshot = await this.store.read();
      } catch {
        return offlineSnapshot(this.repository);
      }

      if (cachedSnapshot === null) return offlineSnapshot(this.repository);
      const lastSyncedAt = cachedSnapshot.sync.lastSyncedAt;
      const age = lastSyncedAt === null ? Number.POSITIVE_INFINITY : now.getTime() - Date.parse(lastSyncedAt);
      const stale = !Number.isFinite(age) || age > this.staleAfterMs;
      return {
        ...cachedSnapshot,
        sync: {
          source: "cache",
          lastSyncedAt,
          stale,
          offline: true,
          message: stale
            ? "GitHub is unavailable. Showing a stale local snapshot."
            : "GitHub is unavailable. Showing the latest local snapshot.",
        },
      };
    }
  }
}
