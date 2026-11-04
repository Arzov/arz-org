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
  /** An exec whose output arrives as it is printed, one JSON line at a time. */
  function stream(body: object, onOutput: (text: string) => void): Promise<ExecResult> {
    const token = options.token();
    if (!token) return Promise.reject(new WorkspaceUnavailable(503, 'The workspace is not running on this server.'));
    const payload = JSON.stringify({ ...body, stream: true });
    return new Promise((resolve, reject) => {
      const outgoing = request({ socketPath: options.socket, path: '/environments/exec', method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } }, (response) => {
        if (response.statusCode! >= 400) { response.resume(); return reject(new WorkspaceUnavailable(response.statusCode!, 'The workspace refused the request.')); }
        let buffer = '';
        let settled = false;
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => {
          buffer += chunk;
          const lines = buffer.split('\n');
          buffer = lines.pop()!;
          for (const line of lines) {
            let message: { output?: string; result?: ExecResult; error?: string; status?: number };
            try { message = JSON.parse(line); } catch { continue; }
            if (message.output !== undefined) onOutput(message.output);
            else if (message.result) { settled = true; resolve(message.result); }
            else if (message.error) { settled = true; reject(new WorkspaceUnavailable(message.status ?? 500, message.error)); }
          }
        });
        response.on('end', () => { if (!settled) reject(new WorkspaceUnavailable(502, 'The workspace stopped answering.')); });
      });
      outgoing.on('error', () => reject(new WorkspaceUnavailable(503, 'The workspace is not running on this server.')));
      outgoing.end(payload);
    });
  }
  return {
    up: (owner: Owner, worktree: string, spec: unknown) => call<EnvironmentView & { setup: ExecResult[] }>('up', { owner, worktree, spec }),
    exec: (owner: Owner, worktree: string, command: string, timeoutMs?: number, onOutput?: (text: string) => void) => {
      const body = { owner, worktree, command, ...timeoutMs ? { timeoutMs } : {} };
      return onOutput ? stream(body, onOutput) : call<ExecResult>('exec', body);
    },
    list: (owner: Owner) => call<{ environments: EnvironmentView[] }>('list', { owner }),
    down: (owner: Owner, worktree: string, remove = false) => call<{ stopped: boolean; removed: boolean }>('down', { owner, worktree, remove }),
  };
}
export type WorkspaceClient = ReturnType<typeof createWorkspaceClient>;
