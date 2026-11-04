import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { LocalValidationError, validateReportInput, validateRevisionInput, type LocalValidationHistory, type LocalValidationLastResult, type LocalValidationReport, type LocalValidationReportInput, type LocalValidationRevision, type LocalValidationRevisionInput } from '../../domain/src/local-validation.ts';
import { resolveTaskRepository } from '../../domain/src/tasks.ts';
import type { Transactions } from './database.ts';
import * as schema from './schema.ts';

type Revision = typeof schema.localValidationRevision.$inferSelect;
type Report = typeof schema.localValidationReport.$inferSelect;
const revisionDTO = (row: Revision): LocalValidationRevision => ({
  id: row.id, taskId: row.taskId, repository: row.repository, branch: row.branch, commitSha: row.commitSha, instructions: row.instructions,
  createdBy: { id: row.createdBy, name: row.authorName }, createdAt: row.createdAt.toISOString(), reports: [], reportsTruncated: false,
});
const reportDTO = (row: Report): LocalValidationReport => ({
  id: row.id, revisionId: row.revisionId, outcome: row.outcome, feedback: row.feedback, environment: row.environment,
  createdBy: { id: row.createdBy, name: row.authorName }, createdAt: row.createdAt.toISOString(),
});
const samePayload = (left: Record<string, string>, right: object) => {
  const entries = Object.entries(right);
  return Object.keys(left).length === entries.length && entries.every(([key, value]) => left[key] === value);
};

/** Immutable manual evidence, deliberately independent of the task event/version lifecycle. */
export function createLocalValidationStore(transactions: Transactions) {
  const db = transactions.use;
  function scoped(organizationId: string) {
    async function task(taskId: string, mutable = false) {
      const [row] = await db().select().from(schema.task).where(and(eq(schema.task.id, taskId), eq(schema.task.organizationId, organizationId)));
      if (!row) throw new LocalValidationError(404, 'Task not found');
      if (mutable && row.archivedAt) throw new LocalValidationError(409, 'Restore the task before adding validation evidence');
      return row;
    }
    async function eligible(taskId: string, repository: string) {
      const row = await task(taskId, true);
      const registered = (await db().select({ github: schema.repository.github }).from(schema.repository).where(and(
        eq(schema.repository.organizationId, organizationId), row.projectKey === 'ORG' ? undefined : eq(schema.repository.projectKey, row.projectKey),
      ))).map(item => item.github);
      const canonical = registered.find(name => name.toLowerCase() === repository.toLowerCase());
      if (!canonical || (row.repositories.length && !row.repositories.some(name => resolveTaskRepository(name, registered)?.toLowerCase() === canonical.toLowerCase()))) {
        throw new LocalValidationError(400, 'Repository is not registered and eligible for this task');
      }
      return canonical;
    }
    async function revision(taskId: string, revisionId: string, mutable = false) {
      await task(taskId, mutable);
      const [row] = await db().select().from(schema.localValidationRevision).where(and(eq(schema.localValidationRevision.id, revisionId), eq(schema.localValidationRevision.taskId, taskId)));
      if (!row) throw new LocalValidationError(404, 'Revision not found');
      return row;
    }
    async function replay(requestId: string, actorId: string, payload: object, kind: 'revision' | 'report', parentId: string) {
      const [existingRevision] = await db().select().from(schema.localValidationRevision).where(eq(schema.localValidationRevision.requestId, requestId));
      const [existingReport] = await db().select().from(schema.localValidationReport).where(eq(schema.localValidationReport.requestId, requestId));
      const existing = kind === 'revision' ? existingRevision : existingReport;
      if (!existingRevision && !existingReport) return undefined;
      const parent = kind === 'revision' ? existingRevision?.taskId : existingReport?.revisionId;
      if (!existing || parent !== parentId || existing.createdBy !== actorId || !samePayload(existing.payload, payload)
        || (kind === 'revision' ? existingReport : existingRevision)) throw new LocalValidationError(409, 'Request ID already used');
      return kind === 'revision' ? revisionDTO(existing as Revision) : reportDTO(existing as Report);
    }
    async function author(actorId: string) {
      const [member] = await db().select({ name: schema.user.name }).from(schema.membership).innerJoin(schema.user, eq(schema.membership.userId, schema.user.id))
        .where(and(eq(schema.membership.organizationId, organizationId), eq(schema.membership.userId, actorId)));
      if (!member) throw new LocalValidationError(403, 'Organization membership required');
      return member.name;
    }
    return {
      task, eligible, revision,
      async history(taskId: string): Promise<LocalValidationHistory> {
        // The same application write lock keeps a report from landing between the revision and per-revision report reads.
        return transactions.transaction(async () => {
          await task(taskId);
          const rows = await db().select().from(schema.localValidationRevision).where(eq(schema.localValidationRevision.taskId, taskId)).orderBy(desc(schema.localValidationRevision.position)).limit(21);
          const revisions: LocalValidationRevision[] = [];
          let latest: { position: number; value: LocalValidationLastResult } | undefined;
          let resultHistoryIncomplete = rows.length > 20;
          for (const row of rows.slice(0, 20)) {
            const reports = await db().select().from(schema.localValidationReport).where(eq(schema.localValidationReport.revisionId, row.id)).orderBy(desc(schema.localValidationReport.position)).limit(21);
            const visible = reports.slice(0, 20);
            if (reports.length > 20) resultHistoryIncomplete = true;
            for (const report of visible) if (!latest || report.position > latest.position) {
              latest = { position: report.position, value: { outcome: report.outcome, commitSha: row.commitSha, authorName: report.authorName, createdAt: report.createdAt.toISOString() } };
            }
            revisions.push({ ...revisionDTO(row), reports: visible.map(reportDTO), reportsTruncated: reports.length > 20 });
          }
          return {
            revisions, truncated: rows.length > 20, restricted: false,
            ...(resultHistoryIncomplete ? { resultHistoryIncomplete: true } : latest ? { lastResult: latest.value } : {}),
          };
        });
      },
      async revisionReplay(taskId: string, input: LocalValidationRevisionInput, actorId: string) {
        validateRevisionInput(input);
        return transactions.transaction(async () => {
          await eligible(taskId, input.repository);
          await author(actorId);
          return await replay(input.requestId, actorId, input, 'revision', taskId) as LocalValidationRevision | undefined;
        });
      },
      createRevision(taskId: string, input: LocalValidationRevisionInput, commitSha: string, actorId: string, now: Date) {
        validateRevisionInput(input);
        if (!/^[a-f0-9]{40}$/i.test(commitSha)) throw new LocalValidationError(503, 'Invalid published revision', 'github_unavailable');
        return transactions.transaction(async () => {
          const repository = await eligible(taskId, input.repository);
          const authorName = await author(actorId);
          const previous = await replay(input.requestId, actorId, input, 'revision', taskId);
          if (previous) return previous as LocalValidationRevision;
          const [row] = await db().insert(schema.localValidationRevision).values({ id: randomUUID(), taskId, requestId: input.requestId, payload: { ...input }, repository,
            branch: input.branch, commitSha, instructions: input.instructions, createdBy: actorId, authorName, createdAt: now }).returning();
          return revisionDTO(row!);
        });
      },
      createReport(taskId: string, revisionId: string, input: LocalValidationReportInput, actorId: string, now: Date) {
        validateReportInput(input);
        return transactions.transaction(async () => {
          const target = await revision(taskId, revisionId, true);
          await eligible(taskId, target.repository);
          const authorName = await author(actorId);
          const previous = await replay(input.requestId, actorId, input, 'report', revisionId);
          if (previous) return previous as LocalValidationReport;
          const [row] = await db().insert(schema.localValidationReport).values({ id: randomUUID(), revisionId, requestId: input.requestId, payload: { ...input },
            outcome: input.outcome, feedback: input.feedback, environment: input.environment, createdBy: actorId, authorName, createdAt: now }).returning();
          return reportDTO(row!);
        });
      },
    };
  }
  return { in: scoped };
}
