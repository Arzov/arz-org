import Sqlite from 'better-sqlite3';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { getTableColumns, sql } from 'drizzle-orm';
import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import * as schema from '../packages/persistence/src/schema.ts';
import type { Database } from '../packages/persistence/src/database.ts';
import { transferSqlite } from '../packages/persistence/src/sqlite-transfer.ts';
import { connectionFor } from './app-fixture.ts';

const tables = Object.values(schema) as PgTable[];
// Run-scope provenance is operational recovery metadata, not durable conversation history in legacy SQLite.
const operationalPostgresTables = new Set(['artifact_run_context']);
const operationalPostgresColumns = new Set(['chat_message.client_message_id', 'chat_message.request_payload']);
const folder = fileURLToPath(new URL('../packages/persistence/legacy-sqlite-migrations', import.meta.url));
const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;
function syntheticOnly(path: string) {
  if (!process.env.VITEST || path === ':memory:') throw new Error('Synthetic legacy fixtures require a Vitest file-backed test database.');
}

/** Generate a disposable SQLite fixture from this test's closed, isolated PGlite app. */
export async function snapshotLegacy(path: string): Promise<void> {
  syntheticOnly(path);
  if (existsSync(path)) throw new Error('Refusing to overwrite an existing SQLite fixture.');
  const connection = await connectionFor(path);
  const sqlite = new Sqlite(path);
  try {
    migrate(drizzle(sqlite), { migrationsFolder: folder });
    sqlite.pragma('foreign_keys = OFF');
    const legacyNames = new Set((sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map(row => row.name));
    for (const table of tables) {
      if (!legacyNames.has(getTableConfig(table).name)) {
        if (operationalPostgresTables.has(getTableConfig(table).name)) continue;
        if ((await connection.db.select().from(table)).length) throw new Error('Cannot represent PostgreSQL-only records in a legacy SQLite fixture.');
        continue;
      }
      const legacyColumns = new Set((sqlite.prepare(`PRAGMA table_info(${quote(getTableConfig(table).name)})`).all() as { name: string }[]).map(column => column.name));
      const declared = Object.entries(getTableColumns(table)).filter(([, column]) => column.name !== 'position');
      const rows = await connection.db.select().from(table) as Record<string, unknown>[];
      for (const [key, column] of declared) if (!legacyColumns.has(column.name) && !operationalPostgresColumns.has(`${getTableConfig(table).name}.${column.name}`) && rows.some(row => row[key] !== null)) throw new Error('Cannot represent PostgreSQL-only columns in a legacy SQLite fixture.');
      const columns = declared.filter(([, column]) => legacyColumns.has(column.name));
      if (getTableColumns(table).position) rows.sort((a, b) => Number(a.position) - Number(b.position));
      const insert = sqlite.prepare(`INSERT INTO ${quote(getTableConfig(table).name)} (${columns.map(([, column]) => quote(column.name)).join(',')}) VALUES (${columns.map(() => '?').join(',')})`);
      sqlite.transaction(() => {
        for (const row of rows) insert.run(...columns.map(([key, column]) => {
          const value = row[key];
          if (value === null) return null;
          const type = column.getSQLType();
          if (type.startsWith('timestamp')) return (value as Date).getTime();
          if (type === 'boolean') return value ? 1 : 0;
          if (type === 'jsonb') return JSON.stringify(value);
          if (type === 'bytea') return Buffer.from(value as Uint8Array);
          return value;
        }));
      })();
    }
  } finally { sqlite.close(); await connection.close(); }
}

/** Replay retained historical SQLite migrations, then replace ONLY the isolated synthetic test store. */
export async function replayLegacy(path: string): Promise<void> {
  syntheticOnly(path);
  const sqlite = new Sqlite(path, { fileMustExist: true });
  try {
    // Retained migrations rebuild referenced tables; the old opener disabled checks during migration too.
    sqlite.pragma('foreign_keys = OFF');
    migrate(drizzle(sqlite), { migrationsFolder: folder });
  } finally { sqlite.close(); }
  const connection = await connectionFor(path);
  try {
    await connection.db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(7203)`);
      await tx.execute(sql.raw(`TRUNCATE ${tables.map(table => quote(getTableConfig(table).name)).join(', ')} RESTART IDENTITY CASCADE`));
      await transferSqlite(path, { db: tx as unknown as Database, migrate: async () => {}, close: async () => {} });
    });
  } finally { await connection.close(); }
}
