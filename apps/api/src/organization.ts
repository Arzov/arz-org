import { join } from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { loadConfiguration, type SeedConfiguration } from '../../../packages/configuration/src/index.ts';
import type { openPersistence } from '../../../packages/persistence/src/index.ts';
import { loadAgentPrompts } from '../../../packages/runner/src/claude.ts';
import { createCentralRepository, GitSyncError, type GitEnv, type GitRun } from '../../../packages/runner/src/git.ts';

export interface OrganizationOptions {
  /** Root of managed checkouts, `${ARZ_DATA_DIR}/orgs`; the checkout lives in `<orgKey>/central`. */
  directory: string;
  /** Central repository origin (`ARZ_ORG_REPOSITORY`) and tracked branch (`ARZ_ORG_BRANCH`). */
  repository: string;
  branch: string;
  /** git/gh environment of the administrator who triggers a sync, e.g. their `GH_CONFIG_DIR`. Absent: the runtime's own login. */
  gitEnv?: (user: { id: string; email: string }) => GitEnv | Promise<GitEnv>;
  run?: GitRun;
}

type Persistence = ReturnType<typeof openPersistence>;
type Prompts = Awaited<ReturnType<typeof loadAgentPrompts>>;
/** Where runtime readers (agent instructions, prompts, agent working directory) find configuration files. */
interface Source { root: string; prompts: Prompts; commit: string | null }

class ConfigurationError extends Error {}

function explain(error: unknown, root: string): string {
  const message = error instanceof z.ZodError
    ? error.issues.slice(0, 5).map((issue) => `${issue.path.join('.') || 'value'}: ${issue.message}`).join('; ')
    : (error as Error).message.replace(/^Invalid configuration: /, '');
  return message.replaceAll(`${root}/`, '').slice(0, 500);
}

/**
 * The organization's configuration source: a checkout of its central repository when one is valid,
 * otherwise the configuration baked into the image. Readers use getters, so a sync applies without restart.
 */
export async function openOrganization(imageRoot: string, options?: OrganizationOptions) {
  const image = await loadConfiguration(imageRoot);
  const imageSource: Source = { root: imageRoot, prompts: await loadAgentPrompts(imageRoot), commit: null };
  const central = options && createCentralRepository({
    directory: join(options.directory, image.organization.key, 'central'), origin: options.repository, branch: options.branch, run: options.run,
  });

  async function read(commit: string) {
    const configuration = await loadConfiguration(central!.directory);
    return { configuration, source: { root: central!.directory, prompts: await loadAgentPrompts(central!.directory), commit } };
  }

  // Never fail startup because of the checkout: an unusable one falls back to the image.
  const commit = await central?.head();
  const checkout = commit ? await read(commit).catch(() => undefined) : undefined;
  let active = checkout?.source ?? imageSource;
  let queue: Promise<unknown> = Promise.resolve();

  return {
    image,
    checkout: checkout && { configuration: checkout.configuration, commit: checkout.source.commit! },
    root: () => active.root,
    prompts: () => active.prompts,
    /** HTTP routes; `persistence` must already hold the startup snapshot. */
    register(server: FastifyInstance, routes: {
      persistence: Persistence;
      authorizeUser: (request: FastifyRequest, reply: FastifyReply) => Promise<{ id: string; email: string } | undefined>;
      authorizeAdmin: (request: FastifyRequest, reply: FastifyReply) => Promise<{ id: string; email: string } | undefined>;
      now: () => Date;
    }) {
      const { persistence, now } = routes;
      function status() {
        const state = persistence.syncState();
        const catalog: SeedConfiguration = persistence.catalog();
        return {
          repository: central?.label ?? null, branch: central?.branch ?? null, commit: persistence.sourceCommit(), revision: catalog.revision,
          status: state?.error ? 'error' : active.commit === null ? 'not-synced' : 'ok',
          lastSyncAt: state?.lastSyncAt?.toISOString() ?? null, lastAttemptAt: state?.lastAttemptAt.toISOString() ?? null,
          error: state?.error ?? null, configured: !!central,
        };
      }

      async function perform(user: { id: string; email: string }) {
        const at = now();
        try {
          const { previous, commit } = await central!.sync(await options!.gitEnv?.(user) ?? {});
          try {
            const next = await read(commit);
            persistence.applyRepositoryConfiguration(next.configuration, commit, at);
            persistence.tasks.initializeCatalog();
            active = next.source;
          } catch (error) {
            // Keep the last good checkout usable for runtime readers.
            if (previous && previous !== commit) await central!.restore(previous).catch(() => { active = imageSource; });
            throw new ConfigurationError(`The organization configuration at ${commit.slice(0, 7)} is invalid: ${explain(error, central!.directory)}`);
          }
          persistence.recordSync({ at, error: null });
        } catch (error) {
          persistence.recordSync({ at, error: error instanceof GitSyncError || error instanceof ConfigurationError ? error.message : 'Organization sync failed unexpectedly.' });
          throw error;
        }
      }

      server.get('/api/organization', async (request, reply) => {
        if (await routes.authorizeUser(request, reply)) return status();
      });
      server.post('/api/organization/sync', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
        const user = await routes.authorizeAdmin(request, reply);
        if (!user) return;
        if (!central) return reply.code(503).send({ error: 'Organization repository is not configured' });
        // Serialized: one fetch/checkout/validation at a time.
        const task = queue.then(() => perform(user));
        queue = task.catch(() => undefined);
        try {
          await task;
          return { organization: status() };
        } catch (error) {
          const code = error instanceof ConfigurationError ? 422 : error instanceof GitSyncError ? 502 : 500;
          return reply.code(code).send({ error: persistence.syncState()!.error, organization: status() });
        }
      });
    },
  };
}
