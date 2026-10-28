// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { UsageButton } from '../../apps/web/src/UsageButton.tsx';
import type { RuntimeUsage } from '../../packages/domain/src/runtimes.ts';
import { json } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const usage: RuntimeUsage[] = [
  { harness: 'claude', available: true, plan: 'Max', windows: [{ label: 'Session (5h)', usedPercent: 42, resetsAt: '2026-10-28T15:00:00Z' }, { label: 'Week', usedPercent: 91, resetsAt: null }], spend: null, note: null },
  { harness: 'codex', available: true, plan: 'Plus', windows: [{ label: '5h', usedPercent: 10, resetsAt: null }], spend: null, note: null },
  { harness: 'opencode', available: true, plan: null, windows: [], spend: { period: 'This month', cost: '$0.00', input: '1.2k', output: '300' }, note: null },
];

it('shows the highest provider usage at a glance and every provider in a panel, refreshable', async () => {
  const fetchMock = vi.fn(async () => json({ usage }));
  vi.stubGlobal('fetch', fetchMock);
  render(<UsageButton onSessionExpired={vi.fn()} />);
  const button = await screen.findByRole('button', { name: 'Provider usage: 91% used at most' });
  expect(button).toHaveAttribute('aria-expanded', 'false');
  expect(button).toHaveClass('is-danger');
  await userEvent.click(button);
  const panel = screen.getByRole('dialog', { name: 'Provider usage' });
  expect(within(panel).getByRole('region', { name: 'Claude Code' })).toHaveTextContent('Max');
  expect(within(panel).getByRole('meter', { name: 'Week' })).toHaveAttribute('aria-valuenow', '91');
  expect(within(panel).getByRole('region', { name: 'Codex' })).toHaveTextContent('10% used');
  expect(within(panel).getByRole('region', { name: 'OpenCode' })).toHaveTextContent('$0.00');
  await userEvent.click(within(panel).getByRole('button', { name: 'Refresh usage' }));
  // Opening the panel already asked each provider for a fresh reading; Refresh asks again.
  await waitFor(() => expect(fetchMock.mock.calls.filter(call => (call as unknown[])[0] === '/api/runtime/usage?harness=codex&refresh=true').length).toBe(2));
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog', { name: 'Provider usage' })).toBeNull();
  expect(button).toHaveFocus();
});

it('says when no provider reports usage, explains unavailable ones, and closes from outside', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ usage: [{ harness: 'codex', available: false, plan: null, windows: [], spend: null, note: 'Sign in to Codex in Connectors.' }] })));
  render(<div><p>Outside</p><UsageButton onSessionExpired={vi.fn()} /></div>);
  const button = await screen.findByRole('button', { name: 'Provider usage' });
  expect(button).not.toHaveClass('is-danger');
  await userEvent.click(button);
  expect(screen.getByRole('dialog', { name: 'Provider usage' })).toHaveTextContent('Sign in to Codex in Connectors.');
  await userEvent.click(screen.getByText('Outside'));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('shows a warning level, reports a failure in the panel, and ends the session on 401', async () => {
  let status = 200;
  vi.stubGlobal('fetch', vi.fn(async () => status === 200 ? json({ usage: [{ ...usage[1]!, windows: [{ label: '5h', usedPercent: 80, resetsAt: null }] }] }) : json({ error: 'x' }, status)));
  const expired = vi.fn();
  render(<UsageButton onSessionExpired={expired} />);
  const button = await screen.findByRole('button', { name: 'Provider usage: 80% used at most' });
  expect(button).toHaveClass('is-warning');
  await userEvent.click(button);
  status = 503;
  await userEvent.click(screen.getByRole('button', { name: 'Refresh usage' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('The service is temporarily unavailable');
  status = 401;
  await userEvent.click(screen.getByRole('button', { name: 'Refresh usage' }));
  await waitFor(() => expect(expired).toHaveBeenCalled());
});

it('says it is reading while nothing is known yet and every provider is still answering', async () => {
  vi.stubGlobal('fetch', vi.fn((url: string) => url.includes('refresh=true') ? new Promise(() => undefined) : Promise.resolve(json({ error: 'x' }, 500))));
  render(<UsageButton onSessionExpired={vi.fn()} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Provider usage' }));
  expect(await screen.findByText('Reading usage…')).toBeInTheDocument();
});
