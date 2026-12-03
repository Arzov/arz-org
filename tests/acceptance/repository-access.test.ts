import { describe, expect, it, vi } from 'vitest';
import { createRepositoryAccess } from '../../packages/runner/src/repository-access.ts';
import type { CommandRunner } from '../../packages/runner/src/command.ts';

describe('what a person may do in each repository, as GitHub says', () => {
  const answers: Record<string, Awaited<ReturnType<CommandRunner>>> = {
    'Aurora/stl-api': { code: 0, stdout: 'true true\n' },
    'Aurora/stl-app': { code: 0, stdout: 'true false\n' },
    'Aurora/secret': { code: 1, stdout: '', stderr: 'gh: Not Found (HTTP 404)' },
    'Aurora/hidden': { code: 0, stdout: 'false false\n' },
    'Aurora/flaky': { code: 1, stdout: '', stderr: 'HTTP 502' },
  };
  const fake = () => {
    let clock = 0;
    const run = vi.fn<CommandRunner>(async (_command, args) => answers[args[1]!.slice('repos/'.length)] ?? null);
    return { run, tick: (ms: number) => { clock += ms; }, access: createRepositoryAccess({ run, ttlMs: 1000, now: () => clock }) };
  };

  it('reads write, read and no access, keeps answers for a while, and reads again on refresh or once they are old', async () => {
    const { access, run, tick } = fake();
    expect(await access.check(['Aurora/stl-api', 'Aurora/stl-app', 'Aurora/secret', 'Aurora/hidden'])).toEqual({ 'Aurora/stl-api': 'write', 'Aurora/stl-app': 'read', 'Aurora/secret': 'none', 'Aurora/hidden': 'none' });
    expect(run).toHaveBeenCalledTimes(4);
    await access.check(['aurora/STL-api']);
    expect(run).toHaveBeenCalledTimes(4);
    await access.check(['Aurora/stl-api'], true);
    expect(run).toHaveBeenCalledTimes(5);
    tick(1001);
    await access.check(['Aurora/stl-api']);
    expect(run).toHaveBeenCalledTimes(6);
  });

  it('says when GitHub is not connected or cannot answer, and does not remember an unknown answer', async () => {
    const { access, run } = fake();
    expect(await access.check(['Aurora/flaky', 'Aurora/none-such'])).toEqual({ 'Aurora/flaky': 'unknown', 'Aurora/none-such': 'unknown' });
    await access.check(['Aurora/flaky']);
    expect(run).toHaveBeenCalledTimes(3);
    answers['Aurora/out'] = { code: 1, stdout: '', stderr: 'To get started with GitHub CLI, please run:  gh auth login' };
    expect(await access.check(['Aurora/out'])).toEqual({ 'Aurora/out': 'disconnected' });
  });
});
