// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { NewTask, TaskDetails } from '../../apps/web/src/TaskForms.tsx';
import { attachmentProblem, eligibleRepositories } from '../../apps/web/src/TaskAttachments.tsx';
import { TaskBoard } from '../../apps/web/src/TaskBoard.tsx';
import { ProjectsPage } from '../../apps/web/src/Projects.tsx';
import type { Task } from '../../packages/domain/src/tasks.ts';
import { json, sent } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const organization = { id: 'org-test', key: 'test', name: 'Test' };
const user = { id: 'admin', email: 'admin@example.com', name: 'Synthetic Admin', role: 'admin' as const, instanceOwner: false, mustChangePassword: false, organization, organizations: [{ ...organization, role: 'admin' as const }] };
const repository = { id: 'repo', github: 'Arzov/stg-api', layer: 'API', purpose: 'Backend' };
const catalog = { organization, revision: 'r', agents: [], skills: [], projects: [{ key: 'STG', name: 'Streeling', acronym: 'STG', repositories: [repository] }, { key: 'ORG', name: 'Organization', acronym: 'ORG', system: true, repositories: [] }] };
const task: Task = { id: 'task', identifier: 'STG-1', title: 'Attachment task', description: '', projectKey: 'STG', priority: 'medium', type: 'task', department: null, targetDate: null, repositories: ['Arzov/stg-api'], labels: ['ux'], pullRequests: [{ repository: 'Arzov/stg-api', number: 1001 }], resolution: null, archivedAt: null, status: 'todo', version: 1, createdBy: 'admin', createdAt: '2026-10-27T00:00:00Z', updatedAt: '2026-10-27T00:00:00Z' };

it('resolves eligible ORG repositories as a deduplicated organization union and preserves historical pairs', () => {
  const union = { ...catalog, projects: [...catalog.projects, { key: 'ARZ', name: 'Arzov', repositories: [{ ...repository, id: 'other' }, { ...repository, github: 'OtherOrg/api', id: 'other-owner' }] }] };
  expect(eligibleRepositories(union, 'ORG')).toEqual(['Arzov/stg-api', 'OtherOrg/api']);
  expect(eligibleRepositories(union, 'missing')).toEqual([]);
  expect(attachmentProblem({ labels: [], repositories: ['retired/repo'], pullRequests: [{ repository: 'retired/repo', number: 9 }] }, [], { repositories: ['retired/repo'], pullRequests: [{ repository: 'retired/repo', number: 9 }] })).toBe('');
  expect(attachmentProblem({ labels: [], repositories: [], pullRequests: [{ repository: 'retired/repo', number: 9 }] }, [], { repositories: ['retired/repo'], pullRequests: [{ repository: 'retired/repo', number: 9 }] })).toMatch(/before detaching/);
  expect(attachmentProblem({ labels: [], repositories: [], pullRequests: [{ repository: 'new/repo', number: 9 }] }, [])).toMatch(/eligible repository/);
});

it('shows attachment errors and recovers after choosing an eligible repository or clearing invalid text', async () => {
  vi.stubGlobal('fetch', vi.fn());
  render(<NewTask catalog={catalog} onClose={vi.fn()} onCreated={vi.fn()} onSessionExpired={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('New label'), { target: { value: 'invalid\u200blabel' } });
  await userEvent.click(screen.getByRole('button', { name: 'Add label' }));
  expect(screen.getByRole('alert')).toHaveTextContent(/control or format/);
  await userEvent.clear(screen.getByLabelText('New label'));
  await userEvent.type(screen.getByLabelText('Pull request URL'), 'https://github.com/OtherOrg/private/pull/9');
  await userEvent.click(screen.getByRole('button', { name: 'Attach pull request' }));
  expect(screen.getByRole('alert')).toHaveTextContent(/eligible repository/);
  await userEvent.clear(screen.getByLabelText('Pull request URL'));
  await userEvent.type(screen.getByLabelText('Pull request URL'), 'not a URL');
  await userEvent.click(screen.getByRole('button', { name: 'Attach pull request' }));
  expect(screen.getByRole('alert')).toHaveTextContent(/GitHub pull request URL/);
  await userEvent.clear(screen.getByLabelText('Pull request URL'));
  await userEvent.type(screen.getByLabelText('Pull request URL'), 'https://github.com/Arzov/stg-api/pull/9');
  await userEvent.click(screen.getByRole('checkbox', { name: 'Arzov/stg-api' }));
  await userEvent.click(screen.getByRole('button', { name: 'Attach pull request' }));
  await userEvent.click(screen.getByRole('button', { name: 'Attach pull request' }));
  expect(screen.getAllByRole('button', { name: 'Remove Arzov/stg-api#9' })).toHaveLength(1);
  await userEvent.click(screen.getByRole('checkbox', { name: 'Arzov/stg-api' }));
  expect(screen.getAllByRole('alert').some(alert => /before detaching/.test(alert.textContent ?? ''))).toBe(true);
  await userEvent.click(screen.getByRole('button', { name: 'Remove Arzov/stg-api#9' }));
  expect(screen.queryByRole('alert')).toBeNull();
});

it('does not discard pending label or PR input on parent submission', async () => {
  const fetchMock = vi.fn(async () => json({ task }, 201));
  vi.stubGlobal('fetch', fetchMock);
  render(<NewTask catalog={catalog} onClose={vi.fn()} onCreated={vi.fn()} onSessionExpired={vi.fn()} />);
  await userEvent.type(screen.getByLabelText('Title'), 'Pending input');
  await userEvent.type(screen.getByLabelText('New label'), 'not added');
  expect(screen.getByRole('button', { name: 'Create task' })).toBeDisabled();
  fireEvent.submit(screen.getByRole('button', { name: 'Create task' }).closest('form')!);
  expect(fetchMock).not.toHaveBeenCalled();
  await userEvent.clear(screen.getByLabelText('New label'));
  await userEvent.type(screen.getByLabelText('Pull request URL'), 'https://github.com/Arzov/stg-api/pull/5');
  expect(screen.getByRole('button', { name: 'Create task' })).toBeDisabled();
});

it('blocks review submission while attachment text is still pending', async () => {
  const current = { ...task, status: 'in_progress' as const };
  vi.stubGlobal('fetch', vi.fn(async (path: string) => path.includes('pull-requests') ? json({ pullRequests: {}, inaccessible: [] }) : path.endsWith('/events') ? json({ events: [] }) : json({ task: current })));
  render(<TaskDetails initialTask={current} catalog={catalog} user={{ ...user, role: 'collaborator' }} onClose={vi.fn()} onSaved={vi.fn()} onSessionExpired={vi.fn()} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Submit for review' })).toBeEnabled());
  await userEvent.type(screen.getByLabelText('New label'), 'pending');
  expect(screen.getByRole('button', { name: 'Submit for review' })).toBeDisabled();
});

it('creates a task with free labels, full repositories and manually attached PRs without a provider lookup', async () => {
  const fetchMock = vi.fn(async () => json({ task }, 201));
  vi.stubGlobal('fetch', fetchMock);
  const created = vi.fn();
  render(<NewTask catalog={catalog} onClose={vi.fn()} onCreated={created} onSessionExpired={vi.fn()} />);
  await userEvent.type(screen.getByLabelText('Title'), 'Attachment task');
  await userEvent.type(screen.getByLabelText('New label'), 'UX');
  await userEvent.click(screen.getByRole('button', { name: 'Add label' }));
  await userEvent.click(screen.getByRole('checkbox', { name: 'Arzov/stg-api' }));
  await userEvent.type(screen.getByLabelText('Pull request URL'), 'https://github.com/Arzov/stg-api/pull/1001');
  await userEvent.click(screen.getByRole('button', { name: 'Attach pull request' }));
  expect(screen.getByRole('button', { name: 'Remove Arzov/stg-api#1001' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Create task' }));
  await waitFor(() => expect(created).toHaveBeenCalledTimes(1));
  expect(sent(fetchMock, '/api/tasks')[0]).toMatchObject({ labels: ['ux'], repositories: ['Arzov/stg-api'], pullRequests: [{ repository: 'Arzov/stg-api', number: 1001 }] });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('keeps explicit references visible on lookup failure, retries, and never reports failure as None found', async () => {
  let unavailable = true;
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => path.includes('pull-requests')
    ? unavailable ? json({ error: 'Connect GitHub in My connections.' }, 503) : json({ pullRequests: { task: [] }, limited: ['Arzov/stg-api'], unavailable: ['Arzov/stg-api#1001'], inaccessible: [] })
    : path.endsWith('/events') ? json({ events: [] })
      : init?.method === 'PATCH' ? json({ task: { ...task, ...JSON.parse(String(init.body)), version: 2 } }) : json({ task }));
  vi.stubGlobal('fetch', fetchMock);
  render(<TaskDetails initialTask={task} catalog={catalog} user={user} onClose={vi.fn()} onSaved={vi.fn()} onSessionExpired={vi.fn()} />);
  const pulls = await screen.findByRole('region', { name: 'Pull requests' });
  await waitFor(() => expect(within(pulls).getByText(/Unable to load pull requests/i)).toBeInTheDocument());
  expect(within(pulls).queryByText(/None found/)).toBeNull();
  expect(screen.getByRole('link', { name: 'Arzov/stg-api#1001' })).toHaveAttribute('href', 'https://github.com/Arzov/stg-api/pull/1001');
  unavailable = false;
  await userEvent.click(within(pulls).getByRole('button', { name: 'Retry pull requests' }));
  expect(await within(pulls).findByText(/100|recent/i)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Remove Arzov/stg-api#1001' }));
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(sent(fetchMock, '/api/tasks/task', 'PATCH')[0]).toMatchObject({ version: 1, pullRequests: [] }));
  await waitFor(() => expect(fetchMock.mock.calls.filter(([path]) => path.includes('pull-requests')).length).toBeGreaterThanOrEqual(3));
});

it('renders free label chips and submits a label filter independently of governed type', async () => {
  const fetchMock = vi.fn(async (path: string) => path.includes('pull-requests') ? json({ pullRequests: {}, inaccessible: [] }) : json({ tasks: [task], total: 1 }));
  vi.stubGlobal('fetch', fetchMock);
  render(<TaskBoard catalog={catalog} user={user} onSessionExpired={vi.fn()} />);
  const card = await screen.findByRole('button', { name: 'STG-1 Attachment task' });
  expect(within(card).getByText('ux')).toBeInTheDocument();
  expect(within(card).getByText('type:task')).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('Filter by label'), 'ux');
  await waitFor(() => expect(fetchMock.mock.calls.some(([path]) => path.includes('label=ux'))).toBe(true));
});

it('lets admins add a repository to ORG without exposing an editor for its reserved project identity', async () => {
  vi.stubGlobal('fetch', vi.fn());
  render(<ProjectsPage data={catalog} user={user} onSessionExpired={vi.fn()} onChanged={vi.fn()} />);
  await userEvent.click(screen.getByRole('button', { name: 'Add repository to Organization' }));
  expect(await screen.findByRole('dialog', { name: /New repository|Add repository/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Edit Organization' })).toBeNull();
});
