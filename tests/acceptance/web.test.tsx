// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../apps/web/src/App.tsx';

beforeEach(() => { window.history.replaceState({}, '', '/#overview'); });
afterEach(() => { cleanup(); window.history.replaceState({}, '', '/'); vi.unstubAllGlobals(); });

describe('web first access', () => {
  it('shows sign-in without exposing a setup password or suggesting public registration', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })));
    render(<App />);
    expect(await screen.findByRole('button', { name: /sign in/i })).toBeTruthy();
    expect(screen.getByLabelText(/^password$/i).getAttribute('type')).toBe('password');
    expect(screen.queryByText(/sign up/i)).toBeNull();
  });

  it('requires initial rotation before showing the catalog', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ user: { email: 'admin@arzov.local', role: 'admin', mustChangePassword: true } }), { status: 200 })));
    render(<App />);
    expect(await screen.findByRole('heading', { name: /change.*password/i })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /^projects$/i })).toBeNull();
  });

  it('renders the actual catalog with section counts linking to each page', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => Promise.resolve(new Response(JSON.stringify(url === '/api/session'
      ? { user: { email: 'admin@arzov.local', role: 'admin', mustChangePassword: false } }
      : { organization: { key: 'arzov', name: 'Arzov' }, projects: [{ key: 'streeling', name: 'Streeling' }], agents: [{ key: 'ceo', name: 'CEO', role: 'ceo' }], skills: [{ key: 'arzov/arz-str-core', name: 'arz-str-core' }], revision: 'abc' }), { status: 200 }))));
    render(<App />);
    expect(await screen.findByText('Streeling')).toBeTruthy();
    expect(screen.queryByText(/not yet available/i)).toBeNull();
    expect(screen.getByRole('link', { name: /^Projects\s*1$/ })).toHaveProperty('hash', '#projects');
  });

  it('submits credentials to the native auth endpoint and reports a rejected sign-in', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    await screen.findByRole('button', { name: /sign in/i });
    await userEvent.type(screen.getByLabelText(/^email$/i), 'admin@arzov.local');
    await userEvent.type(screen.getByLabelText(/^password$/i), 'synthetic-password');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/auth/sign-in/email', expect.objectContaining({ method: 'POST' })));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
