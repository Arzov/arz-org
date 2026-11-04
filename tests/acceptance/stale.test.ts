import { describe, expect, it, vi } from 'vitest';
import { staleWhileRevalidate } from '../../packages/runner/src/stale.ts';

describe('slow checks answered at once from the last result', () => {
  it('waits only the first time, serves the last answer instantly, and refreshes in the background once it is old', async () => {
    let clock = 0;
    let answer = 1;
    const load = vi.fn(async () => answer);
    const check = staleWhileRevalidate(load, { ttlMs: 100, now: () => clock });
    expect(await check.get()).toBe(1);
    answer = 2;
    clock = 50;
    expect(await check.get()).toBe(1);
    expect(load).toHaveBeenCalledTimes(1);
    clock = 200;
    // Old: still answered at once with what is known, while a fresh answer is fetched for the next caller.
    expect(await check.get()).toBe(1);
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    await vi.waitFor(async () => expect(await check.get()).toBe(2));
  });

  it('fetches once for callers who ask at the same time, waits on an explicit refresh, and forgets on clear', async () => {
    let answer = 1;
    const load = vi.fn(async () => answer);
    const check = staleWhileRevalidate(load, { ttlMs: 1000 });
    expect(await Promise.all([check.get(), check.get()])).toEqual([1, 1]);
    expect(load).toHaveBeenCalledTimes(1);
    answer = 2;
    expect(await check.get(true)).toBe(2);
    answer = 3;
    check.clear();
    expect(await check.get()).toBe(3);
    // A background refresh that fails keeps the last answer.
    const failing = staleWhileRevalidate(vi.fn().mockResolvedValueOnce('ok').mockRejectedValue(new Error('down')), { ttlMs: -1 });
    expect(await failing.get()).toBe('ok');
    expect(await failing.get()).toBe('ok');
  });
});

describe('the last answer survives a restart', () => {
  it('serves what was saved at once after a restart, refreshing it in the background, and saves every new answer', async () => {
    const { mkdtemp, rm } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { fileStore } = await import('../../packages/runner/src/stale.ts');
    const directory = await mkdtemp(join(tmpdir(), 'arz-stale-'));
    try {
      const store = fileStore<number>(join(directory, 'cache', 'answer.json'));
      expect(store.load()).toBeUndefined();
      const first = staleWhileRevalidate(vi.fn(async () => 7), { ttlMs: 1000, store });
      expect(await first.get()).toBe(7);
      // A new process: the saved answer comes back at once, and a fresh one is fetched behind it.
      const load = vi.fn(async () => 8);
      const restarted = staleWhileRevalidate(load, { ttlMs: 1000, store: fileStore<number>(join(directory, 'cache', 'answer.json')) });
      expect(await restarted.get()).toBe(7);
      await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
      await vi.waitFor(async () => expect(await restarted.get()).toBe(8));
      expect(fileStore<number>(join(directory, 'cache', 'answer.json')).load()).toBe(8);
      // A damaged or unwritable file is ignored: the check still answers.
      const { writeFile } = await import('node:fs/promises');
      await writeFile(join(directory, 'cache', 'answer.json'), '{not json');
      expect(fileStore<number>(join(directory, 'cache', 'answer.json')).load()).toBeUndefined();
      const blocked = fileStore<number>(join(directory, 'cache', 'answer.json', 'inside-a-file.json'));
      expect(() => blocked.save(1)).not.toThrow();
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
});
