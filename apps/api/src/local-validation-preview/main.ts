import { resolve } from 'node:path';
import { createLocalValidationPreview } from '../local-validation-preview.ts';

async function main() {
  if (process.env.ARZ_PREVIEW_MODE !== 'synthetic') throw new Error('Synthetic preview mode required.');
  process.umask(0o077);
  const app = await createLocalValidationPreview(process.env.DATABASE_URL, resolve(process.env.ARZ_DATA_DIR ?? '/data'));
  try {
    await app.listen({ host: '0.0.0.0', port: 3000 });
    const shutdown = () => { void app.close().catch(() => { process.exitCode = 1; }); };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
  } catch (error) {
    await app.close();
    throw error;
  }
}

// Never serialize SQL, connection configuration, or provider details.
void main().catch(() => {
  console.error('Synthetic preview failed to start. Verify explicit preview mode, isolated empty preview database, private preview storage, and container port.');
  process.exitCode = 1;
});
