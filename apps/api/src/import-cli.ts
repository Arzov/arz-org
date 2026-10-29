import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { connectPostgres } from '../../../packages/persistence/src/index.ts';
import { databaseUrl } from './database-startup.ts';
import { importArguments, importForOperator, OperatorImportError } from './operator-import.ts';

/**
 * Operator command: import a definitions folder into an organization, acting as one of its admins.
 * `node --import tsx apps/api/src/import-cli.ts <folder> <organization-key> <admin-email>`
 */
async function main() {
  const args = importArguments(process.argv.slice(2));
  const url = databaseUrl(process.env.DATABASE_URL, existsSync(resolve(process.env.ARZ_DATA_DIR ?? 'var', 'app.sqlite')));
  console.info(await importForOperator(args, await connectPostgres(url)));
}

void main().catch((error: unknown) => {
  // Unexpected provider errors can include SQL parameters. Print only the explicitly public operator errors.
  console.error(error instanceof OperatorImportError ? error.message : 'Import failed. Check PostgreSQL configuration and the approved installation/cutover state.');
  process.exitCode = 1;
});
