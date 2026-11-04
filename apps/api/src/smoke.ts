import { join } from 'node:path';
import { openPersistence, type Connection } from '../../../packages/persistence/src/index.ts';
import { createApp } from './app.ts';
import { loadAuthSecret } from './database-startup.ts';

/** Rehearsal only: copied data, no publisher, connectors, agent runner or live workspace implementations. */
export async function createSmokeApp(database: Connection, dataDirectory: string) {
  try {
    const store = await openPersistence(database);
    if (await store.needsSetup()) throw new Error('Smoke startup requires an existing transferred installation with accounts.');
    const authSecret = await loadAuthSecret(join(dataDirectory, 'auth-secret'), undefined, true);
    return await createApp({ database, dataDirectory, authSecret, baseUrl: 'http://localhost:3000' });
  } catch (error) {
    await database.close();
    throw error;
  }
}
