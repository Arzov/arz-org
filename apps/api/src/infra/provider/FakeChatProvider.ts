import type { ProviderId } from "../../core/provider/Provider.js";
import type { ChatProvider, ChatResponse } from "../../app/chat/SendChatMessage.js";

export class FakeChatProvider implements ChatProvider {
  public constructor(
    public readonly id: ProviderId,
    public readonly models: readonly string[],
  ) {}

  public async send(model: string, message: string): Promise<ChatResponse> {
    return {
      providerId: this.id,
      model,
      message: `Fake response: ${message}`,
    };
  }
}
