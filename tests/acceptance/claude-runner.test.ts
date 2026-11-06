import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import {
  buildClaudeInvocation, createProcessRunner, loadAgentPrompts, parseClaudeLine, runnerEnvironment,
  type ClaudeEvent, type SpawnProcess,
} from '../../packages/runner/src/claude.ts';
import { DEFINITIONS } from '../definitions-fixture.ts';

// Shapes captured from a real `claude -p --output-format stream-json --verbose` run (2.1.311).
const sessionId = '9b30205b-aa84-4f0c-a86b-4a8570338b19';
const lines = {
  init: { type: 'system', subtype: 'init', session_id: sessionId, model: 'claude-haiku-5-5', tools: ['Read', 'Agent'] },
  delegate: { type: 'assistant', parent_tool_use_id: null, session_id: sessionId, message: { content: [{ type: 'tool_use', name: 'Agent', input: { subagent_type: 'worker', description: 'Reply with PONG' } }] } },
  started: { type: 'system', subtype: 'task_started', task_id: 'af06dc40', tool_use_id: 'toolu_1', description: 'Reply with PONG', subagent_type: 'worker', session_id: sessionId },
  workerText: { type: 'assistant', parent_tool_use_id: 'toolu_1', session_id: sessionId, message: { content: [{ type: 'text', text: 'PONG' }] } },
  notification: { type: 'system', subtype: 'task_notification', task_id: 'af06dc40', tool_use_id: 'toolu_1', status: 'completed', summary: 'PONG', session_id: sessionId },
  ceoText: { type: 'assistant', parent_tool_use_id: null, session_id: sessionId, message: { content: [{ type: 'text', text: 'The worker replied **PONG**.' }] } },
  result: { type: 'result', subtype: 'success', is_error: false, result: 'The worker replied **PONG**.', session_id: sessionId, total_cost_usd: 0.002 },
};

describe('Claude Code stream parsing', () => {
  it('maps the real headless stream to session, text, delegation and result events', () => {
    const events = Object.values(lines).flatMap((line) => parseClaudeLine(JSON.stringify(line)));
    expect(events).toEqual<ClaudeEvent[]>([
      { kind: 'session', sessionId },
      { kind: 'activity', agent: 'ceo', text: 'Delegate to worker' },
      { kind: 'delegation-started', ref: 'af06dc40', agentType: 'worker', description: 'Reply with PONG' },
      { kind: 'text', agent: 'worker', text: 'PONG' },
      { kind: 'delegation-finished', ref: 'af06dc40', succeeded: true, summary: 'PONG' },
      { kind: 'text', agent: 'ceo', text: 'The worker replied **PONG**.' },
      { kind: 'result', isError: false, text: 'The worker replied **PONG**.', costUsd: 0.002 },
    ]);
  });

  it('ignores malformed, unknown and empty records and reports failed delegations and errors', () => {
    for (const line of ['', 'not json', '[]', 'null', '{"type":"rate_limit_event"}', '{"type":"user","message":{"content":[]}}',
      '{"type":"assistant","message":{"content":[{"type":"text","text":"  "}]}}', '{"type":"assistant","message":{}}',
      '{"type":"system","subtype":"task_started","task_id":7}']) {
      expect(parseClaudeLine(line)).toEqual([]);
    }
    expect(parseClaudeLine(JSON.stringify({ ...lines.notification, status: 'failed', summary: undefined })))
      .toEqual([{ kind: 'delegation-finished', ref: 'af06dc40', succeeded: false, summary: '' }]);
    expect(parseClaudeLine('{"type":"system","subtype":"init"}')).toEqual([]);
    expect(parseClaudeLine('{"type":"system","subtype":"task_started","task_id":"t"}'))
      .toEqual([{ kind: 'delegation-started', ref: 't', agentType: '', description: '' }]);
    expect(parseClaudeLine('{"type":"result"}')).toEqual([{ kind: 'result', isError: false, text: '', costUsd: null }]);
    expect(parseClaudeLine('{"type":"result","is_error":true,"result":"Not logged in · Please run /login"}'))
      .toEqual([{ kind: 'result', isError: true, text: 'Not logged in · Please run /login', costUsd: null }]);
  });
});

describe('Claude Code invocation', () => {
  const base = { model: 'opus' as const, sessionId, cwd: '/app', ceoPrompt: 'CEO rules', subagents: [{ key: 'worker', description: 'Worker', prompt: 'Worker rules' }] };

  it('reports a provider failure the CLI wrote as an assistant message as activity, never as something the agent said', () => {
    const failure = { type: 'assistant', parent_tool_use_id: null, isApiErrorMessage: true, message: { model: '<synthetic>', content: [{ type: 'text', text: 'API Error: Connection lost mid-response.' }] } };
    expect(parseClaudeLine(JSON.stringify(failure))).toEqual([{ kind: 'activity', agent: 'ceo', text: 'API Error: Connection lost mid-response.' }]);
  });

  it('runs headless, read-only, with a Worker that inherits the CEO model and no prompt in argv', () => {
    const first = buildClaudeInvocation({ ...base, resume: false });
    expect(first.command).toBe('claude');
    expect(first.cwd).toBe('/app');
    expect(first.args.slice(0, 6)).toEqual(['-p', '--output-format', 'stream-json', '--verbose', '--model', 'opus']);
    expect(first.args).toContain('--session-id');
    expect(first.args).not.toContain('--resume');
    expect(first.args.slice(first.args.indexOf('--tools') + 1, first.args.indexOf('--tools') + 5)).toEqual(['Read', 'Grep', 'Glob', 'Agent']);
    for (const tool of ['Bash', 'Edit', 'Write', 'WebFetch', 'WebSearch']) expect(first.args).not.toContain(tool);
    expect(first.args).toContain('--strict-mcp-config');
    const agents = JSON.parse(first.args[first.args.indexOf('--agents') + 1]!);
    expect(agents).toEqual({ worker: expect.objectContaining({ prompt: 'Worker rules', model: 'inherit', tools: ['Read', 'Grep', 'Glob'] }) });
    expect(first.args[first.args.indexOf('--append-system-prompt') + 1]).toBe('CEO rules');
    expect(first.args).not.toContain('--effort');
    const effortful = buildClaudeInvocation({ ...base, resume: false, effort: 'xhigh' });
    expect(effortful.args.slice(effortful.args.indexOf('--effort'), effortful.args.indexOf('--effort') + 2)).toEqual(['--effort', 'xhigh']);
    const resumed = buildClaudeInvocation({ ...base, resume: true });
    expect(resumed.args[resumed.args.indexOf('--resume') + 1]).toBe(sessionId);
    expect(resumed.args).not.toContain('--session-id');
  });

  it('passes only an allowlisted environment, never application secrets', () => {
    expect(runnerEnvironment({ PATH: '/bin', HOME: '/home/node', LANG: 'C.UTF-8', CLAUDE_CONFIG_DIR: '/home/node/.claude', TMPDIR: '/tmp', DISABLE_AUTOUPDATER: '1', ZORG_AUTH_SECRET: 'x', ANTHROPIC_API_KEY: 'y', OTHER: 'z' }))
      .toEqual({ PATH: '/bin', HOME: '/home/node', LANG: 'C.UTF-8', CLAUDE_CONFIG_DIR: '/home/node/.claude', TMPDIR: '/tmp', DISABLE_AUTOUPDATER: '1' });
    expect(runnerEnvironment({})).toEqual({});
  });

  it('loads the canonical CEO bundle and the Worker contract from the configuration root', async () => {
    const prompts = await loadAgentPrompts(DEFINITIONS);
    expect(prompts.ceo).toContain('agents/ceo/SOUL.md');
    expect(prompts.ceo).toContain('Zorg');
    expect(prompts.worker).toContain('agents/worker/AGENTS.md');
  });
});

function fakeChild() {
  const child = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn(),
  });
  return child;
}

describe('process runner', () => {
  const invocation = { command: 'claude', args: ['-p'], cwd: '/app' };

  it('streams parsed events across chunk boundaries and writes the prompt to stdin', async () => {
    const child = fakeChild();
    const spawn = vi.fn(() => child) as unknown as SpawnProcess;
    const events: ClaudeEvent[] = [];
    const prompt: string[] = [];
    child.stdin.on('data', (chunk) => prompt.push(String(chunk)));
    const done = createProcessRunner({ spawn, env: { PATH: '/bin', SECRET: 's' } }).run({ invocation, prompt: 'Hello CEO', onEvent: (event) => events.push(event) });
    const text = `${JSON.stringify(lines.init)}\n${JSON.stringify(lines.ceoText)}\n${JSON.stringify(lines.result)}`;
    child.stdout.write(text.slice(0, 40));
    child.stdout.write(text.slice(40));
    child.stdout.end();
    child.emit('close', 0);
    await expect(done).resolves.toEqual({ exitCode: 0, failure: null });
    expect(spawn).toHaveBeenCalledWith('claude', ['-p'], { cwd: '/app', env: { PATH: '/bin' }, stdio: ['pipe', 'pipe', 'pipe'] });
    expect(prompt.join('')).toBe('Hello CEO');
    expect(events.map((event) => event.kind)).toEqual(['session', 'text', 'result']);
  });

  it('ends the run with the CLI\'s own message when a diagnosis of its log output says it cannot continue', async () => {
    const child = fakeChild();
    const diagnose = (line: string) => line.includes('limit') ? 'Free usage limit reached' : undefined;
    const done = createProcessRunner({ spawn: (() => child) as unknown as SpawnProcess, env: {} })
      .run({ invocation: { ...invocation, command: 'opencode' }, prompt: 'x', onEvent: () => undefined, diagnose });
    child.stderr.write('fine\nlimit hit');
    expect(child.kill).not.toHaveBeenCalled();
    child.stderr.write(' now\nlimit again\n');
    await vi.waitFor(() => expect(child.kill).toHaveBeenCalledWith('SIGTERM'));
    expect(child.kill).toHaveBeenCalledTimes(1);
    child.emit('close', null);
    await expect(done).resolves.toEqual({ exitCode: null, failure: 'OpenCode: Free usage limit reached' });
  });

  it('ignores log output when nothing diagnoses it, and keeps an earlier stop reason', async () => {
    const quiet = fakeChild();
    const first = createProcessRunner({ spawn: (() => quiet) as unknown as SpawnProcess, env: {} }).run({ invocation, prompt: 'x', onEvent: () => undefined });
    quiet.stderr.write('limit reached\n');
    quiet.emit('close', 0);
    await expect(first).resolves.toEqual({ exitCode: 0, failure: null });
    const child = fakeChild();
    const controller = new AbortController();
    const second = createProcessRunner({ spawn: (() => child) as unknown as SpawnProcess, env: {} })
      .run({ invocation: { ...invocation, command: 'unknown-cli' }, prompt: 'x', onEvent: () => undefined, diagnose: () => 'late', signal: controller.signal });
    controller.abort();
    child.stderr.write('limit reached\n');
    child.emit('close', null);
    await expect(second).resolves.toEqual({ exitCode: null, failure: 'Stopped by the user', stopped: true });
    const third = fakeChild();
    const unnamed = createProcessRunner({ spawn: (() => third) as unknown as SpawnProcess, env: {} })
      .run({ invocation: { ...invocation, command: 'unknown-cli' }, prompt: 'x', onEvent: () => undefined, diagnose: () => 'stop' });
    third.stderr.write('x\n');
    await vi.waitFor(() => expect(third.kill).toHaveBeenCalled());
    third.emit('close', null);
    await expect(unnamed).resolves.toEqual({ exitCode: null, failure: 'unknown-cli: stop' });
  });

  it('stops a run when its signal aborts', async () => {
    const child = fakeChild();
    const controller = new AbortController();
    const done = createProcessRunner({ spawn: (() => child) as unknown as SpawnProcess, env: {} })
      .run({ invocation, prompt: 'x', onEvent: () => undefined, signal: controller.signal });
    controller.abort();
    expect(child.kill).toHaveBeenCalledWith('SIGTERM');
    child.emit('close', null);
    await expect(done).resolves.toEqual({ exitCode: null, failure: 'Stopped by the user', stopped: true });
    const already = new AbortController();
    already.abort();
    const early = fakeChild();
    const pending = createProcessRunner({ spawn: (() => early) as unknown as SpawnProcess, env: {} }).run({ invocation, prompt: 'x', onEvent: () => undefined, signal: already.signal });
    expect(early.kill).toHaveBeenCalledWith('SIGTERM');
    early.emit('close', null);
    expect((await pending).stopped).toBe(true);
  });

  it('parses output with the parser of the runtime that produced it', async () => {
    const child = fakeChild();
    const events: ClaudeEvent[] = [];
    const done = createProcessRunner({ spawn: (() => child) as unknown as SpawnProcess, env: {} })
      .run({ invocation, prompt: 'x', onEvent: (event) => events.push(event), parse: (line) => line === 'custom' ? [{ kind: 'text', agent: 'ceo', text: 'parsed by runtime' }] : [] });
    child.stdout.write(`${JSON.stringify(lines.ceoText)}\ncustom\n`);
    child.emit('close', 0);
    await done;
    expect(events).toEqual([{ kind: 'text', agent: 'ceo', text: 'parsed by runtime' }]);
  });

  it('reports a missing CLI, a nonzero exit and a timeout without leaking stderr', async () => {
    const missing = fakeChild();
    const run = (child: ReturnType<typeof fakeChild>, timeoutMs?: number) => createProcessRunner({ spawn: (() => child) as unknown as SpawnProcess, env: {}, timeoutMs })
      .run({ invocation, prompt: 'x', onEvent: () => undefined });
    const pending = run(missing);
    missing.emit('error', Object.assign(new Error('spawn claude ENOENT'), { code: 'ENOENT' }));
    await expect(pending).resolves.toEqual({ exitCode: null, failure: 'Claude Code CLI is not installed in this runtime' });

    const crashed = fakeChild();
    const crashing = run(crashed);
    crashed.stderr.write('token=secret-value');
    crashed.emit('close', 2);
    await expect(crashing).resolves.toEqual({ exitCode: 2, failure: 'Claude Code exited with code 2' });

    vi.useFakeTimers();
    try {
      const slow = fakeChild();
      const hanging = run(slow, 1000);
      vi.advanceTimersByTime(1000);
      expect(slow.kill).toHaveBeenCalledWith('SIGTERM');
      slow.emit('close', null);
      await expect(hanging).resolves.toEqual({ exitCode: null, failure: 'Claude Code run timed out' });
    } finally { vi.useRealTimers(); }

    await expect(createProcessRunner({ timeoutMs: 5000, env: {} }).run({ invocation: { command: 'claude', args: [], cwd: process.cwd() }, prompt: 'x', onEvent: () => undefined }))
      .resolves.toEqual({ exitCode: null, failure: 'Claude Code CLI is not installed in this runtime' });
    expect(createProcessRunner()).toHaveProperty('run');

    const broken = fakeChild();
    const failing = run(broken);
    broken.emit('error', new Error('EACCES'));
    await expect(failing).resolves.toEqual({ exitCode: null, failure: 'Claude Code could not be started' });
  });
});
