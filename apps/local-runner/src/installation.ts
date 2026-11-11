import { basename, isAbsolute, relative, resolve, sep } from 'node:path';

const systemInstallers = new Set(['sudo', 'su', 'brew', 'apt', 'apt-get', 'dpkg', 'yum', 'dnf', 'rpm', 'pacman', 'snap', 'flatpak', 'winget', 'choco', 'scoop', 'installer', 'msiexec', 'softwareupdate', 'pkg']);

/** Portable installation policy, not a filesystem sandbox for arbitrary programs. */
export function validatePortableInstallation(input: { executable: string; args: string[]; privilege: string }, root: string, cwd = root): void {
  if (systemInstallers.has(basename(input.executable).toLowerCase().replace(/\.(exe|cmd|bat)$/, ''))) throw new Error('System installers are not managed by Zorg; propose a portable tool inside the work folder');
  if (input.privilege !== 'user') throw new Error('Portable tool installations do not use administrator privileges');
  for (const argument of input.args) {
    const value = argument.startsWith('-') && argument.includes('=') ? argument.slice(argument.indexOf('=') + 1) : argument;
    if (value === '~' || value.startsWith('~/') || value.startsWith('~\\')) throw new Error('Install tools inside the selected work folder, not the personal home');
    if (!isAbsolute(value) && !value.split(/[\\/]/).includes('..')) continue;
    const rel = relative(resolve(root), resolve(cwd, value));
    if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) throw new Error('Installation destination is outside the work folder');
  }
}
