import type { SeedConfiguration } from '../packages/configuration/src/index.ts';
import type { openPersistence } from '../packages/persistence/src/index.ts';

type Store = ReturnType<typeof openPersistence>;

/** Installation snapshot plus a first admin (automation path), as the app does at startup with a bootstrap file. */
export function initialize(store: Store, configuration: SeedConfiguration, email: string, passwordHash: string, credentialFile: string, password: string) {
  store.ensureInstallation(configuration);
  store.bootstrap(configuration, email, passwordHash, credentialFile, password);
}

/** The organization a bootstrapped admin administers, and an actor acting in it. */
export function adminActor(store: Store, email: string) {
  const user = store.findUser(email)!;
  const organizationId = store.organizations.of(user.id)[0]!.id;
  return { id: user.id, role: 'admin' as const, organizationId };
}
