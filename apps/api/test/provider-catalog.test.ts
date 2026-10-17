import { describe, expect, it } from "vitest";

import { providerIds } from "../src/core/provider/Provider.js";
import { DiscoverProviderCatalog } from "../src/app/provider/DiscoverProviderCatalog.js";
import { FakeProcessRunner } from "../src/infra/process/FakeProcessRunner.js";

describe("DiscoverProviderCatalog", () => {
  it("keeps the MVP provider allowlist explicit", () => {
    expect(providerIds).toEqual(["opencode", "claude", "codex"]);
  });

  it("returns only detected providers and their selectable models", async () => {
    const runner = new FakeProcessRunner({
      opencode: { available: true, version: "1.0.0" },
      claude: { available: false },
      codex: { available: true, version: "0.40.0" },
    });

    await expect(new DiscoverProviderCatalog(runner).execute()).resolves.toEqual([
      {
        id: "opencode",
        models: ["opencode/default"],
        version: "1.0.0",
      },
      {
        id: "codex",
        models: ["gpt-5-codex"],
        version: "0.40.0",
      },
    ]);
  });

  it("treats an omitted CLI as unavailable", async () => {
    const runner = new FakeProcessRunner({});

    await expect(runner.inspect("claude")).resolves.toEqual({ available: false });
  });
});
