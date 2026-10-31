import Sqlite from 'better-sqlite3';
import { open } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { getTableColumns } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import type { Connection } from './database.ts';
import * as schema from './schema.ts';
import { transferSqlite } from './sqlite-transfer.ts';

const tables = Object.values(schema) as PgTable[];
const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;
type Row = Record<string, unknown>;

/** Reserve a private destination before using SQLite's live, WAL-aware backup API. */
export async function snapshotSqlite(source: string, destination: string): Promise<void> {
  let stage = 'source';
  try {
    const db = new Sqlite(source, { readonly: true, fileMustExist: true });
    try {
      stage = 'destination';
      const reserved = await open(destination, 'wx', 0o600);
      try { await reserved.chmod(0o600); } finally { await reserved.close(); }
      stage = 'backup';
      await db.backup(destination);
      // A backup inherits the source's WAL flag. Make this standalone artifact readable on a read-only mount.
      const snapshot = new Sqlite(destination, { fileMustExist: true });
      try {
        if (snapshot.pragma('journal_mode = DELETE', { simple: true }) !== 'delete') throw new Error('snapshot journal');
      } finally { snapshot.close(); }
    } finally { db.close(); }
  } catch {
    if (stage === 'source') throw new Error('SQLite snapshot requires a readable existing source.');
    if (stage === 'destination') throw new Error('SQLite snapshot destination must not exist; replacement is forbidden.');
    throw new Error('SQLite snapshot failed; the reserved destination must not be used.');
  }
}

function canonicalJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalJson);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([key, item]) => [key, canonicalJson(item)]));
  }
  return value;
}

function normalized(value: unknown, type: string, sqlite: boolean): unknown {
  if (value === null) return null;
  if (value === undefined) throw new Error('column');
  if (type.startsWith('timestamp')) {
    if (sqlite && (typeof value !== 'bigint' && typeof value !== 'number')) throw new Error('timestamp');
    const date = sqlite ? new Date(Number(value)) : value;
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) throw new Error('timestamp');
    return ['timestamp', date.toISOString()];
  }
  if (type === 'boolean') {
    if (sqlite) {
      if (value !== 0 && value !== 1 && value !== 0n && value !== 1n) throw new Error('boolean');
      return value === 1 || value === 1n;
    }
    if (typeof value !== 'boolean') throw new Error('boolean');
    return value;
  }
  if (type === 'jsonb') {
    if (sqlite && typeof value !== 'string') throw new Error('json');
    return ['json', canonicalJson(sqlite ? JSON.parse(value as string) : value)];
  }
  if (type === 'bytea') {
    if (!(value instanceof Uint8Array)) throw new Error('blob');
    return ['bytes', Buffer.from(value).toString('base64')];
  }
  if (typeof value === 'bigint') {
    const number = Number(value);
    if (!Number.isSafeInteger(number)) throw new Error('number');
    return number;
  }
  if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('number');
  if (typeof value !== 'string' && typeof value !== 'number') throw new Error('value');
  return value;
}

/** Compare every application column without exposing row values or provider errors. */
export async function verifySqliteTransfer(source: string, connection: Connection): Promise<{ counts: Record<string, number> }> {
  try {
    const db = new Sqlite(source, { readonly: true, fileMustExist: true });
    try {
      db.exec('BEGIN');
      const reference = new Sqlite(':memory:');
      let sourceTables: PgTable[];
      try {
        migrate(drizzle(reference), { migrationsFolder: fileURLToPath(new URL('../legacy-sqlite-migrations', import.meta.url)) });
        const names = (database: Sqlite.Database) => database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string }[];
        if (JSON.stringify(names(db)) !== JSON.stringify(names(reference))) throw new Error('schema');
        const journal = (database: Sqlite.Database) => database.prepare('SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at').all();
        if (JSON.stringify(journal(db)) !== JSON.stringify(journal(reference))) throw new Error('schema');
        const applicationNames = names(reference).map(({ name }) => name).filter(name => name !== '__drizzle_migrations');
        sourceTables = tables.filter(table => applicationNames.includes(getTableConfig(table).name));
        if (JSON.stringify(applicationNames) !== JSON.stringify(sourceTables.map(table => getTableConfig(table).name).sort())) throw new Error('schema');
        for (const table of sourceTables) {
          const { name } = getTableConfig(table);
          const columns = (database: Sqlite.Database) => (database.prepare(`PRAGMA table_info(${quote(name)})`).all() as (Row & { name: string })[])
            .map(({ cid: _cid, ...column }) => column).sort((a, b) => a.name.localeCompare(b.name));
          if (JSON.stringify(columns(db)) !== JSON.stringify(columns(reference))) throw new Error('schema');
          const expected = Object.values(getTableColumns(table)).filter(column => column.name !== 'position').map(column => column.name).sort();
          if (JSON.stringify(columns(db).map(column => column.name).sort()) !== JSON.stringify(expected)) throw new Error('schema');
        }
        if (db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('references');
      } finally { reference.close(); }

      return await connection.db.transaction(async tx => {
        const counts: Record<string, number> = {};
        // A legacy source cannot represent PostgreSQL-only evidence. Nonempty additions are an honest mismatch.
        for (const table of tables.filter(table => !sourceTables.includes(table))) {
          if ((await tx.select().from(table).limit(1)).length) throw new Error('content');
        }
        for (const table of sourceTables) {
          const { name } = getTableConfig(table);
          const columns = Object.entries(getTableColumns(table)).filter(([, column]) => column.name !== 'position')
            .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
          const sourceRows = db.prepare(`SELECT * FROM ${quote(name)}`).safeIntegers(true).all() as Row[];
          const targetRows = await tx.select().from(table) as Row[];
          const rows = (input: Row[], sqlite: boolean) => input.map(row => JSON.stringify(columns.map(([key, column]) =>
            normalized(row[sqlite ? column.name : key], column.getSQLType(), sqlite)))).sort();
          if (sourceRows.length !== targetRows.length || JSON.stringify(rows(sourceRows, true)) !== JSON.stringify(rows(targetRows, false))) {
            throw new Error('content');
          }
          counts[name] = sourceRows.length;
        }
        return { counts };
      }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
    } finally { db.close(); }
  } catch {
    throw new Error('SQLite transfer verification mismatch or incompatible schema; no row details are available.');
  }
}

export async function runDatabaseOperator(args: string[], connection?: Connection): Promise<{ counts?: Record<string, number>; operation: string }> {
  try {
    const [operation, source, destination] = args;
    if (operation === 'snapshot' && args.length === 3 && source && destination) {
      await snapshotSqlite(source, destination);
      return { operation };
    }
    if ((operation === 'transfer' || operation === 'verify') && args.length === 2 && source && connection) {
      if (operation === 'transfer') await transferSqlite(source, connection);
      return { operation, ...await verifySqliteTransfer(source, connection) };
    }
    throw new Error('Usage: snapshot <source> <destination> | transfer <source> | verify <source>; transfer and verify require a connection.');
  } finally {
    if (connection) {
      try { await connection.close(); } catch { throw new Error('Database operator connection cleanup failed.'); }
    }
  }
}
