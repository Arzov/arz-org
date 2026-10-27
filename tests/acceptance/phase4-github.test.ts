import { describe, expect, it, vi } from 'vitest';
import { createGitHub, GitHubError } from '../../packages/runner/src/github.ts';
import type { CommandRunner } from '../../packages/runner/src/command.ts';

const pull = (number: number, extra: object = {}) => ({ number, title: `PR ${number}`, body: null, html_url: `https://github.com/Arzov/stg-api/pull/${number}`, state: 'open', draft: false, merged_at: null, updated_at: '2026-10-27T00:00:00Z', head: { ref: 'unrelated' }, ...extra });
describe('phase 4 viewer-scoped GitHub attachment lookup', () => {
  it('revalidates the connected account before cached private data is reused', async () => {
    let account: string | null = 'account-a';
    const run = vi.fn(async () => ({ code: 0, stdout: JSON.stringify([pull(1, { title: `STG-1 private metadata for ${account}` })]) })) as unknown as CommandRunner;
    const github = createGitHub({ run, owner: 'Arzov', identity: async () => account });
    expect((await github.linkedPullRequests(['Arzov/stg-api'], ['STG-1'])).linked['STG-1']![0]!.title).toContain('account-a');
    account = null;
    await expect(github.linkedPullRequests(['Arzov/stg-api'], ['STG-1'])).rejects.toBeInstanceOf(GitHubError);
    account = 'account-b';
    expect((await github.linkedPullRequests(['Arzov/stg-api'], ['STG-1'])).linked['STG-1']![0]!.title).toContain('account-b');
  });

  it('uses full repository identities, fetches explicit PRs outside the recent window and merges duplicates', async () => {
    const run = vi.fn(async (_command: string, args: string[]) => ({ code: 0, stdout: JSON.stringify(args[1]!.endsWith('/pulls/1001') ? pull(1001) : args[1]!.includes('OtherOrg') ? [] : Array.from({ length: 100 }, (_, i) => pull(i + 1, i === 0 ? { title: 'Refs STG-1' } : {}))) })) as unknown as CommandRunner;
    const github = createGitHub({ run, owner: 'Arzov' });
    const result = await github.linkedPullRequests(['Arzov/stg-api', 'OtherOrg/stg-api'], ['STG-1'], { 'STG-1': [{ repository: 'Arzov/stg-api', number: 1001 }, { repository: 'Arzov/stg-api', number: 1 }] });
    expect(result.linked['STG-1']!.map(entry => [entry.repository, entry.number])).toEqual([['Arzov/stg-api', 1], ['Arzov/stg-api', 1001]]);
    expect(result.limited).toEqual(['Arzov/stg-api']);
    expect(run).toHaveBeenCalledWith('gh', ['api', '/repos/OtherOrg/stg-api/pulls?state=all&sort=updated&direction=desc&per_page=100']);
    expect(run).toHaveBeenCalledWith('gh', ['api', '/repos/Arzov/stg-api/pulls/1001']);
    expect(vi.mocked(run).mock.calls.every(([, args]) => !args.includes('--method') && !args.includes('-X'))).toBe(true);
    const count = vi.mocked(run).mock.calls.length;
    await github.linkedPullRequests(['Arzov/stg-api'], ['STG-1'], { 'STG-1': [{ repository: 'Arzov/stg-api', number: 1001 }] });
    expect(vi.mocked(run).mock.calls.length).toBe(count);
  });

  it('reports an unavailable explicit PR separately from inaccessible repositories', async () => {
    const run = vi.fn(async (_command: string, args: string[]) => args[1]!.includes('/pulls/404') || args[1]!.includes('HiddenOrg')
      ? { code: 1, stdout: '', stderr: 'Not Found (HTTP 404)' } : { code: 0, stdout: '[]' }) as unknown as CommandRunner;
    const result = await createGitHub({ run, owner: 'Arzov' }).linkedPullRequests(['Arzov/stg-api', 'HiddenOrg/private'], ['STG-1'], { 'STG-1': [{ repository: 'Arzov/stg-api', number: 404 }] });
    expect(result.inaccessible).toEqual(['HiddenOrg/private']);
    expect(result.unavailable).toEqual(['Arzov/stg-api#404']);
    expect(result.linked['STG-1']).toEqual([]);
  });

  it('does not turn rate limits, malformed responses or authentication failures into empty success', async () => {
    for (const response of [{ code: 1, stdout: '', stderr: 'API rate limit exceeded (HTTP 403)' }, { code: 1, stdout: '', stderr: 'HTTP 401' }, { code: 0, stdout: '{}' }, { code: 0, stdout: 'not json' }]) {
      const github = createGitHub({ run: (async () => response) as CommandRunner, owner: 'Arzov' });
      await expect(github.linkedPullRequests(['Arzov/stg-api'], ['STG-1'])).rejects.toBeInstanceOf(GitHubError);
    }
  });

  it('rejects malformed identities, ambiguous short names, malformed provider objects and manual-scope overflow', async () => {
    const run = vi.fn(async () => ({ code: 0, stdout: '{}' })) as unknown as CommandRunner;
    const github = createGitHub({ run, owner: 'Arzov' });
    await expect(github.linkedPullRequests(['Arzov/stg-api', 'OtherOrg/stg-api'], ['STG-1'], { 'STG-1': [{ repository: 'stg-api', number: 1 }] })).rejects.toThrow(/ambiguous/i);
    await expect(github.linkedPullRequests(['Arzov/stg-api'], ['STG-1'], { 'OTHER-1': [{ repository: 'Arzov/stg-api', number: 1 }] })).rejects.toThrow(/invalid manual/i);
    await expect(github.linkedPullRequests(['Arzov/stg-api'], ['STG-1'], { 'STG-1': Array.from({ length: 21 }, (_, i) => ({ repository: 'Arzov/stg-api', number: i + 1 })) })).rejects.toThrow(/invalid manual/i);
    expect(run).not.toHaveBeenCalled();
    const malformed = createGitHub({ run: (async () => ({ code: 0, stdout: JSON.stringify([{ number: 1 }]) })) as CommandRunner, owner: 'Arzov' });
    await expect(malformed.linkedPullRequests(['Arzov/stg-api'], ['STG-1'])).rejects.toBeInstanceOf(GitHubError);
  });

  it('never returns cached data when the account changes during an in-flight lookup', async () => {
    let account: string | null = 'account-a';
    let release!: (value: { code: number; stdout: string }) => void;
    const pending = new Promise<{ code: number; stdout: string }>(resolve => { release = resolve; });
    const run = vi.fn(async () => pending) as unknown as CommandRunner;
    const github = createGitHub({ run, owner: 'Arzov', identity: async () => account });
    const lookup = github.linkedPullRequests(['Arzov/stg-api'], ['STG-1']);
    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    account = 'account-b';
    release({ code: 0, stdout: JSON.stringify([pull(1, { title: 'STG-1 private metadata for account-a' })]) });
    await expect(lookup).rejects.toBeInstanceOf(GitHubError);
  });

  it('never requests arbitrary URLs or manual references outside the supplied repository scope', async () => {
    const run = vi.fn(async () => ({ code: 0, stdout: '[]' })) as unknown as CommandRunner;
    const github = createGitHub({ run, owner: 'Arzov' });
    await expect(github.linkedPullRequests(['Arzov/stg-api'], ['STG-1'], { 'STG-1': [{ repository: 'OtherOrg/private', number: 7 }] })).rejects.toBeInstanceOf(GitHubError);
    await expect(github.linkedPullRequests(['Arzov/..'], ['STG-1'])).rejects.toBeInstanceOf(GitHubError);
    expect(run).not.toHaveBeenCalled();
  });
});
