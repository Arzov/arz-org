import { constants } from 'node:fs';
import { existsSync, readdirSync, realpathSync } from 'node:fs';
import { access, chmod, cp, lchown, lstat, mkdir, mkdtemp, readdir, readlink, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { basename, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { elevatedUser, isElevated, ownForUser } from './elevation.ts';

function userHome(): string {
  return (isElevated() ? elevatedUser()?.home : undefined) ?? homedir();
}
/** The person's own home, where their sign-ins live (macOS finds the login keychain through HOME); never the managed runner home. */
export const invokingHome = (): string => userHome();
export const defaultRoot = join(userHome(), 'Zorg');
let environment: NodeJS.ProcessEnv = {};
/** This folder is read only for explicit migration; no new files are written to the person's home. */
export const legacyDirectory = join(userHome(), '.zorg-runner');
export const toolsDirectory = () => managedDirectory('tools');

/** Each installed tool's `bin` folder, first on PATH for host actions, so an approved install works on the next action. */
export function toolPaths(): string[] {
  const directory = join(process.env.ZORG_WORKTREES_DIR ?? defaultRoot, '.zorg-runner', 'tools');
  try { return readdirSync(directory, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => join(directory, entry.name, 'bin')).filter(path => existsSync(path) && within(realpathSync(directory), realpathSync(path))); }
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
  if (root === parse(root).root || root === resolve(userHome())) throw new Error('Choose a dedicated folder, not the filesystem root or your home folder.');
  await mkdir(root, { recursive: true, mode: 0o750 });
  const canonical = await realpath(root);
  if (canonical === parse(canonical).root || canonical === await realpath(userHome())) throw new Error('Choose a dedicated work folder.');
  // The person must be able to open this folder in their own IDE, including after an elevated runner created it.
  if (isElevated()) ownForUser(root, elevatedUser());
  await chmod(root, 0o750).catch(() => undefined);
  await access(root, constants.W_OK);
  return canonical;
}

/** The launcher always supplies the selected root. Never read a global config to silently choose a different folder. */
export async function loadRoot(): Promise<string> {
  return validateRoot(process.env.ZORG_WORKTREES_DIR ?? defaultRoot);
}

export async function saveRoot(value: string): Promise<string> {
  const root = await validateRoot(value);
  process.env.ZORG_WORKTREES_DIR = root;
  await writeManagedFile(['config.json'], `${JSON.stringify({ root }, null, 2)}\n`);
  return root;
}

const within = (root: string, path: string) => { const rel = relative(root, path); return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel); };

export async function assertWithinWorkFolder(path: string): Promise<void> {
  const root = await loadRoot();
  const target = resolve(path);
  if (!within(root, target)) throw new Error('Path is outside the work folder');
  let current = root;
  for (const component of relative(root, target).split(sep).filter(Boolean)) {
    current = join(current, component);
    try { if (!within(root, await realpath(current))) throw new Error('Symlink escapes outside the work folder'); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  }
}

/** An atomic replacement never follows an existing config/Compose file's symlink. */
export async function writeManagedFile(parts: string[], contents: string): Promise<string> {
  const directory = await managedDirectory(...parts.slice(0, -1));
  const name = parts.at(-1)!;
  if (basename(name) !== name || name === '.' || name === '..') throw new Error('Invalid managed file');
  const file = join(directory, name);
  const staging = join(directory, `.${randomUUID()}.tmp`);
  try {
    await writeFile(staging, contents, { mode: 0o600, flag: 'wx' });
    ownForUser(staging, isElevated() ? elevatedUser() : null);
    await rename(staging, file);
  } finally { await rm(staging, { force: true }); }
  return file;
}

/** Resolve each component before creating the next one: existing symlinks cannot redirect writes outside the root. */
export async function managedDirectory(...parts: string[]): Promise<string> {
  const root = await loadRoot();
  const target = resolve(root, '.zorg-runner', ...parts);
  if (!within(join(root, '.zorg-runner'), target)) throw new Error('Managed path escapes outside the runner folder');
  let current = root;
  for (const part of relative(root, target).split(sep)) {
    current = join(current, part);
    try {
      const actual = await realpath(current);
      if (!within(root, actual)) throw new Error('Managed symlink escapes outside the work folder');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await mkdir(current, { mode: 0o700 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
      if (!within(root, await realpath(current))) throw new Error('Managed symlink escapes outside the work folder');
      ownForUser(current, isElevated() ? elevatedUser() : null);
    }
  }
  return target;
}

export const stacksDirectory = () => managedDirectory('stacks');
export const runnerEnvironment = (): NodeJS.ProcessEnv => ({ ...environment });

/** All runner-controlled user homes, caches and installation prefixes are rooted here, including under sudo. */
export async function initializeStorage(): Promise<void> {
  const root = await loadRoot();
  process.env.ZORG_WORKTREES_DIR = root;
  const home = await managedDirectory('home');
  const cache = await managedDirectory('cache');
  const tmp = await managedDirectory('tmp');
  const tools = await toolsDirectory();
  const paths = {
    HOME: home, USERPROFILE: home, TMPDIR: tmp, TMP: tmp, TEMP: tmp,
    XDG_CONFIG_HOME: join(home, '.config'), XDG_CACHE_HOME: cache, XDG_DATA_HOME: join(home, '.local', 'share'), XDG_STATE_HOME: join(home, '.local', 'state'),
    APPDATA: join(home, 'AppData', 'Roaming'), LOCALAPPDATA: join(home, 'AppData', 'Local'),
    npm_config_cache: join(cache, 'npm'), npm_config_prefix: join(tools, 'npm'), COREPACK_HOME: join(cache, 'corepack'), PNPM_HOME: join(tools, 'pnpm'),
    PIP_CACHE_DIR: join(cache, 'pip'), PYTHONUSERBASE: join(tools, 'python'), UV_CACHE_DIR: join(cache, 'uv'),
    GOCACHE: join(cache, 'go-build'), GOPATH: join(tools, 'go'), GOMODCACHE: join(cache, 'go-mod'),
    CARGO_HOME: join(tools, 'cargo'), RUSTUP_HOME: join(tools, 'rustup'), GRADLE_USER_HOME: join(cache, 'gradle'),
    NUGET_PACKAGES: join(cache, 'nuget'), DOTNET_CLI_HOME: join(home, 'dotnet'), PUB_CACHE: join(cache, 'pub'),
    ANDROID_USER_HOME: join(home, 'android'), ANDROID_AVD_HOME: join(home, 'android', 'avd'), ANDROID_HOME: join(tools, 'android'), ANDROID_SDK_ROOT: join(tools, 'android'),
  };
  for (const path of Object.values(paths)) if (!within(tools, path)) await managedDirectory(relative(join(root, '.zorg-runner'), path));
  // Java derives user.home from the OS account rather than HOME; Maven and other JVM tools need this explicitly.
  environment = { ...paths, JAVA_TOOL_OPTIONS: `-Duser.home="${home.replace(/\\/g, '/').replace(/"/g, '\\"')}"` };
}

/** Existing sign-ins are referenced in place by preparation tools, never copied into the managed home. */
export function credentialDirectories(): NodeJS.ProcessEnv {
  return {
    GH_CONFIG_DIR: process.env.GH_CONFIG_DIR ?? (process.platform === 'win32' ? join(process.env.APPDATA ?? join(userHome(), 'AppData', 'Roaming'), 'GitHub CLI') : join(process.env.XDG_CONFIG_HOME ?? join(userHome(), '.config'), 'gh')),
    DOCKER_CONFIG: process.env.DOCKER_CONFIG ?? join(userHome(), '.docker'),
  };
}

export async function legacyStorageExists(): Promise<boolean> {
  return access(legacyDirectory).then(() => true, () => false);
}

/** Explicit, additive migration. Never overwrite current tools, delete old storage or copy sign-ins. */
export async function migrateLegacyStorage(legacy = legacyDirectory): Promise<void> {
  if (resolve(legacy) === resolve(await managedDirectory())) return;
  const copies: Array<{ source: string; destination: string }> = [];
  async function checkLinks(path: string, root: string): Promise<void> {
    const stat = await lstat(path);
    if (stat.isSymbolicLink()) {
      const link = await readlink(path);
      if (isAbsolute(link) || !within(root, resolve(path, '..', link))) throw new Error('Legacy symlink points outside its tool; migrate that tool manually');
    } else if (stat.isDirectory()) for (const entry of await readdir(path)) await checkLinks(join(path, entry), root);
    else if (!stat.isFile()) throw new Error('Unsupported legacy tool file');
  }
  for (const name of ['tools', 'stacks']) {
    const source = join(legacy, name);
    if (!await access(source).then(() => true, () => false)) continue;
    if (!within(await realpath(legacy), await realpath(source))) throw new Error('Legacy symlink points outside its storage folder');
    const destination = await managedDirectory(name);
    for (const entry of await readdir(source)) {
      const from = join(source, entry); const to = join(destination, entry);
      if (await access(to).then(() => true, () => false)) throw new Error(`Migration destination already exists: ${entry}`);
      await checkLinks(from, from);
      copies.push({ source: from, destination: to });
    }
  }
  for (const copy of copies) {
    const temporary = await mkdtemp(join(await managedDirectory('tmp'), 'migration-'));
    const staging = join(temporary, 'copy');
    try {
      await cp(copy.source, staging, { recursive: true, errorOnExist: true, force: false, verbatimSymlinks: true });
      const owner = isElevated() ? elevatedUser() : null;
      async function handOver(path: string): Promise<void> {
        if (!owner) return;
        await lchown(path, owner.uid, owner.gid);
        if ((await lstat(path)).isDirectory()) for (const entry of await readdir(path)) await handOver(join(path, entry));
      }
      await handOver(staging);
      if (await access(copy.destination).then(() => true, () => false)) throw new Error('Migration destination already exists');
      await rename(staging, copy.destination);
    } finally { await rm(temporary, { recursive: true, force: true }); }
  }
}
