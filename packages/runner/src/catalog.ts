import { CLAUDE_MODELS, HARNESS_EFFORTS, HARNESS_NAMES, type RuntimeModel, type RuntimeOption } from '../../domain/src/runtimes.ts';
import type { CommandRunner } from './command.ts';
import { join } from 'node:path';
import { fileStore, staleWhileRevalidate } from './stale.ts';

function parse(text: string): unknown {
  try { return JSON.parse(text); } catch { return undefined; }
}

async function claude(run: CommandRunner): Promise<RuntimeOption> {
  // Claude rewrites its config while a chat runs; an unreadable answer is retried once instead of reported as signed out.
  let status = await run('claude', ['auth', 'status', '--json']);
  if (status && typeof (parse(status.stdout) as { loggedIn?: unknown } | undefined)?.loggedIn !== 'boolean') {
    await new Promise(resolve => setTimeout(resolve, 500));
    status = await run('claude', ['auth', 'status', '--json']);
  }
  const models = CLAUDE_MODELS.map((id) => ({ id, label: id, efforts: [...HARNESS_EFFORTS.claude] }));
  return { harness: 'claude', name: HARNESS_NAMES.claude, installed: !!status, connected: (parse(status?.stdout ?? '') as { loggedIn?: unknown })?.loggedIn === true, models };
}

async function codex(run: CommandRunner): Promise<RuntimeOption> {
  const [catalog, login] = await Promise.all([run('codex', ['debug', 'models']), run('codex', ['login', 'status'])]);
  const listed = (parse(catalog?.stdout ?? '') as { models?: unknown })?.models;
  const models: RuntimeModel[] = Array.isArray(listed) ? listed.flatMap((model: Record<string, unknown>) =>
    model?.visibility === 'list' && typeof model.slug === 'string' ? [{
      id: model.slug, label: typeof model.display_name === 'string' ? model.display_name : model.slug,
      efforts: Array.isArray(model.supported_reasoning_levels) ? model.supported_reasoning_levels.map((level: { effort?: unknown }) => level?.effort).filter((effort): effort is string => typeof effort === 'string') : [],
    }] : []) : [];
  return {
    harness: 'codex', name: HARNESS_NAMES.codex, installed: !!catalog, connected: login?.code === 0,
    models: catalog ? [{ id: 'default', label: 'Default', efforts: [...HARNESS_EFFORTS.codex] }, ...models] : [],
  };
}

async function opencode(run: CommandRunner): Promise<RuntimeOption> {
  const listed = await run('opencode', ['models']);
  // Provider ids may contain dots or underscores (for example `z.ai`); filter only on shape, never hide a provider.
  const models = (listed?.stdout ?? '').split('\n').map((line) => line.trim()).filter((line) => /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9._:-]+$/.test(line))
    .map((id) => ({ id, label: id, efforts: [...HARNESS_EFFORTS.opencode] }));
  // Free OpenCode Zen models need no login, so an installed OpenCode is always usable.
  return { harness: 'opencode', name: HARNESS_NAMES.opencode, installed: !!listed, connected: !!listed, models };
}

/**
 * Installed runtimes, their connection state, and the models/efforts the chat may offer. Listing models takes seconds
 * (OpenCode), so the last answer is served at once and refreshed in the background.
 */
export function createRuntimeCatalog(options: { run: CommandRunner; ttlMs?: number; cacheDir?: string }) {
  // Models rarely change, so the list is refreshed every few minutes; it is also kept on disk so a restart shows it at once.
  const catalog = staleWhileRevalidate(() => Promise.all([claude(options.run), codex(options.run), opencode(options.run)]), {
    ttlMs: options.ttlMs ?? 10 * 60_000,
    // A runtime shown as disconnected is checked again within a minute, so a one-off bad read heals itself.
    ttlFor: (runtimes) => runtimes.some(runtime => runtime.installed && !runtime.connected) ? Math.min(60_000, options.ttlMs ?? 60_000) : options.ttlMs ?? 10 * 60_000,
    ...options.cacheDir ? { store: fileStore<RuntimeOption[]>(join(options.cacheDir, 'runtimes.json')) } : {},
  });
  return {
    options: () => catalog.get(),
    invalidate: () => catalog.clear(),
  };
}
