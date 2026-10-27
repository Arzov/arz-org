import { resolve } from 'node:path';
import { openPersistence } from '../../../packages/persistence/src/index.ts';
import { importDefinitions } from './import.ts';

/**
 * Operator command: import a definitions folder into an organization, acting as one of its admins.
 * `node --import tsx apps/api/src/import-cli.ts <folder> <organization-key> <admin-email>`
 */
async function main() {
  const [folder, organizationKey, email] = process.argv.slice(2);
  if (!folder || !organizationKey || !email) throw new Error('Usage: import-cli <folder> <organization-key> <admin-email>');
  const persistence = openPersistence(resolve(process.env.ARZ_DATA_DIR ?? 'var', 'app.sqlite'));
  try {
    const user = persistence.findUser(email.toLowerCase());
    const organization = user && persistence.organizations.of(user.id).find((entry) => entry.key === organizationKey);
    if (!organization || organization.role !== 'admin') throw new Error('That person is not an admin of that organization');
    const result = await importDefinitions(persistence, { root: resolve(folder), organizationId: organization.id, actorId: user.id, now: new Date() });
    console.info(`Imported ${result.projects} projects, ${result.agents} agents and ${result.skills} skills into ${organization.name} (recorded as ${result.task?.identifier}).`);
  } finally { persistence.close(); }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Import failed');
  process.exitCode = 1;
});
