export const providerIds = ["opencode", "claude", "codex"] as const;

export type ProviderId = (typeof providerIds)[number];

export interface ProviderCatalogEntry {
  id: ProviderId;
  models: readonly string[];
  version: string;
}
