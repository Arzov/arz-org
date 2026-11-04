import { dirname } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { createApp as createProductionApp, type AppOptions as ProductionOptions } from '../apps/api/src/app.ts';
import type { Connection, Database } from '../packages/persistence/src/database.ts';
import * as schema from '../packages/persistence/src/schema.ts';
import { testConnection } from './postgres-fixture.ts';

export type AppOptions = Omit<ProductionOptions, 'database' | 'dataDirectory' | 'databasePath'> & { databasePath: string };

const connections = new Map<string, Connection>();

/** Each test's database path names its own isolated PostgreSQL engine and keeps its reopen boundary. */
export async function connectionFor(databasePath: string): Promise<Connection> {
  if (databasePath === ':memory:') return testConnection();
  const existing = connections.get(databasePath);
  if (existing) return existing;
  const client = new PGlite(`${databasePath}.pg`, { extensions: { citext } });
  await client.waitReady;
  const db = drizzle(client, { schema });
  let closed = false;
  const connection: Connection = {
    db: db as unknown as Database,
    migrate: (folder) => migrate(db, { migrationsFolder: folder }),
    close: async () => { if (!closed) { closed = true; connections.delete(databasePath); await client.close(); } },
  };
  connections.set(databasePath, connection);
  return connection;
}

export async function createApp({ databasePath, ...options }: AppOptions) {
  return createProductionApp({ ...options, database: await connectionFor(databasePath), dataDirectory: dirname(databasePath) });
}
