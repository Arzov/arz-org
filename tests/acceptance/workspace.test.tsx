// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Workspace } from '../../apps/web/src/Workspace.tsx';
import { choose } from '../ui.ts';

const user = { id: 'synthetic-admin', email: 'admin@aurora.local', role: 'admin' as const, mustChangePassword: false, name: 'Synthetic Person', instanceOwner: false, organization: { id: 'org-aurora', key: 'AUR', name: 'Aurora' }, organizations: [{ id: 'org-aurora', key: 'AUR', name: 'Aurora', role: 'admin' as const }] };
const catalog = {
  organization: { id: 'org-aurora', key: 'AUR', name: 'Aurora' }, revision: 'synthetic',
  projects: [{ key: 'AUR', name: 'Aurora', acronym: 'AUR', repositories: [] }, { key: 'STL', name: 'Stellar', acronym: 'STL', repositories: [] }],
  agents: [{ key: 'ceo', name: 'CEO', reportsTo: null, skills: ['aur-str-core'], version: 1, profiles: ['codex', 'claude'] }],
  skills: [{ id: 's-core', key: 'aur-str-core', name: 'aur-str-core', description: 'Shared rules', scope: 'organization', version: 1 }],
};
const task = {
  id: 'synthetic-task', identifier: 'STL-1', title: 'Match filters', description: 'Task details',
  projectKey: 'STL', priority: 'medium', type: 'task', department: null, targetDate: null, repositories: [], resolution: null, archivedAt: null, status: 'backlog', version: 1,
  createdBy: user.id, createdAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z',
};
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
beforeEach(() => { window.history.replaceState({}, '', '/#tasks'); });
afterEach(() => { cleanup(); window.history.replaceState({}, '', '/'); localStorage.clear(); vi.unstubAllGlobals(); });

function mockServer(initial = [task]) {
  let tasks = [...initial];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/catalog') return response(catalog);
    if (url === '/api/runtime/usage') return response({ usage: [] });
    if (url.endsWith('/comments')) return response({ comments: [] });
    if (url.endsWith('/events')) return response({ events: [{ id: 'event', action: 'created', actorId: user.id, toStatus: 'backlog', version: 1, createdAt: task.createdAt }] });
    if (url === '/api/tasks' && init?.method === 'POST') {
      const input = JSON.parse(String(init.body));
      const created = { ...task, ...input, id: 'new-task', identifier: 'STL-2' };
      tasks = [created, ...tasks];
      return response({ task: created }, 201);
    }
    if (url.startsWith('/api/tasks/') && init?.method === 'PATCH') {
      const input = JSON.parse(String(init.body));
      const updated = { ...tasks[0], ...input, version: tasks[0].version + 1 };
      tasks = [updated];
      return response({ task: updated });
    }
    if (url.startsWith('/api/tasks/')) return response({ task: tasks[0] });
    if (url.startsWith('/api/tasks')) return response({ tasks, total: tasks.length });
    return response({}, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('Paperclip-inspired workspace with real task endpoints', () => {
  it('collapses and restores the navigation without losing access to the workspace', async () => {
    mockServer();
    render(<Workspace user={user} onSessionExpired={vi.fn()} />);
    await screen.findByRole('button', { name: /STL-1.*Match filters/i });
    expect(screen.queryByRole('slider')).toBeNull();
    const resizer = screen.getByRole('separator', { name: 'Resize navigation' });
    fireEvent.pointerDown(resizer, { pointerId: 1, clientX: 300 });
    fireEvent.pointerMove(resizer, { pointerId: 1, clientX: 360 });
    expect(JSON.parse(localStorage.getItem('zorg-panel-navigation')!)).toMatchObject({ width: 296 });
    fireEvent.pointerMove(resizer, { pointerId: 1, clientX: 9000 });
    expect(JSON.parse(localStorage.getItem('zorg-panel-navigation')!)).toMatchObject({ width: 360 });
    fireEvent.pointerUp(resizer, { pointerId: 1 });
    fireEvent.keyDown(resizer, { key: 'ArrowLeft' });
    expect(JSON.parse(localStorage.getItem('zorg-panel-navigation')!)).toMatchObject({ width: 352 });
    fireEvent.keyDown(resizer, { key: 'Home' });
    expect(JSON.parse(localStorage.getItem('zorg-panel-navigation')!)).toMatchObject({ width: 180 });
    await userEvent.click(screen.getByRole('button', { name: 'Collapse navigation' }));
    expect(screen.getByRole('button', { name: 'Expand navigation' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Workspace sidebar' })).not.toHaveAttribute('inert');
    for (const name of ['Tasks', 'Projects', 'Agents']) {
      const link = screen.getByRole('link', { name });
      expect(link).toHaveAttribute('title', name);
      expect(link.querySelector('svg')).not.toBeNull();
    }
    await userEvent.click(screen.getByRole('button', { name: 'Expand navigation' }));
    expect(screen.getByRole('navigation', { name: 'Workspace' })).toBeInTheDocument();
  });
  it('shows single-company navigation, seven board columns and no fake execution controls', async () => {
    mockServer();
    render(<Workspace user={user} onSessionExpired={vi.fn()} />);
    expect(await screen.findByRole('button', { name: /STL-1.*Match filters/i })).toBeTruthy();
    const navigation = screen.getByRole('navigation', { name: /workspace/i });
    for (const name of ['Tasks', 'Projects', 'Agents', 'Skills', 'Members']) expect(within(navigation).getByRole('link', { name })).toBeTruthy();
    for (const name of ['Backlog', 'Todo', 'In progress', 'In review', 'Blocked', 'Done', 'Cancelled']) expect(screen.getByRole('region', { name })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /run agent/i })).toBeNull();
    expect(screen.queryByRole('combobox', { name: /organization/i })).toBeNull();
  });

  it('creates a task through the API and switches between board and list without separate data', async () => {
    const fetchMock = mockServer([]);
    render(<Workspace user={user} onSessionExpired={vi.fn()} />);
    await screen.findByRole('button', { name: 'New task' });
    await userEvent.click(screen.getByRole('button', { name: 'New task' }));
    const dialog = screen.getByRole('dialog', { name: 'New task' });
    await userEvent.type(within(dialog).getByLabelText('Title'), 'Create invitation flow');
    await choose(userEvent, within(dialog).getByLabelText('Project'), 'Stellar');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create task' }));
    expect(await screen.findByRole('button', { name: /STL-2.*Create invitation flow/i })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks', expect.objectContaining({ method: 'POST' }));
    await userEvent.click(screen.getByRole('button', { name: 'List' }));
    expect(screen.getByRole('table', { name: 'Tasks' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /STL-2.*Create invitation flow/i })).toBeTruthy();
  });

  it('filters and searches through the server collection endpoint', async () => {
    const fetchMock = mockServer();
    render(<Workspace user={user} onSessionExpired={vi.fn()} />);
    await screen.findByRole('button', { name: /STL-1/i });
    await choose(userEvent, 'Filter by project', 'Stellar');
    await userEvent.type(screen.getByLabelText('Search tasks'), 'match');
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url.startsWith('/api/tasks?') && url.includes('projectKey=STL') && url.includes('search=match'))).toBe(true));
  });

  it('opens task details, updates status with a version and renders audit events', async () => {
    const fetchMock = mockServer();
    render(<Workspace user={user} onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /STL-1.*Match filters/i }));
    const detail = await screen.findByRole('dialog', { name: /Task details/i });
    await choose(userEvent, within(detail).getByLabelText('Status'), 'Todo');
    await userEvent.click(within(detail).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/tasks/synthetic-task', expect.objectContaining({ method: 'PATCH', body: expect.stringContaining('"version":1') })));
    expect(await within(detail).findByText(/created/i)).toBeTruthy();
  });

  it('reports stale-write conflicts without presenting a failed edit as saved', async () => {
    const fetchMock = mockServer();
    const original = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url, init) => init?.method === 'PATCH' ? response({ error: 'Task changed. Reload before saving.' }, 409) : original(url, init));
    render(<Workspace user={user} onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /STL-1.*Match filters/i }));
    const detail = await screen.findByRole('dialog', { name: /Task details/i });
    await userEvent.type(within(detail).getByLabelText('Title'), ' updated');
    await userEvent.click(within(detail).getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/changed|conflict|reload/i);
  });

  it('provides functional definition routes, theme selection and members navigation for every role', async () => {
    mockServer();
    const view = render(<Workspace user={user} onSessionExpired={vi.fn()} />);
    await screen.findByRole('button', { name: /STL-1/i });
    const navigation = screen.getByRole('navigation', { name: /workspace/i });
    await userEvent.click(within(navigation).getByRole('link', { name: 'Projects' }));
    expect(await screen.findByRole('heading', { name: 'Projects' })).toBeTruthy();
    await userEvent.click(within(navigation).getByRole('link', { name: 'Agents' }));
    expect(await screen.findByRole('heading', { name: 'Agents' })).toBeTruthy();
    await userEvent.click(within(navigation).getByRole('link', { name: 'Skills' }));
    expect(await screen.findByText('Shared rules')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /theme/i }));
    expect(localStorage.getItem('zorg-theme')).toMatch(/light|dark/);
    view.unmount();
    render(<Workspace user={{ ...user, role: 'collaborator' }} onSessionExpired={vi.fn()} />);
    // Every member sees the organization's members; managing them stays with admins.
    expect(within(screen.getByRole('navigation', { name: /workspace/i })).getByRole('link', { name: 'Members' })).toBeTruthy();
  });

  it('surfaces server load failures and expires the session on 401', async () => {
    const expire = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/catalog' ? response(catalog) : response({}, 503)));
    render(<Workspace user={user} onSessionExpired={expire} />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async () => response({}, 401)));
    render(<Workspace user={user} onSessionExpired={expire} />);
    await waitFor(() => expect(expire).toHaveBeenCalled());
  });

  it('does not submit unchanged details as an update', async () => {
    mockServer();
    render(<Workspace user={user} onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /STL-1.*Match filters/i }));
    const detail = await screen.findByRole('dialog', { name: /Task details/i });
    await waitFor(() => expect(within(detail).queryByText('Loading current details…')).toBeNull());
    expect(within(detail).getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('does not paginate forever when concurrent insertions shift an offset page', async () => {
    const page = Array.from({ length: 100 }, (_, index) => ({ ...task, id: `task-${index}`, identifier: `STL-${index + 1}`, title: `Task ${index}` }));
    let requests = 0;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/catalog') return response(catalog);
      if (url.startsWith('/api/tasks/pull-requests')) return response({ pullRequests: {} });
      if (url === '/api/runtime/usage') return response({ usage: [] });
      requests += 1;
      return response(requests === 1 ? { tasks: page, total: 101 } : requests === 2 ? { tasks: [page[99], { ...task, id: 'tail' }], total: 102 } : { tasks: [], total: 102 });
    }));
    render(<Workspace user={user} onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Load more tasks' }));
    await waitFor(() => expect(requests).toBe(2));
    await waitFor(() => expect(screen.queryByText('Loading tasks…')).toBeNull());
    const more = screen.queryByRole('button', { name: 'Load more tasks' });
    if (more && !(more as HTMLButtonElement).disabled) {
      await userEvent.click(more);
      await waitFor(() => expect(requests).toBe(3));
      await waitFor(() => expect(screen.queryByText('Loading tasks…')).toBeNull());
    }
    const exhausted = screen.queryByRole('button', { name: 'Load more tasks' });
    expect(exhausted === null || (exhausted as HTMLButtonElement).disabled).toBe(true);
  });

  it('keeps keyboard focus inside details when reload disables its focused control', async () => {
    const fetchMock = mockServer();
    const original = fetchMock.getMockImplementation()!;
    let release!: (value: Response) => void;
    let hold = false;
    fetchMock.mockImplementation((url, init) => hold && url === '/api/tasks/synthetic-task' && (!init?.method || init.method === 'GET') ? new Promise<Response>((resolve) => { release = resolve; }) : original(url, init));
    render(<Workspace user={user} onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /STL-1.*Match filters/i }));
    const detail = await screen.findByRole('dialog', { name: /Task details/i });
    const reload = within(detail).getByRole('button', { name: /Reload task|Discard changes/ });
    await waitFor(() => expect(reload).not.toBeDisabled());
    hold = true;
    await userEvent.click(reload);
    expect(reload).toBeDisabled();
    document.body.tabIndex = -1;
    document.body.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(detail.contains(document.activeElement)).toBe(true);
    release(response({ task }));
    await waitFor(() => expect(reload).not.toBeDisabled());
    document.body.removeAttribute('tabindex');
  });

  it('refreshes the catalog after a definition changes so every page reflects it', async () => {
    window.history.replaceState({}, '', '/#projects');
    let projects = catalog.projects;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/catalog') return response({ ...catalog, projects });
      if (url === '/api/projects' && init?.method === 'POST') {
        projects = [...projects, { key: 'WEB', name: 'Website', acronym: 'WEB', repositories: [] }];
        return response({ project: projects[2], task: { identifier: 'ORG-30' } }, 201);
      }
      return response({}, 404);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<Workspace user={user} onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'New project' }));
    const dialog = screen.getByRole('dialog', { name: 'New project' });
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Website');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save project' }));
    expect(await screen.findByRole('heading', { name: 'Website' })).toBeTruthy();
    expect(screen.getByRole('status')).toHaveTextContent('Saved. Recorded as ORG-30.');
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/catalog')).toHaveLength(2);
  });

  it('moves a dragged card through the versioned API and exposes server-backed project/status filters', async () => {
    const fetchMock = mockServer();
    render(<Workspace user={user} onSessionExpired={vi.fn()} />);
    const card = await screen.findByRole('button', { name: /STL-1.*Match filters/i });
    expect(card).toHaveAttribute('draggable', 'true');
    const values = new Map<string, string>();
    const transfer = { setData: (type: string, value: string) => values.set(type, value), getData: (type: string) => values.get(type) ?? '', effectAllowed: 'move' };
    fireEvent.dragStart(card, { dataTransfer: transfer });
    fireEvent.dragOver(screen.getByRole('region', { name: 'Todo' }), { dataTransfer: transfer });
    fireEvent.drop(screen.getByRole('region', { name: 'Todo' }), { dataTransfer: transfer });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/tasks/synthetic-task', expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ version: 1, status: 'todo' }) })));
    await choose(userEvent, 'Filter by project', 'Stellar');
    await choose(userEvent, 'Filter by status', 'Todo');
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url.includes('projectKey=STL') && url.includes('status=todo'))).toBe(true));
  });
});
