import Sqlite from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { getTableColumns, sql, eq } from 'drizzle-orm';
import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import { fileURLToPath } from 'node:url';
import { MIGRATIONS, type Connection } from './database.ts';
import * as schema from './schema.ts';

const tables = Object.values(schema) as PgTable[];
const legacyMigrations = fileURLToPath(new URL('../legacy-sqlite-migrations', import.meta.url));
const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;
// Nullable request-retry metadata exists only after the PostgreSQL cutover, never in retained 0031 sources.
const postgresOnlyColumns = new Set(['chat_message.client_message_id', 'chat_message.request_payload']);
type Row = Record<string, unknown>;

/** Explicit, offline snapshot transfer. Never upgrades the source or merges an existing installation. */
export async function transferSqlite(sourcePath: string, connection: Connection): Promise<{ counts: Record<string, number> }> {
  let source: Sqlite.Database | undefined;
  let reference: Sqlite.Database | undefined;
  let stage = 'source';
  try {
    source = new Sqlite(sourcePath, { readonly: true, fileMustExist: true });
    source.exec('BEGIN'); // Hold one consistent read snapshot throughout validation and copying.
    reference = new Sqlite(':memory:');
    migrate(drizzle(reference), { migrationsFolder: legacyMigrations });
    const journal = (db: Sqlite.Database) => db.prepare('SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at').all();
    if (JSON.stringify(journal(source)) !== JSON.stringify(journal(reference))) throw new Error('schema');
    const names = (db: Sqlite.Database) => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
    if (JSON.stringify(names(source)) !== JSON.stringify(names(reference))) throw new Error('schema');
    const applicationNames = (names(reference) as { name: string }[]).map(table => table.name).filter(name => name !== '__drizzle_migrations');
    const sourceTables = tables.filter(table => applicationNames.includes(getTableConfig(table).name));
    if (JSON.stringify(applicationNames) !== JSON.stringify(sourceTables.map(table => getTableConfig(table).name).sort())) throw new Error('schema mapping');
    const columns = (db: Sqlite.Database, name: string) => (db.prepare(`PRAGMA table_info(${quote(name)})`).all() as (Row & { name: string })[])
      .map(({ cid: _cid, ...column }) => column).sort((a, b) => a.name.localeCompare(b.name));
    for (const table of sourceTables) {
      const name = getTableConfig(table).name;
      if (JSON.stringify(columns(source, name)) !== JSON.stringify(columns(reference, name))) throw new Error('schema');
      const expected = new Set(Object.values(getTableColumns(table)).map(column => column.name).filter(column => column !== 'position' && !postgresOnlyColumns.has(`${name}.${column}`)));
      const actual = columns(source, name) as { name: string }[];
      if (actual.length !== expected.size || actual.some(column => !expected.has(column.name))) throw new Error('schema');
    }
    if (source.prepare('PRAGMA foreign_key_check').all().length) throw new Error('references');
    reference.close(); reference = undefined;
    stage = 'target';
    await connection.migrate(MIGRATIONS);
    return await connection.db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(7203)`);
      for (const table of tables) {
        if ((await tx.select().from(table).limit(1)).length) {
          stage = 'nonempty';
          throw new Error('nonempty');
        }
      }
      stage = 'copy';
      // Order tables by their actual PostgreSQL dependencies, not their export order.
      const pending = new Set(sourceTables);
      const ordered: PgTable[] = [];
      while (pending.size) {
        const ready = [...pending].filter(table => getTableConfig(table).foreignKeys.every(key => {
          const dependency = key.reference().foreignTable;
          return dependency === table || !pending.has(dependency);
        }));
        if (!ready.length) throw new Error('dependencies');
        for (const table of ready) { pending.delete(table); ordered.push(table); }
      }
      const counts: Record<string, number> = {};
      for (const table of ordered) {
        const { name } = getTableConfig(table);
        const columns = getTableColumns(table);
        const rows = (source!.prepare(`SELECT rowid AS "__transfer_rowid", * FROM ${quote(name)} ORDER BY rowid`).safeIntegers(true).all() as Row[])
          .map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => {
            if (typeof value !== 'bigint') return [key, value];
            const number = Number(value);
            if (!Number.isSafeInteger(number)) throw new Error('integer range');
            return [key, number];
          })));
        const selfKey = name === 'skill' ? 'publishedFrom' : name === 'chat_run' ? 'parentRunId' : undefined;
        const deferred: { id: string; value: string }[] = [];
        const ids = new Set(rows.map(row => row.id));
        for (const row of rows) {
          const values: Row = {};
          for (const [key, column] of Object.entries(columns)) {
            if (postgresOnlyColumns.has(`${name}.${column.name}`)) { values[key] = null; continue; }
            const value = column.name === 'position' ? row.__transfer_rowid : row[column.name];
            if (value === null) { values[key] = null; continue; }
            const type = column.getSQLType();
            if (type.startsWith('timestamp')) {
              if (typeof value !== 'number' || !Number.isSafeInteger(value) || !Number.isFinite(new Date(value).getTime())) throw new Error('timestamp');
              values[key] = new Date(value);
            } else if (type === 'boolean') {
              if (value !== 0 && value !== 1) throw new Error('boolean');
              values[key] = value === 1;
            } else if (type === 'jsonb') {
              if (typeof value !== 'string') throw new Error('json');
              values[key] = JSON.parse(value);
            } else if (type === 'bytea') {
              if (!Buffer.isBuffer(value)) throw new Error('blob');
              values[key] = value;
            } else values[key] = value;
          }
          // These logical self-references are nullable, and may point to a later row.
          if (selfKey && values[selfKey] !== null) {
            const value = values[selfKey];
            if (typeof value !== 'string' || !ids.has(value)) throw new Error('self reference');
            deferred.push({ id: values.id as string, value });
            values[selfKey] = null;
          }
          await tx.insert(table).values(values);
        }
        if (selfKey) for (const row of deferred) await tx.update(table).set({ [selfKey]: row.value }).where(eq(columns.id!, row.id));
        counts[name] = rows.length;
        if (columns.position) {
          // ALTER SEQUENCE is transactional, unlike setval: a later failure rolls it back too.
          const next = rows.reduce((max, row) => Math.max(max, Number(row.__transfer_rowid)), 0) + 1;
          await tx.execute(sql.raw(`ALTER SEQUENCE ${quote(`${name}_position_seq`)} RESTART WITH ${next}`));
        }
      }
      return { counts };
    });
  } catch {
    // Driver errors may include SQL parameters, credentials or copied secrets. Never propagate them.
    if (stage === 'nonempty') throw new Error('SQLite transfer requires every application table in the target to be empty.');
    if (stage === 'source') throw new Error('SQLite transfer requires a readable, compatible current 0031 source; upgrade a separate copy first.');
    throw new Error('SQLite transfer failed; copied application rows were rolled back.');
  } finally {
    reference?.close();
    source?.close();
  }
}
