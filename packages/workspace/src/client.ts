import { request } from 'node:http';
import type { EnvironmentView, ExecResult, Owner } from './environments.ts';

export class WorkspaceUnavailable extends Error {
  constructor(readonly statusCode: number, message: string) { super(message); }
}

/** The API's side of the workspace socket. Every call names the owner; the workspace checks the worktree is theirs. */
export function createWorkspaceClient(options: { socket: string; token: () => string | undefined }) {
  function call<T>(action: 'up' | 'exec' | 'list' | 'down', body: object): Promise<T> {
    const token = options.token();
    if (!token) return Promise.reject(new WorkspaceUnavailable(503, 'The workspace is not running on this server.'));
    const payload = JSON.stringify(body);
    return new Promise((resolve, reject) => {
      const outgoing = request({ socketPath: options.socket, path: `/environments/${action}`, method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } }, (response) => {
        let raw = '';
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => { raw += chunk; });
        response.on('end', () => {
          let data: { error?: string } & Record<string, unknown>;
          try { data = JSON.parse(raw); } catch { return reject(new WorkspaceUnavailable(502, 'The workspace answered something unreadable.')); }
          if (response.statusCode! >= 400) return reject(new WorkspaceUnavailable(response.statusCode!, data.error ?? 'The workspace refused the request.'));
          resolve(data as T);
        });
      });
      outgoing.on('error', () => reject(new WorkspaceUnavailable(503, 'The workspace is not running on this server.')));
      outgoing.end(payload);
    });
  }
  return {
    up: (owner: Owner, worktree: string, spec: unknown) => call<EnvironmentView & { setup: ExecResult[] }>('up', { owner, worktree, spec }),
    exec: (owner: Owner, worktree: string, command: string, timeoutMs?: number) => call<ExecResult>('exec', { owner, worktree, command, ...timeoutMs ? { timeoutMs } : {} }),
    list: (owner: Owner) => call<{ environments: EnvironmentView[] }>('list', { owner }),
    down: (owner: Owner, worktree: string, remove = false) => call<{ stopped: boolean; removed: boolean }>('down', { owner, worktree, remove }),
  };
}
export type WorkspaceClient = ReturnType<typeof createWorkspaceClient>;
