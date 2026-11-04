// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { UsageMeter } from '../../apps/web/src/ui/UsageMeter.tsx';
import { UsageButton } from '../../apps/web/src/UsageButton.tsx';
import { json } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const fill = () => screen.getByRole('meter').firstElementChild as HTMLElement;

it('grows the bar from where it was to the new value, so a change is seen as a smooth movement', async () => {
  const { rerender } = render(<UsageMeter label="Week" usedPercent={40} />);
  // It starts empty and then moves to the value; the number and the meter value are the real ones at once.
  expect(fill().style.width).toBe('0%');
  expect(screen.getByRole('meter')).toHaveAttribute('aria-valuenow', '40');
  await waitFor(() => expect(fill().style.width).toBe('40%'));
  rerender(<UsageMeter label="Week" usedPercent={55} />);
  await waitFor(() => expect(fill().style.width).toBe('55%'));
});

it('refreshes quietly: no loading texts, a spinning refresh icon, and the last values kept when a refresh fails', async () => {
  let fail = false;
  const waiting: (() => void)[] = [];
  const release = () => { for (const resolve of waiting.splice(0)) resolve(); };
  const usage = [{ harness: 'codex', available: true, plan: 'Plus', windows: [{ label: '5h', usedPercent: 30, resetsAt: null }], spend: null, note: null }];
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    if (!url.includes('refresh=true')) return Promise.resolve(json({ usage }));
    if (fail) return Promise.resolve(json({ error: 'down' }, 503));
    return new Promise<Response>(resolve => { waiting.push(() => resolve(json({ usage }))); });
  }));
  render(<UsageButton onSessionExpired={vi.fn()} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Provider usage: 30% used at most' }));
  const refresh = screen.getByRole('button', { name: 'Refresh usage' });
  expect(refresh).toHaveAttribute('aria-busy', 'true');
  expect(screen.queryByText(/updating|Reading usage/i)).toBeNull();
  // The known values stay on screen while the fresh reading is on its way.
  expect(screen.getByRole('meter', { name: '5h' })).toHaveAttribute('aria-valuenow', '30');
  release();
  await waitFor(() => expect(refresh).toHaveAttribute('aria-busy', 'false'));
  fail = true;
  await userEvent.click(refresh);
  await waitFor(() => expect(refresh).toHaveAttribute('aria-busy', 'false'));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByRole('meter', { name: '5h' })).toHaveAttribute('aria-valuenow', '30');
});
