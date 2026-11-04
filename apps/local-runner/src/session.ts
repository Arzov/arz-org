export type RunnerAction = 'inspect' | 'install' | 'start' | 'stop' | 'execute';
export type RunnerJob = { id: string; action: RunnerAction; actionId?: string };

/** Session-local deduplication and ownership; callbacks must cancel their own in-flight work on stop. */
export function createRunnerSession<T extends RunnerJob>(handlers: {
  inspect: (job: T) => Promise<void>;
  install: (job: T) => Promise<void>;
  start: (job: T) => Promise<void>;
  execute?: (job: T) => Promise<void>;
  stop: (id: string) => Promise<void>;
}) {
  const jobs = new Map<string, { actions: Set<string>; completed: Set<RunnerAction>; stopped: boolean; stop?: Promise<void> }>();
  let closed = false;
  let closing: Promise<void> | undefined;

  function stop(id: string, state: { stopped: boolean; stop?: Promise<void> }): Promise<void> {
    state.stopped = true;
    return state.stop ??= Promise.resolve().then(() => handlers.stop(id));
  }

  return {
    async dispatch(job: T): Promise<void> {
      if (closed) throw new Error('Runner session is closed');
      let state = jobs.get(job.id);
      if (job.action === 'inspect') {
        if (!state) { state = { actions: new Set(), completed: new Set(), stopped: false }; jobs.set(job.id, state); }
      } else if (!state) {
        throw new Error('Job is not owned by this session');
      }
      if (!state) throw new Error('Job is not owned by this session');
      if (job.action === 'stop') { await stop(job.id, state); return; }
      const key = job.action === 'execute' ? `execute:${job.actionId ?? ''}` : job.action;
      if (state.stopped || state.actions.has(key)) return;
      if (job.action === 'install' && !state.completed.has('inspect')) throw new Error('Inspection required');
      if (job.action === 'start' && !state.completed.has('install')) throw new Error('Installation required');
      if (job.action === 'execute' && (!job.actionId || !state.completed.has('inspect') || !handlers.execute)) throw new Error('Guided inspection and action ID required');
      state.actions.add(key);
      if (job.action === 'execute') await handlers.execute!(job);
      else await handlers[job.action](job);
      if (!state.stopped) state.completed.add(job.action);
    },
    close(): Promise<void> {
      closed = true;
      return closing ??= (async () => {
        const results = await Promise.allSettled([...jobs].map(([id, state]) => stop(id, state)));
        if (results.some(result => result.status === 'rejected')) throw new Error('Runner cleanup failed');
      })();
    },
  };
}
