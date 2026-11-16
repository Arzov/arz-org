// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { ArtifactChangeCards, diffLines } from '../../apps/web/src/ArtifactChangeCard.tsx';
import { json } from '../ui.ts';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const change = { id: 'c1', artifactId: 'a1', name: 'plan.md', current: 'one\ntwo\nthree', proposed: 'one\nTWO\nthree' };

it('shows only the lines that change', () => {
  expect(diffLines('a\nb\nc\nd', 'a\nB\nc\nd')).toMatchObject({ removed: ['b'], added: ['B'], context: ['a'] });
  expect(diffLines('a', 'a\nb')).toMatchObject({ removed: [], added: ['b'] });
});

it('waits for the agent to finish, then asks before replacing and applies only on approval', async () => {
  const fetchMock = vi.fn(async (path: string) => path.endsWith('/artifact-changes') ? json({ changes: [change] }) : json({ artifact: {} }));
  vi.stubGlobal('fetch', fetchMock);
  const applied = vi.fn();
  const view = render(<ArtifactChangeCards sessionId="s1" ready={false} refresh={1} onSessionExpired={vi.fn()} onApplied={applied} />);
  expect(fetchMock).not.toHaveBeenCalled();
  view.rerender(<ArtifactChangeCards sessionId="s1" ready refresh={1} onSessionExpired={vi.fn()} onApplied={applied} />);
  expect(await screen.findByText('Replace the content of plan.md?')).toBeInTheDocument();
  expect(screen.getByText(/stays available as a previous version/)).toBeInTheDocument();
  expect(screen.getByLabelText('Differences')).toHaveTextContent('- two');
  expect(screen.getByLabelText('Differences')).toHaveTextContent('+ TWO');
  expect(fetchMock.mock.calls.some(([path]) => String(path).includes('/approve'))).toBe(false);
  await userEvent.click(screen.getByRole('button', { name: /Replace content/ }));
  expect(await screen.findByText('plan.md updated.')).toBeInTheDocument();
  expect(fetchMock.mock.calls.some(([path]) => path === '/api/artifact-changes/c1/approve')).toBe(true);
  expect(applied).toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: /Replace content/ })).toBeNull();
});

it('rejects without applying, and says so when the change is gone', async () => {
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    if (path.endsWith('/artifact-changes')) return json({ changes: [change] });
    return path.includes('/reject') ? json({ rejected: true }) : json({ error: 'gone' }, 409);
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<ArtifactChangeCards sessionId="s1" ready refresh={1} onSessionExpired={vi.fn()} />);
  await userEvent.click(await screen.findByRole('button', { name: /Reject/ }));
  expect(await screen.findByText('Change to plan.md rejected.')).toBeInTheDocument();
  expect(fetchMock.mock.calls.some(([path]) => String(path).includes('/approve'))).toBe(false);
});
