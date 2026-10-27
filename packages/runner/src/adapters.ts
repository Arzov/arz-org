import type { Harness } from '../../domain/src/runtimes.ts';
import { buildClaudeInvocation, describeTool, MCP_SERVER, parseClaudeLine, type ClaudeEvent, type Invocation } from './claude.ts';

export type RuntimeEvent = ClaudeEvent;
export interface HarnessRunInput {
  model: string;
  effort: string | null;
  /** Runtime session reference: pre-assigned for Claude, reported by the CLI for Codex and OpenCode. */
  sessionRef: string | null;
  resume: boolean;
  cwd: string;
  systemPrompt: string;
  workerPrompt: string;
  prompt: string;
  mcp?: { url: string; token: string; claudeConfigPath?: string };
  /** Directories the agent's file tools must not read, such as other people's runtime homes. */
  deniedPaths?: string[];
}
export interface HarnessAdapter {
  harness: Harness;
  /** True when the app chooses the session id before the first run (Claude `--session-id`). */
  presetSession: boolean;
  invocation(input: HarnessRunInput): Invocation & { env: Record<string, string>; stdin: string };
  parse(line: string): RuntimeEvent[];
}

const record = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const text = (value: unknown) => typeof value === 'string' ? value : undefined;
function json(line: string) {
  try { return record(JSON.parse(line)); } catch { return undefined; }
}
const failure = (message: string): RuntimeEvent => ({ kind: 'result', isError: true, text: message, costUsd: null });
const MCP_TOKEN_ENV = 'ARZ_MCP_TOKEN';
const WORKER_DESCRIPTION = 'Arzov Worker: executes one bounded, read-only package delegated by the CEO and reports evidence.';

const claude: HarnessAdapter = {
  harness: 'claude',
  presetSession: true,
  invocation: (input) => ({
    ...buildClaudeInvocation({
      model: input.model as never, effort: input.effort as never, sessionId: input.sessionRef!, resume: input.resume, cwd: input.cwd,
      ceoPrompt: input.systemPrompt, workerPrompt: input.workerPrompt, mcpConfigPath: input.mcp?.claudeConfigPath, deniedPaths: input.deniedPaths,
    }),
    env: {}, stdin: input.prompt,
  }),
  parse: parseClaudeLine,
};

/** `codex exec --json`: read-only sandbox, no approvals; the Worker is the `worker` agent role shipped in `.codex/agents`. */
const codex: HarnessAdapter = {
  harness: 'codex',
  presetSession: false,
  invocation: (input) => ({
    command: 'codex',
    cwd: input.cwd,
    args: [
      'exec', '--json', '--skip-git-repo-check', '-C', input.cwd, '-s', 'read-only',
      // Non-interactive and local only: no connector apps, browser or computer use.
      '--disable', 'apps', '--disable', 'browser_use', '--disable', 'computer_use',
      // The Worker is a declared agent role; its instructions live in the shipped role file.
      '-c', `agents.worker.description=${JSON.stringify(WORKER_DESCRIPTION)}`, '-c', `agents.worker.config_file="${input.cwd}/.codex/agents/worker.toml"`,
      ...(input.model === 'default' ? [] : ['-m', input.model]),
      ...(input.effort ? ['-c', `model_reasoning_effort="${input.effort}"`] : []),
      '-c', 'approval_policy="never"', '-c', 'check_for_update_on_startup=false',
      // Concise reasoning summaries feed the collapsible thinking timeline.
      '-c', 'model_reasoning_summary="concise"',
      // A JSON string is a valid TOML basic string, so the instructions never parse as other TOML.
      '-c', `developer_instructions=${JSON.stringify(input.systemPrompt)}`,
      ...(input.mcp ? ['-c', `mcp_servers.${MCP_SERVER}.url="${input.mcp.url}"`, '-c', `mcp_servers.${MCP_SERVER}.bearer_token_env_var="${MCP_TOKEN_ENV}"`,
        // Only the Arzov Control server is pre-approved; its tools already act with collaborator authority.
        '-c', `mcp_servers.${MCP_SERVER}.default_tools_approval_mode="approve"`] : []),
      ...(input.resume && input.sessionRef ? ['resume', input.sessionRef] : []),
      '-',
    ],
    env: input.mcp ? { [MCP_TOKEN_ENV]: input.mcp.token } : {} as Record<string, string>,
    stdin: input.prompt,
  }),
  parse(line) {
    const data = json(line);
    if (!data) return [];
    if (data.type === 'thread.started') return text(data.thread_id) ? [{ kind: 'session', sessionId: data.thread_id as string }] : [];
    if (data.type === 'turn.completed') return [{ kind: 'result', isError: false, text: '', costUsd: null }];
    if (data.type === 'turn.failed') return [failure(text(record(data.error)?.message) ?? 'Codex run failed')];
    if (data.type === 'error') return [failure(text(data.message) ?? 'Codex run failed')];
    const item = record(data.item);
    if (data.type === 'item.completed' && item?.type === 'reasoning' && text(item.text)?.trim()) return [{ kind: 'thinking', agent: 'ceo', text: item.text as string }];
    if (data.type === 'item.completed' && item?.type === 'agent_message' && text(item.text)?.trim()) {
      return [{ kind: 'text', agent: 'ceo', text: item.text as string }];
    }
    // `exec --json` reports a sub-agent through the collaboration `wait` call, not the spawn itself.
    if (item?.type === 'collab_tool_call' && item.tool === 'wait' && text(item.id)) {
      return data.type === 'item.started'
        ? [{ kind: 'delegation-started', ref: item.id as string, agentType: 'worker', description: 'Worker sub-agent' }]
        : data.type === 'item.completed' ? [{ kind: 'delegation-finished', ref: item.id as string, succeeded: item.status === 'completed', summary: '' }] : [];
    }
    if (data.type !== 'item.started') return [];
    const activity = item?.type === 'command_execution' ? `Run ${text(item.command) ?? ''}`
      : item?.type === 'mcp_tool_call' ? `${text(item.server) ?? 'mcp'} · ${text(item.tool) ?? 'tool'}`
      : item?.type === 'web_search' ? `Search ${text(item.query) ?? ''}` : undefined;
    return activity ? [{ kind: 'activity', agent: 'ceo', text: activity.trim().slice(0, 200) }] : [];
  },
};

const READ_ONLY = { write: false, edit: false, bash: false, patch: false, webfetch: false };
/** Every permission that could otherwise pause a run for a human decision is denied. */
const NON_INTERACTIVE = { edit: 'deny', bash: 'deny', webfetch: 'deny', question: 'deny', external_directory: 'deny', doom_loop: 'deny' };
/** `opencode run --format json` with CEO and Worker agents supplied through `OPENCODE_CONFIG_CONTENT`. */
const opencode: HarnessAdapter = {
  harness: 'opencode',
  presetSession: false,
  invocation: (input) => ({
    command: 'opencode',
    cwd: input.cwd,
    args: [
      'run', '--format', 'json', '--thinking', '--agent', 'ceo', '-m', input.model,
      ...(input.effort ? ['--variant', input.effort] : []),
      ...(input.resume && input.sessionRef ? ['--session', input.sessionRef] : []),
      '--', input.prompt,
    ],
    env: {
      OPENCODE_CONFIG_CONTENT: JSON.stringify({
        $schema: 'https://opencode.ai/config.json', autoupdate: false, share: 'disabled', permission: NON_INTERACTIVE,
        agent: {
          ceo: { mode: 'primary', description: 'Arzov CEO', prompt: input.systemPrompt, tools: READ_ONLY },
          worker: {
            mode: 'subagent', description: WORKER_DESCRIPTION,
            prompt: input.workerPrompt, tools: { ...READ_ONLY, task: false },
          },
        },
        mcp: input.mcp ? { [MCP_SERVER]: { type: 'remote', url: input.mcp.url, enabled: true, headers: { Authorization: `Bearer ${input.mcp.token}` } } } : {},
      }),
    },
    stdin: '',
  }),
  parse(line) {
    const data = json(line);
    if (!data) return [];
    if (data.type === 'error') {
      const error = record(data.error);
      return [failure(text(record(error?.data)?.message) ?? text(error?.name) ?? 'OpenCode run failed')];
    }
    if (data.type === 'step_start') return text(data.sessionID) ? [{ kind: 'session', sessionId: data.sessionID as string }] : [];
    const part = record(data.part);
    if (data.type === 'text') return text(part?.text)?.trim() ? [{ kind: 'text', agent: 'ceo', text: part!.text as string }] : [];
    if (data.type === 'reasoning') return text(part?.text)?.trim() ? [{ kind: 'thinking', agent: 'ceo', text: part!.text as string }] : [];
    if (data.type !== 'tool_use' || !text(part?.tool) || !text(part!.callID)) return [];
    const state = record(part!.state);
    if (part!.tool !== 'task') return [{ kind: 'activity', agent: 'ceo', text: describeTool(part!.tool as string, record(state?.input)) }];
    const input = record(state?.input);
    const ref = part!.callID as string;
    const started: RuntimeEvent = { kind: 'delegation-started', ref, agentType: text(input?.subagent_type) ?? '', description: text(input?.description) ?? '' };
    if (state?.status !== 'completed' && state?.status !== 'error') return [started];
    const result = /<task_result>\s*([\s\S]*?)\s*<\/task_result>/.exec(text(state.output) ?? '')?.[1] ?? '';
    return [
      started,
      ...(result ? [{ kind: 'text' as const, agent: 'worker' as const, text: result }] : []),
      { kind: 'delegation-finished', ref, succeeded: state.status === 'completed', summary: result },
    ];
  },
};

export const adapters: Record<Harness, HarnessAdapter> = { claude, codex, opencode };

const TOOLING: Record<Harness, string> = {
  claude: 'Read files with Read, Grep and Glob. Delegate bounded read-only packages to the `worker` subagent with the Agent tool.',
  codex: 'Read files with read-only shell commands (`cat`, `ls`, `rg`, `sed -n`) inside the read-only sandbox; never modify files. Delegate bounded read-only packages by spawning the `worker` agent role.',
  opencode: 'Read files with the read, grep and glob tools. Delegate bounded read-only packages to the `worker` subagent with the task tool.',
};

/** Runtime-specific operating rules appended to the agent's own instructions. */
export function runtimeInstructions(harness: Harness): string {
  return [
    `Runtime: ${harness}. ${TOOLING[harness]} The worker inherits your runtime, model and account.`,
    'The chat is asynchronous: never ask the user questions or wait for confirmation in the middle of a run. Make reasonable assumptions, state them, and finish the turn with your answer.',
    'You cannot edit repository files, create worktrees, commit, or reach other external services yet; say so when a request needs that.',
  ].join('\n');
}
