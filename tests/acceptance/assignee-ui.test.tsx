// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { NewTask, TaskDetails } from '../../apps/web/src/TaskForms.tsx';
import { TaskBoard } from '../../apps/web/src/TaskBoard.tsx';
import type { Task } from '../../packages/domain/src/tasks.ts';
import { choose, json, sent } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const organization = { id: 'org-test', key: 'ACM', name: 'Acme' };
const user = (role: 'admin' | 'collaborator', id = 'ada') => ({ id, email: `${id}@example.com`, name: id, role, instanceOwner: false, mustChangePassword: false, organization, organizations: [{ ...organization, role }] });
const members = [{ id: 'ada', name: 'Ada Lovelace' }, { id: 'grace', name: 'Grace Hopper' }];
const catalog = { organization, revision: 'r', agents: [], skills: [], labels: [], members, projects: [{ key: 'STG', name: 'Streeling', acronym: 'STG', repositories: [] }] };
const task = (extra: Partial<Task> = {}): Task => ({ id: 't1', identifier: 'STG-1', title: 'Shared work', description: '', projectKey: 'STG', priority: 'medium', assigneeId: null, assignee: null, targetDate: null, repositories: [], labels: [], pullRequests: [], resolution: null, archivedAt: null, status: 'todo', version: 1, createdBy: 'ada', createdAt: '2026-10-28T00:00:00Z', updatedAt: '2026-10-28T00:00:00Z', ...extra });
const details = (current: Task, role: 'admin' | 'collaborator', id = 'ada') => {
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => path.includes('pull-requests') ? json({ pullRequests: {}, inaccessible: [] }) : path.endsWith('/events') ? json({ events: [] }) : init?.method === 'PATCH' ? json({ task: { ...current, version: 2 } }) : json({ task: current }));
  vi.stubGlobal('fetch', fetchMock);
  render(<TaskDetails initialTask={current} catalog={catalog} user={user(role, id)} onClose={vi.fn()} onSaved={vi.fn()} onSessionExpired={vi.fn()} />);
  return fetchMock;
};

it('lets a collaborator take a free task for themselves or leave it nobody\'s, and admins pick any member', async () => {
  const fetchMock = details(task(), 'collaborator');
  const field = await screen.findByLabelText('Responsible');
  expect((await import('../ui.ts')).optionsOf).toBeDefined();
  await choose(userEvent, field, 'Me (Ada Lovelace)');
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(sent(fetchMock, '/api/tasks/t1', 'PATCH')[0]).toEqual({ version: 1, assigneeId: 'ada' }));
  cleanup();
  const admin = details(task(), 'admin');
  await choose(userEvent, await screen.findByLabelText('Responsible'), 'Grace Hopper');
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(sent(admin, '/api/tasks/t1', 'PATCH')[0]).toEqual({ version: 1, assigneeId: 'grace' }));
});

it('shows who holds a task and lets only that person or an admin let go of it', async () => {
  details(task({ assigneeId: 'grace', assignee: { id: 'grace', name: 'Grace Hopper' } }), 'collaborator');
  const field = await screen.findByLabelText('Responsible');
  expect(field).toHaveTextContent('Grace Hopper');
  expect(field).toBeDisabled();
  expect(screen.getByText(/Only Grace Hopper or an admin can hand it over/)).toBeInTheDocument();
  cleanup();
  const own = details(task({ assigneeId: 'ada', assignee: { id: 'ada', name: 'Ada Lovelace' } }), 'collaborator');
  const mine = await screen.findByLabelText('Responsible');
  expect(mine).toBeEnabled();
  await choose(userEvent, mine, 'Nobody');
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(sent(own, '/api/tasks/t1', 'PATCH')[0]).toEqual({ version: 1, assigneeId: null }));
});

it('creates a task with its responsible person only when one is chosen', async () => {
  const fetchMock = vi.fn(async () => json({ task: task() }, 201));
  vi.stubGlobal('fetch', fetchMock);
  render(<NewTask catalog={catalog} user={user('collaborator')} onClose={vi.fn()} onCreated={vi.fn()} onSessionExpired={vi.fn()} />);
  await userEvent.type(screen.getByLabelText('Title'), 'First');
  await userEvent.click(screen.getByRole('button', { name: 'Create task' }));
  await waitFor(() => expect(sent(fetchMock, '/api/tasks')[0]).not.toHaveProperty('assigneeId'));
  cleanup();
  const again = vi.fn(async () => json({ task: task() }, 201));
  vi.stubGlobal('fetch', again);
  render(<NewTask catalog={catalog} user={user('collaborator')} onClose={vi.fn()} onCreated={vi.fn()} onSessionExpired={vi.fn()} />);
  await userEvent.type(screen.getByLabelText('Title'), 'Second');
  await choose(userEvent, screen.getByLabelText('Responsible'), 'Me (Ada Lovelace)');
  await userEvent.click(screen.getByRole('button', { name: 'Create task' }));
  await waitFor(() => expect(sent(again, '/api/tasks')[0]).toMatchObject({ assigneeId: 'ada' }));
});

it('shows the responsible person on the board and filters by me, unassigned or a member', async () => {
  const mine = task({ assigneeId: 'ada', assignee: { id: 'ada', name: 'Ada Lovelace' } });
  const fetchMock = vi.fn(async (path: string) => path.includes('pull-requests') ? json({ pullRequests: {}, inaccessible: [] }) : json({ tasks: [mine], total: 1 }));
  vi.stubGlobal('fetch', fetchMock);
  render(<TaskBoard catalog={catalog} user={user('collaborator')} onSessionExpired={vi.fn()} />);
  const card = await screen.findByRole('button', { name: 'STG-1 Shared work' });
  expect(within(card).getByLabelText('Responsible: Ada Lovelace')).toBeInTheDocument();
  await choose(userEvent, 'Filter by responsible', 'Me');
  await waitFor(() => expect(fetchMock.mock.calls.some(([path]) => String(path).includes('assigneeId=ada'))).toBe(true));
  await choose(userEvent, 'Filter by responsible', 'Unassigned');
  await waitFor(() => expect(fetchMock.mock.calls.some(([path]) => String(path).includes('assigneeId=none'))).toBe(true));
  await choose(userEvent, 'Filter by responsible', 'Grace Hopper');
  await waitFor(() => expect(fetchMock.mock.calls.some(([path]) => String(path).includes('assigneeId=grace'))).toBe(true));
});
