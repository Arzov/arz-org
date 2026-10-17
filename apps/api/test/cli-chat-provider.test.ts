import { describe, expect, it } from "vitest";

import { CliChatProvider } from "../src/infra/provider/CliChatProvider.js";
import { FakeCommandRunner } from "../src/infra/process/FakeCommandRunner.js";

describe("CliChatProvider", () => {
  it("dispatches an OpenCode message without a shell", async () => {
    const runner = new FakeCommandRunner("Hello from OpenCode");
    const provider = new CliChatProvider("opencode", ["opencode/default"], runner);

    await expect(provider.send("opencode/default", "Hello")).resolves.toEqual({
      providerId: "opencode",
      model: "opencode/default",
      message: "Hello from OpenCode",
    });
    expect(runner.calls).toEqual([
      {
        command: "opencode",
        args: ["run", "--format", "json", "--model", "opencode/default", "Hello"],
      },
    ]);
  });
});
