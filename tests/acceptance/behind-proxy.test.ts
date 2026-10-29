import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.ts';

let directory: string;
let app: Awaited<ReturnType<typeof createApp>>;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'arz-proxy-'));
  app = await createApp({ databasePath: join(directory, 'app.sqlite'), baseUrl: 'http://localhost:3000', authSecret: 'synthetic-proxy-key-not-real-credentials-only', setupTokenFile: join(directory, 'setup-token'), proxied: true });
});
afterEach(async () => { await app?.close(); await rm(directory, { recursive: true, force: true }); });

const front = '172.18.0.3';
const mcp = (remoteAddress: string, forwarded?: string) => app.inject({ method: 'POST', url: '/api/mcp', remoteAddress, headers: forwarded ? { 'x-forwarded-for': forwarded } : {}, payload: { jsonrpc: '2.0', id: 1, method: 'ping' } });
const health = (forwarded: string) => app.inject({ url: '/api/health', remoteAddress: front, headers: { 'x-forwarded-for': forwarded } });

it('behind the front proxy, knows each visitor by the address the proxy saw, and nobody can pass for a local agent', async () => {
  // Agents in this container still reach their tools over loopback.
  expect((await mcp('127.0.0.1')).statusCode).toBe(401);
  // A visitor through the front is not loopback, even claiming to be: the proxy appends the address it really saw.
  expect((await mcp(front, '203.0.113.9')).statusCode).toBe(403);
  expect((await mcp(front, '127.0.0.1, 203.0.113.9')).statusCode).toBe(403);
  // Through a tunnel run by this container, the tunnel's own hop is trusted too, and the visitor before it is who counts.
  expect((await mcp(front, '127.0.0.1, 203.0.113.9, 127.0.0.1')).statusCode).toBe(403);
});

it('limits requests per visitor, not for everyone behind the front proxy at once', async () => {
  for (let index = 0; index < 100; index++) expect((await health('203.0.113.9')).statusCode).toBe(200);
  expect((await health('203.0.113.9')).statusCode).toBe(429);
  expect((await health('198.51.100.7')).statusCode).toBe(200);
});
