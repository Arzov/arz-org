import { randomUUID } from 'node:crypto';

type Job = { id: string; repository: string; commitSha: string; packageManagerVersion?: string };
type Entry = { name: string; port: number; repository: string; sha: string; manager: string; controller: AbortController; pending?: Promise<unknown>; cleanup?: Promise<void>; created: boolean; stopped: boolean; installed: boolean };

/** The image tag is mutable; its provenance is not digest-verified. */
const image = 'node:24.11.1-bookworm';

export function createDockerLifecycle(deps: {
  run: (args: string[], signal?: AbortSignal) => Promise<string>;
  copySource: (repository: string, sha: string, name: string, signal?: AbortSignal) => Promise<void>;
  allocatePort: () => Promise<number>;
}) {
  const entries = new Map<string, Entry>();
  const check = (entry: Entry) => { if (entry.stopped) throw new Error('Job stopped'); };
  const cleanup = (id: string, entry: Entry) => entry.cleanup ??= (async () => {
    if (entry.created) await deps.run(['rm', '--force', entry.name]);
    entries.delete(id);
  })().catch(error => { entry.cleanup = undefined; throw error; });
  return {
    async install(job: Job): Promise<void> {
      if (!/^[a-f0-9-]{36}$/i.test(job.id) || !/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(job.repository) || !/^[a-f0-9]{40}$/i.test(job.commitSha) || entries.has(job.id)) throw new Error('Invalid job');
      const manager = job.packageManagerVersion ?? '10.14.0';
      if (!/^\d+\.\d+\.\d+$/.test(manager)) throw new Error('Invalid package manager');
      const entry: Entry = { name: `zorg-review-${randomUUID()}`, port: 0, repository: job.repository, sha: job.commitSha.toLowerCase(), manager, controller: new AbortController(), created: false, stopped: false, installed: false };
      entries.set(job.id, entry);
      const work = (async () => {
        const port = await deps.allocatePort();
        check(entry);
        if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid port');
        entry.port = port;
        entry.created = true;
        await deps.run(['run', '--detach', '--name', entry.name, '--publish', `127.0.0.1:${port}:5173`, '--cpus', '2', '--memory', '1g', '--pids-limit', '256', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--read-only', '--tmpfs', '/tmp:rw,nosuid,size=256m', '--tmpfs', '/workspace:rw,nosuid,mode=1777,size=1g', '--user', '1000:1000', '--workdir', '/workspace', image, 'node', '-e', 'setInterval(() => {}, 2147483647)'], entry.controller.signal);
        check(entry);
        await deps.copySource(job.repository, job.commitSha, entry.name, entry.controller.signal);
        check(entry);
        await deps.run(['exec', '--workdir', '/workspace/source', entry.name, 'corepack', `pnpm@${manager}`, 'install', '--frozen-lockfile', '--ignore-scripts'], entry.controller.signal);
        check(entry);
        entry.installed = true;
      })();
      entry.pending = work;
      try { await work; }
      catch (error) {
        entry.stopped = true;
        await cleanup(job.id, entry);
        throw error;
      } finally { entry.pending = undefined; }
    },
    async start(job: Job): Promise<string> {
      const entry = entries.get(job.id);
      if (!entry || !entry.installed || entry.stopped || entry.repository !== job.repository || entry.sha !== job.commitSha.toLowerCase()) throw new Error('Installed job required');
      const work = deps.run(['exec', '--detach', '--workdir', '/workspace/source', entry.name, 'corepack', `pnpm@${entry.manager}`, 'exec', 'vite', '--host', '0.0.0.0', '--port', '5173', '--strictPort'], entry.controller.signal);
      entry.pending = work;
      try { await work; check(entry); return `http://127.0.0.1:${entry.port}`; }
      finally { entry.pending = undefined; }
    },
    async stop(id: string): Promise<void> {
      const entry = entries.get(id);
      if (!entry) return;
      entry.stopped = true;
      entry.controller.abort();
      await entry.pending?.catch(() => undefined);
      await cleanup(id, entry);
    },
  };
}
