import { readFile } from 'node:fs/promises';
import { connectPostgres } from '../../../packages/persistence/src/database.ts';
import { runDatabaseOperator } from '../../../packages/persistence/src/operator.ts';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const operation = args[0];
  // Validate before reading configuration or opening any provider connection.
  if ((operation !== 'transfer' && operation !== 'verify') || args.length !== 2 || !args[1]) {
    console.info(JSON.stringify(await runDatabaseOperator(args)));
    return;
  }
  const url = process.env.DATABASE_URL_FILE
    ? (await readFile(process.env.DATABASE_URL_FILE, 'utf8')).trim()
    : process.env.DATABASE_URL?.trim();
  if (!url) throw new Error('configuration');
  console.info(JSON.stringify(await runDatabaseOperator(args, await connectPostgres(url))));
}

void main().catch(() => {
  console.error('Database operator failed. Check command usage, database configuration, and the approved cutover state.');
  process.exitCode = 1;
});
