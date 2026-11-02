import { describe, expect, it, vi } from 'vitest';
import { createGitHub } from '../../packages/runner/src/github.ts';
import type { CommandRunner } from '../../packages/runner/src/command.ts';

const sha = 'a'.repeat(40);
const response = (value: unknown) => ({ code: 0, stdout: JSON.stringify(value), stderr: '' });
describe('published validation revisions through each viewer GitHub identity', () => {
  it('reads only a bounded regular file at the exact published SHA for agent analysis', async () => {
    const run = vi.fn(async (_command: string, args: string[]) => response({ type: 'file', path: 'README.md', encoding: 'base64', size: 12, content: Buffer.from('Hello world!').toString('base64') }));
    const github = createGitHub({ run: run as CommandRunner });
    expect(await github.readRevisionFile('Acme/app', sha, 'README.md')).toBe('Hello world!');
    expect(run.mock.calls[0]?.[1]).toContain(`/repos/Acme/app/contents/README.md?ref=${sha}`);
    await expect(github.readRevisionFile('Acme/app', sha, '../secret')).rejects.toMatchObject({ statusCode: 400 });
    await expect(github.readRevisionFile('Acme/app', sha, '.env')).rejects.toMatchObject({ statusCode: 400 });
    await expect(github.readRevisionFile('Acme/app', sha, '.npmrc')).rejects.toMatchObject({ statusCode: 400 });
    await expect(github.readRevisionFile('Acme/app', sha, '.pypirc')).rejects.toMatchObject({ statusCode: 400 });
    expect(run).toHaveBeenCalledTimes(1);
  });
  it('uses only bounded GET endpoints and resolves slash-containing branch names to a complete SHA', async () => {
    const run = vi.fn(async (_command: string, args: string[]) => args.some((arg) => arg.includes('/branches/')) ? response({ name: 'feat/pilot', commit: { sha } }) : response({ full_name: 'Acme/app' }));
    const github = createGitHub({ run: run as CommandRunner, identity: async () => 'account-a' });
    await expect(github.validationAccess('Acme/app')).resolves.toBeUndefined();
    await expect(github.validationBranch('Acme/app', 'feat/pilot')).resolves.toEqual({ repository: 'Acme/app', branch: 'feat/pilot', commitSha: sha });
    expect(run.mock.calls.some(([, args]) => args.includes('/repos/Acme/app/branches/feat%2Fpilot'))).toBe(true);
    for (const [command, args] of run.mock.calls) {
      expect(command).toBe('gh');
      expect(args[0]).toBe('api');
      expect(args).not.toEqual(expect.arrayContaining(['POST']));
      expect(args).not.toEqual(expect.arrayContaining(['PATCH']));
    }
  });

  it('rejects malformed identities and branch refs before any provider access', async () => {
    const run = vi.fn(async () => response({}));
    const github = createGitHub({ run: run as CommandRunner });
    for (const name of ['../main', '-option', 'bad\nref', 'bad..ref', 'refs/heads/main', 'x@{1}', 'bad?ref']) {
      await expect(github.validationBranch('Acme/app', name)).rejects.toMatchObject({ statusCode: 400 });
    }
    await expect(github.validationAccess('https://github.com/Acme/app')).rejects.toMatchObject({ statusCode: 400 });
    expect(run).not.toHaveBeenCalled();
  });

  it('rejects forged provider data and never substitutes a newer branch or a short SHA', async () => {
    for (const value of [{ name: 'other', commit: { sha } }, { name: 'main', commit: { sha: 'abc123' } }, { name: 'main', commit: null }]) {
      const run = vi.fn(async (_command: string, args: string[]) => args.some((arg) => arg.includes('/branches/')) ? response(value) : response({ full_name: 'Acme/app' }));
      await expect(createGitHub({ run: run as CommandRunner }).validationBranch('Acme/app', 'main')).rejects.toMatchObject({ statusCode: 503 });
    }
  });

  it('does not reuse prior access or return metadata across an in-flight identity change', async () => {
    let account: string | null = 'account-a';
    let deny = false;
    const run = vi.fn(async (_command: string, args: string[]) => {
      if (deny) return { code: 1, stdout: '', stderr: 'HTTP 404 Not Found' };
      if (args.some((arg) => arg.includes('/branches/'))) { account = 'account-b'; return response({ name: 'main', commit: { sha } }); }
      return response({ full_name: 'Acme/app' });
    });
    const github = createGitHub({ run: run as CommandRunner, identity: async () => account });
    await github.validationAccess('Acme/app');
    deny = true;
    await expect(github.validationAccess('Acme/app')).rejects.toMatchObject({ statusCode: 403 });
    deny = false;
    await expect(github.validationBranch('Acme/app', 'main')).rejects.toMatchObject({ statusCode: 503 });
    account = null;
    await expect(github.validationAccess('Acme/app')).rejects.toMatchObject({ statusCode: 503 });
  });

  it('keeps one opaque identity generation for a multi-request validation history', async () => {
    let account: string | null = 'account-a';
    const github = createGitHub({ run: vi.fn(async () => response({ full_name: 'Acme/app' })) as CommandRunner, identity: async () => account });
    const expected = await github.validationIdentity();
    expect(Number.isInteger(expected)).toBe(true);
    account = 'account-b';
    await expect(github.assertValidationIdentity(expected)).rejects.toMatchObject({ statusCode: 503 });
    const next = await github.validationIdentity();
    await expect(github.assertValidationIdentity(next)).resolves.toBeUndefined();
  });

  it('rejects unexpected repository identities and maps branch errors without exposing provider details', async () => {
    for (const value of [null, [], {}, { full_name: 'Other/private' }]) {
      const run = vi.fn(async () => response(value));
      await expect(createGitHub({ run: run as CommandRunner }).validationAccess('Acme/app')).rejects.toMatchObject({ statusCode: 503 });
    }
    for (const [stderr, statusCode] of [['HTTP 404 Not Found', 404], ['HTTP 403 Resource not accessible', 403], ['HTTP 429 rate limit', 503]] as const) {
      const run = vi.fn(async () => ({ code: 1, stdout: '', stderr }));
      await expect(createGitHub({ run: run as CommandRunner }).validationBranch('Acme/app', 'main')).rejects.toMatchObject({ statusCode });
    }
  });
});
