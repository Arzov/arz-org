import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Connection, Database } from '../packages/persistence/src/database.ts';
import * as schema from '../packages/persistence/src/schema.ts';

/** Isolated in-memory PostgreSQL engine: no network, real installation or provider credentials. */
export async function testConnection(): Promise<Connection> {
  const client = new PGlite({ extensions: { citext } });
  await client.waitReady;
  const db = drizzle(client, { schema });
  let closed = false;
  return {
    db: db as unknown as Database,
    migrate: (folder) => migrate(db, { migrationsFolder: folder }),
    close: async () => { if (!closed) { closed = true; await client.close(); } },
  };
}
