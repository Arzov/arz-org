import type { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import { connectPostgres } from '../../packages/persistence/src/database.ts';

const state = vi.hoisted(() => ({ pools: [] as (EventEmitter & { end: ReturnType<typeof vi.fn> })[] }));
vi.mock('pg', async () => {
  const { EventEmitter } = await import('node:events');
  class Pool extends EventEmitter {
    end = vi.fn(async () => undefined);
    constructor() { super(); state.pools.push(this); }
  }
  return { Pool };
});
afterEach(() => { state.pools.length = 0; vi.restoreAllMocks(); });

it('handles an idle PostgreSQL client error without crashing or logging provider details, and closes once', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const connection = await connectPostgres('postgresql://synthetic:synthetic@localhost/synthetic');
  const pool = state.pools[0]!;
  expect(() => pool.emit('error', new Error('synthetic-sensitive-provider-detail'))).not.toThrow();
  expect(errors.mock.calls.flat().join(' ')).not.toContain('synthetic-sensitive-provider-detail');
  await connection.close();
  await connection.close();
  expect(pool.end).toHaveBeenCalledTimes(1);
});
