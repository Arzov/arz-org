// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { GitHubOrganization } from '../../apps/web/src/Members.tsx';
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
