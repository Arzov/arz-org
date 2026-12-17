import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import type { SpawnProcess } from '../../packages/runner/src/claude.ts';
import { createCommandRunner, type CommandRunner } from '../../packages/runner/src/command.ts';
import { createUsageReader } from '../../packages/runner/src/usage.ts';

// Output shapes observed from claude-code 2.1.296 `-p /usage`, codex 0.162.1 `app-server` and opencode 1.19.0 `stats`.
const claudeText = 'You are currently using your subscription to power your Claude Code usage\n\nCurrent session: 51% used · resets Oct 27, 8:10am (UTC)\nCurrent week (all models): 21% used · resets Nov 2, 9am (UTC)\nCurrent week (Opus): 3% used\n\nWhat\'s contributing to your limits usage?';
const codexLines = [
  '{"id":1,"result":{"userAgent":"zorg/0.162.1"}}',
  '{"method":"account/updated","params":{"authMode":"chatgpt","planType":"plus"}}',
  '{"id":2,"result":{"rateLimits":{"primary":{"usedPercent":4,"windowDurationMins":300,"resetsAt":1793086675},"secondary":{"usedPercent":28,"windowDurationMins":10080,"resetsAt":1793633400},"planType":"plus"}}}',
];
const stats = '┌──────┐\n│                    COST & TOKENS                       │\n├──────┤\n│Total Cost                                        $1.25 │\n│Input                                             34.2K │\n│Output                                             1.6K │\n└──────┘';

function runner(outputs: Partial<Record<string, string | null>>): CommandRunner & { calls: { command: string; args: string[]; stdin?: string }[] } {
  const calls: { command: string; args: string[]; stdin?: string }[] = [];
  const run = (async (command: string, args: string[], options?: { stdin?: string; until?: (stdout: string) => boolean }) => {
    calls.push({ command, args, stdin: options?.stdin });
    const stdout = outputs[command];
    if (stdout === null || stdout === undefined) return null;
    if (options?.until) expect(options.until(stdout)).toBe(true);
    return { code: 0, stdout, stderr: '' };
  }) as CommandRunner;
  return Object.assign(run, { calls });
}

describe('subscription usage on the Connectors page', () => {
  it('reads subscription meters from Console status with the stored key and never echoes it', async () => {
    const goKey = 'oc_synthetic_go_key_789';
    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe('https://opencode.ai/console/api/go/status');
      expect(init?.headers).toEqual({ Authorization: `Bearer ${goKey}` });
      return new Response(JSON.stringify({ useBalance: true, access: { meters: {
        fiveHour: { limitMicroCents: '1200000000', usedMicroCents: '276000000', resetsAt: '2026-11-02T21:14:32.000Z' },
        week: { limitMicroCents: '3000000000', usedMicroCents: '1230000000', resetsAt: '2026-11-09T00:00:00.000Z' },
        month: { limitMicroCents: '6000000000', usedMicroCents: '6000000000', resetsAt: '2026-11-06T15:39:20.000Z' },
      } } }), { status: 200 });
    });
    const result = await createUsageReader({ run: runner({ opencode: stats }), openCodeGoKey: async () => goKey, fetch }).usage(false, 'opencode');
    expect(fetch).toHaveBeenCalledOnce();
    expect(result[0]).toMatchObject({ harness: 'opencode', available: true, plan: 'OpenCode',
      windows: [
        { label: 'Rolling 5-hour', usedPercent: 23, resetsAt: '2026-11-02T21:14:32.000Z' },
        { label: 'Weekly', usedPercent: 41, resetsAt: '2026-11-09T00:00:00.000Z' },
        { label: 'Monthly', usedPercent: 100, resetsAt: '2026-11-06T15:39:20.000Z' },
      ],
      spend: null,
      extraUsage: true,
    });
    expect(JSON.stringify(result)).not.toContain(goKey);
  });

  it('falls back to the percentage usage endpoint when Console status is unavailable', async () => {
    const goKey = 'oc_synthetic_go_key_789';
    const fetch = vi.fn(async (input: RequestInfo | URL) => String(input) === 'https://opencode.ai/console/api/go/status'
      ? new Response('', { status: 404 })
      : new Response(JSON.stringify({ usage: {
        rolling: { status: 'ok', percent: 34, resetsAt: '2026-11-02T21:14:32.000Z' },
        weekly: { status: 'ok', percent: 16, resetsAt: '2026-11-09T00:00:00.000Z' },
        monthly: { status: 'rate-limited', percent: 99, resetsAt: '2026-11-06T15:39:20.000Z' },
      } }), { status: 200 }));
    const result = await createUsageReader({ run: runner({ opencode: stats }), openCodeGoKey: async () => goKey, fetch }).usage(false, 'opencode');
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual(['https://opencode.ai/console/api/go/status', 'https://opencode.ai/zen/go/v1/usage']);
    expect(result[0]!.windows).toEqual([
      { label: 'Rolling 5-hour', usedPercent: 34, resetsAt: '2026-11-02T21:14:32.000Z' },
      { label: 'Weekly', usedPercent: 16, resetsAt: '2026-11-09T00:00:00.000Z' },
      { label: 'Monthly', usedPercent: 100, resetsAt: '2026-11-06T15:39:20.000Z' },
    ]);
  });

  it('does not call OpenCode usage without a key and explains missing entitlement or upstream failures', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ error: { type: 'EntitlementError', message: 'OpenCode Go subscription required.' } }), { status: 403 }));
    const noKey = await createUsageReader({ run: runner({ opencode: stats }), fetch }).usage(false, 'opencode');
    expect(fetch).not.toHaveBeenCalled();
    expect(noKey[0]).toMatchObject({ plan: null, windows: [], note: expect.stringMatching(/Connect an OpenCode API key/) });
    expect(noKey[0]!.note).not.toMatch(/\b(?:Go|Zen)\b/);

    const noSubscription = await createUsageReader({ run: runner({ opencode: stats }), openCodeGoKey: async () => 'oc_synthetic_go_key_789', fetch }).usage(false, 'opencode');
    expect(noSubscription[0]).toMatchObject({ available: true, windows: [], note: expect.stringMatching(/subscription|permission/i) });
    expect(noSubscription[0]!.note).not.toMatch(/\b(?:Go|Zen)\b/);

    const broken = await createUsageReader({ run: runner({ opencode: stats }), openCodeGoKey: async () => 'oc_synthetic_go_key_789', fetch: vi.fn(async () => new Response('not json', { status: 200 })) }).usage(false, 'opencode');
    expect(broken[0]).toMatchObject({ windows: [], note: expect.stringMatching(/OpenCode usage is temporarily unavailable/i) });
  });

  it('reads Claude and Codex limit windows and OpenCode local spend from their CLIs', async () => {
    const run = runner({ claude: JSON.stringify({ result: claudeText }), codex: codexLines.join('\n'), opencode: stats });
    const [claude, codex, opencode] = await createUsageReader({ run }).usage();
    expect(claude).toEqual({ harness: 'claude', available: true, plan: 'Subscription', spend: null, note: null, windows: [
      { label: 'Current session', usedPercent: 51, resetsAt: 'Oct 27, 8:10am (UTC)' },
      { label: 'Current week (all models)', usedPercent: 21, resetsAt: 'Nov 2, 9am (UTC)' },
      { label: 'Current week (Opus)', usedPercent: 3, resetsAt: null },
    ] });
    // claude-code 2.1.348 adds the elapsed part of each window before the reset.
    const elapsed = 'Current session: 80% used · 3h 54m of 5h · resets Dec 16, 5:30pm (UTC)\nCurrent week (all models): 11% used · day 3 of 7 · resets Dec 21, 6am (UTC)\nCurrent week (Fable): 2% used · day 3 of 7\n\nLast 24h · 248 requests · 2 sessions\n  98%  Start fresh when you switch tasks · run /clear';
    const [latest] = await createUsageReader({ run: runner({ claude: JSON.stringify({ result: elapsed }), codex: codexLines.join('\n'), opencode: stats }) }).usage();
    expect(latest!.windows).toEqual([
      { label: 'Current session', usedPercent: 80, resetsAt: 'Dec 16, 5:30pm (UTC)' },
      { label: 'Current week (all models)', usedPercent: 11, resetsAt: 'Dec 21, 6am (UTC)' },
      { label: 'Current week (Fable)', usedPercent: 2, resetsAt: null },
    ]);
    expect(codex).toEqual({ harness: 'codex', available: true, plan: 'Plus', spend: null, note: null, windows: [
      { label: '5-hour window', usedPercent: 4, resetsAt: new Date(1793086675 * 1000).toISOString() },
      { label: 'Weekly', usedPercent: 28, resetsAt: new Date(1793633400 * 1000).toISOString() },
    ] });
    expect(opencode).toMatchObject({ available: false, spend: null, windows: [], note: expect.stringMatching(/Connect an OpenCode API key/) });
    expect(run.calls.map(({ command, args }) => [command, ...args].join(' '))).toEqual(['claude -p /usage --output-format json', 'codex app-server']);
    expect(run.calls[1]!.stdin!.trim().split('\n').map((line) => JSON.parse(line).method)).toEqual(['initialize', 'initialized', 'account/rateLimits/read']);
  });

  it('explains missing CLIs, disconnected accounts and unreadable output, and caches until refreshed', async () => {
    const missing = await createUsageReader({ run: runner({}) }).usage();
    expect(missing.map((entry) => [entry.available, entry.note])).toEqual([[false, 'Claude Code is not installed.'], [false, 'Codex is not installed.'], [false, 'Connect an OpenCode API key with an active subscription to see rolling, weekly and monthly limits.']]);
    const odd = runner({
      claude: JSON.stringify({ result: 'Not logged in' }), opencode: 'no data',
      codex: '{"id":2,"result":{"rateLimits":{"primary":{"usedPercent":10,"windowDurationMins":1440},"secondary":{"usedPercent":1,"windowDurationMins":120},"planType":null}}}',
    });
    const reader = createUsageReader({ run: odd });
    const [claude, codex, opencode] = await reader.usage();
    expect(claude!.note).toMatch(/no subscription limits/);
    expect(codex).toMatchObject({ plan: null, windows: [{ label: '1-day window', resetsAt: null }, { label: '2-hour window' }] });
    expect(opencode!.note).toMatch(/Connect an OpenCode API key/);
    await reader.usage();
    expect(odd.calls).toHaveLength(2);
    await reader.usage(true);
    expect(odd.calls).toHaveLength(4);
    const sparse = await createUsageReader({ run: runner({
      claude: JSON.stringify({ result: 'Current session: 5% used' }), opencode: '│Total Cost   $0.00 │',
      codex: '{"id":2,"result":{"rateLimits":{"primary":null,"secondary":{"usedPercent":"x"}}}}',
    }) }).usage();
    expect(sparse[0]).toMatchObject({ plan: null, windows: [{ label: 'Current session', usedPercent: 5, resetsAt: null }] });
    expect(sparse[1]!.windows).toEqual([]);
    expect(sparse[2]!.spend).toBeNull();
    const broken = await createUsageReader({ run: runner({ claude: 'not json', codex: '{"id":2,"error":{"message":"auth"}}', opencode: stats }) }).usage();
    expect(broken[0]!.note).toBe('Connect Claude Code to see its usage.');
    expect(broken[1]!.note).toMatch(/Connect Codex/);
  });

  it('reads one provider at a time, and answers at once from the last reading while a fresh one is taken in the background', async () => {
    const counting = runner({ claude: JSON.stringify({ result: 'Current session: 5% used' }), opencode: stats, codex: '{"id":2,"result":{"rateLimits":null}}' });
    const reader = createUsageReader({ run: counting, ttlMs: -1 });
    expect((await reader.usage(false, 'codex')).map((entry) => entry.harness)).toEqual(['codex']);
    expect(counting.calls).toHaveLength(1);
    await reader.usage(false, 'codex');
    await vi.waitFor(() => expect(counting.calls).toHaveLength(2));
  });

  it('keeps the last reading of each provider on disk, so a restarted server shows it at once', async () => {
    const { mkdtemp, rm } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const cacheDir = await mkdtemp(join(tmpdir(), 'aur-usage-cache-'));
    try {
      const first = runner({ claude: JSON.stringify({ result: 'Current session: 5% used' }), opencode: stats, codex: '{"id":2,"result":{"rateLimits":null}}' });
      await createUsageReader({ run: first, cacheDir }).usage(true, 'claude');
      const later = runner({ claude: JSON.stringify({ result: 'Current session: 9% used' }), opencode: stats, codex: '{"id":2,"result":{"rateLimits":null}}' });
      const [claude] = await createUsageReader({ run: later, cacheDir }).usage(false, 'claude');
      expect(claude!.windows[0]!.usedPercent).toBe(5);
    } finally { await rm(cacheDir, { recursive: true, force: true }); }
  });

  it('keeps stdin open for servers and stops them once the answer arrives', async () => {
    const process = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() });
    const spawn = vi.fn(() => process) as unknown as SpawnProcess;
    const pending = createCommandRunner({ spawn, env: {} })('codex', ['app-server'], { stdin: 'request\n', until: (stdout) => stdout.includes('"id":2') });
    expect(process.stdin.writableEnded).toBe(false);
    process.stdout.write('{"id":1}\n');
    await new Promise((resolve) => setImmediate(resolve));
    expect(process.kill).not.toHaveBeenCalled();
    process.stdout.write('{"id":2}\n');
    await new Promise((resolve) => setImmediate(resolve));
    expect(process.kill).toHaveBeenCalledWith('SIGTERM');
    process.emit('close', null);
    expect((await pending)!.stdout).toContain('"id":2');
  });
});
