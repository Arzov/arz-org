import { isAbsolute, normalize, sep } from 'node:path';
import { actionDigest, parseActionProposal } from '../../../packages/domain/src/local-action-proposal.ts';
import { redactOutput } from '../../../packages/domain/src/redaction.ts';

type Binding = { id: string; taskId?: string; worktreeId?: string; sourceDigest?: string; deviceId: string; repository: string; branch?: string; commitSha: string; elevated?: boolean };
type Proposal = ReturnType<typeof parseActionProposal>;

export function classifyLocalFailure(error: unknown): 'incompatible' | 'failed' {
  return error instanceof Error && 'code' in error && ['ENOENT', 'EACCES', 'EPERM'].includes(String(error.code)) ? 'incompatible' : 'failed';
}

function tail(text: unknown, limit = 300): string {
  if (typeof text !== 'string') return '';
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > limit ? `…${flat.slice(-limit)}` : flat;
}

/**
 * Turns a runner failure into the outcome and the message the person and the agent see. Bare "Action failed" hid the
 * real causes: an absent executable, a non-zero exit with no output (`which` prints nothing when it finds nothing) or a
 * rejected approval. Messages stay bounded and are redacted best-effort before they leave the computer.
 */
export function describeActionFailure(error: unknown, executable: string): { outcome: 'failed' | 'incompatible'; summary: string } {
  const record = error as { code?: unknown; exitCode?: unknown; stderr?: unknown; stdout?: unknown; message?: unknown; command?: unknown } | undefined;
  // A preparation step (git, gh) may fail before the approved command runs; name the command that actually failed.
  const name = typeof record?.command === 'string' && record.command ? record.command : executable;
  const code = typeof record?.code === 'string' ? record.code : '';
  if (code === 'ENOENT') return { outcome: 'incompatible', summary: redactOutput(`Could not start ${name}: it is not installed or not on PATH (ENOENT).`) };
  if (code === 'EACCES' || code === 'EPERM') return { outcome: 'incompatible', summary: redactOutput(`Could not run ${name}: permission denied (${code}). Check Privacy & Security permissions for the terminal that runs this runner.`) };
  if (code === 'EXIT') {
    const exitCode = typeof record?.exitCode === 'number' ? record.exitCode : 'unknown';
    const detail = tail(record?.stderr) || tail(record?.stdout);
    return { outcome: 'failed', summary: redactOutput(`${name} exited with code ${exitCode}${detail ? `: ${detail}` : ' and printed nothing'}.`) };
  }
  const message = typeof record?.message === 'string' && record.message ? record.message : 'the action could not run';
  // A conflict with the person's own local changes is the whole message the agent explains in the chat.
  if ((record as { name?: unknown } | undefined)?.name === 'LocalCheckoutConflict') return { outcome: 'failed', summary: redactOutput(message.slice(0, 600)) };
  return { outcome: 'failed', summary: redactOutput(`Action failed: ${tail(message)}.`) };
}


/** Consent binding and ownership for any stack; this is not an OS sandbox. */
export function createGuidedExecutor(deps: {
  /** `asIs` hands over the checkout without updating it, for the person-approved Git command that resolves a local conflict. */
  prepare: (repository: string, sha: string, signal: AbortSignal, binding: Binding, asIs?: boolean) => Promise<string>;
  execute: (proposal: Proposal, directory: string, signal: AbortSignal) => Promise<void | { stop: () => Promise<void>; summary: string }>;
  cleanup: (directory: string) => Promise<void>;
  now: () => Date;
}) {
  const entries = new Map<string, { binding: Binding; controller: AbortController; directory?: string; pending?: Promise<void | string>; services: Array<{ stop: () => Promise<void> }>; stopped: boolean; closing?: Promise<void> }>();
  const seen = new Set<string>();
  const stopped = new Set<string>();
  async function stop(id: string) {
    const entry = entries.get(id);
    if (!entry) return;
    stopped.add(id);
    entry.stopped = true;
    entry.controller.abort();
    if (!entry.closing) entry.closing = (async () => {
      await entry.pending?.catch(() => undefined);
      const stoppedServices = await Promise.allSettled(entry.services.map(service => service.stop()));
      if (stoppedServices.some(result => result.status === 'rejected')) throw new Error('Local service cleanup could not be verified');
      if (entry.directory) await deps.cleanup(entry.directory);
      entries.delete(id);
    })();
    try { await entry.closing; }
    catch (error) { entry.closing = undefined; throw error; }
  }
  return {
    isStopped: (id: string) => stopped.has(id),
    async run(binding: Binding, input: unknown, digest: string) {
      const proposal = parseActionProposal(input);
      if (digest !== actionDigest(proposal) || proposal.taskId !== binding.taskId || proposal.worktreeId !== binding.worktreeId ||
        proposal.sourceDigest !== binding.sourceDigest ||
        (binding.worktreeId && proposal.sourceKind !== (binding.sourceDigest ? 'worktree-snapshot' : 'published-commit')) || proposal.deviceId !== binding.deviceId ||
        proposal.repository !== binding.repository || proposal.revision.toLowerCase() !== binding.commitSha.toLowerCase() ||
        !['host', 'container', 'device'].includes(proposal.target) || (proposal.privilege !== 'user' && !(proposal.privilege === 'elevated' && binding.elevated)) || Date.parse(proposal.expiresAt) <= deps.now().getTime()) {
        throw new Error('Approval expired, changed or incompatible with the local runner');
      }
      const cwd = normalize(proposal.cwd);
      if (isAbsolute(cwd) || cwd === '..' || cwd.startsWith(`..${sep}`) || cwd === '.git' || cwd.startsWith(`.git${sep}`)) throw new Error('Working directory outside the disposable checkout');
      const key = `${binding.id}:${proposal.actionId}`;
      if (stopped.has(binding.id)) throw new Error('Local job stopped');
      if (seen.has(key)) throw new Error('Action already dispatched');
      const existing = entries.get(binding.id);
       if (existing && (existing.stopped || existing.binding.repository !== binding.repository || existing.binding.branch !== binding.branch || existing.binding.commitSha !== binding.commitSha || existing.binding.deviceId !== binding.deviceId || existing.binding.taskId !== binding.taskId || existing.binding.worktreeId !== binding.worktreeId || existing.binding.sourceDigest !== binding.sourceDigest)) throw new Error('Local job changed or stopped');
      const entry = existing ?? { binding, controller: new AbortController(), stopped: false, directory: undefined as string | undefined,
        pending: undefined as Promise<void | string> | undefined, services: [] as Array<{ stop: () => Promise<void> }> };
      entries.set(binding.id, entry);
      seen.add(key);
      const work = (async () => {
        // A Git action resolves a local conflict in the checkout as it is; it is not kept, so the next action checks again.
        const asIs = proposal.executable === 'git' && !binding.sourceDigest;
        const directory = entry.directory ?? await deps.prepare(binding.repository, binding.commitSha, entry.controller.signal, binding, asIs);
        if (!asIs) entry.directory = directory;
        if (entry.stopped || entry.controller.signal.aborted) throw new Error('Local job stopped');
        const result = await deps.execute(proposal, directory, entry.controller.signal);
        if (result) {
          entry.services.push(result);
          if (entry.stopped || entry.controller.signal.aborted) throw new Error('Local job stopped');
          return result.summary;
        }
      })();
      entry.pending = work;
      try { return await work; }
      finally { entry.pending = undefined; if (entry.stopped) await stop(binding.id); }
    },
    stop,
    async close() { await Promise.all([...entries.keys()].map(stop)); },
  };
}
