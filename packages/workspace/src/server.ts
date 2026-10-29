import { createServer, type Server } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { EnvironmentError, type Environments } from './environments.ts';

const owner = z.strictObject({ organization: z.string(), person: z.string() });
const worktree = z.string().min(1).max(500);
const bodies = {
  up: z.strictObject({ owner, worktree, spec: z.unknown() }),
  exec: z.strictObject({ owner, worktree, command: z.string(), timeoutMs: z.number().int().positive().optional(), stream: z.boolean().optional() }),
  list: z.strictObject({ owner }),
  down: z.strictObject({ owner, worktree, remove: z.boolean().optional() }),
} as const;
type Action = keyof typeof bodies;
const MAX_BODY = 256 * 1024;

/**
 * The workspace's only door: JSON requests over a Unix socket in a volume shared with the API, with a token. There is no
 * network between the API and the workspace, so code from a repository running here cannot reach the app.
 */
export function createWorkspaceServer(environments: Environments, token: string): Server {
  const expected = Buffer.from(`Bearer ${token}`);
  const authorized = (header: string | undefined) => !!header && header.length === expected.length && timingSafeEqual(Buffer.from(header), expected);
  return createServer((request, response) => {
    const reply = (status: number, value: unknown) => { response.writeHead(status, { 'content-type': 'application/json' }); response.end(JSON.stringify(value)); };
    if (request.method === 'GET' && request.url === '/health') return reply(200, { status: 'ok' });
    if (!authorized(request.headers.authorization)) return reply(401, { error: 'Authentication required' });
    const action = request.url?.match(/^\/environments\/(up|exec|list|down)$/)?.[1] as Action | undefined;
    if (request.method !== 'POST' || !action) return reply(404, { error: 'Not found' });
    let raw = '';
    request.setEncoding('utf8');
    request.on('data', (chunk: string) => { raw += chunk; if (raw.length > MAX_BODY) request.destroy(); });
    request.on('end', () => {
      let input: unknown;
      try { input = JSON.parse(raw || '{}'); } catch { return reply(400, { error: 'Invalid JSON' }); }
      const parsed = bodies[action].safeParse(input);
      if (!parsed.success) return reply(400, { error: 'Invalid request' });
      const body = parsed.data as never as { owner: z.infer<typeof owner>; worktree: string; spec: unknown; command: string; timeoutMs?: number; remove?: boolean; stream?: boolean };
      // A streamed exec answers one JSON line per piece of output as it comes, then the result (or the error).
      if (action === 'exec' && body.stream) {
        response.writeHead(200, { 'content-type': 'application/x-ndjson' });
        const line = (value: unknown) => response.write(`${JSON.stringify(value)}\n`);
        environments.exec(body.owner, body.worktree, body.command, body.timeoutMs, (output) => line({ output })).then((result) => { line({ result }); response.end(); }, (error: unknown) => {
          line(error instanceof EnvironmentError ? { error: error.message, status: error.statusCode } : { error: 'The workspace failed.', status: 500 });
          response.end();
        });
        return;
      }
      const work = action === 'up' ? environments.up(body.owner, body.worktree, body.spec)
        : action === 'exec' ? environments.exec(body.owner, body.worktree, body.command, body.timeoutMs)
          : action === 'list' ? Promise.resolve().then(() => ({ environments: environments.list(body.owner) }))
            : environments.down(body.owner, body.worktree, body.remove);
      work.then((result) => reply(200, result), (error: unknown) => {
        if (error instanceof EnvironmentError) return reply(error.statusCode, { error: error.message });
        reply(500, { error: 'The workspace failed.' });
      });
    });
  });
}
