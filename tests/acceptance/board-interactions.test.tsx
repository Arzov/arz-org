// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TaskBoard } from '../../apps/web/src/TaskBoard.tsx';
import { Workspace } from '../../apps/web/src/Workspace.tsx';
import type { Task } from '../../packages/domain/src/tasks.ts';

const catalog = { organization: { key: 'arzov', name: 'Arzov' }, revision: 'test', projects: [{ key: 'arzov', name: 'Arzov' }], agents: [{ key: 'ceo', name: 'CEO', role: 'ceo' }], skills: [] };
const task: Task = { id: 'task', identifier: 'ARZ-1', title: 'Synthetic task', description: '', projectKey: 'arzov', priority: 'medium', type: 'task', department: null, targetDate: null, repositories: [], resolution: null, archivedAt: null, status: 'todo', version: 1, createdBy: 'admin', createdAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' };
const user = { id: 'admin', email: 'admin@example.com', role: 'admin' as const, mustChangePassword: false, name: 'Synthetic Person', instanceOwner: false, organization: { id: 'org-arzov', key: 'arzov', name: 'Arzov' }, organizations: [{ id: 'org-arzov', key: 'arzov', name: 'Arzov', role: 'admin' as const }] };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); window.history.replaceState({}, '', '/'); });

function transfer(id = task.id) { return { getData: vi.fn(() => id), setData: vi.fn(), effectAllowed: 'move', dropEffect: 'move' }; }
function mockBoard(current = task, mutationStatus = 200) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => init?.method === 'PATCH'
    ? json({ task: { ...current, ...JSON.parse(String(init.body)), version: current.version + 1 } }, mutationStatus)
    : json({ tasks: [current], total: 1 }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('board interaction and failure boundaries', () => {
  it.each([400, 401, 403, 404, 409, 500])('does not optimistically move on failed drag HTTP %s', async (status) => {
    const fetchMock = mockBoard(task, status);
    const expired = vi.fn();
    render(<TaskBoard catalog={catalog} user={user} onSessionExpired={expired} />);
    await screen.findByRole('button', { name: /ARZ-1/ });
    const dataTransfer = transfer();
    fireEvent.drop(screen.getByRole('region', { name: 'In progress' }), { dataTransfer });
    if (status === 401) await waitFor(() => expect(expired).toHaveBeenCalled());
    else expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Todo' })).toHaveTextContent('Synthetic task');
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(1);
    if (status !== 401) await userEvent.click(screen.getByRole('button', { name: 'Reload collection' }));
  });

  it('ignores unknown/unchanged drops and requires separate confirmation for terminal lanes', async () => {
    const fetchMock = mockBoard();
    render(<TaskBoard catalog={catalog} user={user} onSessionExpired={vi.fn()} />);
    await screen.findByRole('button', { name: /ARZ-1/ });
    fireEvent.drop(screen.getByRole('region', { name: 'Todo' }), { dataTransfer: transfer('unknown') });
    fireEvent.drop(screen.getByRole('region', { name: 'Todo' }), { dataTransfer: transfer() });
    fireEvent.drop(screen.getByRole('region', { name: 'In review' }), { dataTransfer: transfer() });
    expect(await screen.findByRole('alert')).toHaveTextContent('not allowed');
    fireEvent.drop(screen.getByRole('region', { name: 'Done' }), { dataTransfer: transfer() });
    expect(await screen.findByText(/was not moved/)).toBeTruthy();
    fireEvent.drop(screen.getByRole('region', { name: 'Cancelled' }), { dataTransfer: transfer() });
    expect(await screen.findByText(/was not moved/)).toBeTruthy();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(0);
    const broken = transfer(); broken.getData.mockImplementation(() => { throw new Error('Synthetic transfer failure'); });
    fireEvent.drop(screen.getByRole('region', { name: 'Todo' }), { dataTransfer: broken });
  });

  it('prevents concurrent drag writes and tolerates browser transfer failures', async () => {
    let release!: (value: Response) => void;
    const pending = new Promise<Response>((resolve) => { release = resolve; });
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => init?.method === 'PATCH' ? pending : Promise.resolve(json({ tasks: [task], total: 1 })));
    vi.stubGlobal('fetch', fetchMock);
    render(<TaskBoard catalog={catalog} user={user} onSessionExpired={vi.fn()} />);
    const card = await screen.findByRole('button', { name: /ARZ-1/ });
    const broken = transfer(); broken.setData.mockImplementation(() => { throw new Error('Synthetic transfer failure'); });
    fireEvent.dragStart(card, { dataTransfer: broken });
    fireEvent.drop(screen.getByRole('region', { name: 'In progress' }), { dataTransfer: transfer() });
    await screen.findByText(/Saving task move/);
    fireEvent.drop(screen.getByRole('region', { name: 'Blocked' }), { dataTransfer: transfer() });
    fireEvent.dragOver(screen.getByRole('region', { name: 'Blocked' }), { dataTransfer: transfer() });
    fireEvent.dragStart(card, { dataTransfer: transfer() });
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(1);
    release(json({ task: { ...task, status: 'in_progress', version: 2 } }));
    await waitFor(() => expect(screen.queryByText(/Saving task move/)).toBeNull());
  });

  it('rejects an unconfirmed successful move and aborts pending movement on unmount', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => init?.method === 'PATCH' ? json({ task }) : json({ tasks: [task], total: 1 })));
    const view = render(<TaskBoard catalog={catalog} user={user} onSessionExpired={vi.fn()} />);
    await screen.findByRole('button', { name: /ARZ-1/ });
    fireEvent.drop(screen.getByRole('region', { name: 'In progress' }), { dataTransfer: transfer() });
    expect(await screen.findByRole('alert')).toHaveTextContent('not been moved');
    view.unmount();
    let release!: (value: Response) => void;
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => init?.method === 'PATCH' ? new Promise<Response>((resolve) => { release = resolve; }) : Promise.resolve(json({ tasks: [task], total: 1 }))));
    const late = render(<TaskBoard catalog={catalog} user={user} onSessionExpired={vi.fn()} />);
    await screen.findByRole('button', { name: /ARZ-1/ });
    fireEvent.drop(screen.getByRole('region', { name: 'In progress' }), { dataTransfer: transfer() });
    await screen.findByText(/Saving task move/);
    late.unmount();
    await act(async () => { release(json({ task: { ...task, status: 'in_progress', version: 2 } })); });
  });

  it('rejects malformed collections, retries failed loads and handles expired collection reads', async () => {
    let valid = false;
    vi.stubGlobal('fetch', vi.fn(async () => json(valid ? { tasks: [], total: 0 } : { tasks: null, total: 2 })));
    const view = render(<TaskBoard catalog={catalog} user={user} onSessionExpired={vi.fn()} />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    valid = true;
    await userEvent.click(screen.getByRole('button', { name: 'Retry tasks' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: 'List' }));
    expect(screen.getByText(/No matching tasks/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Board' }));
    view.unmount();
    const expire = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)));
    render(<TaskBoard catalog={catalog} user={user} onSessionExpired={expire} />);
    await waitFor(() => expect(expire).toHaveBeenCalled());
  });

  it('uses stable fallback project references and opens list details', async () => {
    const current = { ...task, projectKey: 'retired-project' };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.includes('/events') ? json({ events: [] }) : url.includes('/api/tasks/task') ? json({ task: current }) : json({ tasks: [current], total: 1 })));
    render(<TaskBoard catalog={catalog} user={user} onSessionExpired={vi.fn()} />);
    await screen.findByRole('button', { name: /ARZ-1/ });
    expect(screen.getByText('retired-project')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'List' }));
    await userEvent.click(screen.getByRole('button', { name: /ARZ-1/ }));
    expect(await screen.findByRole('dialog', { name: 'Task details' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Close Task details' }));
  });
});

describe('workspace navigation and optional preferences', () => {
  it('opens/closes mobile navigation and closes it on desktop resize', async () => {
    window.history.replaceState({}, '', '/#tasks');
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/catalog' ? json(catalog) : json({ tasks: [], total: 0 })));
    render(<Workspace user={user} onSessionExpired={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Tasks' });
    await userEvent.click(screen.getByRole('button', { name: 'Open sidebar' }));
    expect(screen.getByRole('dialog', { name: 'Workspace sidebar' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Close sidebar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Open sidebar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close navigation' }));
    await userEvent.click(screen.getByRole('button', { name: 'Open sidebar' }));
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 500 });
    fireEvent(window, new Event('resize'));
    expect(screen.getByRole('dialog', { name: 'Workspace sidebar' })).toBeTruthy();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
    fireEvent(window, new Event('resize'));
    expect(screen.queryByRole('dialog', { name: 'Workspace sidebar' })).toBeNull();
  });

  it('supports the members route and unknown-route fallback without a switcher for a collaborator in a single organization', async () => {
    window.history.replaceState({}, '', '/#members');
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/catalog' ? json(catalog) : json({ tasks: [], total: 0 })));
    render(<Workspace user={{ ...user, role: 'collaborator', organizations: [{ ...user.organizations[0]!, role: 'collaborator' }] }} onSessionExpired={vi.fn()} />);
    expect(await screen.findByRole('heading', { name: 'Members' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Switch organization/ })).toBeNull();
    window.history.replaceState({}, '', '/#unknown');
    fireEvent(window, new Event('hashchange'));
    expect(await screen.findByRole('heading', { name: 'Tasks' })).toBeTruthy();
  });

  it('keeps theme/navigation usable when browser preference storage is unavailable', async () => {
    window.history.replaceState({}, '', '/#projects');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Synthetic storage error'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Synthetic storage error'); });
    vi.stubGlobal('fetch', vi.fn(async () => json(catalog)));
    render(<Workspace user={user} onSessionExpired={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Projects' });
    await userEvent.click(screen.getByRole('button', { name: /Theme/ }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    await userEvent.click(screen.getByRole('button', { name: /Theme/ }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('shows archived tasks only when requested', async () => {
    const fetchMock = vi.fn(async (_url: string) => json({ tasks: [], total: 0 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<TaskBoard catalog={catalog} user={user} onSessionExpired={vi.fn()} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls.every(([url]) => !String(url).includes('archived'))).toBe(true);
    await userEvent.click(screen.getByLabelText('Show archived'));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('archived=true'))).toBe(true));
  });
});
