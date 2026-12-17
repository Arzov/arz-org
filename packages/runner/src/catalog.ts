import { CLAUDE_MODELS, HARNESS_EFFORTS, HARNESS_NAMES, type RuntimeModel, type RuntimeOption } from '../../domain/src/runtimes.ts';
import { commandCrashed, type CommandRunner } from './command.ts';
import { join } from 'node:path';
import { fileStore, staleWhileRevalidate } from './stale.ts';

function parse(text: string): unknown {
  try { return JSON.parse(text); } catch { return undefined; }
}

/** `known: false` means the CLI could not be read (timeout, unreadable answer), not that it is signed out or missing. */
type Reading = { option: RuntimeOption; known: boolean };

async function claude(run: CommandRunner): Promise<Reading> {
  // Claude rewrites its config while a chat runs; an unreadable answer is retried once instead of reported as signed out.
  let status = await run('claude', ['auth', 'status', '--json']);
  if (status && typeof (parse(status.stdout) as { loggedIn?: unknown } | undefined)?.loggedIn !== 'boolean') {
    await new Promise(resolve => setTimeout(resolve, 500));
    status = await run('claude', ['auth', 'status', '--json']);
  }
  const models = CLAUDE_MODELS.map((id) => ({ id, label: id, efforts: [...HARNESS_EFFORTS.claude] }));
  const loggedIn = (parse(status?.stdout ?? '') as { loggedIn?: unknown } | undefined)?.loggedIn;
  return { option: { harness: 'claude', name: HARNESS_NAMES.claude, installed: !!status, connected: loggedIn === true, models }, known: !status || (typeof loggedIn === 'boolean' && !commandCrashed(status)) };
}

async function codex(run: CommandRunner): Promise<Reading> {
  const [catalog, login] = await Promise.all([run('codex', ['debug', 'models']), run('codex', ['login', 'status'])]);
  const listed = (parse(catalog?.stdout ?? '') as { models?: unknown })?.models;
  const models: RuntimeModel[] = Array.isArray(listed) ? listed.flatMap((model: Record<string, unknown>) =>
    model?.visibility === 'list' && typeof model.slug === 'string' ? [{
      id: model.slug, label: typeof model.display_name === 'string' ? model.display_name : model.slug,
      efforts: Array.isArray(model.supported_reasoning_levels) ? model.supported_reasoning_levels.map((level: { effort?: unknown }) => level?.effort).filter((effort): effort is string => typeof effort === 'string') : [],
    }] : []) : [];
  // A command killed by the timeout closes without an exit code.
  return { option: {
    harness: 'codex', name: HARNESS_NAMES.codex, installed: !!catalog, connected: login?.code === 0,
    models: catalog ? [{ id: 'default', label: 'Default', efforts: [...HARNESS_EFFORTS.codex] }, ...models] : [],
  }, known: !catalog || (!commandCrashed(catalog) && Array.isArray(listed) && !!login && !commandCrashed(login)) };
}

async function opencode(run: CommandRunner, config?: () => Promise<string | undefined>): Promise<Reading> {
  // OpenCode 2 talks to a shared background service unless told otherwise: each person's read gets its own private server.
  const content = await config?.().catch(() => undefined);
  const listed = await run('opencode', ['models', '--standalone'], content ? { env: { OPENCODE_CONFIG_CONTENT: content } } : undefined);
  // Provider ids may contain dots or underscores (for example `z.ai`); filter only on shape, never hide a provider.
  const models = (listed?.stdout ?? '').split('\n').map((line) => line.trim()).filter((line) => /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9._:-]+$/.test(line))
    .map((id) => ({ id, label: id, efforts: [...HARNESS_EFFORTS.opencode] }));
  // Free OpenCode Zen models need no login, so an installed OpenCode is always usable.
  return { option: { harness: 'opencode', name: HARNESS_NAMES.opencode, installed: !!listed, connected: !!listed, models }, known: !listed || (listed.code === 0 && models.length > 0) };
}

/**
 * Installed runtimes, their connection state, and the models/efforts the chat may offer. Listing models takes seconds
 * (OpenCode), so the last answer is served at once and refreshed in the background.
 */
/** `openCodeConfig`: the person's OpenCode provider keys as injected configuration, so their paid models are listed. */
export function createRuntimeCatalog(options: { run: CommandRunner; ttlMs?: number; cacheDir?: string; openCodeConfig?: () => Promise<string | undefined> }) {
  const ttlMs = options.ttlMs ?? 10 * 60_000;
  const disk = options.cacheDir ? fileStore<RuntimeOption[]>(join(options.cacheDir, 'runtimes.json')) : undefined;
  // The last definite answer per runtime: a read that fails keeps it instead of making the runtime look gone or signed out.
  const known = new Map((disk?.load() ?? []).map(option => [option.harness, option]));
  let uncertain = false;
  const load = async () => {
    const readings = await Promise.all([claude(options.run), codex(options.run), opencode(options.run, options.openCodeConfig)]);
    uncertain = readings.some(reading => !reading.known);
    return readings.map(reading => {
      if (reading.known) { known.set(reading.option.harness, reading.option); return reading.option; }
      return known.get(reading.option.harness) ?? reading.option;
    });
  };
  // Models rarely change, so the list is refreshed every few minutes; it is also kept on disk so a restart shows it at once.
  const catalog = staleWhileRevalidate(load, {
    ttlMs,
    // An unreadable runtime, or one shown as disconnected, is checked again within a minute, so a one-off bad read heals itself.
    ttlFor: (runtimes) => uncertain ? Math.min(30_000, ttlMs) : runtimes.some(runtime => runtime.installed && !runtime.connected) ? Math.min(60_000, ttlMs) : ttlMs,
    // Only definite answers are kept for the next start.
    ...disk ? { store: { load: disk.load, save: (value: RuntimeOption[]) => { if (!uncertain) disk.save(value); } } } : {},
  });
  return {
    options: () => catalog.get(),
    // After a sign-in or sign-out the old answers no longer hold.
    invalidate: () => { known.clear(); catalog.clear(); },
  };
}
