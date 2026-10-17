import { describe, expect, it } from "vitest";

import { SendChatMessage } from "../src/app/chat/SendChatMessage.js";
import { FakeChatProvider } from "../src/infra/provider/FakeChatProvider.js";

describe("SendChatMessage", () => {
  it("sends a selected provider/model message and returns its response", async () => {
    const provider = new FakeChatProvider("opencode", ["opencode/default"]);
    const useCase = new SendChatMessage([provider]);

    await expect(
      useCase.execute({
        providerId: "opencode",
        model: "opencode/default",
        message: "Hello from the workbench",
      }),
    ).resolves.toEqual({
      providerId: "opencode",
      model: "opencode/default",
      message: "Fake response: Hello from the workbench",
    });
  });

  it("rejects a model unavailable from the selected provider", async () => {
    const provider = new FakeChatProvider("claude", ["sonnet"]);
    const useCase = new SendChatMessage([provider]);

    await expect(
      useCase.execute({
        providerId: "claude",
        model: "gpt-5-codex",
        message: "Hello",
      }),
    ).rejects.toThrow("Selected model is unavailable");
  });
});
