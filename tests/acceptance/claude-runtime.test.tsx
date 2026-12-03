// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClaudeRuntime } from '../../apps/web/src/ClaudeRuntime.tsx';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const loggedOut = { available: true, loggedIn: false, authMethod: 'none', email: null, subscriptionType: null, loginPending: false };
const loggedIn = { ...loggedOut, loggedIn: true, authMethod: 'claude.ai', email: 'owner@aurora.example', subscriptionType: 'pro' };
const url = 'https://claude.com/cai/oauth/authorize?state=synthetic';
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });

describe('Claude Code runtime connection page', () => {
  it('connects through a browser link and a pasted code, then disconnects', async () => {
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path.endsWith('/login')) return json({ url });
      if (path.endsWith('/login/code')) return json({ status: loggedIn });
      if (path.endsWith('/logout')) return json({ status: loggedOut });
      return json({ status: init?.method === 'POST' ? loggedOut : loggedOut });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<ClaudeRuntime onSessionExpired={vi.fn()} />);
    expect(await screen.findByText('Not connected')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Connect Claude' }));
    const link = await screen.findByRole('link', { name: /Open Claude sign-in/ });
    expect(link).toHaveAttribute('href', url);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await userEvent.type(screen.getByLabelText('Authorization code'), 'synthetic#state');
    await userEvent.click(screen.getByRole('button', { name: 'Complete sign-in' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/runtime/claude/login/code', expect.objectContaining({ body: JSON.stringify({ code: 'synthetic#state' }) }));
    expect(await screen.findByText(/Connected as owner@aurora.example/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Authorization code')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    expect(await screen.findByText('Not connected')).toBeInTheDocument();
  });

  it('cancels a pending login and shows failures without keeping the code', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path.endsWith('/login')) return json({ url });
      if (path.endsWith('/login/code')) return json({ error: 'Claude login failed' }, 400);
      if (path.endsWith('/cancel')) return json({ status: loggedOut });
      return json({ status: { ...loggedOut, loginPending: true } });
    }));
    render(<ClaudeRuntime onSessionExpired={vi.fn()} />);
    expect(await screen.findByText(/A sign-in is in progress/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Connect Claude' }));
    await userEvent.type(await screen.findByLabelText('Authorization code'), 'bad');
    await userEvent.click(screen.getByRole('button', { name: 'Complete sign-in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The code was not accepted. Start a new sign-in.');
    expect(screen.getByLabelText('Authorization code')).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel sign-in' }));
    await waitFor(() => expect(screen.queryByLabelText('Authorization code')).toBeNull());
  });

  it('explains a missing CLI, unavailable runtime and expired sessions', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ status: { ...loggedOut, available: false } })));
    render(<ClaudeRuntime onSessionExpired={vi.fn()} />);
    expect(await screen.findByText(/Claude Code CLI is not installed/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Connect Claude' })).toBeNull();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path.endsWith('/login') ? json({ error: 'x' }, 503) : json({ status: loggedOut })));
    render(<ClaudeRuntime onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Connect Claude' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Claude sign-in could not start.');
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'x' }, 500)));
    render(<ClaudeRuntime onSessionExpired={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/temporarily unavailable/);
    cleanup();
    const expire = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'x' }, 401)));
    render(<ClaudeRuntime onSessionExpired={expire} />);
    await waitFor(() => expect(expire).toHaveBeenCalled());
  });
});
