import { spawn as nodeSpawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import type { ChatEffort, ChatModel } from '../../domain/src/chat.ts';

export type ClaudeEvent =
  | { kind: 'session'; sessionId: string }
  | { kind: 'text'; agent: 'ceo' | 'worker'; text: string }
  /** What the agent is doing (tool use), for the live activity log. */
  | { kind: 'activity'; agent: 'ceo' | 'worker'; text: string }
  /** Provider reasoning; the text may be empty when the provider withholds it. */
  | { kind: 'thinking'; agent: 'ceo' | 'worker'; text: string }
  | { kind: 'delegation-started'; ref: string; agentType: string; description: string }
  | { kind: 'delegation-finished'; ref: string; succeeded: boolean; summary: string }
  | { kind: 'result'; isError: boolean; text: string; costUsd: number | null };

/** A subagent as a runtime sees it: its key (the delegation target), when to use it, and its instructions. */
export interface Subagent { key: string; description: string; prompt: string }

/** `env` adds run-specific variables to the allowlisted environment; `stdin` overrides the prompt written to stdin. */
export interface Invocation { command: string; args: string[]; cwd: string; env?: Record<string, string>; stdin?: string }
/** `parse` turns one output line of the invoked CLI into events (defaults to Claude Code's stream-json). */
export interface RunInput { invocation: Invocation; prompt: string; onEvent: (event: ClaudeEvent) => void; parse?: (line: string) => ClaudeEvent[]; diagnose?: (line: string) => string | undefined; signal?: AbortSignal }
/** `stopped` is set when the run ended because its signal aborted (user stop). */
export interface RunOutcome { exitCode: number | null; failure: string | null; stopped?: boolean }
export interface AgentRunner { run(input: RunInput): Promise<RunOutcome> }

interface ChildProcess {
  pid?: number;
  stdout: Readable;
  stderr: Readable;
  stdin: Writable;
  on(event: 'close', listener: (code: number | null) => void): unknown;
  on(event: 'error', listener: (error: NodeJS.ErrnoException) => void): unknown;
  kill(signal: NodeJS.Signals): unknown;
}
export type SpawnProcess = (command: string, args: string[], options: {
  cwd: string; env: Record<string, string>; stdio: ['pipe', 'pipe', 'pipe']; detached?: boolean;
}) => ChildProcess;

const READ_ONLY_TOOLS = ['Read', 'Grep', 'Glob'];
/** With a sandbox around the run, agents may also change files and run commands. */
const WRITE_TOOLS = [...READ_ONLY_TOOLS, 'Edit', 'Write', 'Bash'];
const cliNames: Record<string, string> = { claude: 'Claude Code', codex: 'Codex', opencode: 'OpenCode', gh: 'GitHub CLI' };
/** Name of the Zorg MCP server inside Claude Code (`mcp__zorg__*` tools). */
export const MCP_SERVER = 'zorg';
// CLI home/config locations and update switches only; never application secrets or provider keys.
const ENVIRONMENT = ['PATH', 'HOME', 'LANG', 'TMPDIR', 'GIT_TERMINAL_PROMPT', 'CLAUDE_CONFIG_DIR', 'DISABLE_AUTOUPDATER', 'CODEX_HOME', 'GH_CONFIG_DIR', 'GH_NO_UPDATE_NOTIFIER', 'OPENCODE_DISABLE_AUTOUPDATE',
  // The Google Cloud CLI: where its sign-in lives, the Python it runs on, and no questions, update checks or telemetry.
  'CLOUDSDK_CONFIG', 'CLOUDSDK_PYTHON', 'CLOUDSDK_CORE_DISABLE_PROMPTS', 'CLOUDSDK_COMPONENT_MANAGER_DISABLE_UPDATE_CHECK', 'CLOUDSDK_CORE_DISABLE_USAGE_REPORTING'];
const record = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const string = (value: unknown) => typeof value === 'string' ? value : undefined;

/** The workspace tools, in words: what was prepared or run, so the work log is a readable trace. */
function describeWorkspace(tool: string, input: Record<string, unknown> | undefined): string | undefined {
  const action = /env_(up|exec|down|status)$/.exec(tool)?.[1];
  if (!action) return undefined;
  if (action === 'exec') return `Workspace · ${string(input?.command) ?? 'command'}`.slice(0, 200);
  if (action === 'status') return 'Workspace · environments';
  if (action === 'down') return input?.remove === true ? 'Workspace · remove environment' : 'Workspace · stop environment';
  const spec = record(input?.spec);
  const packages = (Array.isArray(spec?.packages) ? spec.packages : []).map((entry) => record(entry)).map((entry) => `${string(entry?.name) ?? '?'}${string(entry?.version) ? ` ${entry!.version}` : ''}`);
  const services = (Array.isArray(spec?.services) ? spec.services : []).map((entry) => string(record(entry)?.name)).filter(Boolean);
  return `Workspace · prepare ${packages.join(', ') || 'environment'}${services.length ? ` + ${services.join(', ')}` : ''}`.slice(0, 200);
}

/** One activity line for a tool call: `Read /path`, `zorg · list_tasks`, `Workspace · npm test`, `Delegate to worker`. */
export function describeTool(name: string, input: Record<string, unknown> | undefined): string {
  const workspace = describeWorkspace(name, input);
  if (workspace) return workspace;
  const mcp = /^mcp__([^_]+(?:_[^_]+)*)__(.+)$/.exec(name);
  if (mcp) return `${mcp[1]} · ${mcp[2]}`;
  if (name === 'Agent' || name === 'Task') return `Delegate to ${string(input?.subagent_type) ?? 'subagent'}`;
  const detail = ['file_path', 'filePath', 'path', 'pattern', 'command', 'query'].map((key) => string(input?.[key])).find(Boolean);
  return (detail ? `${name} ${detail}` : name).slice(0, 200);
}

/** Normalize one stream-json line; unknown or malformed records are ignored. */
export function parseClaudeLine(line: string): ClaudeEvent[] {
  let parsed: unknown;
  try { parsed = JSON.parse(line); } catch { return []; }
  const data = record(parsed);
  if (!data) return [];
  if (data.type === 'system') {
    const ref = string(data.task_id);
    if (data.subtype === 'init' && string(data.session_id)) return [{ kind: 'session', sessionId: data.session_id as string }];
    if (data.subtype === 'task_started' && ref) {
      return [{ kind: 'delegation-started', ref, agentType: string(data.subagent_type) ?? '', description: string(data.description) ?? '' }];
    }
    if (data.subtype === 'task_notification' && ref) {
      return [{ kind: 'delegation-finished', ref, succeeded: data.status === 'completed', summary: string(data.summary) ?? '' }];
    }
    return [];
  }
  if (data.type === 'result') {
    return [{ kind: 'result', isError: data.is_error === true, text: string(data.result) ?? '', costUsd: typeof data.total_cost_usd === 'number' ? data.total_cost_usd : null }];
  }
  if (data.type !== 'assistant') return [];
  const content = record(data.message)?.content;
  if (!Array.isArray(content)) return [];
  const agent = data.parent_tool_use_id ? 'worker' : 'ceo';
  // The CLI reports provider failures (lost connection, overload) as an assistant message of its own making: that is a failure, not something the agent said.
  if (data.isApiErrorMessage === true || record(data.message)?.model === '<synthetic>') {
    const failure = content.map((block) => string(record(block)?.text) ?? '').join(' ').trim();
    return failure ? [{ kind: 'activity', agent, text: failure.slice(0, 200) }] : [];
  }
  return content.flatMap((block): ClaudeEvent[] => {
    const entry = record(block);
    if (entry?.type === 'tool_use' && string(entry.name)) return [{ kind: 'activity', agent, text: describeTool(entry.name as string, record(entry.input)) }];
    if (entry?.type === 'thinking') return [{ kind: 'thinking', agent, text: string(entry.thinking) ?? '' }];
    const text = entry?.type === 'text' ? string(entry.text) : undefined;
    return text?.trim() ? [{ kind: 'text', agent, text }] : [];
  });
}

export function buildClaudeInvocation(input: {
  model: ChatModel; effort?: ChatEffort | null; sessionId: string; resume: boolean; cwd: string; ceoPrompt: string; mcpConfigPath?: string;
  /** The primary agent's subagents, reachable only through delegation; they inherit its model. */
  subagents?: Subagent[];
  deniedPaths?: string[];
  /** Run inside a sandbox that is the security boundary: edit, write and shell tools, no permission prompts. */
  write?: boolean;
}): Invocation {
  const tools = input.write ? WRITE_TOOLS : READ_ONLY_TOOLS;
  const subagents = Object.fromEntries((input.subagents ?? []).map((agent) => [agent.key, { description: agent.description, prompt: agent.prompt, tools, model: 'inherit' }]));
  return {
    command: 'claude',
    cwd: input.cwd,
    args: [
      '-p', '--output-format', 'stream-json', '--verbose', '--model', input.model,
      ...(input.effort ? ['--effort', input.effort] : []),
      ...(input.resume ? ['--resume', input.sessionId] : ['--session-id', input.sessionId]),
      '--tools', ...tools, ...input.subagents?.length ? ['Agent'] : [],
      ...(input.write ? ['--permission-mode', 'bypassPermissions'] : []),
      '--strict-mcp-config', '--setting-sources', '',
      ...(input.mcpConfigPath ? ['--mcp-config', input.mcpConfigPath, '--allowedTools', `mcp__${MCP_SERVER}`] : []),
      // Absolute-path deny rules (`//path/**`) apply to every file-reading tool, for the CEO and its Worker.
      ...(input.deniedPaths?.length ? ['--disallowedTools', ...input.deniedPaths.map((path) => `Read(/${path.replace(/\/+$/, '')}/**)`)] : []),
      ...input.subagents?.length ? ['--agents', JSON.stringify(subagents)] : [],
      '--append-system-prompt', input.ceoPrompt,
    ],
  };
}

/** The CLI never inherits application secrets; only what it needs to find itself and its login. */
export function runnerEnvironment(env: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(ENVIRONMENT.flatMap((key) => env[key] ? [[key, env[key]!]] : []));
}

export function createProcessRunner(options: { spawn?: SpawnProcess; env?: NodeJS.ProcessEnv; timeoutMs?: number } = {}): AgentRunner {
  const spawn = options.spawn ?? (nodeSpawn as unknown as SpawnProcess);
  const env = runnerEnvironment(options.env ?? process.env);
  // No time limit of our own: a long job is the CLI's to end (its own limits, the person's Stop). A limit applies only when a caller asks for one.
  const timeoutMs = options.timeoutMs;
  return {
    run({ invocation, prompt, onEvent, parse = parseClaudeLine, diagnose, signal }) {
      if (signal?.aborted) return Promise.resolve({ exitCode: null, failure: 'Stopped by the user', stopped: true });
      return new Promise<RunOutcome>((resolve) => {
        let failure: string | null = null;
        let buffer = '';
        const child = spawn(invocation.command, invocation.args, { cwd: invocation.cwd, env: { ...env, ...invocation.env }, stdio: ['pipe', 'pipe', 'pipe'], detached: process.platform !== 'win32' });
        let stopped = false;
        let escalation: ReturnType<typeof setTimeout> | undefined;
        const kill = (kind: NodeJS.Signals) => {
          try {
            if (child.pid && process.platform !== 'win32') process.kill(-child.pid, kind);
            else child.kill(kind);
          } catch { /* The process group may already have exited. */ }
        };
        const terminate = () => {
          kill('SIGTERM');
          escalation ??= setTimeout(() => kill('SIGKILL'), 2000);
        };
        const timer = timeoutMs === undefined ? undefined : setTimeout(() => { failure = `${cliNames[invocation.command] ?? invocation.command} run timed out`; terminate(); }, timeoutMs);
        const stop = () => { stopped = true; failure = 'Stopped by the user'; terminate(); };
        if (signal?.aborted) stop(); else signal?.addEventListener('abort', stop, { once: true });
        const flush = (text: string) => { if (!stopped) for (const event of parse(text)) onEvent(event); };
        child.stdout.setEncoding('utf8');
        child.stdout.on('data', (chunk: string) => {
          buffer += chunk;
          const lines = buffer.split('\n');
          buffer = lines.pop()!;
          lines.forEach(flush);
        });
        // Drain stderr so the process cannot block; never persist it (it may echo credentials). Only a diagnosis the adapter extracts
        // from a line (such as an exhausted usage limit) is kept, and it ends the run with that message.
        let logged = '';
        // The tail of stderr stays in memory only to be written to the server log when the process dies abnormally (see 'close').
        let tail = '';
        child.stderr.setEncoding('utf8');
        child.stderr.on('data', (chunk: string) => {
          tail = (tail + chunk).slice(-2000);
          if (!diagnose) return;
          logged += chunk;
          const lines = logged.split('\n');
          logged = lines.pop()!.slice(-4000);
          const message = failure ? undefined : lines.map(diagnose).find(Boolean);
          if (message) { failure = `${cliNames[invocation.command] ?? invocation.command}: ${message}`; terminate(); }
        });
        child.on('error', (error) => {
          clearTimeout(timer);
          clearTimeout(escalation);
          signal?.removeEventListener('abort', stop);
          const name = cliNames[invocation.command] ?? invocation.command;
          resolve({ exitCode: null, failure: error.code === 'ENOENT' ? `${name} CLI is not installed in this runtime` : `${name} could not be started` });
        });
        child.on('close', (code) => {
          clearTimeout(timer);
          clearTimeout(escalation);
          // A CLI may exit on SIGTERM while a delegated child keeps the process group alive.
          if (stopped && child.pid && process.platform !== 'win32') kill('SIGKILL');
          flush(buffer);
          // An abort or crash (exit 134, 137, 139…) says nothing in the chat; the operator can read why in the server log, never in stored data.
          if (code !== null && code > 128 && !stopped && !failure) console.error(`${cliNames[invocation.command] ?? invocation.command} ended abnormally (exit ${code}). Last stderr: ${tail.trim() || '(nothing)'}`);
          signal?.removeEventListener('abort', stop);
          resolve({ exitCode: code, failure: failure ?? (code === 0 ? null : `${cliNames[invocation.command] ?? invocation.command} exited with code ${code}`), ...(stopped ? { stopped } : {}) });
        });
        // A CLI that exits before reading its input makes the write fail (EPIPE); its exit code already tells the run's outcome.
        child.stdin.on('error', () => undefined);
        child.stdin.end(invocation.stdin ?? prompt);
      });
    },
  };
}

const read = (root: string, path: string) => readFile(join(root, path), 'utf8');

export async function loadAgentPrompts(root: string): Promise<{ ceo: string; worker: string }> {
  const ceoFiles = ['agents/ceo/AGENTS.md', 'agents/ceo/SOUL.md', 'agents/ceo/HEARTBEAT.md', 'agents/ceo/TOOLS.md'];
  const ceo = await Promise.all(ceoFiles.map(async (path) => `<!-- ${path} -->\n${await read(root, path)}`));
  const workerFiles = ['agents/worker/AGENTS.md'];
  const worker = await Promise.all(workerFiles.map(async (path) => `<!-- ${path} -->\n${await read(root, path)}`));
  return {
    ceo: [
      '# Zorg session',
      'You are the CEO of the organization in a Zorg chat session. Skills live under `skills/{name}/SKILL.md` and project context under `projects/` relative to the working directory; read them on demand.',
      'Tasks live in Zorg. Use the `zorg` MCP tools (`list_tasks`, `get_task`, `create_task`, `update_task`; `list_repositories`, `get_repository` for read-only GitHub repositories) to read and plan work: a task is a title, a markdown description (Objective plus a Tasks checklist), labels from the organization list (only admins add labels), a project, priority and target date. Keep the checklist current as work progresses. You may move a task through any status when the person asks; closing or cancelling needs a confirmation and a resolution comment.',
      ...ceo,
    ].join('\n\n'),
    worker: worker.join('\n\n'),
  };
}
