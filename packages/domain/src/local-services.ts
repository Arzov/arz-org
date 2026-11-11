/** A persistent process is independent of the action that started it and of later review revisions. */
export interface LocalService {
  id: string;
  jobId: string;
  repository: string;
  revision: string;
  executable: string;
  args: string[];
  cwd: string;
  target: 'host' | 'container' | 'device';
  mode: 'service' | 'device';
  port?: number;
  status: 'starting' | 'running' | 'stop_requested' | 'stopped' | 'exited' | 'failed';
  startedAt: string;
  updatedAt: string;
  exitCode?: number | null;
  connected?: boolean;
  /** Started on an earlier approved revision; a refresh did not restart this process. */
  previousSource?: boolean;
  output?: { text: string; truncated: boolean };
}

export const activeLocalService = (service: Pick<LocalService, 'status'>) => ['starting', 'running', 'stop_requested'].includes(service.status);
