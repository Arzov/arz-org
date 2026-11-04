// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { PendingPublications } from '../../apps/web/src/PendingPublications.tsx';
import { json, sent } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const proposal = (extra: object = {}) => ({ id: 'p1', name: 'ux-review', description: 'How I review UX.', files: { 'SKILL.md': '# Review\n\nLook at spacing.', 'references/checklist.md': 'Check contrast.' }, sourceVersion: 2, targetVersion: null, legacy: false, proposedBy: { id: 'u1', name: 'Ada Lovelace' }, task: 'ORG-7', createdAt: '2026-10-28T00:00:00Z', ...extra });

it('lets an admin read what was submitted and approve or reject it, separately from any task', async () => {
  let list = [proposal(), proposal({ id: 'p2', name: 'release-notes', targetVersion: 3, task: null })];
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    if (init?.method === 'POST') { const id = path.split('/')[3]!; list = list.filter(entry => entry.id !== id); return json({ status: JSON.parse(String(init.body)).decision === 'approve' ? 'published' : 'rejected', task: 'ORG-7' }); }
    return json({ publications: list });
  });
  vi.stubGlobal('fetch', fetchMock);
  const decided = vi.fn();
  render(<PendingPublications admin onDecided={decided} onSessionExpired={vi.fn()} />);
  const region = await screen.findByRole('region', { name: 'Pending publications' });
  const first = within(region).getByRole('listitem', { name: 'ux-review' });
  expect(first).toHaveTextContent('Ada Lovelace');
  expect(first).toHaveTextContent('New organization skill');
  expect(first).toHaveTextContent('Tracked by ORG-7');
  expect(within(region).getByRole('listitem', { name: 'release-notes' })).toHaveTextContent('Updates version 3');
  await userEvent.click(within(first).getByText('Review the files'));
  expect(within(first).getByText(/Look at spacing/)).toBeVisible();
  expect(within(first).getByText('references/checklist.md')).toBeVisible();
  await userEvent.click(within(first).getByRole('button', { name: 'Approve' }));
  await waitFor(() => expect(decided).toHaveBeenCalledWith('ux-review was published to the organization (ORG-7 closed).'));
  expect(sent(fetchMock, '/api/publications/p1/decision')[0]).toEqual({ decision: 'approve' });
  const second = await within(region).findByRole('listitem', { name: 'release-notes' });
  await userEvent.click(within(second).getByRole('button', { name: 'Reject' }));
  await waitFor(() => expect(decided).toHaveBeenLastCalledWith('release-notes was rejected (ORG-7 closed).'));
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Pending publications' })).toBeNull());
});

it('shows a proposer only the status of their own proposal, with no buttons', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ publications: [proposal()] })));
  render(<PendingPublications admin={false} onDecided={vi.fn()} onSessionExpired={vi.fn()} />);
  const item = await screen.findByRole('listitem', { name: 'ux-review' });
  expect(item).toHaveTextContent('Waiting for an admin to approve it');
  expect(within(item).queryByRole('button')).toBeNull();
});

it('refuses to approve a legacy proposal, shows the server reason on a conflict, and ends the session on 401', async () => {
  const expired = vi.fn();
  let status = 409;
  vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'POST'
    ? (status === 401 ? json({}, 401) : status === 400 ? json({}, 400) : json({ error: 'The organization skill changed after this was proposed. Reject it and ask for a resubmission.' }, 409))
    : json({ publications: [proposal({ legacy: true })] })));
  render(<PendingPublications admin onDecided={vi.fn()} onSessionExpired={expired} />);
  const item = await screen.findByRole('listitem', { name: 'ux-review' });
  expect(item).toHaveTextContent(/Reject it and ask for a resubmission/);
  expect(within(item).getByRole('button', { name: 'Approve' })).toBeDisabled();
  cleanup();
  vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'POST'
    ? (status === 401 ? json({}, 401) : status === 400 ? json({}, 400) : json({ error: 'The organization skill changed after this was proposed. Reject it and ask for a resubmission.' }, 409))
    : json({ publications: [proposal()] })));
  render(<PendingPublications admin onDecided={vi.fn()} onSessionExpired={expired} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('changed after this was proposed');
  status = 400;
  await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Unable to record the decision. Try again.'));
  status = 401;
  await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
  await waitFor(() => expect(expired).toHaveBeenCalled());
});

it('stays out of the way when nothing is waiting or the list cannot be read', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ publications: [] })));
  const { container, unmount } = render(<PendingPublications admin onDecided={vi.fn()} onSessionExpired={vi.fn()} />);
  await waitFor(() => expect(container).toBeEmptyDOMElement());
  unmount();
  vi.stubGlobal('fetch', vi.fn(async () => json({ unexpected: true })));
  const failing = render(<PendingPublications admin onDecided={vi.fn()} onSessionExpired={vi.fn()} />);
  await waitFor(() => expect(failing.container).toBeEmptyDOMElement());
});

it('lists files with SKILL.md first, ends the session when the list is unauthorized, and reports a network failure', async () => {
  const expired = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)));
  const first = render(<PendingPublications admin onDecided={vi.fn()} onSessionExpired={expired} />);
  await waitFor(() => expect(expired).toHaveBeenCalled());
  first.unmount();
  vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => {
    if (init?.method === 'POST') throw new TypeError('offline');
    return json({ publications: [proposal({ files: { 'b.md': 'B', 'a.md': 'A', 'SKILL.md': 'S', 'z.md': 'Z' } })] });
  }));
  render(<PendingPublications admin onDecided={vi.fn()} onSessionExpired={expired} />);
  const item = await screen.findByRole('listitem', { name: 'ux-review' });
  expect(within(item).getAllByRole('heading', { level: 3 }).map(heading => heading.textContent)).toEqual(['SKILL.md', 'a.md', 'b.md', 'z.md']);
  await userEvent.click(within(item).getByRole('button', { name: 'Reject' }));
  expect(await screen.findByRole('alert')).toBeInTheDocument();
});
