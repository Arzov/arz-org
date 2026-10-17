import type { ProviderId } from "../../core/provider/Provider.js";
import type { ChatProvider, ChatResponse } from "../../app/chat/SendChatMessage.js";
import type { CommandRunner } from "../process/FakeCommandRunner.js";

const commandByProvider: Record<ProviderId, string> = {
  opencode: "opencode",
  claude: "claude",
  codex: "codex",
};

export class CliChatProvider implements ChatProvider {
  public constructor(
    public readonly id: ProviderId,
    public readonly models: readonly string[],
    private readonly commandRunner: CommandRunner,
  ) {}

  public async send(model: string, message: string): Promise<ChatResponse> {
    const output = await this.commandRunner.execute(
      commandByProvider[this.id],
      this.argsFor(model, message),
    );
    return { providerId: this.id, model, message: output.trim() };
  }

  private argsFor(model: string, message: string): readonly string[] {
    if (this.id === "opencode") return ["run", "--format", "json", "--model", model, message];
    if (this.id === "claude") return ["-p", "--output-format", "json", "--model", model, message];
    return ["exec", "--json", "--model", model, message];
  }
}
