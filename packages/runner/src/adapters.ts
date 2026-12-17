import { classifyRunError, type Harness } from '../../domain/src/runtimes.ts';
import { buildClaudeInvocation, describeTool, MCP_SERVER, parseClaudeLine, type ClaudeEvent, type Invocation, type Subagent } from './claude.ts';

export type RuntimeEvent = ClaudeEvent;
/** An attachment staged in this run's workspace; text is already included in the prompt. */
export type PreparedInputAttachment = {
  id: string;
  name: string;
  path: string;
  mime: string;
  kind: 'image' | 'text' | 'file';
  base64?: string;
};
export interface HarnessRunInput {
  model: string;
  effort: string | null;
  /** Runtime session reference: pre-assigned for Claude, reported by the CLI for Codex and OpenCode. */
  sessionRef: string | null;
  resume: boolean;
  cwd: string;
  systemPrompt: string;
  /** The primary agent's subagents (organization agents reporting to it). */
  subagents: Subagent[];
  prompt: string;
  attachments?: PreparedInputAttachment[];
  mcp?: { url: string; token: string; claudeConfigPath?: string };
  /** OpenCode provider keys (provider id → API key), injected into its configuration. */
  providerKeys?: Record<string, string>;
  /** Directories the agent's file tools must not read, such as other people's runtime homes. */
  deniedPaths?: string[];
  /** The run happens inside a sandbox: the agent may change files and run commands. */
  write?: boolean;
}
export interface HarnessAdapter {
  harness: Harness;
  /** True when the app chooses the session id before the first run (Claude `--session-id`). */
  presetSession: boolean;
  invocation(input: HarnessRunInput): Invocation & { env: Record<string, string>; stdin: string };
  parse(line: string): RuntimeEvent[];
  /** A line of the CLI's log output that says the run cannot continue (for example an exhausted usage limit), as a readable message. */
  diagnose?(line: string): string | undefined;
}

const record = (value: unknown): Record<string, unknown> | undefined =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const text = (value: unknown) => typeof value === 'string' ? value : undefined;
function json(line: string) {
  try { return record(JSON.parse(line)); } catch { return undefined; }
}
const failure = (message: string): RuntimeEvent => ({ kind: 'result', isError: true, text: message, costUsd: null });
const MCP_TOKEN_ENV = 'ZORG_MCP_TOKEN';
/** Preferred OpenCode primary name; collisions select an unused suffix, retaining organization subagent keys. */
const PRIMARY = 'zorg-primary';
const NATIVE_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
const nativeImage = (attachment: PreparedInputAttachment) => attachment.kind === 'image' && NATIVE_IMAGE_MIMES.has(attachment.mime);

const claude: HarnessAdapter = {
  harness: 'claude',
  presetSession: true,
  invocation: (input) => {
    const invocation = buildClaudeInvocation({
      model: input.model as never, effort: input.effort as never, sessionId: input.sessionRef!, resume: input.resume, cwd: input.cwd,
      ceoPrompt: input.systemPrompt, subagents: input.subagents, mcpConfigPath: input.mcp?.claudeConfigPath, deniedPaths: input.deniedPaths, write: input.write,
    });
    const images = (input.attachments ?? []).filter(nativeImage).filter((attachment) => attachment.base64);
    if (!images.length) return { ...invocation, env: {}, stdin: input.prompt };
    // Native transport does not guarantee that the selected provider/model supports vision.
    return {
      ...invocation,
      args: [...invocation.args, '--input-format', 'stream-json'],
      env: {},
      stdin: `${JSON.stringify({
        type: 'user',
        session_id: input.sessionRef ?? '', parent_tool_use_id: null,
        message: { role: 'user', content: [
          { type: 'text', text: input.prompt },
          ...images.map((attachment) => ({ type: 'image', source: { type: 'base64', media_type: attachment.mime, data: attachment.base64 } })),
        ] },
      })}\n`,
    };
  },
  parse: parseClaudeLine,
};

/** `codex exec --json`: read-only sandbox, no approvals; each subagent is an agent role whose file the run workspace provides in `.codex/agents`. */
const codex: HarnessAdapter = {
  harness: 'codex',
  presetSession: false,
  invocation: (input) => ({
    command: 'codex',
    cwd: input.cwd,
    args: [
      // Codex's own sandbox would nest inside ours: with write access the outer sandbox is the boundary.
      'exec', '--json', '--skip-git-repo-check', '-C', input.cwd, '-s', input.write ? 'danger-full-access' : 'read-only',
      // Non-interactive and local only: no connector apps, browser or computer use.
      '--disable', 'apps', '--disable', 'browser_use', '--disable', 'computer_use',
      // Each subagent is a declared agent role; its instructions live in the role file written into the run workspace.
      ...input.subagents.flatMap((agent) => ['-c', `agents.${agent.key}.description=${JSON.stringify(agent.description)}`, '-c', `agents.${agent.key}.config_file="${input.cwd}/.codex/agents/${agent.key}.toml"`]),
      ...(input.model === 'default' ? [] : ['-m', input.model]),
      ...(input.effort ? ['-c', `model_reasoning_effort="${input.effort}"`] : []),
      '-c', 'approval_policy="never"', '-c', 'check_for_update_on_startup=false',
      // Concise reasoning summaries feed the collapsible thinking timeline.
      '-c', 'model_reasoning_summary="concise"',
      // A JSON string is a valid TOML basic string, so the instructions never parse as other TOML.
      '-c', `developer_instructions=${JSON.stringify(input.systemPrompt)}`,
      ...(input.mcp ? ['-c', `mcp_servers.${MCP_SERVER}.url="${input.mcp.url}"`, '-c', `mcp_servers.${MCP_SERVER}.bearer_token_env_var="${MCP_TOKEN_ENV}"`,
        // Only the Zorg server is pre-approved; its tools act with the role of the person the agent works for.
        '-c', `mcp_servers.${MCP_SERVER}.default_tools_approval_mode="approve"`] : []),
      ...(input.resume && input.sessionRef ? ['resume', input.sessionRef] : []),
      ...(input.attachments ?? []).filter(nativeImage).flatMap((attachment) => ['--image', attachment.path]),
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
        ? [{ kind: 'delegation-started', ref: item.id as string, agentType: '', description: 'Subagent' }]
        : data.type === 'item.completed' ? [{ kind: 'delegation-finished', ref: item.id as string, succeeded: item.status === 'completed', summary: '' }] : [];
    }
    if (data.type !== 'item.started') return [];
    const activity = item?.type === 'command_execution' ? `Run ${text(item.command) ?? ''}`
      : item?.type === 'mcp_tool_call' ? `${text(item.server) ?? 'mcp'} · ${text(item.tool) ?? 'tool'}`
      : item?.type === 'web_search' ? `Search ${text(item.query) ?? ''}` : undefined;
    return activity ? [{ kind: 'activity', agent: 'ceo', text: activity.trim().slice(0, 200) }] : [];
  },
};

/**
 * OpenCode 2 permissions are rules applied in order, the last match winning, on top of a built-in "allow everything". Zorg denies
 * everything first and allows only what a run needs, so a tool OpenCode adds later is denied until Zorg chooses to allow it.
 * Denied tools are not even offered to the model. Nothing is ever "ask": a non-interactive run has nobody to answer.
 * The run's own MCP server (Zorg's tools) is allowed by its tool prefix; OpenCode reaches MCP tools through its `execute` code
 * runner, which exposes only allowed tools and no filesystem.
 */
const READ = { read: 'allow', glob: 'allow', grep: 'allow', list: 'allow', [`${MCP_SERVER}_*`]: 'allow' } as const;
const READ_ONLY = { '*': 'deny', ...READ } as const;
/** OpenCode's built-in agents (primaries and subagents) that a Zorg run never uses. */
const BUILT_IN_AGENTS = ['build', 'plan', 'general', 'explore'];
/** Inside a sandbox: edits, commands and folders outside the run's own are allowed; questions, the web and the browser still are not. */
const SANDBOXED = { ...READ_ONLY, edit: 'allow', shell: 'allow', external_directory: 'allow' } as const;
/**
 * `opencode run --format json` (OpenCode 2) with CEO and Worker agents supplied through `OPENCODE_CONFIG_CONTENT`. `--standalone` gives
 * each run its own private server instead of the shared background service, so runs never cross people or sandboxes.
 */
const opencode: HarnessAdapter = {
  harness: 'opencode',
  presetSession: false,
  invocation: (input) => {
    const keys = new Set(input.subagents.map((agent) => agent.key));
    let primary = PRIMARY;
    for (let suffix = 1; keys.has(primary); suffix++) primary = `${PRIMARY}-${suffix}`;
    return {
      command: 'opencode',
      cwd: input.cwd,
      args: [
        // The effort is the model's variant, written after `#`.
        'run', '--standalone', '--format', 'json', '--print-logs', '--log-level', 'error', '--thinking', '--agent', primary, '-m', input.effort ? `${input.model}#${input.effort}` : input.model,
        ...(input.resume && input.sessionRef ? ['--session', input.sessionRef] : []),
        ...(input.attachments ?? []).filter((attachment) => nativeImage(attachment) || (attachment.kind === 'file' && attachment.mime === 'application/pdf')).flatMap((attachment) => ['--file', attachment.path]),
        '--', input.prompt,
      ],
      env: {
        TMPDIR: `${input.cwd}/tmp`,
        OPENCODE_CONFIG_CONTENT: JSON.stringify({
          $schema: 'https://opencode.ai/config.json', autoupdate: false, share: 'disabled', permission: input.write ? SANDBOXED : READ_ONLY,
          agent: {
            // OpenCode's own agents are switched off, so delegation can only reach the organization's agents.
            ...Object.fromEntries(BUILT_IN_AGENTS.filter((key) => key !== primary && !keys.has(key)).map((key) => [key, { disable: true }])),
            // The primary may delegate only to its direct subagents, by name; they may not delegate further.
            [primary]: { mode: 'primary', description: 'Zorg primary agent', prompt: input.systemPrompt, permission: { subagent: { '*': 'deny', ...Object.fromEntries([...keys].map((key) => [key, 'allow'])) } } },
            ...Object.fromEntries(input.subagents.map((agent) => [agent.key, { mode: 'subagent', description: agent.description, prompt: agent.prompt, permission: { subagent: 'deny' } }])),
          },
          mcp: input.mcp ? { [MCP_SERVER]: { type: 'remote', url: input.mcp.url, enabled: true, headers: { Authorization: `Bearer ${input.mcp.token}` } } } : {},
          ...input.providerKeys && Object.keys(input.providerKeys).length ? { provider: Object.fromEntries(Object.entries(input.providerKeys).map(([id, apiKey]) => [id, { options: { apiKey } }])) } : {},
        }),
      },
      stdin: '',
    };
  },
  // OpenCode keeps retrying a provider refusal without printing anything, so its error log (stderr) is the only place that says why.
  diagnose(line) {
    const message = /level=ERROR .*error\.error="(?:AI_\w+: )?(?:Failed after \d+ attempts\. Last error: )?([^"]+)"/.exec(line)?.[1];
    return message && classifyRunError(message) ? message.slice(0, 240) : undefined;
  },
  parse(line) {
    const data = json(line);
    if (!data) return [];
    if (data.type === 'error') {
      const error = record(data.error);
      // OpenCode 1 nests the message in `data`; OpenCode 2 puts it on the error itself, with a `type`.
      return [failure(text(record(error?.data)?.message) ?? text(error?.message) ?? text(error?.name) ?? text(error?.type) ?? 'OpenCode run failed')];
    }
    if (data.type === 'step_start') return text(data.sessionID) ? [{ kind: 'session', sessionId: data.sessionID as string }] : [];
    const part = record(data.part);
    if (data.type === 'text') return text(part?.text)?.trim() ? [{ kind: 'text', agent: 'ceo', text: part!.text as string }] : [];
    if (data.type === 'reasoning') return text(part?.text)?.trim() ? [{ kind: 'thinking', agent: 'ceo', text: part!.text as string }] : [];
    if (data.type !== 'tool_use' || !text(part?.tool)) return [];
    const state = record(part!.state);
    // OpenCode 2 delegates with the `subagent` tool: the subagent works in the background and reports to the primary, which then
    // answers; the delegation closes when the run ends (see chat finish).
    if (part!.tool === 'subagent') {
      const input = record(state?.input);
      const ref = text(part!.id) ?? text(part!.callID) ?? text(part!.partID);
      if (!ref) return [];
      if (state?.status === 'error') return [];
      return [{ kind: 'delegation-started', ref, agentType: text(input?.agent) ?? '', description: text(input?.description) ?? '' }];
    }
    if (!text(part!.callID)) return [];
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

const TOOLING: Record<Harness, { read: string; delegate: string }> = {
  claude: { read: 'Read files with Read, Grep and Glob.', delegate: 'with the Agent tool' },
  codex: { read: 'Read files with read-only shell commands (`cat`, `ls`, `rg`, `sed -n`) inside the read-only sandbox; never modify files.', delegate: 'by spawning their agent role' },
  opencode: { read: 'Read files with the read, grep and glob tools.', delegate: 'with the task tool' },
};

const SANDBOX_RULES = [
  'You can run commands and change files in a private sandbox: you see only your own home, this run\'s folder and the system (read-only). `git` and `gh` use the person\'s own GitHub login, so GitHub\'s permissions for them apply to everything you do.',
  'Every change to a repository happens in a worktree, even when nobody else works on it: open one with `worktree_create` (it returns the folder, in your organization\'s workspace under /workspaces) and work there. Your copies under ~/repos are bare (history only), so there is nothing to edit outside a worktree. List who works where with `worktree_list`, and remove yours with `worktree_remove` once the work is pushed. You choose the branch name. If the tool reports a conflict, tell the person you act for and wait for their decision instead of forcing it.',
  'Commits use the person\'s own Git identity (`git_identity_get`); change it with `git_identity_set` only when they ask or agree, for example to the email their organization\'s skills require. You may work in any repository the person can reach on GitHub: registered ones belong to the organization\'s projects, others are work without a project. If GitHub refuses access, tell the person instead of working around it.',
  'To build, run tests or start anything of a repository, use its worktree\'s environment in the workspace, never this sandbox: read the repository to work out what it needs (languages and versions, databases, tools; if its tests rely on Docker, the equivalent services), prepare it with `env_up` (packages from conda-forge, services, setup), then run commands with `env_exec`. Nothing is preinstalled and nothing goes into the repository. If preparing fails, read the error, adjust the spec and call `env_up` again. Stop it with `env_down` when you are done.',
  'How this organization branches, opens pull requests, merges and closes work is defined by the organization\'s skills: read and follow them. Do not invent a workflow of your own.',
].join(' ');

/** Runtime-specific operating rules appended to the agent's own instructions. */
export function runtimeInstructions(harness: Harness, subagents: string[] = [], options: { write?: boolean } = {}): string {
  const delegation = subagents.length
    ? ` Delegate bounded read-only packages to your subagents (${subagents.map((key) => `\`${key}\``).join(', ')}) ${TOOLING[harness].delegate}; they inherit your runtime, model and account.`
    : ' You have no subagents; do the work yourself.';
  return [
    `Runtime: ${harness}. ${TOOLING[harness].read}${delegation}`,
    'The chat is asynchronous: never ask the user questions or wait for confirmation in the middle of a run. Make reasonable assumptions, state them, and finish the turn with your answer.',
    ...options.write ? [SANDBOX_RULES] : ['You cannot edit repository files, create worktrees, commit, or reach other external services yet; say so when a request needs that.'],
  ].join('\n');
}
