import { HARNESSES, type Harness, type RuntimeUsage, type UsageWindow } from '../../domain/src/runtimes.ts';
import type { CommandRunner } from './command.ts';
import { join } from 'node:path';
import { fileStore, staleWhileRevalidate } from './stale.ts';

function parse(text: string): unknown {
  try { return JSON.parse(text); } catch { return undefined; }
}
const unavailable = (harness: Harness, note: string): RuntimeUsage => ({ harness, available: false, plan: null, windows: [], spend: null, note });

/** `claude -p /usage` is answered locally by the CLI (no model call): one line per limit window. */
async function claude(run: CommandRunner): Promise<RuntimeUsage> {
  const result = await run('claude', ['-p', '/usage', '--output-format', 'json']);
  if (!result) return unavailable('claude', 'Claude Code is not installed.');
  const text = (parse(result.stdout) as { result?: unknown } | undefined)?.result;
  if (typeof text !== 'string') return unavailable('claude', 'Connect Claude Code to see its usage.');
  const windows = [...text.matchAll(/^(.+?): (\d+)% used(?: · resets (.+))?$/gm)]
    .map(([, label, used, resets]): UsageWindow => ({ label: label!.trim(), usedPercent: Number(used), resetsAt: resets?.trim() ?? null }));
  if (!windows.length) return unavailable('claude', 'Claude Code reported no subscription limits (API key or not connected).');
  return { harness: 'claude', available: true, plan: /subscription/i.test(text) ? 'Subscription' : null, windows, spend: null, note: null };
}

interface CodexWindow { usedPercent?: unknown; windowDurationMins?: unknown; resetsAt?: unknown }
const windowLabel = (minutes: number) => minutes === 300 ? '5-hour window' : minutes === 10080 ? 'Weekly' : minutes % 1440 === 0 ? `${minutes / 1440}-day window` : `${Math.round(minutes / 60)}-hour window`;

/** Codex's app server answers `account/rateLimits/read` over JSON-RPC on stdio; it exits on end of input, so stdin stays open. */
async function codex(run: CommandRunner): Promise<RuntimeUsage> {
  const requests = [
    { id: 1, method: 'initialize', params: { clientInfo: { name: 'arzov-org', version: '0.1.0' } } },
    { method: 'initialized' },
    { id: 2, method: 'account/rateLimits/read' },
  ].map((message) => JSON.stringify(message)).join('\n') + '\n';
  const answer = (stdout: string) => stdout.split('\n').map((line) => parse(line) as { id?: unknown; result?: unknown; error?: unknown } | undefined).find((message) => message?.id === 2);
  const result = await run('codex', ['app-server'], { stdin: requests, until: (stdout) => !!answer(stdout) });
  if (!result) return unavailable('codex', 'Codex is not installed.');
  const limits = (answer(result.stdout)?.result as { rateLimits?: { primary?: CodexWindow | null; secondary?: CodexWindow | null; planType?: unknown } } | undefined)?.rateLimits;
  if (!limits) return unavailable('codex', 'Connect Codex with a ChatGPT plan to see its usage.');
  const windows = [limits.primary, limits.secondary].flatMap((entry): UsageWindow[] =>
    entry && typeof entry.usedPercent === 'number' && typeof entry.windowDurationMins === 'number' ? [{
      label: windowLabel(entry.windowDurationMins), usedPercent: entry.usedPercent,
      resetsAt: typeof entry.resetsAt === 'number' ? new Date(entry.resetsAt * 1000).toISOString() : null,
    }] : []);
  const plan = typeof limits.planType === 'string' ? limits.planType[0]!.toUpperCase() + limits.planType.slice(1) : null;
  return { harness: 'codex', available: true, plan, windows, spend: null, note: null };
}

/** OpenCode exposes no subscription quota; `opencode stats` reports what this server spent. */
async function opencode(run: CommandRunner): Promise<RuntimeUsage> {
  const result = await run('opencode', ['stats', '--days', '7']);
  if (!result) return unavailable('opencode', 'OpenCode is not installed.');
  const value = (label: string) => new RegExp(`│\\s*${label}\\s+(\\S+)\\s*│`).exec(result.stdout)?.[1];
  const cost = value('Total Cost');
  if (!cost) return unavailable('opencode', 'OpenCode reported no usage yet.');
  return {
    harness: 'opencode', available: true, plan: null, windows: [],
    spend: { period: 'Last 7 days on this server', cost, input: value('Input') ?? '0', output: value('Output') ?? '0' },
    note: 'OpenCode Go limits are not exposed by the CLI; see opencode.ai for the subscription balance.',
  };
}

/**
 * Provider usage, one provider at a time: reading Claude's takes seconds, so each provider answers on its own, the last
 * reading is served at once and refreshed in the background, and `refresh` waits for a new one.
 */
export function createUsageReader(options: { run: CommandRunner; ttlMs?: number; cacheDir?: string }) {
  const ttlMs = options.ttlMs ?? 60_000;
  const readers = { claude, codex, opencode } satisfies Record<Harness, (run: CommandRunner) => Promise<RuntimeUsage>>;
  const checks = Object.fromEntries(HARNESSES.map((harness) => [harness, staleWhileRevalidate(() => readers[harness](options.run), {
    ttlMs, ...options.cacheDir ? { store: fileStore<RuntimeUsage>(join(options.cacheDir, `usage-${harness}.json`)) } : {},
  })])) as Record<Harness, ReturnType<typeof staleWhileRevalidate<RuntimeUsage>>>;
  return {
    usage(refresh = false, harness?: Harness): Promise<RuntimeUsage[]> {
      return Promise.all((harness ? [harness] : HARNESSES).map((name) => checks[name].get(refresh)));
    },
  };
}
