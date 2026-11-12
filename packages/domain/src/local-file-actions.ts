import { posix, win32 } from 'node:path';

const fileCommands = new Set(['install', 'cp', 'mv', 'mkdir', 'rm', 'rmdir', 'touch', 'ln', 'tee', 'truncate']);
const commandName = (value: string) => (value.split(/[\\/]/).at(-1) ?? '').toLowerCase().replace(/\.exe$/, '');
type FileAction = { executable: string; args: string[]; target: 'host' | 'container' | 'device' };

/** Explicit operands of direct filesystem commands, not a sandbox for arbitrary host code or scripts. */
export function localFileActionPaths(input: FileAction, context: { root?: string; cwd?: string; platform: string }): string[] {
  if (input.target === 'container') return [];
  let executable = commandName(input.executable);
  let args = input.args;
  if (executable === 'busybox' || executable === 'toybox') {
    executable = commandName(args[0] ?? '');
    args = args.slice(1);
  }
  if (!fileCommands.has(executable)) return [];
  const path = context.platform === 'win32' ? win32 : posix;
  const fail = () => { throw new Error('Filesystem actions must stay inside the Work folder. Use the existing checkout or a destination inside that folder; approval does not allow external paths.'); };
  if (!context.root || !path.isAbsolute(context.root)) return fail();
  const root = path.resolve(context.root);
  const cwd = context.cwd ?? root;
  const paths: string[] = [];
  let positional = false;
  for (const arg of args) {
    if (!positional && arg === '--') { positional = true; continue; }
    let value = arg;
    if (!positional && arg.startsWith('-')) {
      const equal = arg.indexOf('=');
      if (equal > 0) value = arg.slice(equal + 1);
      else {
        // Coreutils accepts attached target directories, including clusters such as install -Dt/path.
        const target = !arg.startsWith('--') ? /^-[^-]*?t(.+)$/.exec(arg) : null;
        if (!target || !['install', 'cp', 'mv', 'ln'].includes(executable)) continue;
        value = target[1]!;
      }
    }
    if (!value) continue;
    // No shell expansion is performed by the runner. Reject home/environment references instead of
    // treating them as literal filenames, and reject traversal before normalization can hide symlink/.. .
    if (value.startsWith('~') || value.startsWith('$') || /^%[^%]+%/.test(value) || value.split(/[\\/]/).includes('..')) return fail();
    if (context.platform !== 'win32' && (/^[A-Za-z]:/.test(value) || value.startsWith('\\\\'))) return fail();
    const absolute = path.resolve(cwd, value);
    const relative = path.relative(root, absolute);
    if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return fail();
    paths.push(absolute);
  }
  return paths;
}
