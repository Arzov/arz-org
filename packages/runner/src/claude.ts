import { spawn as nodeSpawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import type { ChatModel } from '../../domain/src/chat.ts';

export type ClaudeEvent =
  | { kind: 'session'; sessionId: string }
  | { kind: 'text'; agent: 'ceo' | 'worker'; text: string }
  | { kind: 'delegation-started'; ref: string; agentType: string; description: string }
  | { kind: 'delegation-finished'; ref: string; succeeded: boolean; summary: string }
  | { kind: 'result'; isError: boolean; text: string; costUsd: number | null };

export interface Invocation { command: string; args: string[]; cwd: string }
export interface RunInput { invocation: Invocation; prompt: string; onEvent: (event: ClaudeEvent) => void }
export interface RunOutcome { exitCode: number | null; failure: string | null }
export interface AgentRunner { run(input: RunInput): Promise<RunOutcome> }

interface ChildProcess {
  stdout: Readable;
  stderr: Readable;
  stdin: Writable;
  on(event: 'close', listener: (code: number | null) => void): unknown;
  on(event: 'error', listener: (error: NodeJS.ErrnoException) => void): unknown;
  kill(signal: NodeJS.Signals): unknown;
}
export type SpawnProcess = (command: string, args: string[], options: {
  cwd: string; env: Record<string, string>; stdio: ['pipe', 'pipe', 'pipe'];
}) => ChildProcess;

const READ_ONLY_TOOLS = ['Read', 'Grep', 'Glob'];
/** Name of the Arzov Control MCP server inside Claude Code (`mcp__arzov__*` tools). */
export const MCP_SERVER = 'arzov';
const ENVIRONMENT = ['PATH', 'HOME', 'LANG', 'CLAUDE_CONFIG_DIR', 'TMPDIR', 'DISABLE_AUTOUPDATER'];
const record = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const string = (value: unknown) => typeof value === 'string' ? value : undefined;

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
  return content.flatMap((block) => {
    const text = record(block)?.type === 'text' ? string(record(block)!.text) : undefined;
    return text?.trim() ? [{ kind: 'text' as const, agent, text }] : [];
  });
}

export function buildClaudeInvocation(input: {
  model: ChatModel; sessionId: string; resume: boolean; cwd: string; ceoPrompt: string; workerPrompt: string; mcpConfigPath?: string;
}): Invocation {
  const worker = {
    description: 'Arzov Worker: executes one bounded, read-only package delegated by the CEO and reports evidence.',
    prompt: input.workerPrompt, tools: READ_ONLY_TOOLS, model: 'inherit',
  };
  return {
    command: 'claude',
    cwd: input.cwd,
    args: [
      '-p', '--output-format', 'stream-json', '--verbose', '--model', input.model,
      ...(input.resume ? ['--resume', input.sessionId] : ['--session-id', input.sessionId]),
      '--tools', ...READ_ONLY_TOOLS, 'Agent',
      '--strict-mcp-config', '--setting-sources', '',
      ...(input.mcpConfigPath ? ['--mcp-config', input.mcpConfigPath, '--allowedTools', `mcp__${MCP_SERVER}`] : []),
      '--agents', JSON.stringify({ worker }),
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
  const timeoutMs = options.timeoutMs ?? 15 * 60 * 1000;
  return {
    run({ invocation, prompt, onEvent }) {
      return new Promise((resolve) => {
        let failure: string | null = null;
        let buffer = '';
        const child = spawn(invocation.command, invocation.args, { cwd: invocation.cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
        const timer = setTimeout(() => { failure = 'Claude Code run timed out'; child.kill('SIGTERM'); }, timeoutMs);
        const flush = (text: string) => { for (const event of parseClaudeLine(text)) onEvent(event); };
        child.stdout.setEncoding('utf8');
        child.stdout.on('data', (chunk: string) => {
          buffer += chunk;
          const lines = buffer.split('\n');
          buffer = lines.pop()!;
          lines.forEach(flush);
        });
        // Drain stderr so the process cannot block; never persist it (it may echo credentials).
        child.stderr.resume();
        child.on('error', (error) => {
          clearTimeout(timer);
          resolve({ exitCode: null, failure: error.code === 'ENOENT' ? 'Claude Code CLI is not installed in this runtime' : 'Claude Code could not be started' });
        });
        child.on('close', (code) => {
          clearTimeout(timer);
          flush(buffer);
          resolve({ exitCode: code, failure: failure ?? (code === 0 ? null : `Claude Code exited with code ${code}`) });
        });
        child.stdin.end(prompt);
      });
    },
  };
}

const read = (root: string, path: string) => readFile(join(root, path), 'utf8');

export async function loadAgentPrompts(root: string): Promise<{ ceo: string; worker: string }> {
  const ceoFiles = ['agents/ceo/AGENTS.md', 'agents/ceo/SOUL.md', 'agents/ceo/HEARTBEAT.md', 'agents/ceo/TOOLS.md'];
  const ceo = await Promise.all(ceoFiles.map(async (path) => `<!-- ${path} -->\n${await read(root, path)}`));
  const workerFiles = ['agents/worker/AGENTS.md', 'skills/arzov/arz-str-worker/SKILL.md'];
  const worker = await Promise.all(workerFiles.map(async (path) => `<!-- ${path} -->\n${await read(root, path)}`));
  return {
    ceo: [
      '# Arzov Control session',
      'You are the Arzov CEO in an Arzov Control chat session. Canonical skills live under `skills/arzov/{name}/SKILL.md` and project context under `projects/` relative to the working directory; read them on demand.',
      'Tasks live in Arzov Control. Use the `arzov` MCP tools (`list_tasks`, `get_task`, `create_task`, `update_task`) to read and plan work: a task is a title, a markdown description (Objective plus a Tasks checklist), one `type:*` label, a project (ARZ or STG), an optional department, priority and target date. Keep the checklist current as work progresses. You may move a task up to `in_review`; only a human administrator accepts or cancels it with a resolution comment, so propose that resolution in chat.',
      'You can read files and delegate bounded read-only packages to the `worker` agent, which inherits your harness, model, and account. You cannot edit repository files, run commands, create worktrees, or reach other external services yet; say so when a request needs that.',
      ...ceo,
    ].join('\n\n'),
    worker: worker.join('\n\n'),
  };
}
