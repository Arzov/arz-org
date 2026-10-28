// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TaskBoard } from '../../apps/web/src/TaskBoard.tsx';
import { NewTask, TaskDetails } from '../../apps/web/src/TaskForms.tsx';
import { choose } from '../ui.ts';
import type { Task } from '../../packages/domain/src/tasks.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const repos = (...names: string[]) => names.map((name) => ({ id: `repo-${name}`, github: `Arzov/${name}`, layer: 'Layer', purpose: 'Purpose' }));
const catalog = {
  organization: { key: 'ARZ', name: 'Arzov' }, revision: 'r', agents: [], skills: [],
  projects: [{ key: 'STG', name: 'Streeling', acronym: 'STG', repositories: repos('stg-api', 'stg-app') }, { key: 'ARZ', name: 'Arzov', acronym: 'ARZ' }],
};
const user = { id: 'admin', email: 'admin@example.com', role: 'admin' as const, mustChangePassword: false, name: 'Synthetic Person', instanceOwner: false, organization: { id: 'org-arzov', key: 'ARZ', name: 'Arzov' }, organizations: [{ id: 'org-arzov', key: 'ARZ', name: 'Arzov', role: 'admin' as const }] };
const task: Task = { id: 't1', identifier: 'STG-1', title: 'Teams', description: '', projectKey: 'STG', priority: 'medium', assigneeId: null, assignee: null, targetDate: null, repositories: ['stg-api'], resolution: null, archivedAt: null, status: 'todo', version: 1, createdBy: 'admin', createdAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' };
const pr = (number: number, state: string, branch: string | null = `feat/stg-1-${number}`) => ({ repository: 'stg-api', number, title: `PR ${number}`, url: `https://github.com/Arzov/stg-api/pull/${number}`, state, branch, updatedAt: 'now' });

describe('task repositories and linked pull requests', () => {
  it('shows repository tags and a pull request count on cards and rows', async () => {
    const plain = { ...task, id: 't2', identifier: 'STG-2', title: 'Plain', repositories: [] };
    const fetchMock = vi.fn(async (url: string) => url.startsWith('/api/tasks/pull-requests')
      ? json({ pullRequests: { t1: [pr(4, 'merged'), pr(5, 'open'), pr(6, 'closed')] } })
      : json({ tasks: [task, plain, { ...task, id: 't3', identifier: 'STG-3', title: 'Merged only', repositories: [] }], total: 3 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<TaskBoard catalog={catalog} user={user} onSessionExpired={vi.fn()} />);
    const card = await screen.findByRole('button', { name: /STG-1 Teams/ });
    expect(within(card).getByText('stg-api')).toBeInTheDocument();
    expect(await within(card).findByLabelText('Pull requests: 1 open, 1 merged, 1 closed')).toHaveTextContent('3');
    expect(within(screen.getByRole('button', { name: /STG-2 Plain/ })).queryByText(/stg-/)).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks/pull-requests?ids=t1%2Ct2%2Ct3', expect.anything());
    await userEvent.click(screen.getByRole('button', { name: 'List' }));
    expect(screen.getByRole('columnheader', { name: 'Repositories and PRs' })).toBeInTheDocument();
    expect(screen.getByLabelText('Pull requests: 1 open, 1 merged, 1 closed')).toBeInTheDocument();
  });

  it('tags a new task with its project repositories and resets them when the project changes', async () => {
    const fetchMock = vi.fn(async () => json({ task }, 201));
    vi.stubGlobal('fetch', fetchMock);
    const props = { onClose: vi.fn(), onCreated: vi.fn(), onSessionExpired: vi.fn() };
    render(<NewTask catalog={catalog} {...props} />);
    await userEvent.type(screen.getByLabelText('Title'), 'Teams');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Arzov/stg-app' }));
    await choose(userEvent, 'Project', 'Arzov');
    expect(screen.queryByRole('group', { name: 'Repositories' })).toBeNull();
    await choose(userEvent, 'Project', 'Streeling');
    expect(screen.getByRole('checkbox', { name: 'Arzov/stg-app' })).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Arzov/stg-api' }));
    await userEvent.click(screen.getByRole('button', { name: 'Create task' }));
    await waitFor(() => expect(props.onCreated).toHaveBeenCalled());
    expect(JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toMatchObject({ projectKey: 'STG', repositories: ['Arzov/stg-api'] });
  });

  it('edits task repositories and lists linked pull requests in details, or explains how they link', async () => {
    let pulls: unknown = { t1: [pr(2, 'closed'), pr(1, 'draft', null), pr(3, 'open')] };
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.startsWith('/api/tasks/pull-requests')) return pulls === 'down' ? json({ error: 'x' }, 503) : json({ pullRequests: pulls, ...pulls ? { inaccessible: ['stg-infra'] } : {} });
      if (url.endsWith('/events')) return json({ events: [] });
      if (init?.method === 'PATCH') return json({ task: { ...task, ...JSON.parse(String(init.body)), version: 2 } });
      return json({ task });
    });
    vi.stubGlobal('fetch', fetchMock);
    const view = render(<TaskDetails initialTask={task} catalog={catalog} user={user} onClose={vi.fn()} onSaved={vi.fn()} onSessionExpired={vi.fn()} />);
    const list = await screen.findByRole('region', { name: 'Pull requests' });
    await waitFor(() => expect(within(list).getAllByRole('link').map((link) => link.textContent)).toEqual(['PR 3', 'PR 1', 'PR 2']));
    expect(within(list).getByText('stg-api#3 · feat/stg-1-3')).toBeInTheDocument();
    expect(within(list).getByText('stg-api#1')).toBeInTheDocument();
    expect(within(list).getByText('Draft')).toBeInTheDocument();
    expect(within(list).getByText("You don't have access to stg-infra on GitHub, so pull requests there are not shown.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Arzov/stg-app' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === 'PATCH')).toBe(true));
    const patch = fetchMock.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === 'PATCH')!;
    expect(JSON.parse(String((patch[1] as RequestInit).body))).toEqual({ version: 1, repositories: ['stg-api', 'Arzov/stg-app'] });
    view.unmount();
    pulls = 'down';
    render(<TaskDetails initialTask={task} catalog={catalog} user={user} onClose={vi.fn()} onSaved={vi.fn()} onSessionExpired={vi.fn()} />);
    expect(await screen.findByText(/Unable to load pull requests/)).toBeInTheDocument();
    cleanup();
    pulls = undefined;
    render(<TaskDetails initialTask={task} catalog={catalog} user={user} onClose={vi.fn()} onSaved={vi.fn()} onSessionExpired={vi.fn()} />);
    expect(await screen.findByText(/Unable to load pull requests/)).toBeInTheDocument();
  });
});
