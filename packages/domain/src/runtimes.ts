/** Agent CLIs ("harnesses") that can run a primary agent and its subagents. */
export const HARNESSES = ['claude', 'codex', 'opencode'] as const;
export type Harness = typeof HARNESSES[number];
export const HARNESS_NAMES: Record<Harness, string> = { claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode' };

/** Claude Code aliases for its latest models; `opus` stays first, the default for new chats. */
export const CLAUDE_MODELS = ['opus', 'fable', 'sonnet', 'haiku'] as const;
/** Every effort level a harness accepts; models may support a subset (see runtime options). */
export const HARNESS_EFFORTS: Record<Harness, readonly string[]> = {
  claude: ['low', 'medium', 'high', 'xhigh', 'max'],
  codex: ['minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'],
  opencode: ['minimal', 'low', 'medium', 'high', 'max'],
};
/** Codex `default` keeps the CLI's configured model. OpenCode models are `provider/model`. */
const MODEL_PATTERNS: Record<Exclude<Harness, 'claude'>, RegExp> = {
  codex: /^[a-z0-9][a-z0-9._-]{0,63}$/,
  opencode: /^[a-z0-9][a-z0-9-]{0,40}\/[A-Za-z0-9][A-Za-z0-9._:-]{0,100}$/,
};


export function isValidModel(harness: Harness, model: string): boolean {
  return harness === 'claude' ? (CLAUDE_MODELS as readonly string[]).includes(model) : MODEL_PATTERNS[harness].test(model);
}

export function isValidEffort(harness: Harness, effort: string | null): boolean {
  return effort === null || HARNESS_EFFORTS[harness].includes(effort);
}

/** Recognizable runtime failures: exhausted usage, rate limits or credits (`limit`) and missing sign-in (`auth`). */
export type RunErrorKind = 'limit' | 'auth';
const LIMIT = /usage limit|rate.?limit|hit your limit|limit reached|quota|insufficient (balance|credits|funds)|credit balance|out of credits|too many requests|\b(402|429)\b/i;
const AUTH = /not logged in|please run \/login|not signed in|unauthori[sz]ed|\b401\b|invalid (api key|credential)|authentication (failed|required)/i;
export function classifyRunError(text: string | null): RunErrorKind | null {
  if (!text) return null;
  return LIMIT.test(text) ? 'limit' : AUTH.test(text) ? 'auth' : null;
}

/** A failure that is usually momentary on the provider's side: OpenCode's hosted free models answer this at random. */
export const isTransientRunError = (text: string | null): boolean => !!text && /unexpected server error/i.test(text);

export interface RuntimeModel { id: string; label: string; efforts: string[] }
/** One provider limit window, such as a 5-hour session or a week. `resetsAt` is ISO when known, else the provider's text. */
export interface UsageWindow { label: string; usedPercent: number; resetsAt: string | null }
/** Subscription usage as the provider's own CLI reports it; `spend` is local usage when no quota is exposed. */
export interface RuntimeUsage {
  harness: Harness; available: boolean; plan: string | null; windows: UsageWindow[];
  spend: { period: string; cost: string; input: string; output: string } | null; note: string | null;
  /** OpenCode Go subscription setting: whether quota exhaustion may fall back to Console credits. Not a balance. */
  extraUsage?: boolean;
}
export interface RuntimeOption { harness: Harness; name: string; installed: boolean; connected: boolean; models: RuntimeModel[] }
