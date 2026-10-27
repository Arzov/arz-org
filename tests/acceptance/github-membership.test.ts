import { expect, it } from 'vitest';
import { createGitHubMembership } from '../../packages/runner/src/github.ts';

const runner = (result: { code: number; stdout: string; stderr?: string } | null | Error) => createGitHubMembership({
  run: (async () => { if (result instanceof Error) throw result; return result; }) as never,
});

it('maps the signed-in account standing to member, not-member or not-connected', async () => {
  expect(await runner({ code: 0, stdout: '{"state":"active"}' }).check('Arzov')).toBe('member');
  expect(await runner({ code: 0, stdout: '{"state":"pending"}' }).check('Arzov')).toBe('not-member');
  expect(await runner({ code: 1, stdout: '', stderr: 'gh: Not Found (HTTP 404)' }).check('Arzov')).toBe('not-member');
  expect(await runner({ code: 1, stdout: '', stderr: 'HTTP 403' }).check('Arzov')).toBe('not-member');
  expect(await runner({ code: 1, stdout: '', stderr: 'To get started with GitHub CLI, please run: gh auth login' }).check('Arzov')).toBe('not-connected');
});

it('refuses bad names and reports an unreachable or missing GitHub instead of guessing', async () => {
  await expect(runner({ code: 0, stdout: '{}' }).check('bad name!')).rejects.toMatchObject({ statusCode: 400 });
  await expect(runner(null).check('Arzov')).rejects.toMatchObject({ statusCode: 503 });
  await expect(runner(new Error('spawn failed')).check('Arzov')).rejects.toMatchObject({ statusCode: 503 });
  await expect(runner({ code: 0, stdout: 'not json' }).check('Arzov')).rejects.toMatchObject({ statusCode: 503 });
  await expect(runner({ code: 1, stdout: '', stderr: 'HTTP 502' }).check('Arzov')).rejects.toMatchObject({ statusCode: 503 });
});
