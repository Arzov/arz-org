import { createHash } from 'node:crypto';
import { access } from 'node:fs/promises';
import { basename, join, relative, resolve, sep } from 'node:path';

const exists = (root: string, name: string) => access(join(root, name)).then(() => true, () => false);

export interface Technology {
  id: string;
  manifests: string[];
  image?: string;
  hostOnly?: boolean;
}
export interface StackEvidence {
  technologies: string[];
  images: string[];
  hostOnly: string[];
  declared: 'devcontainer' | 'compose' | null;
}
export interface StackPlan extends StackEvidence {
  primary: string;
}

/** The registry is data, not an if/else in the execution path. Add a technology by adding an entry. */
export const technologies: Technology[] = [
  { id: 'node', manifests: ['package.json'], image: 'node:24-bookworm' },
  { id: 'python', manifests: ['pyproject.toml', 'requirements.txt', 'poetry.lock', 'uv.lock'], image: 'python:3.13-bookworm' },
  { id: 'go', manifests: ['go.mod'], image: 'golang:1.24-bookworm' },
  { id: 'rust', manifests: ['Cargo.toml'], image: 'rust:1.83-bookworm' },
  { id: 'maven', manifests: ['pom.xml'], image: 'maven:3.9-eclipse-temurin-21' },
  { id: 'gradle', manifests: ['build.gradle', 'build.gradle.kts'], image: 'gradle:8.10-jdk21' },
  { id: 'dotnet', manifests: ['global.json'], image: 'mcr.microsoft.com/dotnet/sdk:9.0' },
  { id: 'flutter', manifests: ['pubspec.yaml'], image: 'ghcr.io/cirruslabs/flutter:stable' },
];
const containerPriority = ['node', 'python', 'go', 'rust', 'maven', 'gradle', 'dotnet', 'flutter'];

function discovered(technology: Technology, manifest: string): boolean {
  return technology.manifests.some(name => basename(manifest) === name);
}

/** Detect technologies from a repository tree without executing any repository file. */
export function detectFromPaths(paths: string[]): StackEvidence {
  const found = new Set<string>();
  for (const path of paths) for (const technology of technologies) if (discovered(technology, path)) found.add(technology.id);
  const selected = technologies.filter(technology => found.has(technology.id));
  return {
    technologies: selected.map(technology => technology.id),
    images: selected.flatMap(technology => technology.image ? [technology.image] : []),
    hostOnly: selected.filter(technology => technology.hostOnly).map(technology => technology.id),
    declared: paths.some(path => /(^|\/)\.devcontainer\/devcontainer\.json$/.test(path)) ? 'devcontainer'
      : paths.some(path => /(^|\/)(compose|docker-compose)\.ya?ml$/.test(path)) ? 'compose' : null,
  };
}

async function detectDirectory(root: string): Promise<StackEvidence> {
  const found = new Set<string>();
  for (const technology of technologies) if (await Promise.all(technology.manifests.map(name => exists(root, name))).then(values => values.some(Boolean))) found.add(technology.id);
  const selected = technologies.filter(technology => found.has(technology.id));
  return {
    technologies: selected.map(technology => technology.id),
    images: selected.flatMap(technology => technology.image ? [technology.image] : []),
    hostOnly: selected.filter(technology => technology.hostOnly).map(technology => technology.id),
    declared: await exists(root, '.devcontainer/devcontainer.json') ? 'devcontainer'
      : (await exists(root, 'compose.yaml') || await exists(root, 'compose.yml') || await exists(root, 'docker-compose.yaml') || await exists(root, 'docker-compose.yml')) ? 'compose' : null,
  };
}

export async function stackPlan(root: string): Promise<StackPlan> {
  const evidence = await detectDirectory(root);
  const primary = containerPriority.map(id => technologies.find(technology => technology.id === id)).find(technology => technology && evidence.technologies.includes(technology.id))?.image ?? evidence.images[0] ?? 'ubuntu:24.04';
  return { ...evidence, primary };
}

/** The image for the nearest manifest at or above the command's working directory, with a root fallback. */
export async function imageFor(root: string, cwd = ''): Promise<string> {
  let current = resolve(root, cwd);
  const base = resolve(root);
  if (current !== base && !current.startsWith(base + sep)) return 'ubuntu:24.04';
  while (true) {
    const evidence = await detectDirectory(current);
    const image = containerPriority.map(id => technologies.find(technology => technology.id === id)).find(technology => technology && evidence.technologies.includes(technology.id))?.image;
    if (image) return image;
    if (current === base) break;
    const parent = join(current, '..');
    if (relative(base, parent).startsWith('..')) break;
    current = resolve(parent);
  }
  return 'ubuntu:24.04';
}

const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** Every stack is a Compose project named zorg-<repository>, so Docker Desktop groups and names it recognisably. */
export function composeProject(repository: string): string {
  const name = repository.split('/').at(-1) ?? repository;
  return `zorg-${slug(name) || 'repository'}`.slice(0, 63).replace(/-+$/, '');
}

/** The worktree's short hash separates per-worktree dependency volumes inside the shared repository project. */
export function worktreeHash(root: string): string {
  return createHash('sha256').update(root).digest('hex').slice(0, 6);
}

/** The Compose service is named after the technology of its image (flutter, node, python…). */
export function serviceFor(image: string): string {
  return technologies.find(technology => technology.image === image)?.id ?? 'toolchain';
}

/** Writable image paths backed by managed folders. SDK contents are seeded from the image before the first run. */
export function toolVolumes(image: string, hash: string): Array<{ volume: string; path: string }> {
  if (image.startsWith('node')) return [{ volume: `node-modules-${hash}`, path: '/workspace/node_modules' }];
  if (image.startsWith('python')) return [{ volume: `venv-${hash}`, path: '/workspace/.venv' }];
  // The Flutter tool writes into its own SDK (locks, caches), which the image ships root-owned.
  if (image.includes('/flutter')) return [{ volume: 'flutter-sdk', path: '/sdks/flutter' }];
  return [];
}

export interface ComposeInput {
  project: string;
  image: string;
  root: string;
  storageRoot: string;
  hash: string;
  uid: number;
  gid: number;
  repository: string;
}

/**
 * The runner writes this definition itself (JSON is valid Compose YAML); nothing comes from the repository.
 * All writable mounts are folders in the selected work folder; ports are published per run, on loopback only.
 */
export function composeDefinition(input: ComposeInput) {
  const service = serviceFor(input.image);
  const tools = toolVolumes(input.image, input.hash);
  const bind = (source: string, target: string) => ({ type: 'bind' as const, source, target, bind: { create_host_path: false } });
  return {
    name: input.project,
    services: {
      [service]: {
        image: input.image,
        user: `${input.uid}:${input.gid}`,
        init: true,
        cap_drop: ['ALL'],
        security_opt: ['no-new-privileges:true'],
        cpus: 2,
        mem_limit: '4g',
        pids_limit: 1024,
        labels: { 'com.zorg.repository': input.repository.toLowerCase(), 'com.zorg.stack': input.project, 'com.zorg.worktree': input.hash },
        environment: { HOME: '/cache', TMPDIR: '/tmp', npm_config_cache: '/cache/npm', PNPM_HOME: '/cache/pnpm', PUB_CACHE: '/cache/pub',
          PIP_CACHE_DIR: '/cache/pip', GOCACHE: '/cache/go-build', CARGO_HOME: '/cache/cargo',
          // The SDK checkout is owned by the person's uid only after the chown step; Git must still trust it.
          GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'safe.directory', GIT_CONFIG_VALUE_0: '*' },
        volumes: [bind(input.root, '/workspace'), bind(join(input.storageRoot, 'cache'), '/cache'), ...tools.map(entry => bind(join(input.storageRoot, entry.volume), entry.path))],
      },
    },
  };
}

export interface ComposeRun {
  project: string;
  file: string;
  service: string;
  name: string;
  workdir: string;
  /** A service port, published on host loopback only; the service must listen on 0.0.0.0 inside the container. */
  port?: number;
  command: string[];
}

export function composeRunArgs(input: ComposeRun): string[] {
  return ['compose', '-p', input.project, '-f', input.file, 'run', '--rm', '-T', '--name', input.name,
    ...input.port ? ['-p', `127.0.0.1:${input.port}:${input.port}`] : [], '-w', input.workdir, input.service, ...input.command];
}

/**
 * The approved target is where the command runs. Device sessions (emulators, flutter run on a device) are host processes;
 * a container target never falls back to the host.
 */
export function executionTarget(input: { target: 'host' | 'container' | 'device'; mode?: string; executable: string }, dockerUsable: boolean): 'host' | 'container' {
  if (input.target !== 'container') return 'host';
  if (!dockerUsable) throw new Error('Docker is unavailable; ask the person to approve host execution');
  return 'container';
}
