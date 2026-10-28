import type { CommandRunner } from './command.ts';

/**
 * A run's private view of the filesystem needs user and mount namespaces. This proves they work on this host by hiding a
 * folder inside one and checking that it is really gone; some container security profiles forbid them, and then agents
 * must not get a shell.
 */
const SCRIPT = 'd=$(mktemp -d) && mkdir "$d/secret" "$d/empty" && touch "$d/secret/x" && mount --bind "$d/empty" "$d/secret" && [ -z "$(ls "$d/secret")" ] && echo hidden';

export async function probeSandbox(run: CommandRunner): Promise<{ available: boolean; detail: string }> {
  try {
    const result = await run('unshare', ['-U', '-r', '-m', 'sh', '-c', SCRIPT]);
    if (!result) return { available: false, detail: 'unshare is not installed in this image.' };
    if (result.code !== 0) return { available: false, detail: (result.stderr ?? '').split('\n')[0]?.trim() || 'The isolation test failed.' };
    return result.stdout.trim() === 'hidden'
      ? { available: true, detail: 'User and mount namespaces work: a private view of the filesystem can hide folders.' }
      : { available: false, detail: 'The mount namespace did not hide the folder.' };
  } catch { return { available: false, detail: 'Could not run the isolation test.' }; }
}
