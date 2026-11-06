import { constants } from 'node:fs';
import { existsSync, readdirSync } from 'node:fs';
import { access, chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { elevatedUser, isElevated, ownForUser } from './elevation.ts';

function userHome(): string {
  return (isElevated() ? elevatedUser()?.home : undefined) ?? homedir();
}
const directory = join(userHome(), '.zorg-runner');
const file = join(directory, 'config.json');
export const defaultRoot = join(userHome(), 'Zorg');
/** User-space toolchains the person approved (for example a Flutter SDK); never needs administrator rights. */
export const toolsDirectory = join(directory, 'tools');

/** Each installed tool's `bin` folder, first on PATH for host actions, so an approved install works on the next action. */
export function toolPaths(): string[] {
  try { return readdirSync(toolsDirectory, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => join(toolsDirectory, entry.name, 'bin')).filter(path => existsSync(path)); }
  catch { return []; }
}

function expand(value: string): string {
  const trimmed = value.trim();
  if (trimmed === '~') return userHome();
  if (trimmed.startsWith('~/')) return join(userHome(), trimmed.slice(2));
  return trimmed;
}

/** The folder the runner owns for clones and worktrees; the server never chooses it. */
export async function validateRoot(value: string): Promise<string> {
  if (typeof value !== 'string' || !value.trim() || value.length > 500 || value.includes('\0')) throw new Error('Choose a valid work folder.');
  const expanded = expand(value);
  if (!isAbsolute(expanded)) throw new Error('The work folder must be an absolute path.');
  const root = resolve(expanded);
  if (root === '/' || root === userHome()) throw new Error('Choose a dedicated folder, not the filesystem root or your home folder.');
  await mkdir(root, { recursive: true, mode: 0o750 });
  // The person must be able to open this folder in their own IDE, including after an elevated runner created it.
  if (isElevated()) ownForUser(root, elevatedUser());
  await chmod(root, 0o750).catch(() => undefined);
  await access(root, constants.W_OK);
  return root;
}

/** An explicit environment value wins for tests and automation; then the saved choice. */
export async function loadRoot(): Promise<string> {
  const fromEnvironment = process.env.ZORG_WORKTREES_DIR;
  if (fromEnvironment) return validateRoot(fromEnvironment);
  try {
    const saved = JSON.parse(await readFile(file, 'utf8')) as { root?: unknown };
    if (typeof saved.root === 'string') return validateRoot(saved.root);
  } catch { /* First run or an unreadable config: use the default. */ }
  return validateRoot(defaultRoot);
}

export async function saveRoot(value: string): Promise<string> {
  const root = await validateRoot(value);
  await mkdir(directory, { recursive: true, mode: 0o750 });
  const elevated = isElevated() ? elevatedUser() : null;
  if (elevated) { ownForUser(directory, elevated); await chmod(directory, 0o750).catch(() => undefined); }
  await writeFile(file, `${JSON.stringify({ root }, null, 2)}\n`, { mode: 0o600 });
  if (elevated) { ownForUser(file, elevated); await chmod(file, 0o600).catch(() => undefined); }
  return root;
}

/** Runner-generated Compose files live with the runner's own config, never inside a repository checkout. */
export async function stacksDirectory(): Promise<string> {
  const stacks = join(directory, 'stacks');
  await mkdir(stacks, { recursive: true, mode: 0o700 });
  const elevated = isElevated() ? elevatedUser() : null;
  if (elevated) { ownForUser(directory, elevated); ownForUser(stacks, elevated); }
  return stacks;
}
