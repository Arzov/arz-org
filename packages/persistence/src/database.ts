import { AsyncLocalStorage } from 'node:async_hooks';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema.ts';

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

/** An open PostgreSQL database. Whoever opens it closes it; the stores only borrow it. */
export interface Connection {
  db: Database;
  /** Brings the schema up to date (migrations folder of this package). */
  migrate(folder: string): Promise<void>;
  close(): Promise<void>;
}

export const MIGRATIONS = fileURLToPath(new URL('../migrations', import.meta.url));

/** A PostgreSQL server (the `db` service), through a small connection pool. */
export async function connectPostgres(url: string): Promise<Connection> {
  const { Pool } = await import('pg');
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const { migrate } = await import('drizzle-orm/node-postgres/migrator');
  const pool = new Pool({ connectionString: url, max: 10 });
  // pg removes the failed idle client itself; handle the event without exposing provider/connection details.
  pool.on('error', () => { console.error('PostgreSQL lost an idle connection; the pool will replace it on demand.'); });
  const db = drizzle(pool, { schema });
  let closed = false;
  return {
    db: db as unknown as Database,
    migrate: (folder) => migrate(db, { migrationsFolder: folder }),
    close: async () => { if (!closed) { closed = true; await pool.end(); } },
  };
}

/**
 * Runs `work` in one transaction, and everything it calls through `use()` in that same transaction. Write transactions
 * queue behind each other (one advisory lock), as SQLite's single writer did: counters and checks-then-inserts stay safe.
 */
export function createTransactions(db: Database) {
  const current = new AsyncLocalStorage<Database>();
  return {
    use: (): Database => current.getStore() ?? db,
    transaction<T>(work: () => Promise<T>): Promise<T> {
      if (current.getStore()) return work();
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(7203)`);
        return current.run(tx as unknown as Database, work);
      });
    },
  };
}
export type Transactions = ReturnType<typeof createTransactions>;
