// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../apps/web/src/App.tsx';
import { ApiError, failureMessage, readSession } from '../../apps/web/src/api.ts';

const user = { id: 'synthetic-admin', email: 'admin@arzov.local', role: 'admin', mustChangePassword: false, name: 'Synthetic Person', instanceOwner: false, organization: { id: 'org-arzov', key: 'ARZ', name: 'Arzov' }, organizations: [{ id: 'org-arzov', key: 'ARZ', name: 'Arzov', role: 'admin' as const }] };
const catalog = {
  organization: { key: 'ARZ', name: 'Arzov' }, revision: 'synthetic-revision',
  projects: [{ key: 'STG', name: 'Streeling', acronym: 'stg' }],
  agents: [{ key: 'worker-codex', name: 'Worker-Codex', reportsTo: 'ceo', profiles: ['codex'], skills: ['arz-str-worker'], version: 1, description: 'Runs bounded packages.' }],
  skills: [{ id: 's-worker', key: 'arz-str-worker', name: 'arz-str-worker', scope: 'organization', description: 'Bounded execution', version: 1 }],
};
function json(value: unknown, status = 200) { return new Response(JSON.stringify(value), { status }); }
const newAccountInvitation = { organization: { name: 'Arzov' }, email: 'friend@example.com', existingAccount: false };
beforeEach(() => { window.history.replaceState({}, '', '/#projects'); });
afterEach(() => { cleanup(); window.history.replaceState({}, '', '/'); localStorage.clear(); vi.unstubAllGlobals(); });

describe('complete first-slice browser flows with mocked HTTP boundary', () => {
  it('switches and remembers the theme from the sign-in and setup screens', async () => {
    let setup = false;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/setup' ? json({ required: setup }) : json({}, 401)));
    const first = render(<App />);
    await screen.findByRole('button', { name: 'Sign in' });
    await userEvent.click(screen.getByRole('button', { name: 'Theme: Light' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('arz-theme')).toBe('dark');
    first.unmount();
    setup = true;
    render(<App />);
    await screen.findByText(/Create the owner account/);
    expect(document.documentElement.dataset.theme).toBe('dark');
    await userEvent.click(screen.getByRole('button', { name: 'Theme: Dark' }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('shows the setup token command as code with a copy button', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/setup' ? json({ required: true }) : json({}, 401)));
    render(<App />);
    expect(await screen.findByText('docker compose exec api cat /data/setup-token')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Copy command' }));
    expect(writeText).toHaveBeenCalledWith('docker compose exec api cat /data/setup-token');
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
  });

  it('signs in, loads actual metadata and signs out', async () => {
    let signedIn = false;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/auth/sign-in/email') { signedIn = true; return json({}); }
      if (url === '/api/auth/sign-out') { signedIn = false; return json({}); }
      return url === '/api/session' ? json({ user }, signedIn ? 200 : 401) : json(catalog);
    }));
    render(<App />);
    await screen.findByRole('button', { name: 'Sign in' });
    await userEvent.type(screen.getByLabelText('Email'), user.email);
    await userEvent.type(screen.getByLabelText('Password'), 'synthetic-password');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Streeling')).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: 'Agents' }));
    expect(await screen.findByText('Runs bounded packages.')).toBeTruthy();
    expect(screen.getByText('Reports to ceo')).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: 'Skills' }));
    expect(await screen.findByText('Bounded execution')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText('You have signed out.')).toBeTruthy();
  });

  it('rotates a password and reauthenticates when the server revoked its session', async () => {
    let rotated = false;
    let reauthenticated = false;
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/account/password') { rotated = true; return json({}); }
      if (url === '/api/auth/sign-in/email') { reauthenticated = true; return json({}); }
      if (url === '/api/session') return rotated && !reauthenticated ? json({}, 401) : json({ user: { ...user, mustChangePassword: !rotated } });
      return json(catalog);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    await screen.findByRole('heading', { name: 'Change your password' });
    await userEvent.type(screen.getByLabelText('Current password'), 'initial-synthetic');
    await userEvent.type(screen.getByLabelText('New password'), 'new-synthetic-password');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('Streeling')).toBeTruthy();
    expect(reauthenticated).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith('/api/account/password', expect.objectContaining({ body: JSON.stringify({ currentPassword: 'initial-synthetic', newPassword: 'new-synthetic-password' }) }));
  });

  it('reports a failed rotation without exposing the entered passwords', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/session' ? json({ user: { ...user, mustChangePassword: true } }) : json({}, 400)));
    render(<App />);
    await screen.findByRole('heading', { name: 'Change your password' });
    await userEvent.type(screen.getByLabelText('Current password'), 'initial-synthetic');
    await userEvent.type(screen.getByLabelText('New password'), 'new-synthetic-password');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect((screen.getByLabelText('Current password') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('New password') as HTMLInputElement).value).toBe('');
  });

  it('captures and erases an invitation fragment before sending its acceptance', async () => {
    window.history.replaceState({}, '', '/#invite=synthetic-one-use-token');
    const fetchMock = vi.fn(async (url: string) => {
      expect(window.location.hash).toBe('');
      if (url === '/api/invitations/synthetic-one-use-token') return json(newAccountInvitation);
      return url === '/api/session' ? json({}, 401) : json({ success: true }, 201);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    await screen.findByRole('heading', { name: 'Join your workspace' });
    // Only the invitation preview is read before the person accepts.
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/invitations/synthetic-one-use-token']);
    await userEvent.type(screen.getByLabelText('New password'), 'invited-synthetic-password');
    await userEvent.click(screen.getByRole('button', { name: 'Accept invitation' }));
    expect(await screen.findByText(/Invitation accepted/)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith('/api/invitations/accept', expect.objectContaining({ body: JSON.stringify({ token: 'synthetic-one-use-token', password: 'invited-synthetic-password' }) }));
    expect(window.localStorage.length).toBe(0);
  });

  it('reports a rejected invitation and supports dismissing it', async () => {
    window.history.replaceState({}, '', '/#invite=expired-synthetic-token');
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/invitations/expired-synthetic-token' ? json(newAccountInvitation) : json({}, 400)));
    render(<App />);
    await userEvent.type(await screen.findByLabelText('New password'), 'invited-synthetic-password');
    await userEvent.click(screen.getByRole('button', { name: 'Accept invitation' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)));
    await userEvent.click(screen.getByRole('button', { name: 'Return to sign in' }));
    expect(await screen.findByText(/Invitation dismissed/)).toBeTruthy();
  });

  it('creates a fragment-only private invitation and dismisses its token from the page', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/session' ? json({ user }) : url === '/api/catalog' ? json(catalog) : url === '/api/organization/members' ? json({ members: [] }) : json({ invitationToken: 'synthetic-invite', expiresAt: '2026-10-27T00:00:00Z' }, 201)));
    window.history.replaceState({}, '', '/#members');
    render(<App />);
    await screen.findByRole('heading', { name: 'Invite a member' });
    await userEvent.type(screen.getByLabelText('Member name'), 'Friend');
    await userEvent.type(screen.getByLabelText('Member email'), 'friend@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Create invitation' }));
    const link = await screen.findByLabelText('Private invitation link');
    expect((link as HTMLInputElement).value).toBe(`${window.location.origin}/#invite=synthetic-invite`);
    expect(screen.getByText(/not published/)).toBeTruthy();
    fireEvent.focus(link);
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss private link' }));
    expect(screen.queryByLabelText('Private invitation link')).toBeNull();
  });

  it('links invitations to the published address when the app is public', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/session' ? json({ user }) : url === '/api/catalog' ? json(catalog) : url === '/api/organization/members' ? json({ members: [] })
      : json({ invitationToken: 'synthetic-invite', expiresAt: '2026-10-27T00:00:00Z', origin: 'https://org.example.com' }, 201)));
    window.history.replaceState({}, '', '/#members');
    render(<App />);
    await screen.findByRole('heading', { name: 'Invite a member' });
    await userEvent.type(screen.getByLabelText('Member name'), 'Friend');
    await userEvent.type(screen.getByLabelText('Member email'), 'friend@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Create invitation' }));
    expect(((await screen.findByLabelText('Private invitation link')) as HTMLInputElement).value).toBe('https://org.example.com/#invite=synthetic-invite');
    expect(screen.queryByText(/not published/)).toBeNull();
  });

  it('handles invitation API errors and never shows admin controls to collaborators', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/session' ? json({ user }) : url === '/api/catalog' ? json(catalog) : url === '/api/organization/members' ? json({ members: [] }) : json({}, 429)));
    window.history.replaceState({}, '', '/#members');
    const view = render(<App />);
    await screen.findByRole('heading', { name: 'Invite a member' });
    await userEvent.type(screen.getByLabelText('Member name'), 'Friend');
    await userEvent.type(screen.getByLabelText('Member email'), 'friend@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Create invitation' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests');
    view.unmount();
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/session' ? json({ user: { ...user, role: 'collaborator' } }) : json(catalog)));
    window.history.replaceState({}, '', '/#projects');
    render(<App />);
    await screen.findByText('Streeling');
    expect(screen.queryByRole('button', { name: 'Create invitation' })).toBeNull();
  });

  it('retries session failures and catalog failures instead of silently logging out', async () => {
    let sessionCalls = 0;
    let catalogCalls = 0;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/session'
      ? ++sessionCalls === 1 ? json({}, 503) : json({ user })
      : url === '/api/runtime/usage' ? json({ usage: [] })
      : ++catalogCalls === 1 ? json({}, 503) : json({ ...catalog, projects: [], agents: [], skills: [] })));
    render(<App />);
    await screen.findByRole('heading', { name: 'Workspace unavailable' });
    await userEvent.click(screen.getByRole('button', { name: 'Retry session check' }));
    await screen.findByRole('heading', { name: 'Catalog unavailable' });
    await userEvent.click(screen.getByRole('button', { name: 'Retry catalog' }));
    expect(await screen.findByText('No projects yet.')).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: 'Agents' }));
    expect(await screen.findByText('No agents yet.')).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: 'Skills' }));
    expect(await screen.findByText('No organization skills yet.')).toBeTruthy();
  });

  it('returns to sign-in when catalog authorization expires and handles sign-out errors', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/session' ? json({ user }) : json({}, 401)));
    render(<App />);
    expect(await screen.findByText('Your session expired. Please sign in again.')).toBeTruthy();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/session' ? json({ user }) : url === '/api/catalog' ? json(catalog) : json({}, 503)));
    render(<App />);
    await screen.findByText('Streeling');
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('temporarily unavailable');
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)));
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy();
  });

  it('rejects malformed session data and translates HTTP failures without leaking response content', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ user: { role: 'owner' } })));
    await expect(readSession()).rejects.toThrow('Invalid session response');
    expect(failureMessage(new ApiError(500), 'fallback')).toContain('temporarily unavailable');
    expect(failureMessage(new ApiError(403), 'fallback')).toBe('fallback');
    expect(failureMessage(new Error('not user facing'), 'fallback')).toBe('fallback');
  });

  it('prevents repeated sign-in submissions while a request is pending', async () => {
    let complete!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => { complete = resolve; });
    const fetchMock = vi.fn((url: string) => url === '/api/session' || url === '/api/setup' ? Promise.resolve(json({}, 401)) : pending);
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    await screen.findByRole('button', { name: 'Sign in' });
    const form = screen.getByRole('button', { name: 'Sign in' }).closest('form')!;
    fireEvent.submit(form);
    await screen.findByRole('button', { name: 'Signing in…' });
    fireEvent.submit(form);
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/sign-in/email')).toHaveLength(1);
    complete(json({}));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('does not double-submit invitation acceptance while pending', async () => {
    window.history.replaceState({}, '', '/#invite=synthetic-pending');
    let complete!: (response: Response) => void;
    const fetchMock = vi.fn((url: string) => url === '/api/invitations/synthetic-pending' ? Promise.resolve(json(newAccountInvitation)) : new Promise<Response>((resolve) => { complete = resolve; }));
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    const form = (await screen.findByRole('button', { name: 'Accept invitation' })).closest('form')!;
    fireEvent.submit(form);
    await screen.findByRole('button', { name: 'Accepting invitation…' });
    fireEvent.submit(form);
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/invitations/accept')).toHaveLength(1);
    complete(json({}, 400));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('guards password rotation and signout during an in-flight credential change', async () => {
    let complete!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => { complete = resolve; });
    const fetchMock = vi.fn((url: string) => url === '/api/session' ? Promise.resolve(json({ user: { ...user, mustChangePassword: true } })) : pending);
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    await screen.findByRole('button', { name: 'Change password' });
    const form = screen.getByRole('button', { name: 'Change password' }).closest('form')!;
    fireEvent.submit(form);
    await screen.findByRole('button', { name: 'Changing password…' });
    fireEvent.submit(form);
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/account/password')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeDisabled();
    complete(json({}));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('guards invitation creation and rejects malformed invitation results', async () => {
    let complete!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => { complete = resolve; });
    const fetchMock = vi.fn((url: string) => url === '/api/session' ? Promise.resolve(json({ user })) : url === '/api/catalog' ? Promise.resolve(json(catalog)) : url === '/api/organization/members' ? Promise.resolve(json({ members: [] })) : pending);
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/#members');
    render(<App />);
    await screen.findByRole('button', { name: 'Create invitation' });
    const form = screen.getByRole('button', { name: 'Create invitation' }).closest('form')!;
    fireEvent.submit(form);
    await screen.findByRole('button', { name: 'Creating invitation…' });
    fireEvent.submit(form);
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/invitations')).toHaveLength(1);
    complete(json({}));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('rejects malformed catalogs and ignores late completed requests after unmount', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/session' ? json({ user }) : json({})));
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Catalog unavailable' })).toBeTruthy();
    cleanup();
    let complete!: (response: Response) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => { complete = resolve; })));
    const view = render(<App />);
    view.unmount();
    complete(json({ user }));
    await Promise.resolve();
  });
});
