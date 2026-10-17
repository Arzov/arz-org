import type { CliAvailability, ProcessRunner } from "../../app/provider/DiscoverProviderCatalog.js";
import type { ProviderId } from "../../core/provider/Provider.js";
import { NodeCommandRunner } from "./NodeCommandRunner.js";

const commandByProvider: Record<ProviderId, string> = {
  opencode: "opencode",
  claude: "claude",
  codex: "codex",
};

export class NodeProcessRunner implements ProcessRunner {
  private readonly commandRunner = new NodeCommandRunner();

  public async inspect(providerId: ProviderId): Promise<CliAvailability> {
    try {
      const version = await this.commandRunner.execute(commandByProvider[providerId], ["--version"]);
      return { available: true, version: version.trim() };
    } catch {
      return { available: false };
    }
  }
}
