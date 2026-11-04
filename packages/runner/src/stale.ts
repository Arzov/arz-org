import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export interface Store<T> { load(): T | undefined; save(value: T): void }
/** A JSON file kept in the person's own home; a missing, damaged or unwritable file only means "nothing saved". */
export function fileStore<T>(path: string): Store<T> {
  return {
    load() { try { return JSON.parse(readFileSync(path, 'utf8')) as T; } catch { return undefined; } },
    save(value) {
      try { mkdirSync(dirname(path), { recursive: true, mode: 0o700 }); writeFileSync(path, JSON.stringify(value), { mode: 0o600 }); }
      catch { /* the answer still works; it just will not survive a restart */ }
    },
  };
}

/**
 * Keeps the last answer of a slow check (a CLI that takes seconds): it is served at once, and once it is older than `ttlMs`
 * a fresh one is fetched in the background for the next caller. Only the very first call, or an explicit refresh, waits.
 */
export function staleWhileRevalidate<T>(load: () => Promise<T>, options: { ttlMs: number; now?: () => number; store?: Store<T>; ttlFor?: (value: T) => number }) {
  const now = options.now ?? Date.now;
  // What a previous process saved is served at once and counts as old, so a fresh answer follows behind it.
  const saved = options.store?.load();
  let current: { at: number; value: T } | undefined = saved === undefined ? undefined : { at: -Infinity, value: saved };
  let pending: Promise<T> | undefined;
  // A load started before clear() belongs to the old state: it may answer its caller but never becomes current.
  let generation = 0;
  const start = () => {
    if (pending) return pending;
    const own = generation;
    const loading = load().then((value) => {
      if (own === generation) { current = { at: now(), value }; options.store?.save(value); }
      return value;
    }).finally(() => { if (pending === loading) pending = undefined; });
    return pending = loading;
  };
  return {
    get(refresh = false): Promise<T> {
      if (refresh || !current) return start();
      if (now() - current.at > (options.ttlFor?.(current.value) ?? options.ttlMs)) void start().catch(() => undefined);
      return Promise.resolve(current.value);
    },
    /** Forgets the answer (after a sign-in or sign-out): the next call waits for a fresh one. */
    clear() { current = undefined; pending = undefined; generation++; },
  };
}
