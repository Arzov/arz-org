// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RuntimePage } from '../../apps/web/src/ClaudeRuntime.tsx';
import type { RuntimeUsage } from '../../packages/domain/src/runtimes.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const usage: RuntimeUsage[] = [
  { harness: 'claude', available: true, plan: 'Subscription', spend: null, note: null, windows: [{ label: 'Current session', usedPercent: 51, resetsAt: 'Oct 27, 8:10am (UTC)' }, { label: 'Current week (all models)', usedPercent: 92, resetsAt: null }] },
  { harness: 'codex', available: true, plan: 'Plus', spend: null, note: null, windows: [{ label: 'Weekly', usedPercent: 80, resetsAt: '2026-11-02T09:00:00.000Z' }] },
  { harness: 'opencode', available: true, plan: null, windows: [], spend: null, note: null },
];

function stub(answer: (refresh: boolean) => Response) {
  const mock = vi.fn(async (path: string) => {
    if (path.startsWith('/api/runtime/usage')) return answer(path.endsWith('refresh=true'));
    if (path === '/api/runtime/claude') return json({ status: { available: true, loggedIn: true, authMethod: 'claude.ai', email: 'a@b.c', subscriptionType: 'max', loginPending: false } });
    if (path === '/api/runtime/opencode') return json({ providers: [] });
    return json({ status: { installed: true, connected: true, account: 'someone', loginPending: false } });
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}
const card = (name: string) => screen.getByRole('heading', { name }).closest('section')!;

describe('provider usage on Connectors', () => {
  it('shows limit windows with plan and reset, warning and danger levels, and OpenCode local spend', async () => {
    const fetchMock = stub(() => json({ usage }));
    render(<RuntimePage onSessionExpired={vi.fn()} />);
    const session = await screen.findByRole('meter', { name: 'Current session' });
    expect(session).toHaveAttribute('aria-valuenow', '51');
    const claude = within(card('Claude Code'));
    expect(claude.getByText('Subscription')).toBeInTheDocument();
    expect(claude.getByText('Resets Oct 27, 8:10am (UTC)')).toBeInTheDocument();
    expect(claude.getByRole('meter', { name: 'Current week (all models)' })).toHaveClass('is-danger');
    const codex = within(card('Codex'));
    expect(codex.getByText('Plus')).toBeInTheDocument();
    expect(codex.getByRole('meter', { name: 'Weekly' })).toHaveClass('is-warning');
    expect(codex.getByText(/^Resets /)).toBeInTheDocument();
    const opencode = within(card('OpenCode'));
    expect(opencode.queryByText(/\$1\.25/)).toBeNull();
    expect(opencode.queryByText(/Last 7 days/)).toBeNull();
    expect(within(card('GitHub')).queryByText('Usage')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Refresh usage' }));
    // Opening the page and pressing Refresh both ask each provider on its own for a fresh reading.
    await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => url === '/api/runtime/usage?harness=claude&refresh=true').length).toBeGreaterThanOrEqual(2));
    expect(fetchMock).toHaveBeenCalledWith('/api/runtime/usage?harness=opencode&refresh=true', expect.anything());
  });

  it('explains unavailable usage and failures, and returns to sign-in when the session expired', async () => {
    stub(() => json({ usage: [{ harness: 'claude', available: false, plan: null, windows: [], spend: null, note: 'Connect Claude Code to see its usage.' }] }));
    render(<RuntimePage onSessionExpired={vi.fn()} />);
    expect(await screen.findByText('Connect Claude Code to see its usage.')).toBeInTheDocument();
    cleanup();
    stub(() => json({ error: 'down' }, 500));
    render(<RuntimePage onSessionExpired={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/temporarily unavailable|Unable to read provider usage/);
    cleanup();
    const expire = vi.fn();
    stub(() => json({ error: 'auth' }, 401));
    render(<RuntimePage onSessionExpired={expire} />);
    await waitFor(() => expect(expire).toHaveBeenCalled());
  });

  it('refreshes usage immediately after connecting and explains that credit balance stays in Console', async () => {
    let connected = false;
    const goUsage: RuntimeUsage = { harness: 'opencode', available: true, plan: 'OpenCode', windows: [
      { label: 'Rolling 5-hour', usedPercent: 23, resetsAt: '2026-11-02T15:00:00.000Z' },
      { label: 'Weekly', usedPercent: 41, resetsAt: '2026-11-03T15:00:00.000Z' },
      { label: 'Monthly', usedPercent: 50, resetsAt: '2026-11-20T15:00:00.000Z' },
    ], spend: null, note: 'Extra Usage is enabled.', extraUsage: true };
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path.startsWith('/api/runtime/usage')) return json({ usage: path.includes('harness=opencode') && connected ? [goUsage] : [] });
      if (path === '/api/runtime/opencode') return json({ status: { connected, configured: connected } });
      if (path === '/api/runtime/opencode/key' && init?.method === 'PUT') { connected = true; return json({ status: { connected, configured: true } }); }
      if (path === '/api/runtime/opencode/key' && init?.method === 'DELETE') { connected = false; return json({ status: { connected, configured: false } }); }
      if (path === '/api/runtime/claude') return json({ status: { available: true, loggedIn: false, loginPending: false } });
      return json({ status: { installed: true, connected: false, account: null, loginPending: false }, usage: [], providers: [], runtimes: [] });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<RuntimePage onSessionExpired={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Connect OpenCode' }));
    const apiKey = await screen.findByLabelText('OpenCode API key');
    await userEvent.type(apiKey, 'oc_synthetic_unified_key_789');
    await userEvent.click(screen.getByRole('button', { name: 'Connect OpenCode' }));
    expect(await screen.findByRole('meter', { name: 'Rolling 5-hour' })).toHaveAttribute('aria-valuenow', '23');
    expect(fetchMock).toHaveBeenCalledWith('/api/runtime/usage?harness=opencode&refresh=true', expect.anything());
    expect(screen.getByText('Extra Usage is enabled.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/runtime/opencode/key', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ apiKey: 'oc_synthetic_unified_key_789' }) }));
    expect(screen.queryByLabelText('OpenCode Go API key')).toBeNull();
    expect(screen.queryByLabelText('OpenCode Zen API key')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Disconnect' })).toBeInTheDocument();
    expect(screen.getByText((_, element) => element?.tagName === 'P' && !!element.textContent?.includes('Account credit balance is not available through the supported API'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'OpenCode Console' })).toHaveAttribute('href', 'https://opencode.ai/console');
  });
});
