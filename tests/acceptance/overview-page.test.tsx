// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { OverviewPage } from '../../apps/web/src/Overview.tsx';
import { json, sent } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const organization = { id: 'org-1', key: 'ACM', name: 'Acme', description: 'We build things.', createdAt: '2026-01-15T10:00:00Z', logo: null as string | null };
const counts = { members: 4, admins: 1, projects: 2, repositories: 5, agents: 3, skills: 7, tasks: { total: 12, open: 9, done: 3, byStatus: { backlog: 4, in_progress: 5, done: 3 } } };
const user = (role: 'admin' | 'collaborator') => ({ id: 'u1', email: 'a@acme.test', name: 'Ada', role, instanceOwner: false, mustChangePassword: false, organization: { id: 'org-1', key: 'ACM', name: 'Acme' }, organizations: [{ id: 'org-1', key: 'ACM', name: 'Acme', role }] });
const png = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], 'logo.png', { type: 'image/png' });

it('shows the organization at a glance: who it is, its people, projects, agents, skills and how its work stands', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ organization, counts })));
  render(<OverviewPage user={user('collaborator')} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
  expect(await screen.findByRole('heading', { name: 'Acme', level: 1 })).toBeInTheDocument();
  expect(screen.getByText('We build things.')).toBeInTheDocument();
  expect(screen.getByText('ACM')).toBeInTheDocument();
  const stats = screen.getByRole('list', { name: 'Organization at a glance' });
  for (const [label, route] of [['Members', '#members'], ['Projects', '#projects'], ['Agents', '#agents'], ['Skills', '#skills'], ['Open tasks', '#tasks'], ['Done tasks', '#tasks']]) {
    expect(within(stats).getByRole('link', { name: new RegExp(label) })).toHaveAttribute('href', route);
  }
  expect(within(stats).getByRole('link', { name: /Members/ })).toHaveTextContent('4');
  expect(within(stats).getByRole('link', { name: /Members/ })).toHaveTextContent('1 admin');
  expect(within(stats).getByRole('link', { name: /Open tasks/ })).toHaveTextContent('9');
  expect(within(stats).getByRole('link', { name: /Done tasks/ })).toHaveTextContent('3');
  expect(within(stats).getByRole('link', { name: /Skills/ })).toHaveTextContent('7');
  // Without a photo, the initial stands in; only admins may change it.
  expect(screen.getByLabelText('Acme photo')).toHaveTextContent('A');
  expect(screen.queryByRole('button', { name: 'Change photo' })).toBeNull();
});

it('lets admins configure the persisted organization description and keeps it visible to collaborators', async () => {
  let description = 'We build things.';
  const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') {
      description = (JSON.parse(String(init.body)) as { description: string }).description;
      return json({ organization: { description } });
    }
    return json({ organization: { ...organization, description }, counts });
  });
  vi.stubGlobal('fetch', fetchMock);
  const changed = vi.fn();
  const { rerender } = render(<OverviewPage user={user('admin')} onSessionExpired={vi.fn()} onChanged={changed} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Edit description' }));
  const input = screen.getByRole('textbox', { name: 'Organization description' });
  await userEvent.clear(input);
  await userEvent.type(input, 'A concise mission for the team.');
  await userEvent.click(screen.getByRole('button', { name: 'Save description' }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/organization', expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ description: 'A concise mission for the team.' }) })));
  expect(await screen.findByText('A concise mission for the team.')).toBeInTheDocument();
  expect(changed).toHaveBeenCalled();
  rerender(<OverviewPage user={user('collaborator')} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
  expect(await screen.findByText('A concise mission for the team.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Edit description' })).toBeNull();
});

it('lets an admin upload, replace and remove the photo, refusing files that are not images or too large', async () => {
  let logo: string | null = null;
  const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => {
    if (init?.method === 'PUT') logo = '/api/organizations/org-1/logo?v=1';
    if (init?.method === 'DELETE') logo = null;
    return json(init?.method === 'PUT' || init?.method === 'DELETE' ? { organization: { id: 'org-1', logo } } : { organization: { ...organization, logo }, counts });
  });
  vi.stubGlobal('fetch', fetchMock);
  const changed = vi.fn();
  render(<OverviewPage user={user('admin')} onSessionExpired={vi.fn()} onChanged={changed} />);
  const input = await screen.findByLabelText('Upload photo');
  // Closing the picker without choosing changes nothing.
  fireEvent.change(input, { target: { files: [] } });
  expect(screen.queryByRole('alert')).toBeNull();
  // The picker already filters by type; the page checks again for files that get past it.
  await userEvent.setup({ applyAccept: false }).upload(input, new File(['x'.repeat(10)], 'notes.txt', { type: 'text/plain' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('PNG, JPEG, GIF or WebP');
  await userEvent.upload(input, new File([new Uint8Array(1_000_001)], 'big.png', { type: 'image/png' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('1 MB');
  await userEvent.upload(input, png());
  await waitFor(() => expect(screen.getByRole('img', { name: 'Acme photo' })).toHaveAttribute('src', '/api/organizations/org-1/logo?v=1'));
  expect(sent(fetchMock, '/api/organization/logo', 'PUT')[0]).toEqual({ image: expect.stringMatching(/^data:image\/png;base64,/) });
  expect(changed).toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
  // Back to the initial.
  await waitFor(() => expect(screen.getByRole('img', { name: 'Acme photo' })).toHaveTextContent('A'));
  expect(screen.getByRole('img', { name: 'Acme photo' })).not.toHaveAttribute('src');
  expect(screen.queryByRole('button', { name: 'Remove photo' })).toBeNull();
});

it('shows the server reason when a photo is refused, a load failure with a retry, and ends the session on 401', async () => {
  const expired = vi.fn();
  let mode: 'fail' | 'ok' | 'refuse' | 'expired' = 'fail';
  vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => {
    if (init?.method === 'PUT') return mode === 'expired' ? json({}, 401) : json({ error: 'Use a PNG, JPEG, GIF or WebP image of up to 1 MB.' }, 400);
    return mode === 'fail' ? json({ error: 'down' }, 500) : json({ organization, counts });
  }));
  render(<OverviewPage user={user('admin')} onSessionExpired={expired} onChanged={vi.fn()} />);
  expect(await screen.findByRole('alert')).toHaveTextContent(/temporarily unavailable|Unable to load/);
  mode = 'ok';
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  const input = await screen.findByLabelText('Upload photo');
  mode = 'refuse';
  await userEvent.upload(input, png());
  expect(await screen.findByRole('alert')).toHaveTextContent('Use a PNG, JPEG, GIF or WebP image of up to 1 MB.');
  mode = 'expired';
  await userEvent.upload(input, png());
  await waitFor(() => expect(expired).toHaveBeenCalled());
});

it('opens from the navigation, shows the photo in the sidebar, and reloads the session after a change so the sidebar follows', async () => {
  const { Workspace } = await import('../../apps/web/src/Workspace.tsx');
  window.location.hash = '#overview';
  const logo = '/api/organizations/org-1/logo?v=1';
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
    if (path === '/api/catalog') return json({ organization: { key: 'ACM', name: 'Acme' }, revision: 'r', projects: [], agents: [], skills: [] });
    if (path === '/api/runtime/usage') return json({ usage: [] });
    if (init?.method === 'DELETE') return json({ organization: { id: 'org-1', logo: null } });
    // An organization without a GitHub link or a description shows neither.
    return json({ organization: { ...organization, logo, description: '' }, counts });
  }));
  const reload = vi.fn();
  const admin = { ...user('admin'), organization: { id: 'org-1', key: 'ACM', name: 'Acme', logo } };
  const { container } = render(<Workspace user={admin} onSessionExpired={vi.fn()} onSessionReload={reload} />);
  expect(await screen.findByRole('heading', { name: 'Acme', level: 1 })).toBeInTheDocument();
  expect(container.querySelector('.workspace-monogram.is-photo')).toHaveAttribute('src', logo);
  await userEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
  await waitFor(() => expect(reload).toHaveBeenCalled());
  window.location.hash = '';
});
