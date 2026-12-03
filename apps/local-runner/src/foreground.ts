import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { access, mkdtemp, mkdir, realpath, rm } from 'node:fs/promises';
import { connect, createServer } from 'node:net';
import { platform, arch } from 'node:os';
import { basename, delimiter, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { validateLocalReviewPlan } from '../../../packages/domain/src/local-review.ts';
import { detectWebStack } from './stack.ts';
import { createRunnerSession, type RunnerJob } from './session.ts';
import { createDockerLifecycle } from './lifecycle.ts';
import { createGuidedExecutor, describeActionFailure, type ServiceProcess } from './guided-executor.ts';
import { asInvokingPerson, elevatedUser, isElevated, ownForUser } from './elevation.ts';
import { actionDigest, parseActionProposal } from '../../../packages/domain/src/local-action-proposal.ts';
import { desktopSession } from './desktop-session.ts';
import { applyChange, materializeSnapshot, validateChange } from './snapshot.ts';
import { describeLocalCheckout, extractBase, openLocalRepository } from './repository-session.ts';
import { assertWithinWorkFolder, credentialDirectories, initializeStorage, invokingHome, loadRoot, managedDirectory, runnerEnvironment, toolPaths, toolsDirectory, writeManagedFile } from './config.ts';
import { redactOutput } from '../../../packages/domain/src/redaction.ts';
import { composeDefinition, composeProject, composeRunArgs, detectFromPaths, executionTarget, imageFor, serviceFor, toolVolumes, worktreeHash } from './containers.ts';
import { boundNotes, boundPaths, describeDevices, discoverDevices } from './devices.ts';
import { describeCapabilities, progress } from './progress.ts';
import { probeTechnologies, withDeviceToolchain } from './tools.ts';
import { classifyInspectionFailure } from './diagnostics.ts';
import { createOutputPublisher } from './output-publisher.ts';
import { validatePortableInstallation } from './installation.ts';
import { assertLocalFileAction } from './file-actions.ts';

const maxResponse = 2 * 1024 * 1024;

class RunnerApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

/** A terminal message that explains the usual failures without echoing provider output or any secret. */
export function runnerStopHint(error: unknown): string {
  const inspection = typeof error === 'object' && error !== null && 'inspection' in error && typeof (error as { inspection: unknown }).inspection === 'string' ? (error as { inspection: string }).inspection : undefined;
  if (inspection) return `The local inspection failed (${inspection}). Fix that cause on this computer, then start again from a fresh review card.`;
  const status = typeof error === 'object' && error !== null && 'status' in error && typeof (error as { status: unknown }).status === 'number' ? (error as { status: number }).status : 0;
  if (status === 404 || status === 410) return 'This review is no longer available. Ask in the chat for a fresh command.';
  if (status === 403) return 'This review belongs to a different chat session. Start it from the card that showed this command.';
  if (status === 409) return 'The computer is waiting for approval: open the review card in the chat and allow it.';
  if (status === 401) return 'The computer is not paired. Run the command from a current review card.';
  if (status >= 500) return 'The server could not answer. Check that the app is running and try again.';
  return 'Local runner stopped. Verify the connection, GitHub access, Docker, and the selected project.';
}
const jobSchema = z.object({
  id: z.string().uuid(), taskId: z.string().uuid().optional(), worktreeId: z.string().min(1).max(64).optional(), sourceKind: z.enum(['published-commit', 'worktree-snapshot']).optional(), sourceDigest: z.string().regex(/^[a-f0-9]{64}$/).optional(), action: z.enum(['inspect', 'install', 'start', 'stop', 'stop-service', 'execute']),
  repository: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/),
  branch: z.string().min(1).max(200), commitSha: z.string().regex(/^[a-f0-9]{40}$/i),
  plan: z.unknown().optional(), planHash: z.string().regex(/^[a-f0-9]{64}$/).optional(), mode: z.literal('guided').optional(),
  proposal: z.unknown().optional(), digest: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  serviceId: z.string().uuid().optional(), preserveServices: z.boolean().optional(),
}).passthrough();
type Job = z.infer<typeof jobSchema> & RunnerJob;

function apiOrigin(value: string): URL {
  const url = new URL(value);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw new Error('API URL must be an HTTPS origin or a loopback HTTP origin');
  }
  return url;
}

/** Tools that keep the person's sign-in: they must see the person's real HOME, never the managed runner home. */
const credentialTools = new Set(['gh', 'git']);
export const isCredentialTool = (file: string): boolean => credentialTools.has(basename(file).replace(/\.exe$/i, '').toLowerCase());

/** The text a failed command printed, bounded and redacted, so the runner terminal can say why without leaking secrets. */
export function commandFailureDetail(error: unknown): string | undefined {
  const stderr = typeof error === 'object' && error !== null ? (error as { stderr?: unknown }).stderr : undefined;
  const flat = typeof stderr === 'string' ? redactOutput(stderr).replace(/\s+/g, ' ').trim() : '';
  if (!flat) return undefined;
  return flat.length > 400 ? `…${flat.slice(-400)}` : flat;
}

/** Collect only bounded stdout and stderr; the stderr tail explains failures without logging the environment. */
function command(file: string, args: string[], signal?: AbortSignal, timeout = 10_000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return; }
    // Preparation (gh, git) keeps the invoking person's credentials even when the runner itself is elevated.
    const credential = isCredentialTool(file);
    const person = asInvokingPerson(commandEnv(credential));
    // Credential tools stay in the caller's session: a detached process loses the person's keychain access on macOS.
    const grouped = !credential && process.platform !== 'win32';
    const child = spawn(file, args, { shell: false, stdio: ['ignore', 'pipe', 'pipe'], detached: grouped, ...person, cwd: process.env.ZORG_WORKTREES_DIR, env: credential ? person.env : { ...person.env, ...runnerEnvironment() } });
    const kill = (kind: NodeJS.Signals) => {
      try { if (grouped && child.pid) process.kill(-child.pid, kind); else child.kill(kind); }
      catch { /* The process group has already exited. */ }
    };
    let escalation: ReturnType<typeof setTimeout> | undefined;
    const abort = () => { kill('SIGTERM'); escalation ??= setTimeout(() => kill('SIGKILL'), 2000); };
    signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(() => kill('SIGKILL'), timeout);
    const cleanup = () => { clearTimeout(timer); clearTimeout(escalation); signal?.removeEventListener('abort', abort); };
    let bytes = 0;
    let stderr = '';
    const chunks: Buffer[] = [];
    child.stdout.on('data', (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > maxResponse) kill('SIGKILL');
      else chunks.push(chunk);
    });
    child.stderr.on('data', (chunk: Buffer) => { stderr = (stderr + chunk.toString('utf8')).slice(-4000); });
    child.on('error', error => { cleanup(); reject(Object.assign(error, { command: file })); });
    child.on('close', code => {
      cleanup();
      if (signal?.aborted) { kill('SIGKILL'); reject(signal.reason); return; }
      if (code !== 0 || bytes > maxResponse) reject(Object.assign(new Error('Local command failed'), { code: 'EXIT', exitCode: code, stderr, stdout: '', command: file }));
      else resolve(Buffer.concat(chunks).toString('utf8'));
    });
  });
}

function commandEnv(credential = false): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (/^GIT_/i.test(key)) delete env[key];
  // sudo resets PATH; Homebrew and manual tool installs live in these prefixes.
  if (isElevated()) env.PATH = `${env.PATH ?? '/usr/bin:/bin'}:/opt/homebrew/bin:/usr/local/bin`;
  env.PATH = [...toolPaths(), env.PATH ?? '/usr/bin:/bin'].join(delimiter);
  const base = { ...env, ...credentialDirectories(), ...runnerEnvironment(), GH_PROMPT_DISABLED: '1', GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null', GIT_LFS_SKIP_SMUDGE: '1' };
  // Only sign-in tools get the real home: the managed HOME would hide the keychain that holds their token.
  return credential ? { ...base, HOME: invokingHome(), ...(process.platform === 'win32' ? { USERPROFILE: invokingHome() } : {}) } : base;
}

/** Only acknowledge Docker cleanup once the owned container is removed or confirmed absent. */
async function removeOwnedContainer(name: string): Promise<void> {
  try { await command('docker', ['rm', '-f', name], undefined, 30_000); }
  catch (error) {
    const present = await command('docker', ['ps', '-aq', '--filter', `name=^/${name}$`], undefined, 10_000);
    if (present.trim()) throw error;
  }
}

async function allocatePort(): Promise<number> {
  const server = createServer();
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(error => {
        if (error) reject(error);
        else if (!address || typeof address === 'string') reject(new Error('Port unavailable'));
        else resolve(address.port);
      });
    });
  });
}

/** Stream tracked Git objects into the container; the temporary Git repository never enters it. */
async function copySource(repository: string, sha: string, name: string, signal?: AbortSignal): Promise<void> {
  const directory = await mkdtemp(join(await managedDirectory('tmp'), 'zorg-review-'));
  ownForUser(directory, isElevated() ? elevatedUser() : null);
  const source = join(directory, 'source');
  try {
    await command('gh', ['repo', 'clone', repository, source, '--', '--no-checkout', '--no-recurse-submodules', '-c', 'core.hooksPath=/dev/null'], signal, 300_000);
    await command('git', ['-C', source, '-c', 'core.hooksPath=/dev/null', 'fetch', '--no-tags', '--no-recurse-submodules', 'origin', sha], signal, 300_000);
    const actual = (await command('git', ['-C', source, 'rev-parse', '--verify', `${sha}^{commit}`], signal)).trim();
    if (actual.toLowerCase() !== sha.toLowerCase()) throw new Error('Source mismatch');
    await command('docker', ['exec', '--user', '0', name, 'mkdir', '-p', '/workspace/source'], signal);
    await new Promise<void>((resolve, reject) => {
      // As the person who cloned the source: under sudo, root would reach another Docker and distrust the clone.
      const person = asInvokingPerson(commandEnv());
      const options = { shell: false as const, signal, ...person, env: { ...person.env, ...runnerEnvironment() } };
      const archive = spawn('git', ['-C', source, '-c', 'core.hooksPath=/dev/null', 'archive', '--format=tar', sha], { ...options, stdio: ['ignore', 'pipe', 'ignore'] });
      const copy = spawn('docker', ['cp', '-', `${name}:/workspace/source`], { ...options, stdio: ['pipe', 'ignore', 'ignore'] });
      let archiveCode: number | null | undefined;
      let copyCode: number | null | undefined;
      let settled = false;
      const finish = (error?: Error) => {
        if (settled) return;
        if (!error && (archiveCode === undefined || copyCode === undefined)) return;
        settled = true;
        clearTimeout(timer);
        if (error || archiveCode !== 0 || copyCode !== 0) {
          archive.kill('SIGKILL'); copy.kill('SIGKILL');
          reject(error ?? new Error('Source transfer failed'));
        } else resolve();
      };
      const timer = setTimeout(() => finish(new Error('Source transfer timed out')), 300_000);
      archive.on('error', () => finish(new Error('Source transfer failed')));
      copy.on('error', () => finish(new Error('Source transfer failed')));
      copy.stdin.on('error', () => finish(new Error('Source transfer failed')));
      archive.on('close', code => { archiveCode = code; if (code !== 0) finish(new Error('Source transfer failed')); else finish(); });
      copy.on('close', code => { copyCode = code; if (code !== 0) finish(new Error('Source transfer failed')); else finish(); });
      archive.stdout.pipe(copy.stdin);
    });
    await command('docker', ['exec', '--user', '0', name, 'chmod', '-R', 'a+rwX', '/workspace/source'], signal, 300_000);
  } finally { await rm(directory, { recursive: true, force: true }); }
}

/** GitHub reads keep a bounded stderr so a failure can be classified without exposing provider output. */
async function github(path: string, signal: AbortSignal): Promise<unknown> {
  return JSON.parse(await commandWithDiagnostics('gh', ['api', '--hostname', 'github.com', path], signal)) as unknown;
}

function commandWithDiagnostics(file: string, args: string[], signal: AbortSignal, timeout = 30_000): Promise<string> {
  return new Promise((resolve, reject) => {
    // Same identity as the preparation commands: under sudo, root has no gh sign-in, and gh needs the person's real HOME.
    const child = spawn(file, args, { shell: false, stdio: ['ignore', 'pipe', 'pipe'], signal, ...asInvokingPerson(commandEnv(isCredentialTool(file))) });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeout);
    let bytes = 0;
    let stderr = '';
    const chunks: Buffer[] = [];
    child.stdout.on('data', (chunk: Buffer) => { bytes += chunk.length; if (bytes > maxResponse) child.kill('SIGKILL'); else chunks.push(chunk); });
    child.stderr.on('data', (chunk: Buffer) => { if (stderr.length < 2048) stderr += String(chunk); });
    child.on('error', error => { clearTimeout(timer); reject(Object.assign(new Error('GitHub read failed'), { code: (error as NodeJS.ErrnoException).code, stderr })); });
    child.on('close', code => {
      clearTimeout(timer);
      if (code === 0 && !timedOut) resolve(Buffer.concat(chunks).toString('utf8'));
      else reject(Object.assign(new Error('GitHub read failed'), { stderr, timedOut }));
    });
  });
}

const gitSha = z.string().regex(/^[a-f0-9]{40}$/i);
const treeEntry = z.object({ path: z.string(), mode: z.string(), type: z.string(), sha: gitSha });

/** Inspect GitHub Git objects, not a checkout, hooks, scripts, branches, or user files. */
async function inspect(job: Job, signal: AbortSignal) {
  const root = `repos/${job.repository}`;
  const commit = z.object({ sha: gitSha, tree: z.object({ sha: gitSha }) }).parse(await github(`${root}/git/commits/${job.commitSha}`, signal));
  if (commit.sha.toLowerCase() !== job.commitSha.toLowerCase()) throw new Error('Source mismatch');
  const tree = z.object({ truncated: z.boolean(), tree: z.array(treeEntry).max(20000) }).parse(await github(`${root}/git/trees/${commit.tree.sha}`, signal));
  if (tree.truncated) throw new Error('Incomplete tree');
  const workspace = tree.tree.some(entry => entry.path === 'pnpm-workspace.yaml' || entry.path === 'pnpm-workspace.yml');
  async function blob(name: string): Promise<string> {
    const entries = tree.tree.filter(entry => entry.path === name);
    if (entries.length !== 1 || entries[0]!.type !== 'blob' || !['100644', '100755'].includes(entries[0]!.mode)) throw new Error('Invalid metadata');
    const data = z.object({ sha: gitSha, encoding: z.literal('base64'), content: z.string().max(maxResponse), size: z.number().int().nonnegative().max(1024 * 1024) }).parse(await github(`${root}/git/blobs/${entries[0]!.sha}`, signal));
    if (data.sha.toLowerCase() !== entries[0]!.sha.toLowerCase()) throw new Error('Source mismatch');
    const decoded = Buffer.from(data.content.replace(/\s/g, ''), 'base64');
    if (decoded.length !== data.size) throw new Error('Invalid metadata');
    const digest = createHash('sha1').update(`blob ${decoded.length}\0`).update(decoded).digest('hex');
    if (digest !== entries[0]!.sha.toLowerCase()) throw new Error('Metadata object hash mismatch');
    return decoded.toString('utf8');
  }
  const plan = detectWebStack({ packageJson: await blob('package.json'), pnpmLock: await blob('pnpm-lock.yaml'), workspace });
  return validateLocalReviewPlan({ ...plan, sourceSha: job.commitSha }, job.commitSha);
}

/** Metadata-only discovery; no stack gate and no repository-supplied command is executed. */
async function inspectGuided(job: Pick<Job, 'repository' | 'commitSha'> & { branch?: string }, signal: AbortSignal, dockerUsable: boolean, report: (message: string) => void = progress) {
  const root = `repos/${job.repository}`;
  const commit = z.object({ sha: gitSha, tree: z.object({ sha: gitSha }) }).parse(await github(`${root}/git/commits/${job.commitSha}`, signal));
  if (commit.sha.toLowerCase() !== job.commitSha.toLowerCase()) throw new Error('Source mismatch');
  const tree = z.object({ truncated: z.boolean(), tree: z.array(treeEntry).max(20_000) }).parse(await github(`${root}/git/trees/${commit.tree.sha}?recursive=1`, signal));
  if (tree.truncated) throw new Error('Repository tree was truncated');
  const paths = tree.tree.filter(entry => entry.type === 'blob').map(entry => entry.path);
  const stack = detectFromPaths(paths);
  report(`Detected ${stack.technologies.join(', ') || 'no known technology'} in ${paths.length} files; checking local tools and devices`);
  report(`Docker ${dockerUsable ? 'ready' : 'unavailable'}; probing ${stack.technologies.join(', ') || 'no'} tools`);
  const toolNotes = await probeTechnologies(withDeviceToolchain(stack.technologies, platform()), (file, args, probeSignal) => command(file, args, probeSignal, 5_000), signal);
  const branch = (job as { branch?: string }).branch;
  const checkoutNotes = branch ? await describeLocalCheckout({ repository: job.repository, branch, sha: job.commitSha, signal,
    run: (file, args, checkSignal) => command(file, args, checkSignal, 15_000) }).catch(() => ['Local checkout state could not be read.']) : [];
  let deviceNotes: string[] = [];
  try {
    const devices = await discoverDevices((file, args, deviceSignal) => command(file, args, deviceSignal, 5_000), platform(), signal);
    deviceNotes = describeDevices(devices);
  } catch { deviceNotes = ['Device discovery was unavailable.']; }
  return { paths: boundPaths(paths),
    notes: boundNotes([`Local ${platform()}/${arch()}`, `Work folder ${await loadRoot()}`,
      'Keep generated files, copied artifacts, local service data and cleanup paths inside the Work folder. Published-commit checkouts are persistent: run built artifacts from their worktree instead of copying them into the personal home. Approval does not allow external writes or deletion.',
      ...checkoutNotes, `Docker ${dockerUsable ? 'available' : 'unavailable'}`,
      `Detected technologies: ${stack.technologies.join(', ') || 'none'}`, `Suggested Docker images: ${stack.images.join(', ') || 'none'}`,
      ...stack.hostOnly.length ? [`Host-only technologies: ${stack.hostOnly.join(', ')}`] : [],
      ...stack.declared ? [`Repository declares ${stack.declared}; require approval before using it.`] : [],
      ...toolNotes,
      ...deviceNotes,
      `User-space tools folder ${await toolsDirectory()}: install approved portable tools only in this folder. HOME, caches and temporary files are managed within the selected work folder. Never install globally or modify shell profiles. Existing sign-ins and Docker/system-managed storage are external.`,
      dockerUsable
        ? 'Docker-first: use target=container for the toolchain, dependencies, builds, tests and dev servers (mode=service with a port, listening on 0.0.0.0 inside the container), even when the tool exists on the host. Mobile apps on an emulator, simulator or device run with the host SDK (target=device, mode=device); Docker stays for their tests, web preview and backends.'
        : 'Docker is unavailable. Treat it as an external prerequisite, not a global installation to perform through the runner. Propose approved portable host tools inside the reported tools folder instead.']) };
}

/** The person whose desktop this is: whoever invoked `sudo`, or the one running the runner. */
function sessionUser() {
  if (isElevated()) return elevatedUser();
  return process.getuid ? { uid: process.getuid(), ...process.env.HOME ? { home: process.env.HOME } : {} } : null;
}

/** Keep the exact user-selected published branch as a Git checkout for the lifetime of this review job. */
async function prepareGuided(repository: string, branch: string, sha: string, signal: AbortSignal, asIs = false): Promise<string> {
  const local = await openLocalRepository({ repository, branch, sha, signal, asIs,
    run: (file, args, jobSignal) => command(file, args, jobSignal, 300_000) });
  return local.source;
}

const gitResolution = new Set(['status', 'diff', 'log', 'show', 'stash', 'restore', 'clean', 'reset']);

/** Execute the exact approved argv without shell or inherited provider credentials; not an OS filesystem sandbox. */
async function executeGuided(input: ReturnType<typeof parseActionProposal>, source: string, signal: AbortSignal, output?: (stream: 'stdout' | 'stderr', chunk: Buffer) => void, options?: { docker?: boolean; report?: (message: string) => void; onContainer?: (name: string) => void }) {
  const root = await realpath(source);
  await assertWithinWorkFolder(root);
  const cwd = await realpath(resolve(root, input.cwd));
  const within = relative(root, cwd);
  if (isAbsolute(within) || within === '..' || within.startsWith(`..${sep}`)) throw new Error('Working directory escaped the review checkout');
  if (input.installation) {
    validatePortableInstallation(input, await loadRoot(), cwd);
    for (const argument of input.args) {
      const value = argument.startsWith('-') && argument.includes('=') ? argument.slice(argument.indexOf('=') + 1) : argument;
      if (value.startsWith('/') || /^[A-Za-z]:[\\/]/.test(value) || value.split(/[\\/]/).includes('..')) await assertWithinWorkFolder(resolve(cwd, value));
    }
  }
  // Git runs only to look at or resolve the person's own local changes: never to commit, publish or switch branches.
  if (input.executable === 'git' && (input.target !== 'host' || !gitResolution.has(input.args[0] ?? ''))) throw new Error(`git ${input.args[0] ?? ''} is not allowed here; only ${[...gitResolution].join(', ')} on the host resolve a local checkout conflict`);
  // Default the repository toolchain to Docker even if an older proposal says host; OS/GUI/device tools stay on the host.
  // The approved target is where the command runs: a host or device action is never moved into Docker behind the person's back.
  const container = executionTarget(input, !!options?.docker) === 'container';
  // File copies such as install -D are filesystem actions even without installation=true.
  // Validate before starting any command; a click never widens the allowed work folder.
  if (!container) await assertLocalFileAction(input, cwd);
  if (container && (input.installation || input.privilege === 'elevated')) throw new Error('Tool installations run on the host; propose them with target=host');
  let executable = input.executable;
  let args = input.args;
  let spawnCwd = cwd;
  let spawnEnv: NodeJS.ProcessEnv | undefined;
  let containerName: string | undefined;
  let containerIdentity: { uid?: number; gid?: number } = {};
  if (container) {
    const image = await imageFor(root, within);
    const project = composeProject(input.repository);
    const hash = worktreeHash(root);
    const storageRoot = await managedDirectory('docker', project, hash);
    await managedDirectory('docker', project, hash, 'cache');
    for (const tool of toolVolumes(image, hash)) await managedDirectory('docker', project, hash, tool.volume);
    const service = serviceFor(image);
    const workdir = within ? `/workspace/${within.split(sep).join('/')}` : '/workspace';
    // An administrator session still runs the project as the person, never as root.
    const owner = isElevated() ? elevatedUser() : null;
    const uid = owner?.uid ?? process.getuid?.() ?? 1000;
    const gid = owner?.gid ?? process.getgid?.() ?? 1000;
    const note = (text: string) => { output?.('stderr', Buffer.from(`${text}\n`)); (options?.report ?? progress)(text); };
    await command('docker', ['compose', 'version'], signal, 10_000).catch(() => { throw new Error('Docker Compose v2 is required; update Docker Desktop or install the compose plugin'); });
    // The runner owns the Compose file, outside the worktree; JSON is valid Compose YAML.
    const file = await writeManagedFile(['stacks', `${project}-${hash}.json`], `${JSON.stringify(composeDefinition({ project, image, root, storageRoot, hash, uid, gid, repository: input.repository }), null, 2)}\n`);
    const present = await command('docker', ['image', 'inspect', '--format', '{{.Id}}', image], signal, 10_000).then(() => true, () => false);
    if (!present) {
      note(`Downloading Docker image ${image}; the first run can take several minutes.`);
      await command('docker', ['pull', image], signal, 30 * 60_000).catch(() => { throw new Error(`Docker could not download ${image}`); });
    }
    // SDK images can ship writable toolchains. Seed their managed bind folder explicitly; named volumes are no longer used.
    for (const tool of toolVolumes(image, hash).filter(tool => tool.path !== '/workspace/node_modules' && tool.path !== '/workspace/.venv')) {
      const marker = join(storageRoot, `.${tool.volume}.seeded`);
      if (!await access(marker).then(() => true, () => false)) {
        await command('docker', ['run', '--rm', '--cap-drop', 'ALL', '--cap-add', 'CHOWN', '--cap-add', 'FOWNER', '--cap-add', 'DAC_OVERRIDE', '--security-opt', 'no-new-privileges', '--mount', `type=bind,"source=${join(storageRoot, tool.volume).replace(/"/g, '""')}",target=/zorg-tool`, '--entrypoint', 'cp', image, '-a', `${tool.path}/.`, '/zorg-tool/'], signal, 10 * 60_000);
        await writeManagedFile(['docker', project, hash, `.${tool.volume}.seeded`], '');
      }
    }
    // Give the person's uid write access without running the project as root.
    const owned = ['/cache', ...toolVolumes(image, hash).map(entry => entry.path)];
    await command('docker', ['compose', '-p', project, '-f', file, 'run', '--rm', '-T', '--user', '0', '--cap-add', 'CHOWN', '--cap-add', 'FOWNER', '--cap-add', 'DAC_OVERRIDE', '--entrypoint', 'chown', service, '-R', `${uid}:${gid}`, ...owned], signal, 10 * 60_000)
      .catch(() => note('Could not hand the Docker volumes to your user; the command may fail with permission errors.'));
    containerName = `${project}-${service}-${randomUUID().slice(0, 8)}`;
    options?.onContainer?.(containerName);
    note(`Docker image ${image} ready; running ${input.executable} in Compose project ${project} (container ${containerName}).`);
    // Reuse the person's Docker context through DOCKER_CONFIG, keeping HOME inside the work folder.
    const { env: dockerEnv, ...dockerUser } = asInvokingPerson({ PATH: process.env.PATH ?? '/usr/bin:/bin', LANG: 'C.UTF-8', ...credentialDirectories(), ...process.env.DOCKER_HOST ? { DOCKER_HOST: process.env.DOCKER_HOST } : {} });
    spawnEnv = { ...dockerEnv, ...runnerEnvironment() };
    containerIdentity = dockerUser;
    spawnCwd = root;
    args = composeRunArgs({ project, file, service, name: containerName, workdir, ...input.mode === 'service' && input.port ? { port: input.port } : {}, command: [input.executable, ...input.args] });
    executable = 'docker';
  }
  // An elevated session keeps this temporary home for project output, but installers still need the usual prefix paths on PATH.
  const basePath = [...toolPaths(), process.env.PATH ?? '/usr/bin:/bin'].join(delimiter);
  // User actions run as the person even in an administrator session; portable installs do not need root.
  const owner = isElevated() && input.privilege === 'user' ? elevatedUser() : null;
  const env: NodeJS.ProcessEnv = { PATH: isElevated() ? `${basePath}:/opt/homebrew/bin:/usr/local/bin` : basePath,
    ...runnerEnvironment(), LANG: 'C.UTF-8',
    // A program that opens a window (an emulator, a browser, a simulator) needs the person's desktop session, as from their own terminal.
    ...desktopSession({ env: process.env, user: sessionUser() }) };
  const identity = owner ? { uid: owner.uid, gid: owner.gid } : {};
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  spawnEnv ??= env;
  const spawnIdentity = container ? containerIdentity : identity;
  if (input.mode === 'service' || input.mode === 'device') {
    const device = input.mode === 'device';
    if (device && input.target !== 'device') throw new Error('Device sessions require the device target');
    const port = device ? 0 : input.port!;
    const listening = async () => new Promise<boolean>(resolve => {
      const socket = connect({ host: '127.0.0.1', port });
      socket.setTimeout(800);
      socket.once('connect', () => { socket.destroy(); resolve(true); });
      socket.once('error', () => { socket.destroy(); resolve(false); });
      socket.once('timeout', () => { socket.destroy(); resolve(false); });
    });
    // Docker accepts on a published port before the service inside listens, so a container is ready only when it answers HTTP.
    const answers = async () => fetch(`http://127.0.0.1:${port}/`, { redirect: 'manual', signal: AbortSignal.timeout(1500) }).then(() => true, () => false);
    if (!device && await listening()) throw new Error('Local port already in use');
    if (signal.aborted) throw new Error('Local action cancelled');
    const child = spawn(executable, args, { cwd: spawnCwd, shell: false, env: spawnEnv, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', ...spawnIdentity });
    child.stdout.on('data', (chunk: Buffer) => output?.('stdout', chunk));
    child.stderr.on('data', (chunk: Buffer) => output?.('stderr', chunk));
    const kill = (kind: NodeJS.Signals) => {
      try { if (child.pid && process.platform !== 'win32') process.kill(-child.pid, kind); else child.kill(kind); }
      catch { /* A process can exit before cleanup. */ }
    };
    let closed = false;
    let stopping = false;
    const finished = new Promise<{ exitCode: number | null; stopped: boolean }>(resolve => {
      child.once('close', code => { closed = true; resolve({ exitCode: code, stopped: stopping || signal.aborted }); });
    });
    const exited = new Promise<never>((_resolve, reject) => {
      child.once('error', reject);
      child.once('close', () => { closed = true; reject(new Error(device ? 'Device app exited before it was ready' : 'Local service exited before readiness')); });
    });
    let closing: Promise<void> | undefined;
    const stop = () => closing ??= (async () => {
      stopping = true;
      signal.removeEventListener('abort', onAbort);
      if (!closed) {
        kill('SIGTERM');
        await Promise.race([finished, delay(2000)]);
      }
      if (!closed) {
        kill('SIGKILL');
        await Promise.race([finished, delay(2000)]);
      }
      // Killing the docker client does not always stop its container; remove it by its session name.
      if (containerName) await removeOwnedContainer(containerName);
      if (!closed) throw new Error('Local service cleanup could not be verified');
    })().catch(error => { closing = undefined; throw error; });
    const onAbort = () => { void stop().catch(() => undefined); };
    signal.addEventListener('abort', onAbort, { once: true });
    try {
      if (device) await Promise.race([exited, delay(5_000, undefined, { signal })]);
      else await Promise.race([exited, (async () => {
        // A container service may first resolve dependencies and compile (Flutter web, bundlers): allow ten minutes.
        const deadline = Date.now() + (containerName ? 10 * 60_000 : 30_000);
        while (Date.now() < deadline) {
          if (signal.aborted) throw new Error('Local service cancelled');
          if (containerName ? await answers() : await listening()) return;
          await delay(500, undefined, { signal });
        }
        throw new Error('Local service did not open the approved loopback port');
      })()]);
      // A persistent process belongs to its own service handle, not to the next action or an arbitrary one-hour timer.
      return { stop, finished, summary: device ? 'Device app started; its output streams here. Stop it when you are done.' : `Service started${containerName ? ' in Docker' : ''} on http://127.0.0.1:${port}; verify its protocol and health yourself.` };
    } catch (error) { await stop(); throw error; }
  }
  let interrupted = false;
  await new Promise<void>((done, reject) => {
    if (signal.aborted) { reject(new Error('Local action cancelled')); return; }
    const child = spawn(executable, args, { cwd: spawnCwd, shell: false, env: spawnEnv, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', ...spawnIdentity });
    let stderr = '';
    let stdout = '';
    const keep = (current: string, chunk: Buffer) => (current + chunk.toString('utf8')).slice(-4000);
    child.stdout.on('data', (chunk: Buffer) => { stdout = keep(stdout, chunk); output?.('stdout', chunk); });
    child.stderr.on('data', (chunk: Buffer) => { stderr = keep(stderr, chunk); output?.('stderr', chunk); });
    let escalation: ReturnType<typeof setTimeout> | undefined;
    const kill = (kind: NodeJS.Signals) => {
      try {
        if (child.pid && process.platform !== 'win32') process.kill(-child.pid, kind);
        else child.kill(kind);
      } catch { /* Child exited between the check and the signal. */ }
    };
    const interrupt = () => { if (interrupted) return; interrupted = true; kill('SIGTERM'); escalation = setTimeout(() => kill('SIGKILL'), 2000); };
    signal.addEventListener('abort', interrupt, { once: true });
    const timer = setTimeout(interrupt, 10 * 60_000);
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer); if (escalation) clearTimeout(escalation); signal.removeEventListener('abort', interrupt);
      if (interrupted) kill('SIGKILL');
      if (error) reject(error); else done();
    };
    child.on('error', error => finish(error));
    child.on('close', code => finish(code === 0 && !interrupted
      ? undefined
      : Object.assign(new Error('Local action exited without success'), { code: 'EXIT', exitCode: code, stderr, stdout })));
  }).finally(async () => {
    // A killed docker client does not imply its attached container stopped.
    if (containerName && interrupted) await removeOwnedContainer(containerName);
  });
}

export interface ForegroundInput { code?: string; offerId?: string; deviceId?: string }

/** Pair, inspect, and run approved jobs inside session-owned containers. */
export async function runForeground(api: string, input: ForegroundInput, signal: AbortSignal): Promise<void> {
  const origin = apiOrigin(api);
  if (!input.code && !input.offerId) throw new Error('Provide a pairing code or a local review offer');
  if (input.code && !/^[A-Za-z0-9_-]{32,128}$/.test(input.code)) throw new Error('Invalid pairing code');
  if (input.offerId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.offerId)) throw new Error('Invalid local review offer');
  if (input.deviceId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.deviceId)) throw new Error('Invalid local computer');
  await initializeStorage();
  const os = platform();
  const cpu = arch();
  const probe = async (file: string) => {
    try { await command(file, ['--version'], signal); return { available: true, version: null }; }
    catch { return { available: false, version: null }; }
  };
  const [git, githubCli, docker] = await Promise.all([probe('git'), probe('gh'), probe('docker')]);
  const dockerUsable = docker.available ? await command('docker', ['info', '--format', '{{.ServerVersion}}'], signal, 5_000).then(() => true).catch(() => false) : false;
  const worktreesRoot = await loadRoot();
  const [androidAdb, androidEmulator, iosXcrun] = await Promise.all([probe('adb'), probe('emulator'), platform() === 'darwin' ? probe('xcrun') : Promise.resolve({ available: false, version: null })]);
  const deviceProviders = [{ id: 'android', available: androidAdb.available || androidEmulator.available }, { id: 'ios', available: iosXcrun.available }];
  // "gh installed" is not "gh signed in": a person must not discover that only after a failed inspection.
  let signInDetail: string | undefined;
  const signedIn = githubCli.available ? (await command('gh', ['auth', 'status'], signal).then(() => true, error => { signInDetail = commandFailureDetail(error); return false; })) : false;
  if (githubCli.available && !signedIn) progress(`GitHub CLI is installed but this runner cannot read your sign-in${signInDetail ? `: ${signInDetail}` : '.'}`);
  async function request(path: string, body?: object, token?: string, method: 'POST' | 'GET' = 'POST'): Promise<unknown> {
    const limit = method === 'GET' && path.endsWith('/snapshot') ? 24 * 1024 * 1024 : maxResponse;
    const response = await fetch(new URL(path, origin), {
      method, redirect: 'error', headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.any([signal, AbortSignal.timeout(method === 'GET' ? 60_000 : 10_000)]),
    });
    if (!response.ok) throw new RunnerApiError(response.status, 'Local review API unavailable or authorization lost');
    const length = Number(response.headers.get('content-length') ?? '0');
    if (length > limit) throw new Error('API response too large');
    const reader = response.body?.getReader();
    if (!reader) throw new Error('Missing API response');
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > limit) { await reader.cancel(); throw new Error('API response too large'); }
      chunks.push(part.value);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  }
  const elevated = isElevated();
  const capabilities = { platform: os, arch: cpu, git, githubCli: { ...githubCli, authenticated: signedIn }, docker: { ...docker, usable: dockerUsable }, elevated, worktreesRoot, deviceProviders };
  progress(`Runner ready: ${describeCapabilities(capabilities)}`);
  const claimedSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{32,128}$/), device: z.object({ id: z.string().uuid() }) }).passthrough();
  // The runner asks for a pairing and the person only approves it in the chat where the review was offered.
  let claim: z.infer<typeof claimedSchema>;
  if (input.offerId) {
    const requested = z.object({ code: z.string().min(6), secret: z.string().min(32), expiresAt: z.string() })
      .parse(await request('/api/local-review/pairings/request', { offerId: input.offerId, capabilities, ...(input.deviceId ? { deviceId: input.deviceId } : {}) }).catch((error: unknown) => {
        if (error instanceof RunnerApiError && (error.status === 410 || error.status === 404)) throw new Error('This connection command expired. Choose a computer again in Local Connect and paste the new command.');
        throw error;
      }));
    process.stderr.write(`Approve this computer in the app. Pairing code ${requested.code} (expires ${requested.expiresAt}).\n`);
    let settled: z.infer<typeof claimedSchema> | undefined;
    while (!settled) {
      if (Date.parse(requested.expiresAt) <= Date.now()) throw new Error('Pairing expired before approval');
      try {
        settled = claimedSchema.parse(await request('/api/local-review/pairings/claim', { code: requested.code, secret: requested.secret, capabilities }));
      } catch (error) {
        // 409 means the person has not approved this computer yet; anything else is final.
        if (!(error instanceof RunnerApiError && error.status === 409)) throw error;
        if (signal.aborted) throw new Error('Local runner stopped');
        await delay(2_000, undefined, { signal });
      }
    }
    claim = settled;
  } else claim = claimedSchema.parse(await request('/api/local-review/pairings/claim', { code: input.code!, capabilities }));
  const token = claim.token;
  progress('Computer approved; waiting for work from the app.');
  const controllers = new Map<string, AbortController>();
  const inspected = new Map<string, { repository: string; sha: string; plan: ReturnType<typeof validateLocalReviewPlan> }>();
  const snapshots = new Map<string, { worktreeId: string; commitSha: string; digest: string; files: unknown[]; base?: string; deleted?: string[] }>();
  const outputs = new Map<string, ReturnType<typeof createOutputPublisher>>();
  const reports = new Map<string, (message: string) => void>();
  const serviceProcesses = new Map<string, ServiceProcess>();
  const serviceMonitors = new Map<string, () => Promise<void>>();
  const executionJobs = new Map<string, string>();
  const ownedContainers = new Map<string, Set<string>>();
  const guided = createGuidedExecutor({ prepare: async (repository, sha, jobSignal, binding, asIs) => {
       if (!binding.sourceDigest) {
         if (!binding.branch) throw new Error('A user-selected branch is required for local work');
         return prepareGuided(repository, binding.branch, sha, jobSignal, asIs);
       }
      const saved = snapshots.get(binding.id);
      if (!saved || saved.worktreeId !== binding.worktreeId || saved.commitSha.toLowerCase() !== sha.toLowerCase() || saved.digest !== binding.sourceDigest) throw new Error('Approved snapshot is unavailable or changed');
      const directory = await mkdtemp(join(await managedDirectory('tmp'), 'zorg-guided-snapshot-'));
      ownForUser(directory, isElevated() ? elevatedUser() : null);
      const source = join(directory, 'source');
      try {
        await mkdir(source);
        if (saved.base) {
          // Only the changes travelled: the published commit they build on comes from GitHub, then they are applied on top of it.
          // Git and tar run as the invoking person, so under sudo the folder must be theirs before they write into it.
          ownForUser(source, isElevated() ? elevatedUser() : null);
          await extractBase({ repository, base: saved.base, destination: source, signal: jobSignal, run: (file, args, runSignal) => command(file, args, runSignal, 300_000) });
          await applyChange({ files: saved.files, digest: saved.digest, base: saved.base, deleted: saved.deleted ?? [] }, binding.sourceDigest, source);
        } else await materializeSnapshot({ files: saved.files, digest: saved.digest }, binding.sourceDigest, source);
        if (jobSignal.aborted) throw new Error('Snapshot preparation cancelled');
        snapshots.delete(binding.id);
        return source;
      } catch (error) { await rm(directory, { recursive: true, force: true }); throw error; }
    }, onService: (_binding, proposal, service) => { serviceProcesses.set(proposal.actionId, service); },
    execute: (proposal, source, jobSignal) => executeGuided(proposal, source, jobSignal,
      (stream, chunk) => outputs.get(actionDigest(proposal))?.write(stream, chunk), { docker: dockerUsable, report: message => (reports.get(actionDigest(proposal)) ?? progress)(message), onContainer: name => {
        const jobId = executionJobs.get(proposal.actionId)!;
        const containers = ownedContainers.get(jobId) ?? new Set<string>();
        containers.add(name); ownedContainers.set(jobId, containers);
      } }),
    // Only a frozen snapshot is temporary; the person's clone and worktrees persist after the session.
    cleanup: async source => {
      const parent = resolve(source, '..');
      if (basename(parent).startsWith('zorg-guided-snapshot-') && resolve(parent, '..') === resolve(await managedDirectory('tmp'))) await rm(parent, { recursive: true, force: true });
    }, now: () => new Date() });
  const lifecycle = createDockerLifecycle({
    run: (args, jobSignal) => command('docker', args[0] === 'run'
      ? [args[0], '--env', 'HOME=/tmp', '--env', 'COREPACK_HOME=/tmp/corepack', ...args.slice(1)]
      : args, jobSignal, 300_000),
    copySource,
    allocatePort,
  });
  const state = (id: string, payload: object) => request(`/api/local-review/runner/jobs/${id}/state`, payload, token);
  /** Every job step goes to this terminal and, best effort, to the card's activity log in the app. */
  const reporter = (id: string) => (message: string) => {
    progress(message);
    void request(`/api/local-review/runner/jobs/${id}/activity`, { message: message.slice(0, 300) }, token).catch(() => undefined);
  };
  const session = createRunnerSession<Job>({
    async inspect(job) {
      const controller = new AbortController();
      controllers.set(job.id, controller);
      const report = reporter(job.id);
      report(`Inspecting ${job.repository}@${job.commitSha.slice(0, 8)} (job ${job.id.slice(0, 8)})`);
      try {
        if (job.mode === 'guided') {
          let evidence: { paths: string[]; notes: string[] };
          if (job.sourceKind === 'worktree-snapshot') {
            if (!job.sourceDigest || !job.worktreeId) throw new Error('Snapshot provenance missing');
            const data = await request(`/api/local-review/runner/jobs/${job.id}/snapshot`, undefined, token, 'GET');
            const supplied = z.object({ worktreeId: z.string(), commitSha: z.string().regex(/^[a-f0-9]{40}$/i), digest: z.string().regex(/^[a-f0-9]{64}$/i), files: z.array(z.unknown()), base: z.string().regex(/^[a-f0-9]{40}$/i).optional(), deleted: z.array(z.string()).optional() }).parse(data);
            if (supplied.worktreeId !== job.worktreeId || supplied.commitSha.toLowerCase() !== job.commitSha.toLowerCase() || supplied.digest !== job.sourceDigest) throw new Error('Snapshot provenance mismatch');
            const change = validateChange({ files: supplied.files, digest: supplied.digest, ...supplied.base ? { base: supplied.base, deleted: supplied.deleted ?? [] } : {} }, job.sourceDigest);
            snapshots.set(job.id, supplied);
            const frozen = 'Frozen unpublished worktree snapshot; these files are not a GitHub commit.';
            const review = 'Review exact command effects before approving host execution.';
            if (change.base) {
              // The repository is read at the published commit the change builds on; the change itself is listed apart.
              const published = await inspectGuided({ ...job, commitSha: change.base, branch: undefined }, AbortSignal.any([signal, controller.signal]), dockerUsable, report);
              evidence = { paths: published.paths, notes: boundNotes([...published.notes, `${frozen} It is the published commit ${change.base.slice(0, 12)} with ${change.files.length} changed or new file(s) and ${change.deleted.length} removed file(s) applied: changed ${change.files.slice(0, 20).map(file => file.path).join(', ') || 'none'}${change.deleted.length ? `; removed ${change.deleted.slice(0, 20).join(', ')}` : ''}.`, review]) };
            } else evidence = { paths: boundPaths(change.files.map(file => file.path)), notes: [`Local ${platform()}/${arch()}`, frozen, review] };
          } else evidence = await inspectGuided(job, AbortSignal.any([signal, controller.signal]), dockerUsable, report);
          if (!controller.signal.aborted) await request(`/api/local-review/runner/jobs/${job.id}/analysis`, evidence, token);
          report(`Inspection sent (${evidence.paths.length} paths, ${evidence.notes.length} notes); the agent will propose the next action.`);
          return;
        }
        const plan = await inspect(job, AbortSignal.any([signal, controller.signal]));
        if (!controller.signal.aborted) {
          await request(`/api/local-review/runner/jobs/${job.id}/plan`, { plan }, token);
          if (!controller.signal.aborted) inspected.set(job.id, { repository: job.repository, sha: job.commitSha, plan });
        }
      } catch (error) {
        const failure = job.mode === 'guided' ? classifyInspectionFailure(error) : 'unsupported-stack';
        if (!controller.signal.aborted && !signal.aborted) {
          const detail = commandFailureDetail(error);
          report(`Inspection failed (${failure})${error instanceof RunnerApiError ? `: the app answered HTTP ${error.status}` : ''}${detail ? `: ${detail}` : ''}. This runner keeps waiting for a fresh card.`);
          await state(job.id, { state: 'failed', failure }).catch(() => undefined);
        }
        throw Object.assign(new Error('Inspection failed'), { inspection: failure });
      } finally { controllers.delete(job.id); }
    },
    async install(job) {
      const original = inspected.get(job.id);
      const plan = validateLocalReviewPlan(job.plan, job.commitSha);
      const serialized = JSON.stringify(plan);
      if (!original || original.repository !== job.repository || original.sha.toLowerCase() !== job.commitSha.toLowerCase() ||
          JSON.stringify(original.plan) !== serialized || createHash('sha256').update(serialized).digest('hex') !== job.planHash) {
        throw new Error('Approved plan does not match the inspected revision');
      }
      try {
        await lifecycle.install({ ...job, packageManagerVersion: plan.packageManagerVersion });
        await state(job.id, { state: 'installed' });
      } catch (error) {
        if (!signal.aborted) await state(job.id, { state: 'failed', failure: 'install-failed' }).catch(() => undefined);
        throw error;
      }
    },
    async start(job) {
      const original = inspected.get(job.id);
      const plan = validateLocalReviewPlan(job.plan, job.commitSha);
      const serialized = JSON.stringify(plan);
      if (!original || original.repository !== job.repository || original.sha.toLowerCase() !== job.commitSha.toLowerCase() || JSON.stringify(original.plan) !== serialized || createHash('sha256').update(serialized).digest('hex') !== job.planHash) throw new Error('Approved plan does not match the inspected revision');
      try {
        const previewUrl = await lifecycle.start(job);
        await state(job.id, { state: 'ready', previewUrl });
      } catch (error) {
        if (!signal.aborted) await state(job.id, { state: 'failed', failure: 'preview-failed' }).catch(() => undefined);
        throw error;
      }
    },
    async execute(job) {
      if (job.mode !== 'guided' || !job.proposal || !job.digest) throw new Error('Approved guided action required');
      const proposal = parseActionProposal(job.proposal);
      if (job.digest !== actionDigest(proposal)) throw new Error('Action proposal changed');
      executionJobs.set(proposal.actionId, job.id);
      const publisher = createOutputPublisher({ maxBytes: 16 * 1024,
        send: async output => { await request(`/api/local-review/runner/jobs/${job.id}/output`, { digest: job.digest, ...output }, token); } });
      outputs.set(job.digest, publisher);
      const report = reporter(job.id);
      reports.set(job.digest, report);
      report(`Running approved action on ${proposal.target}: ${proposal.executable} ${proposal.args.join(' ')}`.slice(0, 300));
      const outputTimer = setInterval(() => { void publisher.flush(); }, 2000);
      let persistent = false;
      try {
        const summary = await guided.run({ id: job.id, ...(job.taskId ? { taskId: job.taskId } : { worktreeId: job.worktreeId, ...(job.sourceDigest ? { sourceDigest: job.sourceDigest } : {}) }), deviceId: claim.device.id, repository: job.repository, branch: job.branch, commitSha: job.commitSha, elevated }, proposal, job.digest);
        const service = serviceProcesses.get(proposal.actionId);
        if (service) {
          persistent = true;
          const path = `/api/local-review/runner/jobs/${job.id}/services/${proposal.actionId}`;
          const heartbeat = setInterval(() => { void request(path, { digest: job.digest, status: 'running' }, token).catch(() => undefined); }, 15_000);
          let closing: Promise<void> | undefined;
          const finish = (result: { exitCode: number | null; stopped: boolean }) => closing ??= (async () => {
            clearInterval(heartbeat); clearInterval(outputTimer);
            await publisher.flush().catch(() => undefined);
            try {
              await guided.stopService(job.id, proposal.actionId);
              await request(path, { digest: job.digest, status: result.stopped ? 'stopped' : result.exitCode === 0 ? 'exited' : 'failed', exitCode: result.exitCode }, token);
              report(`Service ${proposal.actionId.slice(0, 8)} ${result.stopped ? 'stopped' : 'exited'} (exit code ${result.exitCode ?? 'unknown'}). Other services keep running.`);
            } catch {
              // A process that already ended is still reported; a failed stop remains requested so the runner can retry it.
              if (!result.stopped) await request(path, { digest: job.digest, status: result.exitCode === 0 ? 'exited' : 'failed', exitCode: result.exitCode }, token).catch(() => undefined);
              report(`Service ${proposal.actionId.slice(0, 8)} ended; its final state could not be confirmed with the app.`);
            }
            finally {
              outputs.delete(job.digest!); reports.delete(job.digest!); publisher.close();
              serviceProcesses.delete(proposal.actionId); serviceMonitors.delete(proposal.actionId);
            }
          })();
          serviceMonitors.set(proposal.actionId, async () => { await finish({ exitCode: null, stopped: true }); });
          void service.finished?.then(finish).catch(() => { void finish({ exitCode: null, stopped: false }); });
          await request(path, { digest: job.digest, status: 'running' }, token);
        }
        await publisher.flush();
        report(`Action finished: ${summary ?? 'completed'}`.slice(0, 300));
        await request(`/api/local-review/runner/jobs/${job.id}/result`, { digest: job.digest, outcome: 'completed', summary: summary ?? 'Action completed; verify the local application or device yourself.' }, token);
      } catch (error) {
        await publisher.flush();
        if (guided.isStopped(job.id) || signal.aborted) return;
        const failure = describeActionFailure(error, proposal.executable);
        report(`Action ${failure.outcome}: ${failure.summary}`.slice(0, 300));
        if ((proposal.mode === 'service' || proposal.mode === 'device') && !persistent) {
          await request(`/api/local-review/runner/jobs/${job.id}/services/${proposal.actionId}`, { digest: job.digest, status: 'failed' }, token).catch(() => undefined);
        }
        if (!signal.aborted) await request(`/api/local-review/runner/jobs/${job.id}/result`, { digest: job.digest, outcome: failure.outcome, summary: failure.summary }, token);
        // A recorded per-action failure is not a session failure; the person may ask for a corrected proposal.
      } finally { executionJobs.delete(proposal.actionId); if (!persistent) { clearInterval(outputTimer); outputs.delete(job.digest); reports.delete(job.digest); publisher.close(); } }
    },
    async stop(id, options) {
      controllers.get(id)?.abort(); inspected.delete(id); snapshots.delete(id);
      const removeContainers = async () => {
        if (options?.preserveServices) return;
        const names = ownedContainers.get(id);
        await Promise.all([...(names ?? [])].map(async name => { await removeOwnedContainer(name); names?.delete(name); }));
        if (!names?.size) ownedContainers.delete(id);
      };
      await Promise.all([guided.stop(id, options), lifecycle.stop(id), removeContainers()]);
    },
    async stopService(job) {
      if (!job.serviceId) throw new Error('Service ID is required');
      await guided.stopService(job.id, job.serviceId);
      await serviceMonitors.get(job.serviceId)?.();
      await request(`/api/local-review/runner/jobs/${job.id}/services/${job.serviceId}`, { digest: job.digest, status: 'stopped' }, token);
    },
  });
  const inFlight = new Set<Promise<void>>();
  const acknowledgedStops = new Set<string>();
  const pendingStops = new Set<string>();
  let failed = false;
  try {
    while (!signal.aborted && !failed) {
      const result = z.object({ job: jobSchema.nullable(), stops: z.array(jobSchema).max(128).optional() }).parse(await request('/api/local-review/runner/next', {}, token));
      // Deliver every cancellation together, so one slow shutdown never delays another chat-owned process.
      const deliveries = result.stops?.length ? result.stops : result.job ? [result.job] : [];
      for (const job of deliveries) {
        const stopKey = `${job.id}:${job.preserveServices ? 'preserve' : 'all'}`;
        if (job.action === 'stop' && (acknowledgedStops.has(stopKey) || pendingStops.has(stopKey))) continue;
        if (job.action === 'stop') pendingStops.add(stopKey);
        const actionId = job.action === 'execute' ? parseActionProposal(job.proposal).actionId : undefined;
        const action = session.dispatch({ ...job, actionId }).then(async () => {
          if (job.action === 'stop') { await state(job.id, { state: 'stopped', preserveServices: !!job.preserveServices }); acknowledgedStops.add(stopKey); }
        }).catch((error: unknown) => {
          // Retry a failed shutdown/report instead of remembering it as acknowledged or closing other chats.
          if (job.action === 'stop') { progress('Local stop could not be confirmed; retrying.'); return; }
          if (session.isStopped(job.id)) return;
          // A failed inspection is recorded on its card; only session-level failures end the runner.
          if (job.action === 'inspect' && typeof error === 'object' && error !== null && 'inspection' in error) return;
          progress(runnerStopHint(error));
          const detail = commandFailureDetail(error);
          if (detail) progress(`Last command output: ${detail}`);
          failed = true;
        });
        inFlight.add(action);
        void action.finally(() => { inFlight.delete(action); if (job.action === 'stop') pendingStops.delete(stopKey); });
      }
      await delay(1_000, undefined, { signal });
    }
  } finally {
    await session.close();
    await Promise.allSettled([...serviceMonitors.values()].map(close => close()));
    await Promise.allSettled(inFlight);
  }
}
