import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import { registerConnectionRoutes, type Connections } from '../../apps/api/src/connections.ts';
import type { CommandRunner } from '../../packages/runner/src/command.ts';
import { createGitHub, GitHubError } from '../../packages/runner/src/github.ts';

const ok = (value: unknown) => ({ code: 0, stdout: JSON.stringify(value) });
const base64 = (text: string) => Buffer.from(text).toString('base64');

describe('reading a repository branch from GitHub without a worktree', () => {
  it('lists every branch with the person’s own GitHub login', async () => {
    const run = vi.fn(async () => ok([[{ name: 'main' }, { name: 'dev' }], [{ name: 'feat/x' }]])) as unknown as CommandRunner;
    expect(await createGitHub({ run }).branches('acme/web')).toEqual(['main', 'dev', 'feat/x']);
    expect(run).toHaveBeenCalledWith('gh', ['api', '--paginate', '--slurp', '/repos/acme/web/branches?per_page=100']);
  });

  it('lists a folder at a branch, folders first, and reads a file as bytes', async () => {
    const run = vi.fn(async (_command: string, args: string[]) => args[1]!.startsWith('/repos/acme/web/contents/src?')
      ? ok([{ name: 'b.ts', path: 'src/b.ts', type: 'file', size: 3 }, { name: 'lib', path: 'src/lib', type: 'dir', size: 0 }, { name: 'mod', path: 'src/mod', type: 'submodule', size: 0 }])
      : ok({ type: 'file', path: 'src/b.ts', size: 3, encoding: 'base64', content: base64('abc') })) as unknown as CommandRunner;
    const github = createGitHub({ run });
    expect(await github.contents('acme/web', 'feat/x', 'src')).toEqual({ type: 'dir', entries: [
      { name: 'lib', path: 'src/lib', type: 'dir', size: null }, { name: 'b.ts', path: 'src/b.ts', type: 'file', size: 3 }, { name: 'mod', path: 'src/mod', type: 'other', size: null }] });
    expect(run).toHaveBeenCalledWith('gh', ['api', '/repos/acme/web/contents/src?ref=feat%2Fx']);
    const file = await github.contents('acme/web', 'main', 'src/b.ts');
    expect(file.type === 'file' && file.bytes.toString()).toBe('abc');
    expect(vi.mocked(run).mock.calls.every(([, args]) => !args.includes('--method') && !args.includes('-X'))).toBe(true);
  });

  it('refuses paths that leave the repository and invalid branch names before calling GitHub', async () => {
    const run = vi.fn() as unknown as CommandRunner;
    const github = createGitHub({ run });
    await expect(github.contents('acme/web', 'main', '../secrets')).rejects.toBeInstanceOf(GitHubError);
    await expect(github.contents('acme/web', 'bad..ref', '')).rejects.toBeInstanceOf(GitHubError);
    expect(run).not.toHaveBeenCalled();
  });
});

describe('repository browser routes', () => {
  async function server(repositories: Partial<NonNullable<Connections['repositories']>>) {
    const app = Fastify();
    registerConnectionRoutes(app, { authorize: async () => ({ id: 'person' }), connections: () => ({ repositories: { repositories: vi.fn(), repository: vi.fn(), ...repositories } as never }) });
    await app.ready();
    return app;
  }

  it('serves branches, a folder with likely secrets flagged, and a file preview at a branch', async () => {
    const contents = vi.fn(async (_repository: string, _ref: string, path: string) => path === ''
      ? { type: 'dir' as const, entries: [{ name: '.env', path: '.env', type: 'file' as const, size: 9 }, { name: 'README.md', path: 'README.md', type: 'file' as const, size: 5 }] }
      : { type: 'file' as const, bytes: Buffer.from('hello') });
    const app = await server({ branches: async () => ['main', 'dev'], contents });
    expect((await app.inject({ url: '/api/repositories/acme/web/branches' })).json()).toEqual({ branches: ['main', 'dev'] });
    const tree = (await app.inject({ url: '/api/repositories/acme/web/tree?ref=dev&path=' })).json();
    expect(tree.entries).toEqual([expect.objectContaining({ name: '.env', sensitive: true }), expect.objectContaining({ name: 'README.md', sensitive: false })]);
    expect(contents).toHaveBeenCalledWith('acme/web', 'dev', '');
    expect((await app.inject({ url: '/api/repositories/acme/web/file?ref=dev&path=README.md' })).json()).toMatchObject({ kind: 'text', path: 'README.md', text: 'hello', sensitive: false });
    expect((await app.inject({ url: '/api/repositories/acme/web/file?ref=dev&path=' })).statusCode).toBe(400);
    await app.close();
  });
});
