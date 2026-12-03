// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NewTask, TaskDetails } from '../../apps/web/src/TaskForms.tsx';
import { choose } from '../ui.ts';
import type { Task } from '../../packages/domain/src/tasks.ts';

const catalog = { organization: { key: 'AUR', name: 'Aurora' }, revision: 'test', projects: [{ key: 'AUR', name: 'Aurora' }], agents: [{ key: 'ceo', name: 'CEO', role: 'ceo' }], skills: [], labels: ['bug'] };
const base: Task = { id: 'task', identifier: 'AUR-1', title: 'Synthetic task', description: 'Description', projectKey: 'AUR', priority: 'medium', assigneeId: null, assignee: null, targetDate: null, repositories: [], resolution: null, archivedAt: null, status: 'backlog', version: 1, createdBy: 'admin', createdAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' };
const user = { id: 'admin', email: 'admin@example.com', role: 'admin' as const, mustChangePassword: false, name: 'Synthetic Person', instanceOwner: false, organization: { id: 'org-aurora', key: 'AUR', name: 'Aurora' }, organizations: [{ id: 'org-aurora', key: 'AUR', name: 'Aurora', role: 'admin' as const }] };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const emptyTestingHistory = { revisions: [], restricted: false, truncated: false };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const callbacks = () => ({ onClose: vi.fn(), onSaved: vi.fn(), onSessionExpired: vi.fn() });

function server(task: Task = base, mutationStatus = 200, auditStatus = 200) {
  let current = task;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/local-validation')) return json(emptyTestingHistory);
    if (url.endsWith('/events')) return json({ events: [] }, auditStatus);
    if (url.endsWith('/comments')) return json({ comments: [] });
    if (init?.method === 'PATCH') {
      const input = JSON.parse(String(init.body)); current = { ...current, ...input, version: current.version + 1 };
      return json({ task: current }, mutationStatus);
    }
    return json({ task: current });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function details(task = base, props = callbacks(), role: 'admin' | 'collaborator' = 'admin') {
  const view = render(<TaskDetails initialTask={task} catalog={catalog} user={{ ...user, role }} {...props} />);
  await waitFor(() => expect(screen.queryByText('Loading current details…')).toBeNull());
  return { view, props, dialog: screen.getByRole('dialog') };
}

describe('new task and details forms', () => {
  it('validates blank input and disables creation without an approved project', async () => {
    const props = { onClose: vi.fn(), onCreated: vi.fn(), onSessionExpired: vi.fn() };
    const view = render(<NewTask catalog={{ ...catalog, projects: [] }} {...props} />);
    expect(screen.getByRole('button', { name: 'Create task' })).toBeDisabled();
    fireEvent.submit(screen.getByRole('button', { name: 'Create task' }).closest('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a title');
    view.unmount();
    render(<NewTask catalog={catalog} {...props} />);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(props.onClose).toHaveBeenCalled();
  });

  it.each([400, 401, 403, 404, 409, 429, 500])('handles failed creation HTTP %s', async (status) => {
    vi.stubGlobal('fetch', vi.fn(async () => json({}, status)));
    const props = { onClose: vi.fn(), onCreated: vi.fn(), onSessionExpired: vi.fn() };
    render(<NewTask catalog={catalog} {...props} />);
    await userEvent.type(screen.getByLabelText('Title'), 'New work');
    await userEvent.type(screen.getByLabelText('Description'), 'New description');
    await choose(userEvent, 'Priority', 'Urgent');
    await userEvent.click(screen.getByRole('button', { name: 'Create task' }));
    if (status === 401) await waitFor(() => expect(props.onSessionExpired).toHaveBeenCalled());
    else expect(await screen.findByRole('alert')).toBeTruthy();
    expect(props.onCreated).not.toHaveBeenCalled();
  });

  it('blocks duplicate creation while pending and ignores results after the dialog unmounts', async () => {
    let release!: (value: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => { release = resolve; }));
    vi.stubGlobal('fetch', fetchMock);
    const props = { onClose: vi.fn(), onCreated: vi.fn(), onSessionExpired: vi.fn() };
    const view = render(<NewTask catalog={catalog} {...props} />);
    await userEvent.type(screen.getByLabelText('Title'), 'New work');
    const form = screen.getByRole('button', { name: 'Create task' }).closest('form')!;
    fireEvent.submit(form);
    await screen.findByRole('button', { name: 'Creating…' });
    fireEvent.submit(form);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    view.unmount();
    release(json({ task: base }));
    await Promise.resolve();
    expect(props.onCreated).not.toHaveBeenCalled();
  });

  it.each([
    ['in_review', 'done', 'accept'], ['todo', 'cancelled', 'cancel'], ['done', 'todo', 'reopen'],
  ] as const)('requires typed %s → %s confirmation %s', async (from, to, word) => {
    const task = { ...base, status: from };
    const fetchMock = server(task);
    await details(task);
    await choose(userEvent, 'Status', { in_review: 'In review', done: 'Done', cancelled: 'Cancelled', todo: 'Todo', backlog: 'Backlog' }[to]!);
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    fireEvent.submit(screen.getByRole('button', { name: 'Save changes' }).closest('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent(`Type ${word}`);
    await userEvent.type(screen.getByLabelText(`Type ${word} to confirm`), word);
    const closing = to !== 'todo';
    if (closing) {
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
      await userEvent.type(screen.getByLabelText('Resolution comment'), 'Outcome recorded');
    } else expect(screen.queryByLabelText('Resolution comment')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Changes saved.')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks/task', expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ version: 1, status: to, confirmation: word, ...(closing ? { resolution: 'Outcome recorded' } : {}) }) }));
  });

  it('edits the target date and labels from the organization vocabulary, and previews the markdown checklist', async () => {
    const task = { ...base, description: '## Objective\nShip it\n\n## Tasks\n- [ ] Draft\n- [x] Review' };
    const fetchMock = server(task);
    await details(task);
    await userEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(screen.getByRole('heading', { name: 'Objective' })).toBeInTheDocument();
    // The checklist boxes of the preview, not the label picker's.
    expect(screen.getAllByRole('checkbox').filter((box) => !box.id.startsWith('task-label-')).map((box) => box.getAttribute('aria-checked'))).toEqual(['false', 'true']);
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Project')).toBeDisabled();
    expect(screen.getByLabelText('Project')).toHaveTextContent('Aurora');
    // Type and department no longer exist: only the vocabulary's labels, picked from a list.
    expect(screen.queryByLabelText('Type')).toBeNull();
    expect(screen.queryByLabelText('Department')).toBeNull();
    await userEvent.click(screen.getByRole('checkbox', { name: 'bug' }));
    fireEvent.change(screen.getByLabelText('Target date'), { target: { value: '2026-12-01' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Changes saved.')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks/task', expect.objectContaining({ body: JSON.stringify({ version: 1, targetDate: '2026-12-01', labels: ['bug'] }) }));
  });

  it('creates a task with a description template, and shows a closed task resolution', async () => {
    const fetchMock = vi.fn(async () => json({ task: base }, 201));
    vi.stubGlobal('fetch', fetchMock);
    const props = { onClose: vi.fn(), onCreated: vi.fn(), onSessionExpired: vi.fn() };
    render(<NewTask catalog={catalog} {...props} />);
    expect(screen.getByLabelText('Description')).toHaveValue('## Objective\n\n\n## Tasks\n- [ ] ');
    await userEvent.type(screen.getByLabelText('Title'), 'New feature');
    expect(screen.queryByLabelText('Type')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Create task' }));
    await waitFor(() => expect(props.onCreated).toHaveBeenCalled());
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body).toMatchObject({ title: 'New feature', targetDate: null, projectKey: 'AUR' });
    expect(body).not.toHaveProperty('type');
    expect(body).not.toHaveProperty('department');
    cleanup();
    server({ ...base, status: 'done', resolution: 'Shipped **v1**' });
    await details({ ...base, status: 'done', resolution: 'Shipped **v1**' });
    expect(screen.getByRole('heading', { name: 'Resolution' })).toBeInTheDocument();
    expect(screen.getByText('v1')).toHaveProperty('tagName', 'STRONG');
  });

  it('edits all actual metadata and rejects a blank title', async () => {
    const fetchMock = server(base);
    await details(base);
    expect(screen.queryByLabelText('Assignee agent')).toBeNull();
    await userEvent.clear(screen.getByLabelText('Title'));
    fireEvent.submit(screen.getByRole('button', { name: 'Save changes' }).closest('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a title');
    await userEvent.type(screen.getByLabelText('Title'), 'Edited title');
    await userEvent.type(screen.getByLabelText('Description'), ' edited');
    await choose(userEvent, 'Priority', 'High');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Changes saved.')).toBeTruthy();
    expect(fetchMock.mock.calls.some(([, init]) => init?.body && String(init.body).includes('"priority":"high"'))).toBe(true);
  });

  it.each([401, 403, 404, 409, 500])('handles failed task save HTTP %s and requires reload after conflict', async (status) => {
    server(base, status);
    const { props } = await details();
    await userEvent.type(screen.getByLabelText('Title'), ' edit');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    if (status === 401) await waitFor(() => expect(props.onSessionExpired).toHaveBeenCalled());
    else expect(await screen.findByRole('alert')).toBeTruthy();
    expect(props.onSaved).not.toHaveBeenCalled();
    if (status === 409) {
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
      await userEvent.click(screen.getByRole('button', { name: /Reload task|Discard changes/ }));
      await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    }
  });

  it.each(['done', 'cancelled'] as const)('lets a collaborator edit a %s task: finished work is not locked', async (status) => {
    const task = { ...base, status };
    server(task);
    await details(task, callbacks(), 'collaborator');
    expect(screen.getByLabelText('Title')).toBeEnabled();
    expect(screen.queryByText(/read-only for collaborators/)).toBeNull();
    await userEvent.type(screen.getByLabelText('Title'), ' (follow-up)');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
  });

  it.each([401, 404, 500])('handles detail loading errors HTTP %s', async (status) => {
    const fetchMock = vi.fn(async (url: string) => url.endsWith('/local-validation') ? json(emptyTestingHistory) : url.endsWith('/events') ? json({ events: [] }) : json({}, status));
    vi.stubGlobal('fetch', fetchMock);
    const { props } = await details();
    if (status === 401) await waitFor(() => expect(props.onSessionExpired).toHaveBeenCalled());
    else expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it.each([401, 500])('handles audit loading errors HTTP %s with retry', async (status) => {
    server(base, 200, status);
    const { props } = await details();
    if (status === 401) await waitFor(() => expect(props.onSessionExpired).toHaveBeenCalled());
    else {
      expect(await screen.findByRole('alert')).toBeTruthy();
      await userEvent.click(screen.getByRole('button', { name: 'Retry activity' }));
      expect(await screen.findByRole('alert')).toBeTruthy();
    }
  });

  it('rejects invalid audit data and renders actual transition history', async () => {
    let valid = false;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('/local-validation') ? json(emptyTestingHistory) : url.endsWith('/comments') ? json({ comments: [] }) : url.endsWith('/events')
      ? json({ events: valid ? [{ id: 'event', taskId: base.id, actorId: 'human', action: 'transitioned', fromStatus: 'backlog', toStatus: 'todo', version: 2, createdAt: base.createdAt }] : null })
      : json({ task: base })));
    await details();
    expect(await screen.findByRole('alert')).toBeTruthy();
    valid = true;
    await userEvent.click(screen.getByRole('button', { name: 'Retry activity' }));
    expect(await screen.findByText('transitioned')).toBeTruthy();
    expect(screen.getByText(/by human/)).toBeTruthy();
  });

  it('archives and restores a task, keeping archived tasks read-only', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/local-validation')) return json(emptyTestingHistory);
      if (url.endsWith('/events')) return json({ events: [] });
      if (url.endsWith('/archive')) return json({ task: { ...base, version: 2, archivedAt: '2026-10-27T00:00:00Z' } });
      if (url.endsWith('/restore')) return json({ task: { ...base, version: 3, archivedAt: null } });
      return json({ task: base });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { props } = await details(base, callbacks(), 'collaborator');
    await userEvent.click(screen.getByRole('button', { name: 'Task actions' }));
    expect(screen.queryByRole('menuitem', { name: 'Delete task' })).toBeNull();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Archive' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks/task/archive', expect.objectContaining({ method: 'POST', body: JSON.stringify({ version: 1 }) }));
    expect(await screen.findByText(/This task is archived/)).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toBeDisabled();
    expect(props.onSaved).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Task actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Restore' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks/task/restore', expect.objectContaining({ body: JSON.stringify({ version: 2 }) }));
    await waitFor(() => expect(screen.getByLabelText('Title')).not.toBeDisabled());
  });

  it('lets an administrator delete a task permanently only after typing delete', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/local-validation')) return json(emptyTestingHistory);
      if (url.endsWith('/events')) return json({ events: [] });
      if (init?.method === 'DELETE') return json({ deleted: true });
      return json({ task: base });
    });
    vi.stubGlobal('fetch', fetchMock);
    const props = { ...callbacks(), onDeleted: vi.fn() };
    render(<TaskDetails initialTask={base} catalog={catalog} user={user} {...props} />);
    await waitFor(() => expect(screen.queryByText('Loading current details…')).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: 'Task actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete task' }));
    const confirm = screen.getByRole('button', { name: 'Delete permanently' });
    expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Type delete to confirm'), 'delete');
    await userEvent.click(confirm);
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks/task', expect.objectContaining({ method: 'DELETE', body: JSON.stringify({ confirmation: 'delete' }) }));
    await waitFor(() => expect(props.onDeleted).toHaveBeenCalled());
  });

  it('reports failed archive and delete requests', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/local-validation')) return json(emptyTestingHistory);
      if (url.endsWith('/events')) return json({ events: [] });
      if (url.endsWith('/comments')) return json({ comments: [] });
      if (url.endsWith('/archive') || init?.method === 'DELETE') return json({ error: 'conflict' }, 409);
      return json({ task: base });
    }));
    render(<TaskDetails initialTask={base} catalog={catalog} user={user} {...callbacks()} onDeleted={vi.fn()} />);
    await waitFor(() => expect(screen.queryByText('Loading current details…')).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: 'Task actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Archive' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/changed since you opened it/);
    await userEvent.click(screen.getByRole('button', { name: /Reload task|Discard changes/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Task actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete task' }));
    await userEvent.type(screen.getByLabelText('Type delete to confirm'), 'delete');
    await userEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/changed since you opened it/);
    await userEvent.click(screen.getByRole('button', { name: 'Keep task' }));
    expect(screen.queryByLabelText('Type delete to confirm')).toBeNull();
  });
});
