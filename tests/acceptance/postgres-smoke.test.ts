import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { createSmokeApp } from '../../apps/api/src/smoke.ts';
import { openPersistence } from '../../packages/persistence/src/index.ts';
import { testConnection } from '../postgres-fixture.ts';

it('starts a transferred installation with its original secret and no external integration implementations', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'aur-smoke-'));
  const database = await testConnection();
  try {
    const store = await openPersistence(database);
    await store.setup({ email: 'synthetic@example.com', name: 'Synthetic', passwordHash: 'synthetic-only', organization: { key: 'ACM', name: 'Acme' } }, new Date());
    await writeFile(join(directory, 'auth-secret'), 'synthetic-auth-secret-for-isolated-smoke-only', { mode: 0o600 });
    const app = await createSmokeApp(database, directory);
    try {
      expect((await app.inject('/api/health')).statusCode).toBe(200);
      expect((await app.inject('/api/catalog')).statusCode).toBe(401);
      expect(await store.findUser('synthetic@example.com')).toMatchObject({ name: 'Synthetic' });
    } finally { await app.close(); }
  } finally { await database.close(); await rm(directory, { recursive: true, force: true }); }
});

it('refuses a blank smoke installation and closes its database instead of creating a setup identity', async () => {
  const database = await testConnection();
  let closes = 0;
  await expect(createSmokeApp({ ...database, close: async () => { closes++; await database.close(); } }, '/unused')).rejects.toThrow(/existing|accounts|transferred/i);
  expect(closes).toBe(1);
});
