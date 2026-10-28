// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { GitHubOrganization } from '../../apps/web/src/GitHubOrganization.tsx';
import { json, sent } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('warns a member who is not in the linked GitHub organization and offers no link form', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ login: 'Arzov', membership: 'not-member' })));
  render(<GitHubOrganization admin={false} onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('alert')).toHaveTextContent(/not a member of Arzov/);
  expect(screen.queryByLabelText('GitHub organization name')).toBeNull();
});

it('asks a member to connect GitHub, and stays quiet for members in good standing or when nothing is linked', async () => {
  const fetchMock = vi.fn(async () => json({ login: 'Arzov', membership: 'not-connected' }));
  vi.stubGlobal('fetch', fetchMock);
  const { unmount } = render(<GitHubOrganization admin={false} onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('alert')).toHaveTextContent(/Connect your GitHub account/);
  unmount();
  fetchMock.mockImplementation(async () => json({ login: 'Arzov', membership: 'member' }));
  render(<GitHubOrganization admin={false} onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/Linked to Arzov on GitHub/)).toBeInTheDocument();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('lets an admin link and unlink, showing the server reason when the link is refused', async () => {
  let linked: string | null = null;
  const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      const { login } = JSON.parse(String(init.body));
      if (login === 'Elsewhere') return json({ error: 'Your GitHub account is not a member of Elsewhere.' }, 409);
      linked = login;
    }
    if (init?.method === 'DELETE') linked = null;
    return json({ login: linked, membership: linked ? 'member' : 'unlinked' });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<GitHubOrganization admin onSessionExpired={vi.fn()} />);
  const input = await screen.findByLabelText('GitHub organization name');
  await userEvent.type(input, 'Elsewhere');
  await userEvent.click(screen.getByRole('button', { name: 'Link GitHub organization' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/not a member of Elsewhere/);
  await userEvent.clear(input);
  await userEvent.type(input, 'Arzov');
  await userEvent.click(screen.getByRole('button', { name: 'Link GitHub organization' }));
  expect(await screen.findByText(/Linked to Arzov on GitHub/)).toBeInTheDocument();
  expect(sent(fetchMock, '/api/organization/github', 'PUT').at(-1)).toEqual({ login: 'Arzov' });
  await userEvent.click(screen.getByRole('button', { name: 'Unlink GitHub organization' }));
  await waitFor(() => expect(screen.getByLabelText('GitHub organization name')).toBeInTheDocument());
  expect(screen.queryByText(/Linked to/)).toBeNull();
});

it('expires the session on 401 and hides the section when the status cannot be loaded', async () => {
  const expired = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'x' }, 401)));
  const { container, unmount } = render(<GitHubOrganization admin onSessionExpired={expired} />);
  await waitFor(() => expect(expired).toHaveBeenCalled());
  unmount();
  vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'x' }, 503)));
  const view = render(<GitHubOrganization admin={false} onSessionExpired={vi.fn()} />);
  await waitFor(() => expect(view.container).toBeEmptyDOMElement());
  expect(container).toBeDefined();
});

it('groups connectors into Organization and Mine: admins link the organization there, members only see their standing', async () => {
  const { RuntimePage } = await import('../../apps/web/src/ClaudeRuntime.tsx');
  vi.stubGlobal('fetch', vi.fn(async (path: string) => path === '/api/organization/github' ? json({ login: null, membership: 'unlinked' }) : json({ status: {}, usage: [], providers: [], runtimes: [] })));
  const { unmount } = render(<RuntimePage admin onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('heading', { name: 'Connectors' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Organization' })).toHaveAttribute('aria-selected', 'true');
  expect(await screen.findByLabelText('GitHub organization name')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('tab', { name: 'Mine' }));
  expect(screen.getByLabelText('GitHub organization name')).not.toBeVisible();
  expect(await screen.findByRole('heading', { name: 'Claude Code' })).toBeInTheDocument();
  unmount();
  // Members never see the organization's GitHub: no tabs, only their own connectors.
  render(<RuntimePage onSessionExpired={vi.fn()} />);
  await screen.findByRole('heading', { name: 'Connectors' });
  expect(await screen.findByRole('heading', { name: 'Claude Code' })).toBeVisible();
  expect(screen.queryByRole('tab')).toBeNull();
  expect(screen.queryByRole('heading', { name: 'GitHub organization' })).toBeNull();
  expect(screen.queryByLabelText('GitHub organization name')).toBeNull();
});

it('lets everyone connect their own GitHub, and only warns a member who is outside the linked GitHub organization', async () => {
  const { RuntimePage } = await import('../../apps/web/src/ClaudeRuntime.tsx');
  let linked: string | null = null;
  let membership = 'unlinked';
  vi.stubGlobal('fetch', vi.fn(async (path: string) => path === '/api/organization/github' ? json({ login: linked, membership })
    : path === '/api/runtime/github' ? json({ status: { installed: true, connected: false, account: null, loginPending: false } }) : json({ status: {}, usage: [], providers: [], runtimes: [] })));
  render(<RuntimePage onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('button', { name: 'Connect GitHub' })).toBeEnabled();
  expect(screen.queryByText(/admin must link/i)).toBeNull();
  cleanup();
  render(<RuntimePage admin onSessionExpired={vi.fn()} />);
  await userEvent.click(screen.getByRole('tab', { name: 'Mine' }));
  expect(await screen.findByRole('button', { name: 'Connect GitHub' })).toBeEnabled();
  cleanup();
  linked = 'Arzov';
  membership = 'not-member';
  render(<RuntimePage onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/not a member of the Arzov organization on GitHub/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Connect GitHub' })).toBeEnabled();
  cleanup();
  membership = 'member';
  render(<RuntimePage onSessionExpired={vi.fn()} />);
  await screen.findByRole('button', { name: 'Connect GitHub' });
  expect(screen.queryByText(/not a member/)).toBeNull();
});

it('marks each connector with its own brand logo, drawn inline in the current text color', async () => {
  const { RuntimePage } = await import('../../apps/web/src/ClaudeRuntime.tsx');
  vi.stubGlobal('fetch', vi.fn(async (path: string) => path === '/api/organization/github' ? json({ login: null, membership: 'unlinked' }) : json({ status: {}, usage: [], providers: [], runtimes: [] })));
  const { container } = render(<RuntimePage admin onSessionExpired={vi.fn()} />);
  await screen.findByRole('heading', { name: 'GitHub organization' });
  const icons = [...container.querySelectorAll('.connector-icon svg')];
  // The organization's GitHub link carries the GitHub mark too, the same one as the personal connection.
  expect(icons).toHaveLength(5);
  for (const icon of icons) {
    expect(icon.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(icon.getAttribute('fill')).toBe('currentColor');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.querySelector('path')?.getAttribute('d')?.length).toBeGreaterThan(20);
  }
  // Four different marks; GitHub appears twice (organization link and personal connection).
  expect(new Set(icons.map(icon => icon.innerHTML)).size).toBe(4);
  expect(icons[0]!.innerHTML).toBe(icons[4]!.innerHTML);
});
