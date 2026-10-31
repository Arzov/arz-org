import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { LocalValidationError, validateReportInput, validateRevisionInput } from '../../../packages/domain/src/local-validation.ts';
import type { LocalValidationReportInput, LocalValidationRevisionInput } from '../../../packages/domain/src/local-validation.ts';
import type { TaskActor } from '../../../packages/domain/src/tasks.ts';
import type { Persistence } from '../../../packages/persistence/src/index.ts';
import { GitHubError, type createGitHub } from '../../../packages/runner/src/github.ts';

type GitHub = Pick<ReturnType<typeof createGitHub>, 'validationAccess' | 'validationBranch' | 'validationIdentity' | 'assertValidationIdentity'>;
export function createLocalValidationActions(options: {
  persistence: Pick<Persistence, 'localValidation'>;
  now: () => Date;
  github: (userId: string) => GitHub | undefined | Promise<GitHub | undefined>;
}) {
  const provider = async (actor: TaskActor) => {
    const github = await options.github(actor.id);
    if (!github) throw new LocalValidationError(503, 'Connect GitHub to view or record local validation', 'github_disconnected');
    return github;
  };
  const safe = async <T>(operation: () => Promise<T>): Promise<T> => {
    try {
      return await operation();
    } catch (error) {
      if (error instanceof LocalValidationError) throw error;
      if (error instanceof GitHubError) {
        const status = error.statusCode === 403 ? 403 : error.statusCode === 404 ? 404 : 503;
        throw new LocalValidationError(status, status === 403 ? 'Repository access denied' : status === 404 ? 'Branch unavailable' : 'GitHub unavailable',
          status === 403 ? 'repository_denied' : status === 404 ? 'branch_unavailable' : 'github_unavailable');
      }
      // Never expose provider/SQL details through this boundary.
      throw new LocalValidationError(503, 'Local validation unavailable', 'github_unavailable');
    }
  };
  const guard = (commitSha: string, expectedCommit?: string) => {
    if (expectedCommit !== undefined && (!/^[a-f0-9]{40}$/i.test(expectedCommit) || commitSha.toLowerCase() !== expectedCommit.toLowerCase())) {
      throw new LocalValidationError(409, 'Published commit does not match the expected commit');
    }
  };
  return {
    history: (actor: TaskActor, taskId: string) => safe(async () => {
      const store = options.persistence.localValidation.in(actor.organizationId);
      await store.task(taskId);
      const github = await provider(actor);
      const identity = await github.validationIdentity();
      const history = await store.history(taskId);
    const allowed = new Map<string, boolean>();
      for (const revision of history.revisions) {
        if (allowed.has(revision.repository)) continue;
        try { await github.validationAccess(revision.repository); allowed.set(revision.repository, true); }
      catch (error) {
        if (!(error instanceof GitHubError) || error.statusCode !== 403) throw error;
        allowed.set(revision.repository, false);
        }
      }
      await github.assertValidationIdentity(identity);
      const revisions = history.revisions.filter(row => allowed.get(row.repository));
      const restricted = [...allowed.values()].includes(false);
      const { lastResult, resultHistoryIncomplete, ...base } = history;
      const incomplete = restricted || resultHistoryIncomplete === true;
      return { ...base, revisions, restricted, ...(incomplete ? { resultHistoryIncomplete: true } : lastResult ? { lastResult } : {}) };
    }),
    publish: (actor: TaskActor, id: string, value: LocalValidationRevisionInput, expectedCommit?: string) => safe(async () => {
    const input = validateRevisionInput(value);
    const store = options.persistence.localValidation.in(actor.organizationId);
    const repository = await store.eligible(id, input.repository);
    const github = await provider(actor);
    await github.validationAccess(repository);
    const previous = await store.revisionReplay(id, input, actor.id);
    if (previous) {
      guard(previous.commitSha, expectedCommit);
      return { revision: previous };
    }
    const resolved = await github.validationBranch(repository, input.branch);
    if (resolved.repository !== repository || resolved.branch !== input.branch || !/^[a-f0-9]{40}$/i.test(resolved.commitSha)) throw new LocalValidationError(503, 'Invalid published revision', 'github_unavailable');
    guard(resolved.commitSha, expectedCommit);
    return { revision: await store.createRevision(id, input, resolved.commitSha, actor.id, options.now()) };
    }),
    report: (actor: TaskActor, id: string, revisionId: string, value: LocalValidationReportInput) => safe(async () => {
    const input = validateReportInput(value);
    const store = options.persistence.localValidation.in(actor.organizationId);
    const revision = await store.revision(id, revisionId, true);
    const repository = await store.eligible(id, revision.repository);
    await (await provider(actor)).validationAccess(repository);
    return { report: await store.createReport(id, revisionId, input, actor.id, options.now()) };
    }),
  };
}

export type LocalValidationActions = ReturnType<typeof createLocalValidationActions>;

export function registerLocalValidationRoutes(server: FastifyInstance, options: {
  actions: LocalValidationActions;
  authorize: (request: FastifyRequest, reply: FastifyReply) => Promise<TaskActor | undefined>;
}): void {
  const route = (operation: (request: FastifyRequest, actor: TaskActor) => Promise<unknown>, created = false) => async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = await options.authorize(request, reply);
    if (!actor) return;
    try {
      return reply.code(created ? 201 : 200).send(await operation(request, actor));
    } catch (error) {
      if (error instanceof LocalValidationError) return reply.code(error.statusCode).send({ error: error.message, ...(error.reason ? { reason: error.reason } : {}) });
      throw error;
    }
  };
  const params = (request: FastifyRequest) => request.params as { id: string; revisionId: string };
  server.get('/api/tasks/:id/local-validation', route((request, actor) => options.actions.history(actor, params(request).id)));
  server.post('/api/tasks/:id/local-validation/revisions', route((request, actor) => options.actions.publish(actor, params(request).id, request.body as LocalValidationRevisionInput), true));
  server.post('/api/tasks/:id/local-validation/revisions/:revisionId/reports', route((request, actor) => options.actions.report(actor, params(request).id, params(request).revisionId, request.body as LocalValidationReportInput), true));
}
