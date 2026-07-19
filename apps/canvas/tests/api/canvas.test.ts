import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { APIContext } from "astro";
import {
  ALL,
  GET,
  createCanvasApi,
  createProductionLoader,
  type CanvasRefreshReason,
} from "../../src/pages/api/canvas";
import { CANVAS_SNAPSHOT_VERSION, type CanvasSnapshot } from "../../src/domain/canvas";

function snapshot(source: "live" | "cache" | "none" = "live"): CanvasSnapshot {
  return {
    schemaVersion: CANVAS_SNAPSHOT_VERSION,
    repository: "Arzov/arz-workspace",
    issues: [],
    errors: [],
    sync: {
      source,
      lastSyncedAt: source === "none" ? null : "2026-07-18T12:00:00Z",
      stale: source !== "live",
      offline: source !== "live",
      message: null,
    },
  };
}

function context(request: Request): APIContext {
  return { request } as APIContext;
}

describe("GET /api/canvas", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns a no-store startup snapshot without exposing a server token", async () => {
    const token = "browser-forbidden-secret";
    const reasons: CanvasRefreshReason[] = [];
    const handler = createCanvasApi({
      load: vi.fn(async (reason) => {
        reasons.push(reason);
        return snapshot();
      }),
    });

    const response = await handler(new Request("http://127.0.0.1:4321/api/canvas"));
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store, max-age=0");
    expect(response.headers.get("Pragma")).toBe("no-cache");
    expect(response.headers.get("Content-Type")).toContain("application/json");
    expect(body).not.toContain(token);
    expect(reasons).toEqual(["startup"]);
  });

  it("identifies an explicit GET refresh as manual", async () => {
    const load = vi.fn().mockResolvedValue(snapshot("cache"));
    const response = await createCanvasApi({ load })(
      new Request("http://127.0.0.1:4321/api/canvas?refresh=1"),
    );

    expect(response.status).toBe(200);
    expect(load).toHaveBeenCalledWith("manual");
  });

  it("returns service unavailable when neither live data nor cache exists", async () => {
    const response = await createCanvasApi({ load: vi.fn().mockResolvedValue(snapshot("none")) })(
      new Request("http://127.0.0.1:4321/api/canvas"),
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ sync: { source: "none", offline: true } });
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"])('rejects the GitHub mutation-capable method "%s"', async (method) => {
    const load = vi.fn().mockResolvedValue(snapshot());
    const response = await createCanvasApi({ load })(
      new Request("http://127.0.0.1:4321/api/canvas", { method }),
    );

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET");
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(await response.json()).toEqual({ error: "Method not allowed.", code: "METHOD_NOT_ALLOWED" });
    expect(load).not.toHaveBeenCalled();
  });

  it("redacts token-bearing application failures", async () => {
    const response = await createCanvasApi({
      load: vi.fn().mockRejectedValue(new Error("failure browser-forbidden-secret")),
    })(new Request("http://127.0.0.1:4321/api/canvas"));
    const body = await response.text();

    expect(response.status).toBe(503);
    expect(body).toBe('{"error":"Canvas is unavailable.","code":"CANVAS_UNAVAILABLE"}');
    expect(body).not.toContain("browser-forbidden-secret");
  });

  it("builds the production hexagonal adapters from defaults or server-only overrides", () => {
    expect(
      createProductionLoader({ CANVAS_GITHUB_TOKEN: "read-only-token" }),
    ).toBeTypeOf("function");
    expect(
      createProductionLoader({
        CANVAS_GITHUB_TOKEN: "read-only-token",
        CANVAS_REPOSITORY: "Arzov/arz-workspace",
        CANVAS_CACHE_PATH: "/tmp/canvas-test-snapshot.json",
        CANVAS_STALE_AFTER_SECONDS: "0",
      }),
    ).toBeTypeOf("function");
  });

  it("executes the production loader through a redacted offline fallback", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("read-only-token")));
    const load = createProductionLoader({
      CANVAS_GITHUB_TOKEN: "read-only-token",
      CANVAS_CACHE_PATH: join(tmpdir(), randomUUID(), "missing-snapshot.json"),
    });

    const result = await load("startup");
    expect(result.sync).toMatchObject({ source: "none", offline: true });
    expect(JSON.stringify(result)).not.toContain("read-only-token");
  });

  it.each(["-1", "invalid", "1.5"])('rejects invalid stale configuration "%s"', (threshold) => {
    expect(() =>
      createProductionLoader({
        CANVAS_GITHUB_TOKEN: "read-only-token",
        CANVAS_STALE_AFTER_SECONDS: threshold,
      }),
    ).toThrow("CANVAS_STALE_AFTER_SECONDS must be a non-negative integer");
  });

  it("keeps Astro's production route GET-only and redacts missing configuration", async () => {
    const postResponse = await ALL(context(new Request("http://127.0.0.1:4321/api/canvas", { method: "POST" })));
    const getResponse = await GET(context(new Request("http://127.0.0.1:4321/api/canvas")));

    expect(postResponse.status).toBe(405);
    expect(postResponse.headers.get("Allow")).toBe("GET");
    expect(getResponse.status).toBe(503);
    expect(await getResponse.json()).toEqual({
      error: "Canvas is not configured.",
      code: "CANVAS_NOT_CONFIGURED",
    });
  });
});
