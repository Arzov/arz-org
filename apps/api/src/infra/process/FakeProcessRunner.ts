import type { ProviderId } from "../../core/provider/Provider.js";
import type {
  CliAvailability,
  ProcessRunner,
} from "../../app/provider/DiscoverProviderCatalog.js";

export type FakeCliAvailability = Partial<Record<ProviderId, CliAvailability>>;

export class FakeProcessRunner implements ProcessRunner {
  public constructor(private readonly availability: FakeCliAvailability) {}

  public async inspect(providerId: ProviderId): Promise<CliAvailability> {
    return this.availability[providerId] ?? { available: false };
  }
}
