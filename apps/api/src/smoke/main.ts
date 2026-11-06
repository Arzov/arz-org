import { readFile } from 'node:fs/promises';
import { connectPostgres } from '../../../../packages/persistence/src/index.ts';
import { createSmokeApp } from '../smoke.ts';

async function main() {
  const file = process.env.DATABASE_URL_FILE;
  if (!file) throw new Error('DATABASE_URL_FILE is required for the isolated smoke process.');
  const database = await connectPostgres((await readFile(file, 'utf8')).trim());
  const app = await createSmokeApp(database, process.env.ZORG_DATA_DIR ?? '/data');
  try {
    await app.listen({ host: '0.0.0.0', port: 3000 });
    const shutdown = () => { void app.close().catch(() => { process.exitCode = 1; }); };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
  } catch (error) { await app.close(); throw error; }
}

void main().catch(() => { console.error('Isolated PostgreSQL smoke startup failed.'); process.exitCode = 1; });
