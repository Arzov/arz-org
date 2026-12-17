import { describe, expect, it } from 'vitest';
import { HARNESS_EFFORTS, isValidEffort, isValidModel } from '../../packages/domain/src/runtimes.ts';
import { adapters, runtimeInstructions } from '../../packages/runner/src/adapters.ts';

const base = { cwd: '/app', systemPrompt: 'CEO rules', subagents: [{ key: 'worker', description: 'Worker', prompt: 'Worker rules' }], prompt: 'Message from a@b.c:\nHi', mcp: { url: 'http://127.0.0.1:3000/api/mcp', token: 'run-token' } };

describe('runtime model and effort validation', () => {
  it('validates models and efforts per harness', () => {
    expect(isValidModel('claude', 'opus')).toBe(true);
    expect(isValidModel('claude', 'gpt-6')).toBe(false);
    expect(isValidModel('codex', 'default')).toBe(true);
    expect(isValidModel('codex', 'gpt-6-astra')).toBe(true);
    expect(isValidModel('codex', 'bad model')).toBe(false);
    expect(isValidModel('opencode', 'opencode/big-pickle')).toBe(true);
    expect(isValidModel('opencode', 'big-pickle')).toBe(false);
    expect(isValidEffort('codex', 'ultra')).toBe(true);
    expect(isValidEffort('claude', 'ultra')).toBe(false);
    expect(isValidEffort('opencode', null)).toBe(true);
    expect(HARNESS_EFFORTS.opencode).toContain('minimal');
  });
});

describe('Codex adapter', () => {
  const codex = adapters.codex;
  it('runs codex exec read-only with JSON events, instructions, effort, MCP bearer env and the prompt on stdin', () => {
    const first = codex.invocation({ ...base, model: 'gpt-6-astra', effort: 'high', sessionRef: null, resume: false });
    expect(first.command).toBe('codex');
    expect(first.args.slice(0, 2)).toEqual(['exec', '--json']);
    expect(first.args).toEqual(expect.arrayContaining(['--skip-git-repo-check', '-C', '/app', '-s', 'read-only', '-m', 'gpt-6-astra']));
    expect(first.args).toEqual(expect.arrayContaining(['-c', 'model_reasoning_effort="high"', '-c', 'approval_policy="never"']));
    expect(first.args).toEqual(expect.arrayContaining(['--disable', 'apps', '--disable', 'browser_use', '--disable', 'computer_use']));
    expect(first.args).toEqual(expect.arrayContaining(['-c', 'agents.worker.config_file="/app/.codex/agents/worker.toml"']));
    expect(first.args.some((arg) => arg.startsWith('agents.worker.description='))).toBe(true);
    expect(first.args).toContain(`developer_instructions=${JSON.stringify('CEO rules')}`);
    expect(first.args).toContain('mcp_servers.zorg.url="http://127.0.0.1:3000/api/mcp"');
    expect(first.args).toContain('mcp_servers.zorg.bearer_token_env_var="ZORG_MCP_TOKEN"');
    // Without pre-approval, `approval_policy=never` makes Codex refuse every MCP call (observed live).
    expect(first.args).toContain('mcp_servers.zorg.default_tools_approval_mode="approve"');
    expect(first.args.join(' ')).not.toContain('run-token');
    expect(first.env).toEqual({ ZORG_MCP_TOKEN: 'run-token' });
    expect(first.args.at(-1)).toBe('-');
    expect(first.stdin).toBe(base.prompt);
    expect(first.args).not.toContain('resume');
    const resumed = codex.invocation({ ...base, model: 'default', effort: null, sessionRef: 'thread-1', resume: true, mcp: undefined });
    expect(resumed.args.slice(-3)).toEqual(['resume', 'thread-1', '-']);
    expect(resumed.args).not.toContain('-m');
    expect(resumed.args.join(' ')).not.toContain('model_reasoning_effort');
    expect(resumed.args.join(' ')).not.toContain('mcp_servers');
    expect(resumed.env).toEqual({});
  });

  it('parses codex exec JSONL into session, messages and failures', () => {
    const lines = [
      { type: 'thread.started', thread_id: 'thread-1' },
      { type: 'turn.started' },
      { type: 'item.completed', item: { id: 'i1', type: 'reasoning', text: 'thinking' } },
      { type: 'item.completed', item: { id: 'i2', type: 'agent_message', text: 'Here is the plan.' } },
      { type: 'item.completed', item: { id: 'i3', type: 'agent_message', text: '  ' } },
      { type: 'turn.completed', usage: { input_tokens: 1 } },
    ].flatMap((line) => codex.parse(JSON.stringify(line)));
    expect(lines).toEqual([
      { kind: 'session', sessionId: 'thread-1' },
      { kind: 'thinking', agent: 'ceo', text: 'thinking' },
      { kind: 'text', agent: 'ceo', text: 'Here is the plan.' },
      { kind: 'result', isError: false, text: '', costUsd: null },
    ]);
    expect(codex.parse(JSON.stringify({ type: 'turn.failed', error: { message: 'Not signed in' } }))).toEqual([{ kind: 'result', isError: true, text: 'Not signed in', costUsd: null }]);
    expect(codex.parse(JSON.stringify({ type: 'error', message: 'stream disconnected' }))).toEqual([{ kind: 'result', isError: true, text: 'stream disconnected', costUsd: null }]);
    expect(codex.parse(JSON.stringify({ type: 'turn.failed' }))).toEqual([{ kind: 'result', isError: true, text: 'Codex run failed', costUsd: null }]);
    for (const line of ['nope', '{}', '{"type":"item.completed"}', '{"type":"thread.started"}']) expect(codex.parse(line)).toEqual([]);
  });
});

describe('OpenCode adapter', () => {
  const opencode = adapters.opencode;
  it('turns OpenCode provider-limit logs into a readable failure and ignores anything else', () => {
    const log = (message: string) => `timestamp=2026-10-28T04:26:40.440Z level=ERROR run=e53d5fc1 message="stream error" providerID=opencode modelID=x agent=zorg-primary mode=primary error.error="${message}"`;
    const limit = 'Free usage limit reached. Free models work in OpenCode (https://opencode.ai); subscribe to OpenCode Go to keep going: https://opencode.ai/go';
    expect(opencode.diagnose!(log(`AI_APICallError: ${limit}`))).toBe(limit);
    expect(opencode.diagnose!(log(`AI_RetryError: Failed after 3 attempts. Last error: ${limit}`))).toBe(limit);
    expect(opencode.diagnose!(log('AI_APICallError: Invalid API key'))).toBe('Invalid API key');
    expect(opencode.diagnose!(log(`AI_APICallError: ${'quota exceeded '.repeat(40)}`))).toHaveLength(240);
    // Momentary provider errors are the CLI's to retry; unrelated lines and non-errors are ignored.
    expect(opencode.diagnose!(log('AI_APICallError: Unexpected server error'))).toBeUndefined();
    expect(opencode.diagnose!('timestamp=x level=INFO message=ok')).toBeUndefined();
    expect(opencode.diagnose!('level=ERROR message="stream error"')).toBeUndefined();
    expect(opencode.invocation({ ...base, subagents: [], model: 'opencode/big-pickle', effort: null, sessionRef: null, resume: false }).args).toEqual(expect.arrayContaining(['--print-logs', '--log-level', 'error']));
  });

  it('keeps a distinct primary configuration when subagent keys resemble the internal primary name', () => {
    const subagents = ['zorg-primary', 'zorg-primary-1'].map(key => ({ key, description: key, prompt: `${key} instructions` }));
    const invocation = opencode.invocation({ ...base, subagents, model: 'opencode/big-pickle', effort: null, sessionRef: null, resume: false });
    const config = JSON.parse(invocation.env.OPENCODE_CONFIG_CONTENT!);
    const selected = invocation.args[invocation.args.indexOf('--agent') + 1]!;
    expect(subagents.map(agent => agent.key)).not.toContain(selected);
    expect(config.agent[selected]).toMatchObject({ mode: 'primary', prompt: 'CEO rules' });
    for (const agent of subagents) expect(config.agent[agent.key]).toMatchObject({ mode: 'subagent', prompt: agent.prompt, permission: { subagent: 'deny' } });
  });
  // Shapes captured from a real `opencode run --format json` (1.19.0) with a `worker` subagent.
  const session = 'ses_parent';
  const events = [
    { type: 'step_start', sessionID: session, part: { type: 'step-start' } },
    { type: 'text', sessionID: session, part: { type: 'text', text: "I'll delegate this to the worker subagent." } },
    { type: 'tool_use', sessionID: session, part: { type: 'tool', tool: 'task', callID: 'call_1', state: { status: 'completed', input: { description: 'Reply with PONG', prompt: 'Reply with PONG', subagent_type: 'worker' }, output: '<task id="ses_child" state="completed">\n<task_result>\nPONG\n</task_result>\n</task>', metadata: { parentSessionId: session, sessionId: 'ses_child', model: { modelID: 'big-pickle', providerID: 'opencode' } } } } },
    { type: 'step_finish', sessionID: session, part: { type: 'step-finish', reason: 'tool-calls' } },
    { type: 'step_start', sessionID: session, part: { type: 'step-start' } },
    { type: 'text', sessionID: session, part: { type: 'text', text: 'It said: PONG' } },
    { type: 'step_finish', sessionID: session, part: { type: 'step-finish', reason: 'stop' } },
  ];

  it('runs OpenCode 2 on a private server with a config-defined read-only CEO and worker, MCP header, variant and session', () => {
    const first = opencode.invocation({ ...base, model: 'opencode/big-pickle', effort: 'high', sessionRef: null, resume: false });
    expect(first.command).toBe('opencode');
    // --standalone: a private server per run, never the background service shared across homes; the effort is the model's variant.
    expect(first.args).toEqual(['run', '--standalone', '--format', 'json', '--print-logs', '--log-level', 'error', '--thinking', '--agent', 'zorg-primary', '-m', 'opencode/big-pickle#high', '--', base.prompt]);
    expect(first.stdin).toBe('');
    // OpenCode unpacks a native library into its temp directory on every run: that is the run's own throwaway folder, not the shared /tmp.
    expect(first.env.TMPDIR).toBe('/app/tmp');
    const config = JSON.parse(first.env.OPENCODE_CONFIG_CONTENT!);
    expect(config.autoupdate).toBe(false);
    expect(config.share).toBe('disabled');
    // Deny by default, then only reading and Zorg's own MCP tools: a tool OpenCode adds later stays denied.
    expect(config.permission).toEqual({ '*': 'deny', read: 'allow', glob: 'allow', grep: 'allow', list: 'allow', 'zorg_*': 'allow' });
    // The primary delegates only to its own subagents, by name; subagents may not delegate; OpenCode's own agents are off.
    expect(config.agent['zorg-primary']).toMatchObject({ mode: 'primary', prompt: 'CEO rules', permission: { subagent: { '*': 'deny', worker: 'allow' } } });
    expect(config.agent.worker).toMatchObject({ mode: 'subagent', prompt: 'Worker rules', permission: { subagent: 'deny' } });
    for (const builtIn of ['build', 'plan', 'general', 'explore']) expect(config.agent[builtIn]).toEqual({ disable: true });
    expect(config.provider).toBeUndefined();
    // Inside the sandbox edits, commands and outside folders are allowed too; the web and questions still are not.
    const sandboxed = JSON.parse(opencode.invocation({ ...base, model: 'opencode/big-pickle', effort: null, sessionRef: null, resume: false, write: true }).env.OPENCODE_CONFIG_CONTENT!);
    expect(sandboxed.permission).toEqual({ '*': 'deny', read: 'allow', glob: 'allow', grep: 'allow', list: 'allow', 'zorg_*': 'allow', edit: 'allow', shell: 'allow', external_directory: 'allow' });
    // OpenCode 2 reads no key file: the sender's keys arrive as provider options.
    const keyed = JSON.parse(opencode.invocation({ ...base, model: 'opencode-go/x', effort: null, sessionRef: null, resume: false, providerKeys: { 'opencode-go': 'sk-synthetic' } }).env.OPENCODE_CONFIG_CONTENT!);
    expect(keyed.provider).toEqual({ 'opencode-go': { options: { apiKey: 'sk-synthetic' } } });
    expect(config.mcp.zorg).toEqual({ type: 'remote', url: base.mcp.url, enabled: true, headers: { Authorization: 'Bearer run-token' } });
    const resumed = opencode.invocation({ ...base, model: 'openai/gpt-4.1', effort: null, sessionRef: session, resume: true, mcp: undefined });
    expect(resumed.args).toEqual(['run', '--standalone', '--format', 'json', '--print-logs', '--log-level', 'error', '--thinking', '--agent', 'zorg-primary', '-m', 'openai/gpt-4.1', '--session', session, '--', base.prompt]);
    expect(JSON.parse(resumed.env.OPENCODE_CONFIG_CONTENT!).mcp).toEqual({});
  });

  it('parses the real event stream into session, text, worker delegation and errors', () => {
    expect(events.flatMap((event) => opencode.parse(JSON.stringify(event)))).toEqual([
      { kind: 'session', sessionId: session },
      { kind: 'text', agent: 'ceo', text: "I'll delegate this to the worker subagent." },
      { kind: 'delegation-started', ref: 'call_1', agentType: 'worker', description: 'Reply with PONG' },
      { kind: 'text', agent: 'worker', text: 'PONG' },
      { kind: 'delegation-finished', ref: 'call_1', succeeded: true, summary: 'PONG' },
      { kind: 'session', sessionId: session },
      { kind: 'text', agent: 'ceo', text: 'It said: PONG' },
    ]);
    const failed = { type: 'tool_use', sessionID: session, part: { type: 'tool', tool: 'task', callID: 'call_2', state: { status: 'error', input: { subagent_type: 'worker' }, error: 'boom' } } };
    expect(opencode.parse(JSON.stringify(failed))).toEqual([
      { kind: 'delegation-started', ref: 'call_2', agentType: 'worker', description: '' },
      { kind: 'delegation-finished', ref: 'call_2', succeeded: false, summary: '' },
    ]);
    const running = { ...failed, part: { ...failed.part, state: { status: 'running', input: { subagent_type: 'worker', description: 'Long' } } } };
    expect(opencode.parse(JSON.stringify(running))).toEqual([{ kind: 'delegation-started', ref: 'call_2', agentType: 'worker', description: 'Long' }]);
    const error = { type: 'error', sessionID: session, error: { name: 'APIError', data: { message: 'Model is unavailable.' } } };
    expect(opencode.parse(JSON.stringify(error))).toEqual([{ kind: 'result', isError: true, text: 'Model is unavailable.', costUsd: null }]);
    expect(opencode.parse(JSON.stringify({ type: 'error', error: { name: 'ProviderAuthError' } }))).toEqual([{ kind: 'result', isError: true, text: 'ProviderAuthError', costUsd: null }]);
    const otherTool = { type: 'tool_use', sessionID: session, part: { type: 'tool', tool: 'read', callID: 'c', state: { status: 'completed' } } };
    expect(opencode.parse(JSON.stringify(otherTool))).toEqual([{ kind: 'activity', agent: 'ceo', text: 'read' }]);
    // OpenCode 2 (2.5.1, captured): delegation is the `subagent` tool, working in the background; errors carry `type` and `message`.
    const background = { type: 'tool_use', sessionID: session, part: { partID: 'prt_1', type: 'tool', id: 'tool-1', tool: 'subagent', state: { status: 'completed', input: { agent: 'worker', description: 'Ask worker PONG', prompt: 'Reply PONG' }, output: 'The subagent is working in the background (sessionID: ses_child).' } } };
    expect(opencode.parse(JSON.stringify(background))).toEqual([{ kind: 'delegation-started', ref: 'tool-1', agentType: 'worker', description: 'Ask worker PONG' }]);
    expect(opencode.parse(JSON.stringify({ ...background, part: { ...background.part, id: undefined, callID: undefined } }))).toEqual([{ kind: 'delegation-started', ref: 'prt_1', agentType: 'worker', description: 'Ask worker PONG' }]);
    expect(opencode.parse(JSON.stringify({ ...background, part: { ...background.part, state: { status: 'error', input: { agent: 'general' }, output: 'Unknown agent: general' } } }))).toEqual([]);
    expect(opencode.parse(JSON.stringify({ ...background, part: { tool: 'subagent', state: { status: 'completed' } } }))).toEqual([]);
    expect(opencode.parse(JSON.stringify({ type: 'error', error: { type: 'provider.no-route', message: 'Variant unavailable for opencode/big-pickle: high' } }))).toEqual([{ kind: 'result', isError: true, text: 'Variant unavailable for opencode/big-pickle: high', costUsd: null }]);
    expect(opencode.parse(JSON.stringify({ type: 'error', error: { type: 'provider.no-route' } }))).toEqual([{ kind: 'result', isError: true, text: 'provider.no-route', costUsd: null }]);
    for (const line of ['x', '{}', JSON.stringify({ type: 'text', part: { text: ' ' } }), JSON.stringify({ type: 'step_start' }), JSON.stringify({ type: 'tool_use', part: { tool: 'read' } })]) expect(opencode.parse(line)).toEqual([]);
  });
});

describe('Claude adapter through the shared interface', () => {
  it('pre-assigns its session id and keeps the prompt on stdin', () => {
    const invocation = adapters.claude.invocation({ ...base, model: 'opus', effort: 'max', sessionRef: 'uuid-1', resume: false, mcp: { ...base.mcp, claudeConfigPath: '/tmp/aur-mcp.json' } });
    expect(invocation.args).toEqual(expect.arrayContaining(['--session-id', 'uuid-1', '--effort', 'max', '--mcp-config', '/tmp/aur-mcp.json']));
    expect(invocation.stdin).toBe(base.prompt);
    expect(invocation.env).toEqual({});
    expect(adapters.claude.presetSession).toBe(true);
    expect(adapters.codex.presetSession).toBe(false);
  });
});

describe('runtime-specific instructions', () => {
  it('tell each CLI how to read and delegate, and forbid pausing for human input', () => {
    expect(runtimeInstructions('codex')).toMatch(/read-only shell commands/);
    expect(runtimeInstructions('codex', ['worker'])).toMatch(/subagents \(`worker`\) by spawning their agent role/);
    expect(runtimeInstructions('claude', ['worker', 'designer'])).toMatch(/`worker`, `designer`\) with the Agent tool/);
    expect(runtimeInstructions('codex')).toMatch(/You have no subagents/);
    expect(runtimeInstructions('claude')).toMatch(/Read, Grep and Glob/);
    expect(runtimeInstructions('opencode', ['worker'])).toMatch(/task tool/);
    for (const harness of ['claude', 'codex', 'opencode'] as const) expect(runtimeInstructions(harness)).toMatch(/never ask the user questions or wait for confirmation/);
  });
});

describe('activity and failure classification', () => {
  it('turns tool use into human-readable activity for each runtime', () => {
    const claude = adapters.claude.parse(JSON.stringify({ type: 'assistant', parent_tool_use_id: null, message: { content: [
      { type: 'tool_use', name: 'Read', input: { file_path: '/app/projects/registry.yaml' } },
      { type: 'tool_use', name: 'mcp__zorg__list_tasks', input: {} },
      { type: 'tool_use', name: 'Grep', input: { pattern: 'worker' } },
    ] } }));
    expect(claude).toEqual([
      { kind: 'activity', agent: 'ceo', text: 'Read /app/projects/registry.yaml' },
      { kind: 'activity', agent: 'ceo', text: 'zorg · list_tasks' },
      { kind: 'activity', agent: 'ceo', text: 'Grep worker' },
    ]);
    expect(adapters.claude.parse(JSON.stringify({ type: 'assistant', parent_tool_use_id: 'toolu_1', message: { content: [{ type: 'tool_use', name: 'Glob', input: { pattern: '**/*.md' } }] } })))
      .toEqual([{ kind: 'activity', agent: 'worker', text: 'Glob **/*.md' }]);
    // Shapes captured from codex 0.162.1 `exec --json`.
    const codex = [
      { type: 'item.started', item: { id: 'i1', type: 'command_execution', command: "bash -lc 'cat projects/registry.yaml'", status: 'in_progress' } },
      { type: 'item.started', item: { id: 'i2', type: 'mcp_tool_call', server: 'zorg', tool: 'list_tasks', status: 'in_progress' } },
      { type: 'item.started', item: { id: 'i3', type: 'collab_tool_call', tool: 'wait', receiver_thread_ids: [], status: 'in_progress' } },
      { type: 'item.completed', item: { id: 'i3', type: 'collab_tool_call', tool: 'wait', receiver_thread_ids: [], status: 'completed' } },
      { type: 'item.started', item: { id: 'i4', type: 'web_search', query: 'aurora' } },
    ].flatMap((event) => adapters.codex.parse(JSON.stringify(event)));
    expect(codex).toEqual([
      { kind: 'activity', agent: 'ceo', text: "Run bash -lc 'cat projects/registry.yaml'" },
      { kind: 'activity', agent: 'ceo', text: 'zorg · list_tasks' },
      { kind: 'delegation-started', ref: 'i3', agentType: '', description: 'Subagent' },
      { kind: 'delegation-finished', ref: 'i3', succeeded: true, summary: '' },
      { kind: 'activity', agent: 'ceo', text: 'Search aurora' },
    ]);
    const opencode = adapters.opencode.parse(JSON.stringify({ type: 'tool_use', sessionID: 's', part: { type: 'tool', tool: 'read', callID: 'c', state: { status: 'completed', input: { filePath: '/app/README.md' } } } }));
    expect(opencode).toEqual([{ kind: 'activity', agent: 'ceo', text: 'read /app/README.md' }]);
    expect(adapters.opencode.parse(JSON.stringify({ type: 'tool_use', sessionID: 's', part: { type: 'tool', tool: 'zorg_list_tasks', callID: 'c2', state: { status: 'running', input: {} } } })))
      .toEqual([{ kind: 'activity', agent: 'ceo', text: 'zorg_list_tasks' }]);
  });

  it('classifies usage limits, missing credits and authentication failures', async () => {
    const { classifyRunError } = await import('../../packages/domain/src/runtimes.ts');
    for (const text of ["You've hit your usage limit. Try again at 5:00 PM.", 'Claude AI usage limit reached|1793070000', 'Rate limit exceeded (429)', 'Insufficient balance: add credits to continue', 'You have run out of credits', 'quota exceeded']) {
      expect(classifyRunError(text)).toBe('limit');
    }
    for (const text of ['Not logged in · Please run /login', 'Not signed in', '401 Unauthorized', 'Invalid API key', 'Upstream request failed: Invalid credential']) expect(classifyRunError(text)).toBe('auth');
    expect(classifyRunError('Model is unavailable.')).toBeNull();
    expect(classifyRunError(null)).toBeNull();
  });
});

describe('codex activity fallbacks', () => {
  it('labels incomplete command, tool and search items and ignores other events', () => {
    const parse = (item: object, type = 'item.started') => adapters.codex.parse(JSON.stringify({ type, item }));
    expect(parse({ id: 'a', type: 'command_execution' })).toEqual([{ kind: 'activity', agent: 'ceo', text: 'Run' }]);
    expect(parse({ id: 'b', type: 'mcp_tool_call' })).toEqual([{ kind: 'activity', agent: 'ceo', text: 'mcp · tool' }]);
    expect(parse({ id: 'c', type: 'web_search' })).toEqual([{ kind: 'activity', agent: 'ceo', text: 'Search' }]);
    expect(parse({ id: 'd', type: 'reasoning' })).toEqual([]);
    expect(parse({ id: 'e', type: 'collab_tool_call', tool: 'wait', status: 'failed' }, 'item.completed')).toEqual([{ kind: 'delegation-finished', ref: 'e', succeeded: false, summary: '' }]);
    expect(parse({ id: 'f', type: 'collab_tool_call', tool: 'wait' }, 'item.updated')).toEqual([]);
    expect(parse({ id: 'g', type: 'command_execution' }, 'item.completed')).toEqual([]);
  });
});

describe('thinking and delegation timeline events', () => {
  it('reports provider thinking for each runtime', () => {
    // Claude Code emits thinking blocks; their content may be withheld by the provider (observed: empty text).
    expect(adapters.claude.parse(JSON.stringify({ type: 'assistant', parent_tool_use_id: null, message: { content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '0.625' }] } })))
      .toEqual([{ kind: 'thinking', agent: 'ceo', text: '' }, { kind: 'text', agent: 'ceo', text: '0.625' }]);
    expect(adapters.claude.parse(JSON.stringify({ type: 'assistant', parent_tool_use_id: 'toolu_1', message: { content: [{ type: 'thinking', thinking: 'Check the file first.' }] } })))
      .toEqual([{ kind: 'thinking', agent: 'worker', text: 'Check the file first.' }]);
    // Codex reasoning summaries arrive as `reasoning` items with model_reasoning_summary enabled.
    expect(adapters.codex.parse(JSON.stringify({ type: 'item.completed', item: { id: 'r', type: 'reasoning', text: '**Checking number factorization**' } })))
      .toEqual([{ kind: 'thinking', agent: 'ceo', text: '**Checking number factorization**' }]);
    // OpenCode `--thinking` emits `reasoning` parts.
    expect(adapters.opencode.parse(JSON.stringify({ type: 'reasoning', sessionID: 's', part: { type: 'reasoning', text: '1001 = 7*11*13' } })))
      .toEqual([{ kind: 'thinking', agent: 'ceo', text: '1001 = 7*11*13' }]);
  });

  it('asks Codex and OpenCode to expose their reasoning', () => {
    const base2 = { ...base, model: 'opencode/big-pickle', effort: null, sessionRef: null, resume: false };
    expect(adapters.codex.invocation({ ...base2, model: 'default' }).args).toEqual(expect.arrayContaining(['-c', 'model_reasoning_summary="concise"']));
    expect(adapters.opencode.invocation(base2).args).toContain('--thinking');
  });
});

describe('agents that can run commands and change files, only inside a sandbox', () => {
  const run = { ...base, model: 'opus', effort: null, sessionRef: 'ses_1', resume: false };
  it('keeps every runtime read-only unless the sandbox mode is switched on', () => {
    const args = adapters.claude.invocation(run).args;
    expect(args).toEqual(expect.arrayContaining(['--tools', 'Read', 'Grep', 'Glob']));
    expect(args).not.toContain('Bash');
    expect(args).not.toContain('--permission-mode');
    expect(adapters.codex.invocation({ ...run, model: 'default' }).args).toEqual(expect.arrayContaining(['-s', 'read-only']));
    const config = JSON.parse(adapters.opencode.invocation(run).env.OPENCODE_CONFIG_CONTENT!);
    expect(config.permission).toMatchObject({ edit: 'deny', bash: 'deny' });
  });

  it('gives Claude Code edit, write and shell tools, for the subagents too, with permission checks left to the sandbox', () => {
    const invocation = adapters.claude.invocation({ ...run, write: true });
    const tools = invocation.args.slice(invocation.args.indexOf('--tools') + 1, invocation.args.indexOf('--strict-mcp-config'));
    expect(tools).toEqual(expect.arrayContaining(['Read', 'Grep', 'Glob', 'Edit', 'Write', 'Bash', 'Agent']));
    expect(invocation.args[invocation.args.indexOf('--permission-mode') + 1]).toBe('bypassPermissions');
    const agents = JSON.parse(invocation.args[invocation.args.indexOf('--agents') + 1]!);
    expect(agents.worker.tools).toEqual(expect.arrayContaining(['Edit', 'Write', 'Bash']));
  });

  it('lets Codex write anywhere it can reach, because the sandbox around it is the boundary', () => {
    const args = adapters.codex.invocation({ ...run, model: 'default', write: true }).args;
    expect(args[args.indexOf('-s') + 1]).toBe('danger-full-access');
  });

  it('lets OpenCode edit, run commands and work in folders outside its own, still without questions or web fetches', () => {
    const config = JSON.parse(adapters.opencode.invocation({ ...run, write: true }).env.OPENCODE_CONFIG_CONTENT!);
    expect(config.permission).toMatchObject({ edit: 'allow', bash: 'allow', external_directory: 'allow', question: 'deny', webfetch: 'deny' });
    expect(config.agent['zorg-primary'].tools).toEqual({ webfetch: false });
    expect(config.agent.worker.tools).toEqual({ webfetch: false, task: false });
  });

  it('tells the agent what it may do in the sandbox without prescribing any way of working', () => {
    for (const harness of ['claude', 'codex', 'opencode'] as const) {
      const text = runtimeInstructions(harness, ['worker'], { write: true });
      expect(text).toMatch(/run commands and change files/);
      expect(text).toMatch(/worktree_create/);
      expect(text).toMatch(/conflict.*tell the person/is);
      expect(text).toMatch(/organization's skills/);
      expect(text).not.toMatch(/gitflow|feat\/|dev branch|no-ff/i);
      expect(text).not.toMatch(/cannot edit repository files/);
    }
    expect(runtimeInstructions('claude')).toMatch(/cannot edit repository files/);
  });
});
