import type { SeedConfiguration } from '../packages/configuration/src/index.ts';
import type { openPersistence } from '../packages/persistence/src/index.ts';

type Store = Awaited<ReturnType<typeof openPersistence>>;

/** A first admin (automation path) administering an organization named after the configuration, as the app does with a bootstrap file. */
export async function initialize(store: Store, configuration: SeedConfiguration, email: string, passwordHash: string, credentialFile: string, password: string) {
  // Configuration files name the organization in lowercase (`aurora`); stored keys are three uppercase letters.
  await store.bootstrap({ key: configuration.organization.key.replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase(), name: configuration.organization.name }, email, passwordHash, credentialFile, password);
}

/** The organization a bootstrapped admin administers, and an actor acting in it. */
export async function adminActor(store: Store, email: string) {
  const user = (await store.findUser(email))!;
  const organizationId = (await store.organizations.of(user.id))[0]!.id;
  return { id: user.id, role: 'admin' as const, organizationId };
}
