// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TaskDetails } from '../../apps/web/src/TaskForms.tsx';
import type { Task } from '../../packages/domain/src/tasks.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const task: Task = { id: 'task', identifier: 'STG-1', title: 'Change by collaborator', description: '', projectKey: 'streeling', priority: 'medium', type: 'task', department: null, targetDate: null, repositories: [], resolution: null, archivedAt: null, status: 'in_progress', version: 3, createdBy: 'contributor', createdAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' };
const user = { id: 'contributor', email: 'contributor@example.com', role: 'collaborator' as const, mustChangePassword: false, name: 'Synthetic Person', instanceOwner: false, organization: { id: 'org-arzov', key: 'arzov', name: 'Arzov' }, organizations: [{ id: 'org-arzov', key: 'arzov', name: 'Arzov', role: 'admin' as const }] };
const catalog = { organization: { key: 'arzov', name: 'Arzov' }, revision: 'test', projects: [{ key: 'streeling', name: 'Streeling' }], agents: [{ key: 'worker', name: 'Worker', role: 'general' }], skills: [] };

describe('collaborator completion means admin review', () => {
  it('submits a versioned review request and clearly waits for administrator acceptance', async () => {
    let current = task;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/events')) return new Response('{"events":[]}', { status: 200 });
      if (url.endsWith('/request-review') && init?.method === 'POST') current = { ...task, status: 'in_review', version: 4 };
      return new Response(JSON.stringify({ task: current }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<TaskDetails initialTask={task} catalog={catalog} user={user} onClose={vi.fn()} onSaved={vi.fn()} onSessionExpired={vi.fn()} />);
    const submit = await screen.findByRole('button', { name: 'Submit for review' });
    await waitFor(() => expect(submit).not.toBeDisabled());
    await userEvent.click(submit);
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks/task/request-review', expect.objectContaining({ method: 'POST', body: JSON.stringify({ version: 3 }) }));
    expect(await screen.findByText(/awaiting administrator approval/i)).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'Done' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Submit for review' })).toBeNull();
  });

  it.each([400, 401, 403, 404, 409, 500])('does not report review completion after HTTP %s', async (status) => {
    const expire = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.endsWith('/events') ? new Response('{"events":[]}', { status: 200 }) : new Response(JSON.stringify({ task }), { status: url.endsWith('/request-review') ? status : 200 })));
    render(<TaskDetails initialTask={task} catalog={catalog} user={user} onClose={vi.fn()} onSaved={vi.fn()} onSessionExpired={expire} />);
    const submit = await screen.findByRole('button', { name: 'Submit for review' });
    await waitFor(() => expect(submit).not.toBeDisabled());
    await userEvent.click(submit);
    if (status === 401) await waitFor(() => expect(expire).toHaveBeenCalled());
    else expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText(/awaiting administrator approval/i)).toBeNull();
  });

  it('requires saving edits and prevents repeated completion requests while pending', async () => {
    let release!: (response: Response) => void;
    const fetchMock = vi.fn((url: string) => url.endsWith('/request-review') ? new Promise<Response>((resolve) => { release = resolve; }) : Promise.resolve(new Response(JSON.stringify(url.endsWith('/events') ? { events: [] } : { task }), { status: 200 })));
    vi.stubGlobal('fetch', fetchMock);
    render(<TaskDetails initialTask={task} catalog={catalog} user={user} onClose={vi.fn()} onSaved={vi.fn()} onSessionExpired={vi.fn()} />);
    const submit = await screen.findByRole('button', { name: 'Submit for review' });
    await waitFor(() => expect(submit).not.toBeDisabled());
    await userEvent.type(screen.getByLabelText('Title'), ' edited');
    expect(submit).toBeDisabled();
    await userEvent.clear(screen.getByLabelText('Title'));
    await userEvent.type(screen.getByLabelText('Title'), task.title);
    await userEvent.click(submit);
    fireEvent.click(submit);
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/request-review'))).toHaveLength(1);
    release(new Response(JSON.stringify({ task: { ...task, status: 'in_review', version: 4 } }), { status: 200 }));
    expect(await screen.findByText(/awaiting administrator approval/i)).toBeTruthy();
  });
});
