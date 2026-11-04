import type { CommandRunner } from './command.ts';
import type { Invocation } from './claude.ts';

/**
 * A run's private view of the filesystem, made with bubblewrap (unprivileged user and mount namespaces): the whole system is
 * read-only, the places that hold other people's secrets are hidden, and only the person's own folders come back writable.
 * Network stays open (git and gh need it). Processes are hidden only with `privateProcesses`, on hosts that let a sandbox mount
 * its own /proc.
 */
const PROBE = ['--unshare-user', '--unshare-ipc', '--ro-bind', '/', '/', '--tmpfs', '/home', 'sh', '-c', '[ -z "$(ls /home)" ] && echo hidden'];

/** Proves bubblewrap works on this host by hiding a folder and checking it is really gone. */
export async function probeSandbox(run: CommandRunner): Promise<{ available: boolean; detail: string }> {
  try {
    const result = await run('bwrap', PROBE);
    if (!result) return { available: false, detail: 'bubblewrap is not installed in this image.' };
    if (result.code !== 0) return { available: false, detail: (result.stderr ?? '').split('\n')[0]?.trim() || 'The isolation test failed.' };
    return result.stdout.trim() === 'hidden'
      ? { available: true, detail: 'Bubblewrap works: each agent run can get a private view of the filesystem that hides other folders.' }
      : { available: false, detail: 'The mount namespace did not hide the folder.' };
  } catch { return { available: false, detail: 'Could not run the isolation test.' }; }
}

const PROCESSES_PROBE = ['--unshare-user', '--unshare-pid', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', 'true'];

/** Whether a sandbox can have its own process numbers and /proc here (Docker allows it only with unmasked system paths). */
export async function probePrivateProcesses(run: CommandRunner): Promise<boolean> {
  try { return (await run('bwrap', PROCESSES_PROBE))?.code === 0; } catch { return false; }
}

export interface SandboxPlan {
  uid: number; gid: number;
  /** The person's own home (writable). */
  home: string;
  /** This run's folder (writable). */
  workspace: string;
  cwd: string;
  /** Folders that hold other people's data or the app's own secrets: replaced by empty ones. */
  hide: string[];
  /** Single files the run needs from a hidden place (its MCP configuration), brought back read-only. */
  share?: string[];
  /** Further folders of the person's own that come back writable (their organization's workspace folder). */
  writable?: string[];
  /** Devices the run needs from the host's /dev (the network tunnel for a private network). */
  devices?: string[];
  /** Its own process numbers and /proc: it sees and can signal only the processes it started. */
  privateProcesses?: boolean;
}

const safe = (path: string) => /^\/[^\0\n]*$/.test(path) && !path.split('/').includes('..');

/** The same command, run inside the sandbox. Arguments, folder, environment and input are unchanged. */
export function sandboxed(invocation: Invocation, plan: SandboxPlan): Invocation {
  for (const path of [plan.home, plan.workspace, plan.cwd, ...plan.hide, ...plan.share ?? [], ...plan.writable ?? [], ...plan.devices ?? []]) if (!safe(path)) throw new Error(`Unsafe sandbox folder: ${JSON.stringify(path)}`);
  const args = [
    '--die-with-parent', '--new-session', '--unshare-user', '--unshare-ipc', '--unshare-uts',
    '--uid', String(plan.uid), '--gid', String(plan.gid),
    '--ro-bind', '/', '/',
    '--dev', '/dev',
    ...plan.privateProcesses ? ['--unshare-pid', '--proc', '/proc'] : [],
    ...(plan.devices ?? []).flatMap((path) => ['--dev-bind', path, path]),
    ...plan.hide.flatMap((path) => ['--tmpfs', path]),
    ...(plan.share ?? []).flatMap((path) => ['--ro-bind', path, path]),
    // Back, writable, only what this run may use: the order matters, the hidden places were emptied first.
    '--bind', plan.home, plan.home,
    '--bind', plan.workspace, plan.workspace,
    ...(plan.writable ?? []).flatMap((path) => ['--bind', path, path]),
    '--chdir', plan.cwd,
    '--', invocation.command, ...invocation.args,
  ];
  return { ...invocation, command: 'bwrap', args };
}
