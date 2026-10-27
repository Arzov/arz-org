// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NewTask, TaskDetails } from '../../apps/web/src/TaskForms.tsx';
import type { Task } from '../../packages/domain/src/tasks.ts';

const catalog = { organization: { key: 'arzov', name: 'Arzov' }, revision: 'test', projects: [{ key: 'arzov', name: 'Arzov' }], agents: [{ key: 'ceo', name: 'CEO', role: 'ceo' }], skills: [] };
const base: Task = { id: 'task', identifier: 'ARZ-1', title: 'Synthetic task', description: 'Description', projectKey: 'arzov', priority: 'medium', type: 'task', department: null, targetDate: null, resolution: null, status: 'backlog', version: 1, createdBy: 'admin', createdAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' };
const user = { id: 'admin', email: 'admin@example.com', role: 'admin' as const, mustChangePassword: false };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const callbacks = () => ({ onClose: vi.fn(), onSaved: vi.fn(), onSessionExpired: vi.fn() });

function server(task: Task = base, mutationStatus = 200, auditStatus = 200) {
  let current = task;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/events')) return json({ events: [] }, auditStatus);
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
    await userEvent.selectOptions(screen.getByLabelText('Priority'), 'urgent');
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
    await userEvent.selectOptions(screen.getByLabelText('Status'), to);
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

  it('edits the type label, department and target date and previews the markdown checklist', async () => {
    const task = { ...base, description: '## Objective\nShip it\n\n## Tasks\n- [ ] Draft\n- [x] Review' };
    const fetchMock = server(task);
    await details(task);
    await userEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(screen.getByRole('heading', { name: 'Objective' })).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox').map((box) => (box as HTMLInputElement).checked)).toEqual([false, true]);
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Project')).toBeDisabled();
    expect(screen.getByLabelText('Project')).toHaveDisplayValue('Arzov');
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'bug');
    await userEvent.selectOptions(screen.getByLabelText('Department'), 'tch');
    fireEvent.change(screen.getByLabelText('Target date'), { target: { value: '2026-12-01' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Changes saved.')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks/task', expect.objectContaining({ body: JSON.stringify({ version: 1, type: 'bug', department: 'tch', targetDate: '2026-12-01' }) }));
  });

  it('creates a task with a type label and a description template, and shows a closed task resolution', async () => {
    const fetchMock = vi.fn(async () => json({ task: base }, 201));
    vi.stubGlobal('fetch', fetchMock);
    const props = { onClose: vi.fn(), onCreated: vi.fn(), onSessionExpired: vi.fn() };
    render(<NewTask catalog={catalog} {...props} />);
    expect(screen.getByLabelText('Description')).toHaveValue('## Objective\n\n\n## Tasks\n- [ ] ');
    await userEvent.type(screen.getByLabelText('Title'), 'New feature');
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'feature');
    await userEvent.click(screen.getByRole('button', { name: 'Create task' }));
    await waitFor(() => expect(props.onCreated).toHaveBeenCalled());
    const body = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body).toMatchObject({ title: 'New feature', type: 'feature', department: null, targetDate: null, projectKey: 'arzov' });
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
    await userEvent.selectOptions(screen.getByLabelText('Priority'), 'high');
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
      await userEvent.click(screen.getByRole('button', { name: /Reload task/ }));
      await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    }
  });

  it.each(['done', 'cancelled'] as const)('keeps collaborator terminal task %s read-only', async (status) => {
    const task = { ...base, status };
    server(task);
    await details(task, callbacks(), 'collaborator');
    expect(screen.getByLabelText('Title')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    expect(screen.getByText('Terminal tasks are read-only for collaborators.')).toBeTruthy();
    fireEvent.submit(screen.getByRole('button', { name: 'Save changes' }).closest('form')!);
  });

  it.each([401, 404, 500])('handles detail loading errors HTTP %s', async (status) => {
    const fetchMock = vi.fn(async (url: string) => url.endsWith('/events') ? json({ events: [] }) : json({}, status));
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
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('/events')
      ? json({ events: valid ? [{ id: 'event', taskId: base.id, actorId: 'human', action: 'transitioned', fromStatus: 'backlog', toStatus: 'todo', version: 2, createdAt: base.createdAt }] : null })
      : json({ task: base })));
    await details();
    expect(await screen.findByRole('alert')).toBeTruthy();
    valid = true;
    await userEvent.click(screen.getByRole('button', { name: 'Retry activity' }));
    expect(await screen.findByText('transitioned')).toBeTruthy();
    expect(screen.getByText(/by human/)).toBeTruthy();
  });
});
