import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { Persistence } from '../../../packages/persistence/src/index.ts';
import type { ArtifactActions } from './artifacts.ts';
import { TaskError } from '../../../packages/domain/src/tasks.ts';

const identifier = /^[a-f0-9-]{36}$/i;

async function latestContext(persistence: Persistence, sessionId: string) {
  const saved = await persistence.artifacts.latestContextForSession(sessionId);
  if (saved) return saved;
  // Runs created before scope snapshots existed can be adopted while their owner/chat still exist.
  const legacy = await persistence.chat.artifactContext(sessionId);
  if (!legacy) return undefined;
  const { session } = await persistence.chat.thread(sessionId, legacy.owner);
  await persistence.artifacts.recordRunContext(legacy.owner, { sessionId, runId: legacy.runId, projectKey: session.projectKey }, new Date());
  return persistence.artifacts.contextForRun(legacy.runId);
}

/** Chat deletion never discards deliverables: isolate any stranded run before clearing optional provenance. */
export async function preserveArtifactWorkspace(dataRoot: string, persistence: Persistence, sessionId: string) {
  const cwd = join(dataRoot, 'runs', sessionId);
  const present = await lstat(cwd).catch(error => { if (error.code === 'ENOENT') return undefined; throw error; });
  if (!present) return;
  const context = await latestContext(persistence, sessionId);
  if (!context) throw new TaskError(409, 'Pending output requires recovery before deleting this chat');
  await quarantineArtifactRun(dataRoot, cwd, sessionId, context.runId);
}

/** Move failed output collection out of the session workspace so a later run never reuses it. */
export async function quarantineArtifactRun(dataRoot: string, cwd: string, sessionId: string, runId: string) {
  const recovery = join(dataRoot, 'artifact-recovery');
  await mkdir(recovery, { recursive: true, mode: 0o700 });
  await rename(cwd, join(recovery, `${sessionId}.${runId}`));
}

/** Recover only known private run directories, before ephemeral workspace cleanup and request serving. */
export async function recoverArtifactRuns(dataRoot: string, persistence: Persistence, actions: ArtifactActions) {
  await actions.reconcile();
  for (const recovery of [true, false]) {
    const root = join(dataRoot, recovery ? 'artifact-recovery' : 'runs');
    const entries = await readdir(root, { withFileTypes: true }).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      const [sessionId, runId] = entry.name.split('.');
      if (!sessionId || !identifier.test(sessionId) || (recovery && (!runId || !identifier.test(runId)))) continue;
      const context = recovery ? await persistence.artifacts.contextForRun(runId!) : await latestContext(persistence, sessionId);
      const cwd = join(root, entry.name);
      if (!context) {
        if (!recovery) await quarantineArtifactRun(dataRoot, cwd, sessionId, runId ?? randomUUID());
        console.error('Artifact recovery retained output without an attributable run context.');
        continue;
      }
      try {
        await actions.collect(context.owner, context.projectKey, cwd, { sessionId: context.sessionId, runId: context.runId });
        await rm(cwd, { recursive: true, force: true });
        await persistence.artifacts.forgetRunContext(context.runId);
      } catch {
        if (!recovery) await quarantineArtifactRun(dataRoot, cwd, sessionId, context.runId);
        console.error('Artifact recovery retained incomplete output for a later retry.');
      }
    }
  }
}
