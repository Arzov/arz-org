import { randomUUID } from 'node:crypto';
import { actionDigest, parseActionProposal } from '../../../packages/domain/src/local-action-proposal.ts';
import { deviceProviderForTool, isDeviceTool } from '../../../packages/domain/src/local-devices.ts';

type Actor = { id: string; organizationId: string };
type Registration = { id: string; taskId?: string; worktreeId?: string; sourceKind?: 'published-commit' | 'worktree-snapshot'; sourceDigest?: string; deviceId: string; actorId: string; organizationId: string; repository: string; commitSha: string; platform?: string; autonomy?: 'repository-user'; elevated?: boolean };
type ProposalInput = Pick<ReturnType<typeof parseActionProposal>, 'executable' | 'args' | 'cwd' | 'shell' | 'target' | 'network' | 'privilege' | 'effects' | 'installation' | 'source' | 'version' | 'mode' | 'port'>;
type Proposal = ReturnType<typeof parseActionProposal>;
type Result = { outcome: 'completed' | 'failed' | 'incompatible'; summary: string };
type Entry = Registration & { analysis?: { paths: string[]; notes?: string[] }; proposal?: Proposal; digest?: string; state: 'awaiting_analysis' | 'awaiting_proposal' | 'awaiting_approval' | 'approved' | 'running' | 'result' | 'stopped'; result?: Result; autoCount: number };

const autonomousCommands: Record<string, string[]> = {
  flutter: ['pub', 'analyze', 'test', 'build', 'run'], dart: ['pub', 'analyze', 'test', 'run'],
  npm: ['ci', 'install', 'test', 'run'], pnpm: ['install', 'test', 'run'], yarn: ['install', 'test', 'run'],
};
const shellCommands = new Set(['sh', 'bash', 'zsh', 'fish', 'cmd', 'powershell', 'pwsh', 'node', 'npx', 'git', 'sudo', 'doas', 'su', 'pkexec']);
function autonomousAction(entry: Entry, input: ProposalInput): boolean {
  // An administrator session never runs an action without an explicit click.
  if (entry.elevated || entry.autonomy !== 'repository-user' || !entry.worktreeId || entry.autoCount >= 20 || input.installation ||
    input.target !== 'host' || input.privilege !== 'user' || input.shell !== false || input.executable.includes('/') || input.executable.includes('\\')) return false;
  const args = input.args;
  const commands = autonomousCommands[input.executable];
  if (!commands?.includes(args[0] ?? '') || args.some(arg => ['--global', '-g', '--prefix', '--registry', '--exec', '--eval', '-e'].includes(arg) || /^(?:\.{2}[/\\]|[/\\]|[A-Za-z]:[/\\])/.test(arg))) return false;
  if ((input.executable === 'flutter' || input.executable === 'dart') && args[0] === 'pub' && args[1] !== 'get') return false;
  if (input.mode === 'service' && (input.executable !== 'flutter' || args[0] !== 'run' || !args.includes('--web-hostname=127.0.0.1') || !args.includes(`--web-port=${input.port}`))) return false;
  return true;
}

/** In-memory, revision-bound action consent; a proposal is not an executable request until its digest is approved. */
export function createGuidedActions(now: () => Date) {
  const jobs = new Map<string, Entry>();
  const owned = (actor: Actor, id: string) => {
    const entry = jobs.get(id);
    if (!entry || actor.id !== entry.actorId || actor.organizationId !== entry.organizationId) throw new Error('Guided job not found');
    return entry;
  };
  const deviceJob = (device: string, id: string) => {
    const entry = jobs.get(id);
    if (!entry || entry.deviceId !== device) throw new Error('Guided job not found');
    return entry;
  };
  const view = (entry: Entry) => ({ id: entry.id, ...(entry.taskId ? { taskId: entry.taskId } : {}), ...(entry.worktreeId ? { worktreeId: entry.worktreeId, sourceKind: entry.sourceKind, ...(entry.sourceDigest ? { sourceDigest: entry.sourceDigest } : {}) } : {}), deviceId: entry.deviceId, repository: entry.repository, commitSha: entry.commitSha,
    state: entry.state, analysis: entry.analysis, proposal: entry.proposal, digest: entry.digest, result: entry.result });
  return {
    register(registration: Registration) {
      if (jobs.has(registration.id) || !/^[a-f0-9]{40}$/i.test(registration.commitSha) || Boolean(registration.taskId) === Boolean(registration.worktreeId) ||
        (registration.worktreeId && !['published-commit', 'worktree-snapshot'].includes(registration.sourceKind ?? '')) ||
        (registration.sourceKind === 'worktree-snapshot' && !/^[a-f0-9]{64}$/i.test(registration.sourceDigest ?? ''))) throw new Error('Invalid guided job');
      jobs.set(registration.id, { ...registration, state: 'awaiting_analysis', autoCount: 0 });
    },
    get(actor: Actor, id: string) { return view(owned(actor, id)); },
    assertRunning(device: string, id: string, digest: string) {
      const entry = deviceJob(device, id);
      if (entry.state !== 'running' || entry.digest !== digest) throw new Error('Invalid or stale action');
    },
    analysis(device: string, id: string, evidence: { paths: string[]; notes?: string[] }) {
      const entry = deviceJob(device, id);
      if (entry.state !== 'awaiting_analysis' || evidence.paths.length > 200 || evidence.paths.some(path => path.length > 256 || path.includes('\0')) || (evidence.notes?.length ?? 0) > 20) throw new Error('Invalid analysis');
      entry.analysis = evidence;
      entry.state = 'awaiting_proposal';
      return view(entry);
    },
    propose(actor: Actor, id: string, requested: ProposalInput) {
      const entry = owned(actor, id);
      // An emulator or an app run on a device never exits by itself: as a plain command it would hold the job forever.
      const tool = requested.executable.split(/[\\/]/).at(-1)?.toLowerCase() ?? '';
      const detached = requested.target === 'device' && !requested.mode && (tool === 'emulator' || (tool === 'flutter' && requested.args[0] === 'run'));
      const input: ProposalInput = detached ? { ...requested, mode: 'device' } : requested;
      if (!['awaiting_proposal', 'awaiting_approval', 'result'].includes(entry.state)) throw new Error('Job is not waiting for a proposal');
      if (!['host', 'container', 'device'].includes(input.target)) throw new Error('Unsupported execution target');
      if (input.privilege !== 'user' && input.privilege !== 'elevated') throw new Error('Unsupported privilege level');
      // Administrator rights exist only when the person started the runner with sudo; never infer them.
      if (input.privilege === 'elevated' && !entry.elevated) throw new Error('This local runner is not an administrator session');
      if (input.privilege === 'elevated') {
        // Administrator rights are limited to installing or upgrading a tool; nothing else runs as root.
        const args = input.args;
        const safe = args.slice(1).every(arg => /^[A-Za-z0-9@+._/-]+$/.test(arg) && !arg.startsWith('/') && !arg.includes('..'));
        const installer = input.executable === 'brew' && ['install', 'upgrade', 'reinstall'].includes(args[0] ?? '') && safe;
        const xcode = input.executable === 'xcode-select' && args.length === 1 && args[0] === '--install';
        if (!installer && !xcode) throw new Error('An administrator action may only install or upgrade a tool');
        if (!input.installation) throw new Error('An administrator installation needs its source and version');
      }
      const executable = input.executable.split(/[\\/]/).at(-1)?.toLowerCase() ?? '';
      if (input.target === 'device') {
        if (!isDeviceTool(executable)) throw new Error('This tool is not a declared device provider tool');
        const provider = deviceProviderForTool(executable);
        if (provider?.platforms.length && entry.platform && !provider.platforms.includes(entry.platform as NodeJS.Platform)) throw new Error(`${provider.id} tools require ${provider.platforms.join(' or ')}`);
      }
      if (entry.platform && entry.platform !== 'darwin' && ['xcodebuild', 'xcrun', 'simctl'].includes(executable)) throw new Error('Xcode tools require macOS; this computer is incompatible');
      if (['sudo', 'doas', 'su', 'pkexec', 'runas'].includes(executable)) throw new Error('Elevated execution is not supported by this runner');
      // Git only looks at or resolves the person's own uncommitted changes in their checkout, always with a click.
      const gitResolution = executable === 'git' && input.target === 'host' && ['status', 'diff', 'log', 'show', 'stash', 'restore', 'clean', 'reset'].includes(input.args[0] ?? '');
      if (executable === 'git' && !gitResolution) throw new Error('Git actions may only inspect or resolve local changes (status, diff, log, show, stash, restore, clean, reset) on the host; never commit, push or switch branches');
      if (entry.autonomy && shellCommands.has(executable) && !gitResolution) throw new Error('Shell and publication commands are not supported in autonomous sessions');
      if (['brew', 'apt', 'apt-get', 'dnf', 'yum', 'winget', 'choco', 'scoop', 'cargo', 'gem', 'pip', 'pip3'].includes(executable) && input.args.includes('install') && !input.installation) {
        throw new Error('Tool installation requires a source, version and separate installation confirmation');
      }
      const proposal = parseActionProposal({ ...input, actionId: randomUUID(), actorId: entry.actorId, organizationId: entry.organizationId,
        ...(entry.taskId ? { taskId: entry.taskId } : { worktreeId: entry.worktreeId, sourceKind: entry.sourceKind, ...(entry.sourceDigest ? { sourceDigest: entry.sourceDigest } : {}) }), deviceId: entry.deviceId, repository: entry.repository, revision: entry.commitSha,
        expiresAt: new Date(now().getTime() + 10 * 60_000).toISOString() });
      entry.proposal = proposal; entry.digest = actionDigest(proposal); entry.result = undefined;
      const autoApproved = autonomousAction(entry, input);
      entry.state = autoApproved ? 'approved' : 'awaiting_approval';
      if (autoApproved) entry.autoCount++;
      return { action: proposal, digest: entry.digest };
    },
    approve(actor: Actor, id: string, digest: string, confirmation?: string) {
      const entry = owned(actor, id);
      if (entry.state !== 'awaiting_approval' || !entry.proposal || entry.digest !== digest) throw new Error('Proposal changed or was already approved');
      if (Date.parse(entry.proposal.expiresAt) <= now().getTime()) throw new Error('Proposal expired');
      if (entry.proposal.installation && confirmation !== 'install') throw new Error('Explicit install confirmation required');
      entry.state = 'approved';
      return view(entry);
    },
    next(device: string) {
      const candidates = [...jobs.values()].filter(candidate => candidate.deviceId === device);
      const entry = candidates.find(candidate => candidate.state === 'approved') ?? candidates.find(candidate => candidate.state === 'running');
      if (!entry || !entry.proposal || !entry.digest) return null;
      if (entry.state === 'approved' && Date.parse(entry.proposal.expiresAt) <= now().getTime()) { entry.state = 'awaiting_proposal'; entry.proposal = undefined; entry.digest = undefined; return null; }
      entry.state = 'running';
      return { id: entry.id, action: entry.proposal, digest: entry.digest };
    },
    complete(device: string, id: string, digest: string, result: Result) {
      const entry = deviceJob(device, id);
      if (entry.state !== 'running' || entry.digest !== digest || result.summary.length > 1000) throw new Error('Invalid action result');
      entry.result = result; entry.state = 'result';
      return view(entry);
    },
    stop(actor: Actor, id: string) { const entry = owned(actor, id); entry.state = 'stopped'; return view(entry); },
  };
}
