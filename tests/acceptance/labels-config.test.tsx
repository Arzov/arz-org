// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { TaskBoard } from '../../apps/web/src/TaskBoard.tsx';
import { LabelsConfig } from '../../apps/web/src/LabelsConfig.tsx';
import { json, sent } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const organization = { id: 'org-test', key: 'ACM', name: 'Acme' };
const user = (role: 'admin' | 'collaborator') => ({ id: 'u', email: 'u@example.com', name: 'U', role, instanceOwner: false, mustChangePassword: false, organization, organizations: [{ ...organization, role }] });
const catalog = (labels: string[] = []) => ({ organization, revision: 'r', agents: [], skills: [], labels, projects: [{ key: 'STG', name: 'Streeling', acronym: 'STG', repositories: [] }] });

it('opens the label configuration from the board: admins add and remove labels, and the catalog is reloaded after each change', async () => {
  let labels = ['bug'];
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    if (path === '/api/labels' && init?.method === 'POST') { labels = [...labels, JSON.parse(String(init.body)).name.toLowerCase()].sort(); return json({ labels }, 201); }
    if (path.startsWith('/api/labels/') && init?.method === 'DELETE') { labels = labels.filter(label => label !== decodeURIComponent(path.slice('/api/labels/'.length))); return json({ labels }); }
    if (path.includes('pull-requests')) return json({ pullRequests: {}, inaccessible: [] });
    return json({ tasks: [], total: 0 });
  });
  vi.stubGlobal('fetch', fetchMock);
  const changed = vi.fn();
  render(<TaskBoard catalog={catalog(['bug'])} user={user('admin')} onSessionExpired={vi.fn()} onCatalogChanged={changed} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Configuration' }));
  const dialog = screen.getByRole('dialog', { name: 'Task labels' });
  expect(within(dialog).getByRole('list', { name: 'Labels' })).toHaveTextContent('bug');
  await userEvent.type(within(dialog).getByLabelText('New label'), 'Release Ready');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Add label' }));
  expect(await within(dialog).findByText('release ready')).toBeInTheDocument();
  expect(sent(fetchMock, '/api/labels')[0]).toEqual({ name: 'Release Ready' });
  expect(within(dialog).getByLabelText('New label')).toHaveValue('');
  expect(changed).toHaveBeenCalledTimes(1);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Remove label bug' }));
  await waitFor(() => expect(within(dialog).queryByText('bug')).toBeNull());
  expect(fetchMock).toHaveBeenCalledWith('/api/labels/bug', expect.objectContaining({ method: 'DELETE' }));
  expect(changed).toHaveBeenCalledTimes(2);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('dialog', { name: 'Task labels' })).toBeNull();
});

it('shows collaborators the labels read-only, with no way to add or remove them', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ tasks: [], total: 0 })));
  render(<TaskBoard catalog={catalog(['bug', 'ux'])} user={user('collaborator')} onSessionExpired={vi.fn()} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Configuration' }));
  const dialog = screen.getByRole('dialog', { name: 'Task labels' });
  expect(dialog).toHaveTextContent('Only admins can add or remove them');
  expect(within(dialog).getByRole('list', { name: 'Labels' })).toHaveTextContent('bugux');
  expect(within(dialog).queryByLabelText('New label')).toBeNull();
  expect(within(dialog).queryByRole('button', { name: /Remove label/ })).toBeNull();
});

it('says so when there are no labels yet, shows the server reason on a failure, and ends the session on 401', async () => {
  const expired = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'Labels must contain 1–40 characters' }, 400)));
  render(<LabelsConfig labels={[]} admin onClose={vi.fn()} onChanged={vi.fn()} onSessionExpired={expired} />);
  expect(screen.getByText('No labels yet.')).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('New label'), 'x');
  await userEvent.click(screen.getByRole('button', { name: 'Add label' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Labels must contain 1–40 characters');
  cleanup();
  vi.stubGlobal('fetch', vi.fn(async () => json({}, 400)));
  render(<LabelsConfig labels={[]} admin onClose={vi.fn()} onChanged={vi.fn()} onSessionExpired={expired} />);
  await userEvent.type(screen.getByLabelText('New label'), 'x');
  await userEvent.click(screen.getByRole('button', { name: 'Add label' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to change the labels. Try again.');
  cleanup();
  vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)));
  render(<LabelsConfig labels={[]} admin onClose={vi.fn()} onChanged={vi.fn()} onSessionExpired={expired} />);
  await userEvent.type(screen.getByLabelText('New label'), 'x');
  await userEvent.click(screen.getByRole('button', { name: 'Add label' }));
  await waitFor(() => expect(expired).toHaveBeenCalled());
});

it('tells the person where labels come from when the organization has none, in the new-task form', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ tasks: [], total: 0 })));
  const { NewTask } = await import('../../apps/web/src/TaskForms.tsx');
  render(<NewTask catalog={catalog([])} onClose={vi.fn()} onCreated={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(screen.getByText(/No labels yet\. An admin can add them from Tasks → Configuration\./)).toBeInTheDocument();
});
