import { lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * The only execution profile a local review may run. Every value is fixed here so a repository can never influence the
 * commands, the interpreter or the preview port.
 */
export const webProfile = { profile: 'node-pnpm-vite', nodeVersion: '24.11.1', port: 5173 } as const;

export interface WebStackPlan {
  profile: 'node-pnpm-vite';
  nodeVersion: string;
  packageManagerVersion: string;
  installArgs: string[];
  startArgs: string[];
  port: number;
}

/** Detection reads allowlisted metadata only; no repository script, hook or build file is evaluated. */
export class StackError extends Error {}

const pinnedPnpm = /^pnpm@(\d+\.\d+\.\d+)$/;
const pinnedNode = /^(?:\^|~|>=|=)?\s*v?24(?:\.\d+){0,2}(?:\.x)?$/;

function manifest(raw: string): Record<string, unknown> {
  let data: unknown;
  try { data = JSON.parse(raw); }
  catch { throw new StackError('package.json is not valid JSON'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new StackError('package.json must contain an object');
  return data as Record<string, unknown>;
}

function supportsRunnerNode(engines: unknown): boolean {
  const node = engines && typeof engines === 'object' ? (engines as Record<string, unknown>).node : undefined;
  if (typeof node !== 'string') return false;
  const trimmed = node.trim();
  if (pinnedNode.test(trimmed)) return true;
  const range = /^>=\s*24(?:\.\d+){0,2}\s*<\s*25(?:\.\d+){0,2}$/.exec(trimmed);
  return range !== null;
}

function declaresVite(manifestValue: Record<string, unknown>): boolean {
  return ['dependencies', 'devDependencies'].some(field => {
    const group = manifestValue[field];
    return !!group && typeof group === 'object' && !Array.isArray(group) && 'vite' in (group as Record<string, unknown>);
  });
}

/**
 * Builds the fixed review plan for the supported stack, or throws a `StackError` naming the unsupported evidence.
 * `scripts` is deliberately ignored: the repository dev script is never executed.
 */
export function detectWebStack(input: { packageJson: string; pnpmLock: string; workspace?: boolean }): WebStackPlan {
  if (!input.pnpmLock.trim()) throw new StackError('A pnpm lockfile is required to install frozen dependencies');
  if (input.workspace) throw new StackError('pnpm workspaces are not supported by this review profile');
  const project = manifest(input.packageJson);
  const manager = typeof project.packageManager === 'string' ? pinnedPnpm.exec(project.packageManager.trim()) : null;
  if (!manager) throw new StackError('Only a pinned pnpm package manager is supported');
  if (!supportsRunnerNode(project.engines)) throw new StackError('The project must support the pinned Node 24 runtime');
  if (!declaresVite(project)) throw new StackError('The project must declare a Vite dependency');
  const pnpm = `pnpm@${manager[1]}`;
  return {
    profile: webProfile.profile,
    nodeVersion: webProfile.nodeVersion,
    packageManagerVersion: manager[1]!,
    installArgs: ['corepack', pnpm, 'install', '--frozen-lockfile', '--ignore-scripts'],
    startArgs: ['corepack', pnpm, 'exec', 'vite', '--host', '0.0.0.0', '--port', String(webProfile.port), '--strictPort'],
    port: webProfile.port,
  };
}

async function regularFile(path: string, label: string): Promise<string> {
  let stats;
  try { stats = await lstat(path); }
  catch { throw new StackError(`${label} is missing from the pinned revision`); }
  if (stats.isSymbolicLink()) throw new StackError(`${label} must be a regular file, not a symlink`);
  if (!stats.isFile()) throw new StackError(`${label} must be a regular file`);
  return readFile(path, 'utf8');
}

async function exists(path: string): Promise<boolean> {
  try { await lstat(path); return true; }
  catch { return false; }
}

/** Reads the two allowlisted manifests from an already checked-out, exact-SHA directory. */
export async function readWebMetadata(directory: string): Promise<{ packageJson: string; pnpmLock: string; workspace: boolean }> {
  const packageJson = await regularFile(join(directory, 'package.json'), 'package.json');
  const pnpmLock = await regularFile(join(directory, 'pnpm-lock.yaml'), 'pnpm-lock.yaml');
  const workspace = await exists(join(directory, 'pnpm-workspace.yaml')) || await exists(join(directory, 'pnpm-workspace.yml'));
  return { packageJson, pnpmLock, workspace };
}
