// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../apps/web/src/App.tsx';

beforeEach(() => { window.history.replaceState({}, '', '/#projects'); });
afterEach(() => { cleanup(); window.history.replaceState({}, '', '/'); vi.unstubAllGlobals(); });

describe('web first access', () => {
  it('shows sign-in without exposing a setup password or suggesting public registration', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })));
    render(<App />);
    expect(await screen.findByRole('button', { name: /sign in/i })).toBeTruthy();
    expect(screen.getByLabelText(/^password$/i).getAttribute('type')).toBe('password');
    expect(screen.queryByText(/sign up/i)).toBeNull();
    // The product is Zorg; no trace of its former name remains in the shell.
    expect(document.querySelector('.brand')?.textContent).toBe('ZZorg');
    expect(document.body.textContent).not.toMatch(/Aurora\s*Control/);
  });

  it('never opens a workspace without an organization: it explains how to join and lets the person sign out', async () => {
    const user = { id: 'u1', email: 'loner@example.com', name: 'Loner', role: 'collaborator', instanceOwner: false, mustChangePassword: false, organization: null, organizations: [] };
    const fetchMock = vi.fn(async (url: string) => url === '/api/session' ? new Response(JSON.stringify({ user }), { status: 200 }) : new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'No organization yet' })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Workspace' })).toBeNull();
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/catalog')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/auth/sign-out', expect.objectContaining({ method: 'POST' })));
  });

  it('requires initial rotation before showing the catalog', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ user: { email: 'admin@aurora.local', role: 'admin', mustChangePassword: true, name: 'Admin', instanceOwner: true, organization: { id: 'org-aurora', key: 'AUR', name: 'Aurora' }, organizations: [{ id: 'org-aurora', key: 'AUR', name: 'Aurora', role: 'admin' }] } }), { status: 200 })));
    render(<App />);
    expect(await screen.findByRole('heading', { name: /change.*password/i })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /^projects$/i })).toBeNull();
  });

  it('renders projects with what they are about and the purpose of each repository', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => Promise.resolve(new Response(JSON.stringify(url === '/api/session'
      ? { user: { email: 'admin@aurora.local', role: 'admin', mustChangePassword: false, name: 'Admin', instanceOwner: true, organization: { id: 'org-aurora', key: 'AUR', name: 'Aurora' }, organizations: [{ id: 'org-aurora', key: 'AUR', name: 'Aurora', role: 'admin' }] } }
      : { organization: { key: 'AUR', name: 'Aurora' }, projects: [{ key: 'STL', name: 'Stellar', acronym: 'STL', description: 'Synthetic mobile product.', repositories: [{ github: 'Aurora/stl-api', purpose: 'Backend API.' }] }, { key: 'AUR', name: 'Aurora' }], agents: [{ key: 'ceo', name: 'CEO', role: 'ceo' }], skills: [{ key: 'aurora/aur-str-core', name: 'aur-str-core' }], revision: 'abc' }), { status: 200 }))));
    render(<App />);
    expect(await screen.findByText('Stellar')).toBeTruthy();
    expect(screen.getByText('Synthetic mobile product.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'stl-api' })).toHaveProperty('href', 'https://github.com/Aurora/stl-api');
    expect(screen.getByText('Backend API.')).toBeTruthy();
    expect(screen.getByText('Backend API')).toBeTruthy();
    expect(screen.getByText('No repositories registered.')).toBeTruthy();
    expect(screen.getByText('No description yet.')).toBeTruthy();
    // The organization overview has its own page in the navigation.
    expect(screen.getByRole('link', { name: 'Overview' }).getAttribute('href')).toBe('#overview');
    // The person's working space, where chats run, is called Workspace in the navigation.
    expect(screen.getByRole('link', { name: 'Workspace' }).getAttribute('href')).toBe('#chat');
    expect(screen.queryByRole('link', { name: 'Chat' })).toBeNull();
  });

  it('submits credentials to the native auth endpoint and reports a rejected sign-in', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    await screen.findByRole('button', { name: /sign in/i });
    await userEvent.type(screen.getByLabelText(/^email$/i), 'admin@aurora.local');
    await userEvent.type(screen.getByLabelText(/^password$/i), 'synthetic-password');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/auth/sign-in/email', expect.objectContaining({ method: 'POST' })));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
