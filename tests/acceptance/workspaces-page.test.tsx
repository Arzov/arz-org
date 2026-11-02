// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { WorkspacesPage } from '../../apps/web/src/Workspaces.tsx';
import { json } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const tree = (id: string, extra: object = {}) => ({ id, repository: 'acme/web', branch: `topic-${id}`, task: 'WEB-3', since: '2026-10-28T10:00:00Z', mine: true, person: { id: 'me', name: 'Ada' }, path: `/workspaces/ACM/me/acme/web/${id}`, changes: { uncommitted: false, unpushed: false }, ...extra });
const environment = { worktree: '/workspaces/ACM/me/acme/web/aaaa1111', id: 'aaaa1111', packages: [{ name: 'nodejs', version: '22.*' }, { name: 'postgresql' }], services: [{ name: 'postgres', port: 30000, running: true }], env: {}, lastUsedAt: '2026-10-29T09:00:00Z' };

function server(options: { mine?: object[]; others?: object[]; environments?: object[] | 'down'; remove?: (url: string) => Response } = {}) {
  let mine = options.mine ?? [tree('aaaa1111'), tree('bbbb2222', { changes: { uncommitted: true, unpushed: true } })];
  let environments = options.environments ?? [environment];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/worktrees/mine') return json({ worktrees: mine });
    if (url === '/api/worktrees') return json({ worktrees: [...mine, ...options.others ?? [{ id: 'cccc3333', repository: 'acme/api', branch: 'feature', task: null, since: '2026-10-27T10:00:00Z', mine: false, person: { id: 'g', name: 'Grace Hopper' } }]] });
    if (url === '/api/environments') return environments === 'down' ? json({ error: 'The workspace is not running on this server.' }, 503) : json({ environments });
    if (url === '/api/local-review/devices') return json({ devices: [] });
    if (url.startsWith('/api/environments/') && init?.method === 'POST') {
      const removed = JSON.parse(String(init.body)).remove === true;
      environments = removed ? [] : (environments as typeof environment[]).map(entry => ({ ...entry, services: entry.services.map(service => ({ ...service, running: false })) }));
      return json({ stopped: true, removed });
    }
    if (url.startsWith('/api/worktrees/') && init?.method === 'DELETE') {
      if (options.remove) return options.remove(url);
      mine = mine.filter(entry => !url.includes((entry as { id: string }).id));
      return json({ removed: true });
    }
    return json({}, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

it('shows each of the person\'s worktrees with its saved state, environment and services, and who else works where', async () => {
  server();
  render(<WorkspacesPage onSessionExpired={vi.fn()} />);
  const first = await screen.findByRole('article', { name: 'acme/web · topic-aaaa1111' });
  expect(first).toHaveTextContent('WEB-3');
  expect(first).toHaveTextContent('Saved on GitHub');
  expect(first).toHaveTextContent('nodejs 22.*, postgresql');
  expect(within(first).getByText(/^postgres ·/)).toHaveTextContent('postgres · port 30000 · running');
  const second = screen.getByRole('article', { name: 'acme/web · topic-bbbb2222' });
  expect(second).toHaveTextContent('Uncommitted changes');
  expect(second).toHaveTextContent('Not pushed');
  expect(within(second).queryByRole('button', { name: 'Review this worktree locally' })).toBeNull();
  expect(second).toHaveTextContent('No environment yet');
  const others = screen.getByRole('table', { name: 'Others in the organization' });
  expect(within(others).getByRole('row', { name: /Grace Hopper/ })).toHaveTextContent('acme/api');
});

it('leaves local review to Chat and contacts nothing about the person\'s computer', async () => {
  const fetchMock = server({ mine: [tree('aaaa1111', { task: null })], others: [] });
  render(<WorkspacesPage onSessionExpired={vi.fn()} />);
  const first = await screen.findByRole('article', { name: 'acme/web · topic-aaaa1111' });
  expect(within(first).queryByRole('button', { name: /review/i })).toBeNull();
  expect(fetchMock.mock.calls.some(([url]) => String(url).startsWith('/api/local-review/'))).toBe(false);
  expect(fetchMock.mock.calls.some(([url]) => String(url).startsWith('/api/tasks/'))).toBe(false);
});

it('stops and removes an environment, and removes a worktree, asking first and warning when work would be lost', async () => {
  const fetchMock = server();
  render(<WorkspacesPage onSessionExpired={vi.fn()} />);
  const first = await screen.findByRole('article', { name: 'acme/web · topic-aaaa1111' });
  await userEvent.click(within(first).getByRole('button', { name: 'Stop environment' }));
  await waitFor(() => expect(within(first).getByText(/^postgres ·/)).toHaveTextContent('stopped'));
  expect(fetchMock).toHaveBeenCalledWith('/api/environments/aaaa1111/down', expect.objectContaining({ method: 'POST', body: JSON.stringify({ remove: false }) }));
  await userEvent.click(within(first).getByRole('button', { name: 'Remove environment' }));
  await waitFor(() => expect(within(first).queryByRole('button', { name: 'Remove environment' })).toBeNull());
  // A worktree with everything on GitHub: a plain confirmation.
  await userEvent.click(within(first).getByRole('button', { name: 'Remove worktree' }));
  const dialog = await screen.findByRole('dialog', { name: 'Remove this worktree?' });
  expect(dialog).not.toHaveTextContent('will be lost');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Remove worktree' }));
  await waitFor(() => expect(screen.queryByRole('article', { name: 'acme/web · topic-aaaa1111' })).toBeNull());
  expect(fetchMock).toHaveBeenCalledWith('/api/worktrees/aaaa1111', expect.objectContaining({ method: 'DELETE' }));
  // One with work not on GitHub: removing it is possible, but only knowingly.
  const second = screen.getByRole('article', { name: 'acme/web · topic-bbbb2222' });
  await userEvent.click(within(second).getByRole('button', { name: 'Remove worktree' }));
  const warning = await screen.findByRole('dialog', { name: 'Remove this worktree?' });
  expect(warning).toHaveTextContent('uncommitted changes and commits not pushed will be lost');
  await userEvent.click(within(warning).getByRole('button', { name: 'Remove worktree' }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/worktrees/bbbb2222?force=true', expect.objectContaining({ method: 'DELETE' })));
  await waitFor(() => expect(screen.getByText('You have no worktrees in this organization.')).toBeInTheDocument());
});

it('says when the workspace is not running, shows why a removal was refused, and ends the session on 401', async () => {
  server({ environments: 'down', others: [], remove: () => json({ error: 'This worktree has uncommitted changes. Commit and push or discard them first.' }, 409) });
  render(<WorkspacesPage onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/The workspace is not running/)).toBeInTheDocument();
  expect(screen.queryByRole('table')).toBeNull();
  const first = screen.getByRole('article', { name: 'acme/web · topic-aaaa1111' });
  expect(first).toHaveTextContent('Environment unknown');
  await userEvent.click(within(first).getByRole('button', { name: 'Remove worktree' }));
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove worktree' }));
  expect(await within(screen.getByRole('dialog')).findByText(/uncommitted changes/)).toBeInTheDocument();
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
  cleanup();
  const expired = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)));
  render(<WorkspacesPage onSessionExpired={expired} />);
  await waitFor(() => expect(expired).toHaveBeenCalled());
});

it('shows a load failure with a retry, and a worktree whose saved state cannot be read', async () => {
  let fail = true;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (fail) return json({ error: 'down' }, 500);
    if (url === '/api/worktrees/mine') return json({ worktrees: [tree('aaaa1111', { changes: null })] });
    if (url === '/api/worktrees') return json({ worktrees: [] });
    return json({ environments: [] });
  }));
  render(<WorkspacesPage onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('alert')).toHaveTextContent(/temporarily unavailable|Unable to load/);
  fail = false;
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByRole('article', { name: 'acme/web · topic-aaaa1111' })).toHaveTextContent('State unknown');
});

it('explains a failed stop, and shows an environment with no packages', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/worktrees/mine') return json({ worktrees: [tree('aaaa1111')] });
    if (url === '/api/worktrees') return json({ worktrees: [] });
    if (url === '/api/environments') return json({ environments: [{ ...environment, packages: [], services: [{ name: 'redis', port: 31000, running: true }] }] });
    if (init?.method === 'POST') return json({ error: 'boom' }, 500);
    return json({}, 404);
  }));
  render(<WorkspacesPage onSessionExpired={vi.fn()} />);
  const first = await screen.findByRole('article', { name: 'acme/web · topic-aaaa1111' });
  expect(first).toHaveTextContent('No packages');
  await userEvent.click(within(first).getByRole('button', { name: 'Stop environment' }));
  expect(await screen.findByText(/temporarily unavailable/)).toBeInTheDocument();
});
