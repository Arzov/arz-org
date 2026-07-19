import type { APIRoute } from "astro";
import { LoadCanvas } from "../../application/load-canvas";
import type { CanvasSnapshot } from "../../domain/canvas";
import { GitHubClient } from "../../infrastructure/github-client";
import { SnapshotStore } from "../../infrastructure/snapshot-store";

export const prerender = false;

const DEFAULT_REPOSITORY = "Arzov/arz-workspace";
const DEFAULT_CACHE_PATH = ".canvas/snapshot.json";
const DEFAULT_STALE_AFTER_SECONDS = 900;

export type CanvasRefreshReason = "startup" | "manual";

export interface CanvasApiDependencies {
  readonly load: (reason: CanvasRefreshReason) => Promise<CanvasSnapshot>;
}

export interface CanvasServerEnvironment {
  readonly CANVAS_GITHUB_TOKEN?: string | undefined;
  readonly CANVAS_REPOSITORY?: string | undefined;
  readonly CANVAS_CACHE_PATH?: string | undefined;
  readonly CANVAS_STALE_AFTER_SECONDS?: string | undefined;
}

const responseHeaders = {
  "Cache-Control": "no-store, max-age=0",
  "Content-Type": "application/json; charset=utf-8",
  Pragma: "no-cache",
} as const;

function json(body: unknown, status: number, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...responseHeaders, ...extraHeaders },
  });
}

function refreshReason(request: Request): CanvasRefreshReason {
  return new URL(request.url).searchParams.get("refresh") === "1" ? "manual" : "startup";
}

function methodNotAllowed(): Response {
  return json(
    { error: "Method not allowed.", code: "METHOD_NOT_ALLOWED" },
    405,
    { Allow: "GET" },
  );
}

export function createCanvasApi(dependencies: CanvasApiDependencies): (request: Request) => Promise<Response> {
  return async (request) => {
    if (request.method !== "GET") return methodNotAllowed();
    try {
      const snapshot = await dependencies.load(refreshReason(request));
      return json(snapshot, snapshot.sync.source === "none" ? 503 : 200);
    } catch {
      return json({ error: "Canvas is unavailable.", code: "CANVAS_UNAVAILABLE" }, 503);
    }
  };
}

export function createProductionLoader(environment: CanvasServerEnvironment): CanvasApiDependencies["load"] {
  const staleSeconds = Number(environment.CANVAS_STALE_AFTER_SECONDS ?? DEFAULT_STALE_AFTER_SECONDS);
  if (!Number.isInteger(staleSeconds) || staleSeconds < 0) {
    throw new Error("CANVAS_STALE_AFTER_SECONDS must be a non-negative integer.");
  }
  const repository = environment.CANVAS_REPOSITORY ?? DEFAULT_REPOSITORY;
  const source = new GitHubClient({
    token: environment.CANVAS_GITHUB_TOKEN ?? "",
    repository,
  });
  const store = new SnapshotStore(environment.CANVAS_CACHE_PATH ?? DEFAULT_CACHE_PATH);
  const useCase = new LoadCanvas({ repository, staleAfterMs: staleSeconds * 1_000, source, store });
  return () => useCase.execute();
}

function productionEnvironment(): CanvasServerEnvironment {
  return {
    CANVAS_GITHUB_TOKEN: process.env.CANVAS_GITHUB_TOKEN,
    CANVAS_REPOSITORY: process.env.CANVAS_REPOSITORY,
    CANVAS_CACHE_PATH: process.env.CANVAS_CACHE_PATH,
    CANVAS_STALE_AFTER_SECONDS: process.env.CANVAS_STALE_AFTER_SECONDS,
  };
}

async function handleProductionRequest(request: Request): Promise<Response> {
  if (request.method !== "GET") return methodNotAllowed();
  try {
    return await createCanvasApi({ load: createProductionLoader(productionEnvironment()) })(request);
  } catch {
    return json({ error: "Canvas is not configured.", code: "CANVAS_NOT_CONFIGURED" }, 503);
  }
}

export const GET: APIRoute = ({ request }) => handleProductionRequest(request);
export const ALL: APIRoute = ({ request }) => handleProductionRequest(request);
