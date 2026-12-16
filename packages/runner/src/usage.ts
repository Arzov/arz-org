import { HARNESSES, type Harness, type RuntimeUsage, type UsageWindow } from '../../domain/src/runtimes.ts';
import { commandCrashed, type CommandRunner } from './command.ts';
import { join } from 'node:path';
import { fileStore, staleWhileRevalidate, type Store } from './stale.ts';

function parse(text: string): unknown {
  try { return JSON.parse(text); } catch { return undefined; }
}
const unavailable = (harness: Harness, note: string): RuntimeUsage => ({ harness, available: false, plan: null, windows: [], spend: null, note });

/** `claude -p /usage` is answered locally by the CLI (no model call): one line per limit window. */
/** `undefined` means the CLI could not be read (it crashed or printed nothing), which is not the same as being signed out. */
async function claude(run: CommandRunner): Promise<RuntimeUsage | undefined> {
  const result = await run('claude', ['-p', '/usage', '--output-format', 'json']);
  if (!result) return unavailable('claude', 'Claude Code is not installed.');
  if (commandCrashed(result) || !result.stdout.trim()) return undefined;
  const text = (parse(result.stdout) as { result?: unknown } | undefined)?.result;
  if (typeof text !== 'string') return unavailable('claude', 'Connect Claude Code to see its usage.');
  // Since 2.1.348 a window may carry elapsed time before the reset: `80% used · 3h 54m of 5h · resets …`.
  const windows = [...text.matchAll(/^(.+?): (\d+)% used(?: · .*?)??(?: · resets (.+))?$/gm)]
    .map(([, label, used, resets]): UsageWindow => ({ label: label!.trim(), usedPercent: Number(used), resetsAt: resets?.trim() ?? null }));
  if (!windows.length) return unavailable('claude', 'Claude Code reported no subscription limits (API key or not connected).');
  return { harness: 'claude', available: true, plan: /subscription/i.test(text) ? 'Subscription' : null, windows, spend: null, note: null };
}

interface CodexWindow { usedPercent?: unknown; windowDurationMins?: unknown; resetsAt?: unknown }
const windowLabel = (minutes: number) => minutes === 300 ? '5-hour window' : minutes === 10080 ? 'Weekly' : minutes % 1440 === 0 ? `${minutes / 1440}-day window` : `${Math.round(minutes / 60)}-hour window`;

/** Codex's app server answers `account/rateLimits/read` over JSON-RPC on stdio; it exits on end of input, so stdin stays open. */
async function codex(run: CommandRunner): Promise<RuntimeUsage | undefined> {
  const requests = [
    { id: 1, method: 'initialize', params: { clientInfo: { name: 'zorg', version: '0.1.0' } } },
    { method: 'initialized' },
    { id: 2, method: 'account/rateLimits/read' },
  ].map((message) => JSON.stringify(message)).join('\n') + '\n';
  const answer = (stdout: string) => stdout.split('\n').map((line) => parse(line) as { id?: unknown; result?: unknown; error?: unknown } | undefined).find((message) => message?.id === 2);
  const result = await run('codex', ['app-server'], { stdin: requests, until: (stdout) => !!answer(stdout) });
  if (!result) return unavailable('codex', 'Codex is not installed.');
  const limits = (answer(result.stdout)?.result as { rateLimits?: { primary?: CodexWindow | null; secondary?: CodexWindow | null; planType?: unknown } } | undefined)?.rateLimits;
  if (!limits) return result.stdout.trim() ? unavailable('codex', 'Connect Codex with a ChatGPT plan to see its usage.') : undefined;
  const windows = [limits.primary, limits.secondary].flatMap((entry): UsageWindow[] =>
    entry && typeof entry.usedPercent === 'number' && typeof entry.windowDurationMins === 'number' ? [{
      label: windowLabel(entry.windowDurationMins), usedPercent: entry.usedPercent,
      resetsAt: typeof entry.resetsAt === 'number' ? new Date(entry.resetsAt * 1000).toISOString() : null,
    }] : []);
  const plan = typeof limits.planType === 'string' ? limits.planType[0]!.toUpperCase() + limits.planType.slice(1) : null;
  return { harness: 'codex', available: true, plan, windows, spend: null, note: null };
}

const GO_STATUS_URL = 'https://opencode.ai/console/api/go/status';
const GO_USAGE_URL = 'https://opencode.ai/zen/go/v1/usage';
interface PercentWindow { status?: unknown; percent?: unknown; resetsAt?: unknown; usagePercent?: unknown; resetInSec?: unknown }
interface Meter { limitMicroCents?: unknown; usedMicroCents?: unknown; resetsAt?: unknown }
interface GoStatusResponse { useBalance?: unknown; access?: { meters?: { fiveHour?: Meter; week?: Meter; month?: Meter } } }
interface GoUsageResponse {
  useBalance?: unknown;
  usage?: { rolling?: PercentWindow; weekly?: PercentWindow; monthly?: PercentWindow };
  rollingUsage?: PercentWindow;
  weeklyUsage?: PercentWindow;
  monthlyUsage?: PercentWindow;
}

function resetsAt(value: unknown, now: number, seconds?: unknown): string | null {
  if (typeof value === 'string' && !Number.isNaN(Date.parse(value))) return value;
  if (typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0) return new Date(now + seconds * 1000).toISOString();
  return null;
}
/** Current production shape: `{status, percent, resetsAt}`; the older PR used `{usagePercent, resetInSec}`. */
function percentWindow(label: string, value: PercentWindow | undefined, now: number): UsageWindow | undefined {
  if (!value) return undefined;
  const percent = typeof value.percent === 'number' ? value.percent : value.usagePercent;
  if (typeof percent !== 'number' || !Number.isFinite(percent)) return undefined;
  const usedPercent = String(value.status) === 'rate-limited' ? 100 : Math.max(0, Math.min(100, Math.floor(percent)));
  return { label, usedPercent, resetsAt: resetsAt(value.resetsAt, now, value.resetInSec) };
}
/** `/console/api/go/status` reports each meter as used/limit micro-cents plus an ISO reset. */
function meterWindow(label: string, meter: Meter | undefined): UsageWindow | undefined {
  if (!meter) return undefined;
  const limit = Number(meter.limitMicroCents);
  const used = Number(meter.usedMicroCents);
  if (!Number.isFinite(limit) || !Number.isFinite(used) || limit <= 0 || used < 0) return undefined;
  return { label, usedPercent: Math.max(0, Math.min(100, Math.floor((used / limit) * 100))), resetsAt: resetsAt(meter.resetsAt, Date.now()) };
}

/** Subscription meters come from the key-authenticated OpenCode Console endpoints; local spend is not shown here. */
async function opencode(options: { openCodeGoKey?: () => Promise<string | null>; fetch: typeof globalThis.fetch }): Promise<RuntimeUsage> {
  const goKey = await (options.openCodeGoKey?.().catch(() => null) ?? Promise.resolve(null));
  if (!goKey) return unavailable('opencode', 'Connect an OpenCode API key with an active subscription to see rolling, weekly and monthly limits.');
  let windows: UsageWindow[] = [];
  let extraUsage: boolean | undefined;
  let goNote = '';
  const headers = { Authorization: `Bearer ${goKey}` };
  let settled = false;
  // Preferred: the Console status carries the Extra Usage flag plus used/limit meters.
  try {
    const status = await options.fetch(GO_STATUS_URL, { headers, cache: 'no-store' });
    if (status.status === 401) { goNote = 'OpenCode rejected the API key. Reconnect OpenCode to refresh usage.'; settled = true; }
    else if (status.ok) {
      const payload = await status.json() as GoStatusResponse;
      const meters = payload.access?.meters;
      windows = [
        meterWindow('Rolling 5-hour', meters?.fiveHour),
        meterWindow('Weekly', meters?.week),
        meterWindow('Monthly', meters?.month),
      ].filter((entry): entry is UsageWindow => !!entry);
      if (typeof payload.useBalance === 'boolean') extraUsage = payload.useBalance;
      if (windows.length) settled = true;
    }
  } catch { /* fall back to the percentage endpoint */ }
  if (!settled) {
    try {
      const response = await options.fetch(GO_USAGE_URL, { headers, cache: 'no-store' });
      if (response.status === 401) goNote = 'OpenCode rejected the API key. Reconnect OpenCode to refresh usage.';
      else if (response.status === 403) goNote = 'This OpenCode account has no active subscription usage.';
      else if (!response.ok) goNote = 'OpenCode usage is temporarily unavailable.';
      else {
        const payload = await response.json() as GoUsageResponse;
        const now = Date.now();
        const rolling = payload.usage ? payload.usage.rolling : payload.rollingUsage;
        const weekly = payload.usage ? payload.usage.weekly : payload.weeklyUsage;
        const monthly = payload.usage ? payload.usage.monthly : payload.monthlyUsage;
        windows = [
          percentWindow('Rolling 5-hour', rolling, now),
          percentWindow('Weekly', weekly, now),
          percentWindow('Monthly', monthly, now),
        ].filter((entry): entry is UsageWindow => !!entry);
        if (typeof payload.useBalance === 'boolean') extraUsage = payload.useBalance;
        if (!windows.length) goNote = 'OpenCode returned no recognized usage windows.';
      }
    } catch { goNote = 'OpenCode usage is temporarily unavailable.'; }
  }
  return {
    harness: 'opencode', available: true, plan: windows.length ? 'OpenCode' : null, windows, spend: null, note: goNote || null,
    ...(extraUsage !== undefined ? { extraUsage } : {}),
  };
}

/**
 * Provider usage, one provider at a time: reading Claude's takes seconds, so each provider answers on its own, the last
 * reading is served at once and refreshed in the background, and `refresh` waits for a new one.
 */
export function createUsageReader(options: { run: CommandRunner; ttlMs?: number; cacheDir?: string; openCodeGoKey?: () => Promise<string | null>; fetch?: typeof globalThis.fetch }) {
  const ttlMs = options.ttlMs ?? 60_000;
  const readers: Record<Harness, () => Promise<RuntimeUsage | undefined>> = {
    claude: () => claude(options.run), codex: () => codex(options.run),
    opencode: () => opencode({ openCodeGoKey: options.openCodeGoKey, fetch: options.fetch ?? globalThis.fetch }),
  };
  const stores = Object.fromEntries(HARNESSES.map((harness) => [harness, options.cacheDir ? fileStore<RuntimeUsage>(join(options.cacheDir, `usage-${harness}.json`)) : undefined])) as Record<Harness, Store<RuntimeUsage> | undefined>;
  // The last reading that worked: a read that fails (the CLI crashed or could not start) keeps it instead of saying "not connected".
  const lastGood = new Map<Harness, RuntimeUsage>(HARNESSES.flatMap((harness) => { const saved = stores[harness]?.load(); return saved?.available ? [[harness, saved] as const] : []; }));
  const read = (harness: Harness) => async (): Promise<RuntimeUsage> => {
    const reading = await readers[harness]();
    if (!reading) return lastGood.get(harness) ?? unavailable(harness, 'Usage could not be read right now. Try again in a moment.');
    if (reading.available) lastGood.set(harness, reading); else lastGood.delete(harness);
    return reading;
  };
  const checks = Object.fromEntries(HARNESSES.map((harness) => [harness, staleWhileRevalidate(read(harness), {
    ttlMs, ...stores[harness] ? { store: stores[harness] } : {},
  })])) as Record<Harness, ReturnType<typeof staleWhileRevalidate<RuntimeUsage>>>;
  return {
    usage(refresh = false, harness?: Harness): Promise<RuntimeUsage[]> {
      return Promise.all((harness ? [harness] : HARNESSES).map((name) => checks[name].get(refresh)));
    },
  };
}
