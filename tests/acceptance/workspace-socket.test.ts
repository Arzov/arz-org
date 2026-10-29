import { mkdtemp, rm } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EnvironmentError, type Environments } from '../../packages/workspace/src/environments.ts';
import { createWorkspaceClient, WorkspaceUnavailable } from '../../packages/workspace/src/client.ts';
import { createWorkspaceServer } from '../../packages/workspace/src/server.ts';

let directory: string;
let socket: string;
let server: Server;
const owner = { organization: 'ACM', person: 'ada' };
const environments = {
  up: vi.fn(async () => ({ id: 'abcd1234', services: [], setup: [] })),
  exec: vi.fn(async () => ({ exitCode: 0, output: 'ok', timedOut: false, durationMs: 5 })),
  list: vi.fn(() => [{ id: 'abcd1234' }]),
  down: vi.fn(async () => { throw new EnvironmentError(400, 'That is not one of your worktrees.'); }),
  sweep: vi.fn(() => []),
} as unknown as Environments;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'arz-socket-'));
  socket = join(directory, 'workspace.sock');
  server = createWorkspaceServer(environments, 'secret-token');
  await new Promise<void>((done) => server.listen(socket, done));
});
afterEach(async () => { await new Promise((done) => server.close(done)); await rm(directory, { recursive: true, force: true }); });
const raw = (path: string, method: string, body: string, token = 'secret-token') => new Promise<{ status: number; body: string }>((done, fail) => {
  const outgoing = request({ socketPath: socket, path, method, headers: { authorization: `Bearer ${token}` } }, (response) => {
    let text = ''; response.on('data', (chunk) => { text += chunk; }); response.on('end', () => done({ status: response.statusCode!, body: text }));
  });
  outgoing.on('error', fail);
  outgoing.end(body);
});

describe('the API and the workspace talk over a Unix socket, with a token', () => {
  it('carries up, exec, list and down, naming the owner, and passes on why the workspace refused', async () => {
    const client = createWorkspaceClient({ socket, token: () => 'secret-token' });
    expect(await client.up(owner, '/w/x', { packages: [] })).toMatchObject({ id: 'abcd1234' });
    expect(environments.up).toHaveBeenCalledWith(owner, '/w/x', { packages: [] });
    expect(await client.exec(owner, '/w/x', 'npm test', 5000)).toMatchObject({ output: 'ok' });
    expect(environments.exec).toHaveBeenCalledWith(owner, '/w/x', 'npm test', 5000);
    await client.exec(owner, '/w/x', 'npm test');
    expect(await client.list(owner)).toEqual({ environments: [{ id: 'abcd1234' }] });
    await expect(client.down(owner, '/w/x', true)).rejects.toMatchObject({ statusCode: 400, message: 'That is not one of your worktrees.' });
  });

  it('refuses a wrong token, unknown paths, bad bodies and reports unexpected failures without detail', async () => {
    expect((await raw('/health', 'GET', '')).body).toBe('{"status":"ok"}');
    expect((await raw('/environments/list', 'POST', '{}', 'wrong')).status).toBe(401);
    expect((await raw('/environments/list', 'POST', '{}', 'secret-tokem')).status).toBe(401);
    expect((await raw('/environments/nope', 'POST', '{}')).status).toBe(404);
    expect((await raw('/environments/list', 'GET', '')).status).toBe(404);
    expect((await raw('/environments/list', 'POST', 'not json')).status).toBe(400);
    expect((await raw('/environments/list', 'POST', '{"owner":{}}')).status).toBe(400);
    // An empty body is an empty request; a huge one is cut off.
    expect((await raw('/environments/list', 'POST', '')).status).toBe(400);
    await expect(raw('/environments/up', 'POST', JSON.stringify({ owner, worktree: '/w', spec: { env: { A: 'x'.repeat(300_000) } } }))).rejects.toThrow();
    (environments.list as ReturnType<typeof vi.fn>).mockImplementationOnce(() => { throw new Error('disk on fire'); });
    const broken = await raw('/environments/list', 'POST', JSON.stringify({ owner }));
    expect(broken).toEqual({ status: 500, body: '{"error":"The workspace failed."}' });
  });

  it('says the workspace is not running when there is no token or no socket, and when it answers garbage', async () => {
    await expect(createWorkspaceClient({ socket, token: () => undefined }).list(owner)).rejects.toMatchObject({ statusCode: 503 });
    await expect(createWorkspaceClient({ socket: join(directory, 'missing.sock'), token: () => 't' }).list(owner)).rejects.toBeInstanceOf(WorkspaceUnavailable);
    const { createServer } = await import('node:http');
    const garbage = createServer((_request, response) => { response.end('<html>'); });
    const other = join(directory, 'garbage.sock');
    await new Promise<void>((done) => garbage.listen(other, done));
    await expect(createWorkspaceClient({ socket: other, token: () => 't' }).list(owner)).rejects.toMatchObject({ statusCode: 502 });
    const silent = createServer((_request, response) => { response.writeHead(418); response.end('{}'); });
    const third = join(directory, 'silent.sock');
    await new Promise<void>((done) => silent.listen(third, done));
    await expect(createWorkspaceClient({ socket: third, token: () => 't' }).list(owner)).rejects.toMatchObject({ statusCode: 418, message: 'The workspace refused the request.' });
    await new Promise((done) => garbage.close(done));
    await new Promise((done) => silent.close(done));
  });
});
