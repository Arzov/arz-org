import type { ProviderId } from "../../core/provider/Provider.js";

export interface ChatResponse {
  providerId: ProviderId;
  model: string;
  message: string;
}

export interface ChatProvider {
  readonly id: ProviderId;
  readonly models: readonly string[];
  send(model: string, message: string): Promise<ChatResponse>;
}

export interface SendChatMessageInput {
  providerId: ProviderId;
  model: string;
  message: string;
}

export class SendChatMessage {
  public constructor(private readonly providers: readonly ChatProvider[]) {}

  public async execute(input: SendChatMessageInput): Promise<ChatResponse> {
    const provider = this.providers.find(({ id }) => id === input.providerId);
    if (provider === undefined || !provider.models.includes(input.model)) {
      throw new Error("Selected model is unavailable");
    }
    return provider.send(input.model, input.message);
  }
}
