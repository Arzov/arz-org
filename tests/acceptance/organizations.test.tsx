// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../apps/web/src/App.tsx';
import { Workspace } from '../../apps/web/src/Workspace.tsx';
import { activeOrganizationId, readSession, request, setActiveOrganization, type User } from '../../apps/web/src/api.ts';
import { choose, sent } from '../ui.ts';

const alpha = { id: 'org-alpha', key: 'alpha', name: 'Alpha Labs' };
const beta = { id: 'org-beta', key: 'beta', name: 'Beta Works' };
const admin: User = {
  id: 'u-admin', email: 'admin@example.com', name: 'Ada Admin', mustChangePassword: false, instanceOwner: true,
  role: 'admin', organization: alpha, organizations: [{ ...alpha, role: 'admin' }, { ...beta, role: 'collaborator' }],
};
const catalog = { organization: { key: 'alpha', name: 'Alpha Labs' }, revision: 'synthetic', projects: [{ key: 'STG', name: 'Streeling' }], agents: [], skills: [] };
const members = [
  { userId: 'u-admin', name: 'Ada Admin', email: 'admin@example.com', role: 'admin', joinedAt: '2026-10-01T00:00:00Z', you: true },
  { userId: 'u-bob', name: 'Bob Builder', email: 'bob@example.com', role: 'collaborator', joinedAt: '2026-10-02T00:00:00Z', you: false },
];
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
type Handler = (url: string, init?: RequestInit) => Response | Promise<Response> | undefined;
function server(handler: Handler) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const handled = await handler(url, init);
    if (handled) return handled;
    if (url === '/api/catalog') return json(catalog);
    if (url.startsWith('/api/tasks')) return json({ tasks: [], total: 0 });
    return json({ error: 'Not found' }, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
const header = (init?: RequestInit) => (init?.headers as Record<string, string> | undefined)?.['X-Zorg-Organization'];
const body = (init?: RequestInit) => JSON.parse(String(init?.body));

beforeEach(() => { localStorage.clear(); window.history.replaceState({}, '', '/#tasks'); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); setActiveOrganization(null); window.history.replaceState({}, '', '/'); });

describe('active organization store', () => {
  it('sends the active organization with every request and adopts the server session organization', async () => {
    const fetchMock = server(url => url === '/api/session' ? json({ user: admin }) : json({}));
    await request('/api/anything');
    expect(header(fetchMock.mock.calls[0][1])).toBeUndefined();
    setActiveOrganization('org-beta');
    await request('/api/anything', { value: 1 });
    expect(fetchMock.mock.calls[1][1]?.headers).toEqual({ 'Content-Type': 'application/json', 'X-Zorg-Organization': 'org-beta' });
    expect(localStorage.getItem('zorg-organization')).toBe('org-beta');
    expect(await readSession()).toEqual(admin);
    expect(activeOrganizationId()).toBe('org-alpha');
    expect(localStorage.getItem('zorg-organization')).toBe('org-alpha');
  });

  it('keeps working in memory when browser storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Synthetic storage error'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Synthetic storage error'); });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('Synthetic storage error'); });
    setActiveOrganization('org-memory');
    expect(activeOrganizationId()).toBe('org-memory');
    setActiveOrganization(null);
    expect(activeOrganizationId()).toBeNull();
  });

  it('rejects sessions without the organization shape and clears the store for users without one', async () => {
    server(() => json({ user: { ...admin, organizations: undefined } }));
    await expect(readSession()).rejects.toThrow('Invalid session response');
    server(() => json({ user: { ...admin, organization: { name: 'No id' } } }));
    await expect(readSession()).rejects.toThrow('Invalid session response');
    setActiveOrganization('org-stale');
    server(() => json({ user: { ...admin, organization: null, organizations: [] } }));
    expect((await readSession())?.organization).toBeNull();
    expect(activeOrganizationId()).toBeNull();
  });
});

describe('first-run setup', () => {
  async function fillSetup(organization = 'Ácme Labs 2!') {
    await userEvent.type(screen.getByLabelText('Setup token'), 'synthetic-setup-token');
    await userEvent.type(screen.getByLabelText('Your name'), 'Olivia Owner');
    await userEvent.type(screen.getByLabelText('Email'), 'owner@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'owner-synthetic-password');
    await userEvent.type(screen.getByLabelText('Confirm password'), 'owner-synthetic-password');
    await userEvent.type(screen.getByLabelText('Organization name'), organization);
  }

  it('creates the owner and first organization, deriving the key until it is edited', async () => {
    const fetchMock = server((url, init) => {
      if (url === '/api/session') return json({}, 401);
      if (url === '/api/setup' && init?.method === 'POST') return json({ organization: { id: 'org-new', key: 'ACM', name: 'Acme' } }, 201);
      if (url === '/api/setup') return json({ required: true });
    });
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Set up Zorg' })).toBeTruthy();
    expect(screen.getByText(/docker compose exec api cat \/data\/setup-token/)).toBeTruthy();
    expect(screen.getByLabelText('Setup token')).toHaveAttribute('aria-describedby', 'setup-token-hint');
    expect(screen.getByLabelText('Password')).toHaveAttribute('minlength', '8');
    expect(screen.getByText('8 to 128 characters.')).toBeTruthy();
    await fillSetup();
    expect(screen.getByLabelText('Organization key')).toHaveValue('ACM');
    await userEvent.clear(screen.getByLabelText('Organization key'));
    await userEvent.type(screen.getByLabelText('Organization key'), 'acmx');
    await userEvent.type(screen.getByLabelText('Organization name'), ' Inc');
    expect(screen.getByLabelText('Organization key')).toHaveValue('ACM');
    await userEvent.click(screen.getByRole('button', { name: 'Set up Zorg' }));
    expect(await screen.findByText('Zorg is ready. Sign in with the account you just created.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    const call = fetchMock.mock.calls.find(([url, init]) => url === '/api/setup' && init?.method === 'POST')!;
    expect(body(call[1])).toEqual({ token: 'synthetic-setup-token', name: 'Olivia Owner', email: 'owner@example.com', password: 'owner-synthetic-password', organization: { name: 'Ácme Labs 2! Inc', key: 'ACM' } });
  });

  it('checks the confirmation locally and explains token, input, conflict and server failures', async () => {
    let status = 403;
    const fetchMock = server((url, init) => {
      if (url === '/api/session') return json({}, 401);
      if (url === '/api/setup' && init?.method === 'POST') return json({ error: 'Synthetic failure' }, status);
      if (url === '/api/setup') return json({ required: true });
    });
    render(<App />);
    await screen.findByRole('heading', { name: 'Set up Zorg' });
    await fillSetup('9 Lives');
    expect(screen.getByLabelText('Organization key')).toHaveValue('LIV');
    await userEvent.type(screen.getByLabelText('Confirm password'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Set up Zorg' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The passwords do not match.');
    expect(fetchMock.mock.calls.some(([url, init]) => url === '/api/setup' && init?.method === 'POST')).toBe(false);
    await userEvent.type(screen.getByLabelText('Password'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Set up Zorg' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The setup token is not valid.');
    status = 400;
    await userEvent.click(screen.getByRole('button', { name: 'Set up Zorg' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Check the details');
    status = 503;
    await userEvent.click(screen.getByRole('button', { name: 'Set up Zorg' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable');
    status = 409;
    await userEvent.click(screen.getByRole('button', { name: 'Set up Zorg' }));
    expect(await screen.findByText('This server is already set up.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
  });

  it('falls back to sign-in when setup is not required', async () => {
    server(url => url === '/api/session' ? json({}, 401) : url === '/api/setup' ? json({ required: false }) : undefined);
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Set up Zorg' })).toBeNull();
  });
});

describe('organization invitations', () => {
  const preview = (existingAccount: boolean) => json({ organization: { name: 'Beta Works' }, email: 'admin@example.com', existingAccount });
  const joined = { ...admin, role: 'collaborator' as const, organization: beta };

  it('mentions the organization when a new account sets its password', async () => {
    window.history.replaceState({}, '', '/#invite=new-token');
    const fetchMock = server(url => url === '/api/invitations/new-token' ? preview(false) : url === '/api/invitations/accept' ? json({}, 201) : url === '/api/session' ? json({}, 401) : undefined);
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Join your workspace' })).toBeTruthy();
    expect(screen.getByText(/join Beta Works as a collaborator/)).toBeTruthy();
    await userEvent.type(screen.getByLabelText('New password'), 'invited-synthetic-password');
    await userEvent.click(screen.getByRole('button', { name: 'Accept invitation' }));
    expect(await screen.findByText(/Invitation accepted/)).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/session')).toBe(true);
  });

  it('joins with the signed-in account and opens the joined organization', async () => {
    window.history.replaceState({}, '', '/#invite=join-token');
    let member = false;
    const fetchMock = server((url, init) => {
      if (url === '/api/invitations/join-token') return preview(true);
      if (url === '/api/invitations/join') { member = true; return json({ organization: beta }); }
      if (url === '/api/session') return json({ user: member && header(init) === 'org-beta' ? joined : admin });
    });
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Join Beta Works' })).toBeTruthy();
    await userEvent.click(await screen.findByRole('button', { name: 'Join organization' }));
    expect(await screen.findByRole('button', { name: /Beta Works/ })).toBeTruthy();
    expect(localStorage.getItem('zorg-organization')).toBe('org-beta');
    expect(body(fetchMock.mock.calls.find(([url]) => url === '/api/invitations/join')![1])).toEqual({ token: 'join-token' });
  });

  it('signs in with the invited email prefilled and joins automatically', async () => {
    window.history.replaceState({}, '', '/#invite=signin-token');
    let signedIn = false;
    let member = false;
    server(url => {
      if (url === '/api/invitations/signin-token') return preview(true);
      if (url === '/api/auth/sign-in/email') { signedIn = true; return json({}); }
      if (url === '/api/invitations/join') { member = true; return json({ organization: beta }); }
      if (url === '/api/session') return signedIn ? json({ user: member ? joined : admin }) : json({}, 401);
    });
    render(<App />);
    expect(await screen.findByText('Sign in as admin@example.com to join Beta Works.')).toBeTruthy();
    expect(screen.getByLabelText('Email')).toHaveValue('admin@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'synthetic-password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('button', { name: /Beta Works/ })).toBeTruthy();
  });

  it('asks a different signed-in account to switch accounts', async () => {
    window.history.replaceState({}, '', '/#invite=other-token');
    let signedIn = true;
    server(url => {
      if (url === '/api/invitations/other-token') return preview(true);
      if (url === '/api/auth/sign-out') { signedIn = false; return json({}); }
      if (url === '/api/session') return signedIn ? json({ user: { ...admin, email: 'someone@example.com' } }) : json({}, 401);
    });
    render(<App />);
    expect(await screen.findByText('This invitation is for admin@example.com. Sign out and sign in with that account.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByLabelText('Email')).toHaveValue('admin@example.com');
  });

  it('treats an unavailable session as signed out and leaves another account even when sign-out fails', async () => {
    window.history.replaceState({}, '', '/#invite=retry-token');
    let sessions = 0;
    server(url => {
      if (url === '/api/invitations/retry-token') return preview(true);
      if (url === '/api/auth/sign-out') return json({}, 503);
      if (url === '/api/session') return ++sessions === 1 ? json({}, 503) : json({ user: { ...admin, email: 'someone@example.com' } });
    });
    const view = render(<App />);
    expect(await screen.findByLabelText('Email')).toHaveValue('admin@example.com');
    view.unmount();
    window.history.replaceState({}, '', '/#invite=retry-token');
    render(<App />);
    await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText('Sign in as admin@example.com to join Beta Works.')).toBeTruthy();
  });

  it('reports invalid invitations and rejected joins', async () => {
    window.history.replaceState({}, '', '/#invite=gone-token');
    server(url => url === '/api/session' ? json({}, 401) : undefined);
    const view = render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent('This invitation is invalid or has expired.');
    await userEvent.click(screen.getByRole('button', { name: 'Return to sign in' }));
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy();
    view.unmount();

    window.history.replaceState({}, '', '/#invite=busy-token');
    server(url => url === '/api/invitations/busy-token' ? json({}, 503) : url === '/api/session' ? json({}, 401) : undefined);
    const busy = render(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable');
    busy.unmount();

    window.history.replaceState({}, '', '/#invite=join-token');
    let status = 403;
    server(url => url === '/api/invitations/join-token' ? preview(true) : url === '/api/invitations/join' ? json({ error: 'Mismatch' }, status) : url === '/api/session' ? json({ user: admin }) : undefined);
    render(<App />);
    await userEvent.click(await screen.findByRole('button', { name: 'Join organization' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This invitation is for admin@example.com. Sign out and sign in with that account.');
    status = 400;
    await userEvent.click(screen.getByRole('button', { name: 'Join organization' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This invitation is invalid or has expired.');
    status = 500;
    await userEvent.click(screen.getByRole('button', { name: 'Join organization' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable');
  });
});

describe('organization switcher', () => {
  it('shows the active organization and role, switches organizations and reloads their data', async () => {
    let active = alpha;
    const fetchMock = server((url, init) => {
      if (url === '/api/session/organization') { active = beta; return json({ user: { ...admin, role: 'collaborator', organization: beta } }); }
      if (url === '/api/session') return json({ user: { ...admin, organization: active, role: active === alpha ? 'admin' : 'collaborator' } });
      if (url === '/api/catalog') return json({ ...catalog, projects: [{ key: header(init) === 'org-beta' ? 'beta-project' : 'alpha-project', name: header(init) === 'org-beta' ? 'Beta project' : 'Alpha project' }] });
    });
    window.history.replaceState({}, '', '/#projects');
    render(<App />);
    expect(await screen.findByText('Alpha project')).toBeTruthy();
    const sidebar = screen.getByRole('complementary', { name: 'Workspace sidebar' });
    const trigger = within(sidebar).getByRole('button', { name: /Switch organization/ });
    expect(trigger).toHaveTextContent('Alpha Labs');
    expect(trigger).toHaveTextContent('Admin');
    expect(document.querySelector('.breadcrumb-org')).toHaveTextContent('Alpha Labs');
    await userEvent.click(trigger);
    expect(screen.getByRole('menuitemradio', { name: /Alpha Labs.*Admin/ })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('menuitemradio', { name: /Beta Works.*Collaborator/ }));
    expect(await screen.findByText('Beta project')).toBeTruthy();
    expect(localStorage.getItem('zorg-organization')).toBe('org-beta');
    expect(body(fetchMock.mock.calls.find(([url]) => url === '/api/session/organization')![1])).toEqual({ organizationId: 'org-beta' });
    expect(fetchMock.mock.calls.find(([url]) => url === '/api/session/organization')![1]?.method).toBe('PUT');
    expect(screen.getByRole('button', { name: /Switch organization/ })).toHaveTextContent('Collaborator');
    expect(document.querySelector('.breadcrumb-org')).toHaveTextContent('Beta Works');
  });

  it('shows a single organization without a menu to collaborators and reports failed switches', async () => {
    server(() => undefined);
    const single = render(<Workspace user={{ ...admin, role: 'collaborator', instanceOwner: false, organizations: [{ ...alpha, role: 'collaborator' }] }} onSessionExpired={vi.fn()} />);
    await screen.findByRole('button', { name: 'New task' });
    expect(screen.queryByRole('button', { name: /Switch organization/ })).toBeNull();
    expect(document.querySelector('.workspace-brand')).toHaveTextContent('Alpha Labs');
    single.unmount();

    const noOrganization = render(<Workspace user={{ ...admin, organization: null, organizations: [] }} onSessionExpired={vi.fn()} />);
    expect(document.querySelector('.workspace-brand')).toHaveTextContent('No organization');
    noOrganization.unmount();

    const changed = vi.fn();
    const expired = vi.fn();
    let status = 403;
    server(url => url === '/api/session/organization' ? json({ error: 'Not a member' }, status) : undefined);
    render(<Workspace user={admin} onSessionExpired={expired} onSessionChange={changed} />);
    await userEvent.click(await screen.findByRole('button', { name: /Switch organization/ }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: /Beta Works/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to switch organization.');
    status = 401;
    await userEvent.click(screen.getByRole('button', { name: /Switch organization/ }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: /Beta Works/ }));
    await waitFor(() => expect(expired).toHaveBeenCalled());
    expect(changed).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /Switch organization/ }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: /Alpha Labs/ }));
    expect(changed).not.toHaveBeenCalled();
  });

  it('lets an admin of a single organization create another one and switches to it', async () => {
    const gamma = { id: 'org-gamma', key: 'studio', name: 'Gamma Studio' };
    let creation = 409;
    const fetchMock = server((url, init) => {
      if (url === '/api/organizations') return creation === 201 ? json({ organization: gamma }, 201) : json({ error: 'This key is taken.' }, creation);
      if (url === '/api/session/organization' && init?.method === 'PUT') return json({ user: { ...admin, organization: gamma, organizations: [...admin.organizations, { ...gamma, role: 'admin' }] } });
    });
    const changed = vi.fn();
    render(<Workspace user={{ ...admin, instanceOwner: false, organizations: [{ ...alpha, role: 'admin' }] }} onSessionExpired={vi.fn()} onSessionChange={changed} />);
    await userEvent.click(await screen.findByRole('button', { name: /Switch organization/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Create organization' }));
    const dialog = screen.getByRole('dialog', { name: 'Create organization' });
    await userEvent.type(within(dialog).getByLabelText('Organization name'), 'Gamma Studio');
    expect(within(dialog).getByLabelText('Organization key')).toHaveValue('GAM');
    await userEvent.clear(within(dialog).getByLabelText('Organization key'));
    await userEvent.type(within(dialog).getByLabelText('Organization key'), 'studio');
    await userEvent.type(within(dialog).getByLabelText('Organization name'), ' ');
    expect(within(dialog).getByLabelText('Organization key')).toHaveValue('STU');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create organization' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This key is taken.');
    creation = 201;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create organization' }));
    await waitFor(() => expect(changed).toHaveBeenCalledWith(expect.objectContaining({ organization: gamma })));
    expect(sent(fetchMock, '/api/organizations')[1]).toEqual({ name: 'Gamma Studio', key: 'STU' });
    expect(sent(fetchMock, '/api/session/organization', 'PUT')).toEqual([{ organizationId: 'org-gamma' }]);
    expect(localStorage.getItem('zorg-organization')).toBe('org-gamma');
  });

  it('offers creation to the instance owner, explains a failed switch and hides it from collaborators', async () => {
    const expired = vi.fn();
    let switching = 503;
    server(url => url === '/api/organizations' ? json({ organization: beta }, 201) : url === '/api/session/organization' ? json({ error: 'x' }, switching) : undefined);
    const owner = render(<Workspace user={{ ...admin, role: 'collaborator', organizations: [{ ...alpha, role: 'collaborator' }] }} onSessionExpired={expired} />);
    await userEvent.click(await screen.findByRole('button', { name: /Switch organization/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Create organization' }));
    const dialog = screen.getByRole('dialog', { name: 'Create organization' });
    await userEvent.type(within(dialog).getByLabelText('Organization name'), 'Beta Works');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create organization' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Beta Works was created, but switching to it failed. Reload the page to open it.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    switching = 401;
    await userEvent.click(screen.getByRole('button', { name: /Switch organization/ }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Create organization' }));
    await userEvent.type(screen.getByLabelText('Organization name'), 'Beta Works');
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Create organization' })).getByRole('button', { name: 'Create organization' }));
    await waitFor(() => expect(expired).toHaveBeenCalledTimes(1));
    owner.unmount();
    render(<Workspace user={{ ...admin, role: 'collaborator', instanceOwner: false, organizations: [{ ...alpha, role: 'collaborator' }, { ...beta, role: 'collaborator' }] }} onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Switch organization/ }));
    expect(screen.getByRole('menuitemradio', { name: /Beta Works/ })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Create organization' })).toBeNull();
  });
});

describe('members page', () => {
  beforeEach(() => { window.history.replaceState({}, '', '/#members'); });

  it('lists members read-only for collaborators without the invite panel', async () => {
    server(url => url === '/api/organization/members' ? json({ members: members.map(member => ({ ...member, you: member.userId === 'u-bob' })) }) : undefined);
    render(<Workspace user={{ ...admin, role: 'collaborator' }} onSessionExpired={vi.fn()} />);
    expect(await screen.findByRole('heading', { name: 'Members' })).toBeTruthy();
    const list = await screen.findByRole('list', { name: 'Members' });
    const bob = within(list).getByText('Bob Builder').closest('li')!;
    expect(within(bob).getByText('You')).toBeTruthy();
    expect(within(bob).getByText('bob@example.com')).toBeTruthy();
    expect(within(bob).getByText('Collaborator')).toBeTruthy();
    expect(within(bob).getByText(/Joined/).querySelector('time')).toHaveAttribute('dateTime', '2026-10-02T00:00:00Z');
    expect(within(list).getByText('Ada Admin').closest('li')).toHaveTextContent('Admin');
    expect(screen.queryByLabelText(/Role for/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Actions for/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Invite a member' })).toBeNull();
    expect(within(screen.getByRole('navigation', { name: /workspace/i })).getByRole('link', { name: 'Members' })).toHaveAttribute('aria-current', 'page');
  });

  it('lets admins change roles and remove members, showing the server reason on conflicts', async () => {
    let roleStatus = 200;
    let removeStatus = 409;
    const changed = vi.fn();
    const fetchMock = server((url, init) => {
      if (url === '/api/organization/members') return json({ members });
      if (url === '/api/organization/members/u-bob' && init?.method === 'PATCH') return roleStatus === 200 ? json({ member: { ...members[1], role: 'admin' } }) : json({ error: 'An organization needs at least one admin.' }, roleStatus);
      if (url === '/api/organization/members/u-admin' && init?.method === 'PATCH') return json({ member: { ...members[0], role: 'collaborator' } });
      if (url === '/api/organization/members/u-bob' && init?.method === 'DELETE') return removeStatus === 200 ? json({ removed: true }) : json({ error: 'An organization needs at least one admin.' }, removeStatus);
      if (url === '/api/session') return json({ user: { ...admin, role: 'collaborator' } });
    });
    render(<Workspace user={admin} onSessionExpired={vi.fn()} onSessionChange={changed} />);
    expect(await screen.findByRole('heading', { name: 'Invite a member' })).toBeTruthy();
    expect(screen.getByText(/join as collaborators/)).toBeTruthy();
    await choose(userEvent, await screen.findByLabelText('Role for Bob Builder'), 'Admin');
    await waitFor(() => expect(body(fetchMock.mock.calls.find(([url, init]) => url === '/api/organization/members/u-bob' && init?.method === 'PATCH')![1])).toEqual({ role: 'admin' }));
    expect(await screen.findByText('Bob Builder now has the Admin role.')).toBeTruthy();
    roleStatus = 409;
    await choose(userEvent, screen.getByLabelText('Role for Bob Builder'), 'Collaborator');
    expect(await screen.findByRole('alert')).toHaveTextContent('An organization needs at least one admin.');
    expect(screen.getByLabelText('Role for Bob Builder')).toHaveTextContent('Admin');

    expect(screen.queryByRole('button', { name: 'Actions for Ada Admin' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Bob Builder' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove from organization' }));
    let dialog = screen.getByRole('dialog', { name: 'Remove Bob Builder?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close Remove Bob Builder?' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Bob Builder' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove from organization' }));
    dialog = screen.getByRole('dialog', { name: 'Remove Bob Builder?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove member' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('An organization needs at least one admin.');
    removeStatus = 200;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove member' }));
    await waitFor(() => expect(screen.queryByText('Bob Builder')).toBeNull());
    expect(screen.getByText('Bob Builder was removed from the organization.')).toBeTruthy();

    await choose(userEvent, screen.getByLabelText('Role for Ada Admin'), 'Collaborator');
    await waitFor(() => expect(changed).toHaveBeenCalledWith(expect.objectContaining({ role: 'collaborator' })));
  });

  it('reports load failures, expired sessions and invitation conflicts', async () => {
    let status = 503;
    const expired = vi.fn();
    server(url => url === '/api/organization/members' ? (status === 200 ? json({ members }) : json({}, status))
      : url === '/api/invitations' ? json({ error: 'That email is already a member.' }, 409) : undefined);
    const view = render(<Workspace user={admin} onSessionExpired={expired} />);
    expect(await screen.findByText(/temporarily unavailable/)).toBeTruthy();
    status = 200;
    await userEvent.click(screen.getByRole('button', { name: 'Retry members' }));
    expect(await screen.findByText('Bob Builder')).toBeTruthy();
    await userEvent.type(screen.getByLabelText('Member name'), 'Bob');
    await userEvent.type(screen.getByLabelText('Member email'), 'bob@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Create invitation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That email is already a member.');
    view.unmount();

    status = 401;
    render(<Workspace user={admin} onSessionExpired={expired} />);
    await waitFor(() => expect(expired).toHaveBeenCalled());
  });

  it('expires the session when a member change is unauthorized and rejects malformed lists', async () => {
    const expired = vi.fn();
    server((url, init) => url === '/api/organization/members' ? json({ members }) : init?.method === 'PATCH' || init?.method === 'DELETE' || url === '/api/invitations' ? json({}, 401) : undefined);
    const view = render(<Workspace user={admin} onSessionExpired={expired} />);
    await choose(userEvent, await screen.findByLabelText('Role for Bob Builder'), 'Admin');
    await waitFor(() => expect(expired).toHaveBeenCalledTimes(1));
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Bob Builder' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove from organization' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove member' }));
    await waitFor(() => expect(expired).toHaveBeenCalledTimes(2));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.type(screen.getByLabelText('Member name'), 'Carol');
    await userEvent.type(screen.getByLabelText('Member email'), 'carol@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Create invitation' }));
    await waitFor(() => expect(expired).toHaveBeenCalledTimes(3));
    view.unmount();

    server(url => url === '/api/organization/members' ? json({ people: [] }) : undefined);
    render(<Workspace user={admin} onSessionExpired={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load members');
  });
});
