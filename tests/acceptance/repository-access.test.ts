import { describe, expect, it, vi } from 'vitest';
import { createRepositoryAccess } from '../../packages/runner/src/repository-access.ts';
import type { CommandRunner } from '../../packages/runner/src/command.ts';

describe('what a person may do in each repository, as GitHub says', () => {
  const answers: Record<string, Awaited<ReturnType<CommandRunner>>> = {
    'Arzov/stg-api': { code: 0, stdout: 'true true\n' },
    'Arzov/stg-app': { code: 0, stdout: 'true false\n' },
    'Arzov/secret': { code: 1, stdout: '', stderr: 'gh: Not Found (HTTP 404)' },
    'Arzov/hidden': { code: 0, stdout: 'false false\n' },
    'Arzov/flaky': { code: 1, stdout: '', stderr: 'HTTP 502' },
  };
  const fake = () => {
    let clock = 0;
    const run = vi.fn<CommandRunner>(async (_command, args) => answers[args[1]!.slice('repos/'.length)] ?? null);
    return { run, tick: (ms: number) => { clock += ms; }, access: createRepositoryAccess({ run, ttlMs: 1000, now: () => clock }) };
  };

  it('reads write, read and no access, keeps answers for a while, and reads again on refresh or once they are old', async () => {
    const { access, run, tick } = fake();
    expect(await access.check(['Arzov/stg-api', 'Arzov/stg-app', 'Arzov/secret', 'Arzov/hidden'])).toEqual({ 'Arzov/stg-api': 'write', 'Arzov/stg-app': 'read', 'Arzov/secret': 'none', 'Arzov/hidden': 'none' });
    expect(run).toHaveBeenCalledTimes(4);
    await access.check(['arzov/STG-api']);
    expect(run).toHaveBeenCalledTimes(4);
    await access.check(['Arzov/stg-api'], true);
    expect(run).toHaveBeenCalledTimes(5);
    tick(1001);
    await access.check(['Arzov/stg-api']);
    expect(run).toHaveBeenCalledTimes(6);
  });

  it('says when GitHub is not connected or cannot answer, and does not remember an unknown answer', async () => {
    const { access, run } = fake();
    expect(await access.check(['Arzov/flaky', 'Arzov/none-such'])).toEqual({ 'Arzov/flaky': 'unknown', 'Arzov/none-such': 'unknown' });
    await access.check(['Arzov/flaky']);
    expect(run).toHaveBeenCalledTimes(3);
    answers['Arzov/out'] = { code: 1, stdout: '', stderr: 'To get started with GitHub CLI, please run:  gh auth login' };
    expect(await access.check(['Arzov/out'])).toEqual({ 'Arzov/out': 'disconnected' });
  });
});
