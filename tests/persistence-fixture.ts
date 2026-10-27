import type { SeedConfiguration } from '../packages/configuration/src/index.ts';
import type { openPersistence } from '../packages/persistence/src/index.ts';

type Store = ReturnType<typeof openPersistence>;

/** A first admin (automation path) administering an organization named after the configuration, as the app does with a bootstrap file. */
export function initialize(store: Store, configuration: SeedConfiguration, email: string, passwordHash: string, credentialFile: string, password: string) {
  // Configuration files name the organization in lowercase (`arzov`); stored keys are three uppercase letters.
  store.bootstrap({ key: configuration.organization.key.replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase(), name: configuration.organization.name }, email, passwordHash, credentialFile, password);
}

/** The organization a bootstrapped admin administers, and an actor acting in it. */
export function adminActor(store: Store, email: string) {
  const user = store.findUser(email)!;
  const organizationId = store.organizations.of(user.id)[0]!.id;
  return { id: user.id, role: 'admin' as const, organizationId };
}
