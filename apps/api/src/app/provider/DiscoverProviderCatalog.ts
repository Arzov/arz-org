import type { ProviderCatalogEntry, ProviderId } from "../../core/provider/Provider.js";

export interface CliAvailability {
  available: boolean;
  version?: string;
}

export interface ProcessRunner {
  inspect(providerId: ProviderId): Promise<CliAvailability>;
}

const modelsByProvider: Record<ProviderId, readonly string[]> = {
  opencode: ["opencode/default"],
  claude: ["sonnet"],
  codex: ["gpt-5-codex"],
};

const orderedProviderIds: readonly ProviderId[] = ["opencode", "claude", "codex"];

export class DiscoverProviderCatalog {
  public constructor(private readonly processRunner: ProcessRunner) {}

  public async execute(): Promise<ProviderCatalogEntry[]> {
    const availability = await Promise.all(
      orderedProviderIds.map(async (providerId) => ({
        providerId,
        availability: await this.processRunner.inspect(providerId),
      })),
    );

    return availability.flatMap(({ providerId, availability }) =>
      availability.available && availability.version !== undefined
        ? [{ id: providerId, models: modelsByProvider[providerId], version: availability.version }]
        : [],
    );
  }
}
