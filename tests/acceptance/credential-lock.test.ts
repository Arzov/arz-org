import { describe, expect, it } from 'vitest';
import { createCredentialLock } from '../../apps/api/src/credential-lock.ts';

describe('credential verification and rotation fencing', () => {
  it('serializes one identity while allowing another identity to progress', async () => {
    const lock = createCredentialLock();
    const order: string[] = [];
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => { release = resolve; });
    const first = lock.run('admin@example.com', async () => { order.push('login-start'); await barrier; order.push('login-end'); });
    const second = lock.run('ADMIN@example.com', async () => { order.push('rotation'); });
    await lock.run('another@example.com', async () => { order.push('other'); });
    expect(order).toEqual(['login-start', 'other']);
    release();
    await Promise.all([first, second]);
    expect(order).toEqual(['login-start', 'other', 'login-end', 'rotation']);
  });

  it('releases the identity after a failing operation', async () => {
    const lock = createCredentialLock();
    await expect(lock.run('admin@example.com', async () => { throw new Error('Synthetic failure'); })).rejects.toThrow('Synthetic failure');
    expect(await lock.run('admin@example.com', async () => 'available')).toBe('available');
  });
});
