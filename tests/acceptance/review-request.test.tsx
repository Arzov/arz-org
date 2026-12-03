// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TaskDetails } from '../../apps/web/src/TaskForms.tsx';
import type { Task } from '../../packages/domain/src/tasks.ts';
import { choose, sent } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const task: Task = { id: 'task', identifier: 'STL-1', title: 'Change by collaborator', description: '', projectKey: 'STL', priority: 'medium', assigneeId: null, assignee: null, targetDate: null, repositories: [], resolution: null, archivedAt: null, status: 'in_progress', version: 3, createdBy: 'contributor', createdAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' };
const user = (role: 'admin' | 'collaborator') => ({ id: 'contributor', email: 'contributor@example.com', role, mustChangePassword: false, name: 'Synthetic Person', instanceOwner: false, organization: { id: 'org-aurora', key: 'AUR', name: 'Aurora' }, organizations: [{ id: 'org-aurora', key: 'AUR', name: 'Aurora', role }] });
const catalog = { organization: { key: 'AUR', name: 'Aurora' }, revision: 'test', projects: [{ key: 'STL', name: 'Stellar' }], agents: [{ key: 'worker', name: 'Worker', role: 'general' }], skills: [] };
const open = (current: Task, role: 'admin' | 'collaborator') => {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => url.endsWith('/events') ? new Response('{"events":[]}', { status: 200 }) : new Response(JSON.stringify({ task: init?.method === 'PATCH' ? { ...current, version: current.version + 1 } : current }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  render(<TaskDetails initialTask={current} catalog={catalog} user={user(role)} onClose={vi.fn()} onSaved={vi.fn()} onSessionExpired={vi.fn()} />);
  return fetchMock;
};

describe('anyone manages a task, so there is no review request and no administrator wall', () => {
  it('shows a collaborator the same form as an admin: no submit-for-review button, no "awaiting approval", no admin-only notes', async () => {
    for (const role of ['collaborator', 'admin'] as const) {
      open({ ...task, status: 'in_review' }, role);
      expect(await screen.findByLabelText('Title')).toBeEnabled();
      expect(screen.queryByRole('button', { name: 'Submit for review' })).toBeNull();
      expect(screen.queryByText(/awaiting administrator approval/i)).toBeNull();
      expect(screen.queryByText(/Only administrators can accept/)).toBeNull();
      cleanup();
    }
  });

  it('lets a collaborator close a task from the form with the confirmation and a resolution, like an admin', async () => {
    const fetchMock = open(task, 'collaborator');
    await choose(userEvent, await screen.findByLabelText('Status'), 'Done');
    expect(screen.getByRole('heading', { name: 'Confirmation' })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Type accept to confirm'), 'accept');
    await userEvent.type(screen.getByLabelText('Resolution comment'), 'Shipped and checked');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(sent(fetchMock, '/api/tasks/task', 'PATCH')[0]).toEqual({ version: 3, status: 'done', confirmation: 'accept', resolution: 'Shipped and checked' }));
  });
});
