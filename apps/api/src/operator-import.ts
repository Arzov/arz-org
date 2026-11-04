import { resolve } from 'node:path';
import { openPersistence, type Connection } from '../../../packages/persistence/src/index.ts';
import { importDefinitions } from './import.ts';

export class OperatorImportError extends Error {}

export function importArguments(args: string[]): [string, string, string] {
  const [folder, key, email] = args;
  if (args.length !== 3 || !folder || !key || !email) throw new OperatorImportError('Usage: import-cli <folder> <organization-key> <admin-email>');
  return [folder, key, email];
}

/** Operator core; owns its supplied connection, including failures. No credential values are returned. */
export async function importForOperator(args: string[], connection: Connection): Promise<string> {
  try {
    const [folder, organizationKey, email] = importArguments(args);
    const persistence = await openPersistence(connection);
    const user = await persistence.findUser(email.toLowerCase());
    const organization = user && (await persistence.organizations.of(user.id)).find((entry) => entry.key === organizationKey);
    if (!user || !organization || organization.role !== 'admin') throw new OperatorImportError('That person is not an admin of that organization');
    const result = await importDefinitions(persistence, { root: resolve(folder), organizationId: organization.id, actorId: user.id, now: new Date() });
    return `Imported ${result.projects} projects, ${result.agents} agents and ${result.skills} skills into ${organization.name} (recorded as ${result.task?.identifier}).`;
  } finally { await connection.close(); }
}
