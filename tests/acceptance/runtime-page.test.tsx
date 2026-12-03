// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeviceConnection } from '../../apps/web/src/DeviceConnection.tsx';
import { OpenCodeProviders } from '../../apps/web/src/OpenCodeProviders.tsx';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const off = { installed: true, connected: false, account: null as string | null, loginPending: false };

describe('device-code connections (Codex, GitHub)', () => {
  it('shows the code and sign-in link, polls until connected, then disconnects', async () => {
    let state = off;
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path.endsWith('/login')) { state = { ...off, loginPending: true }; return json({ url: 'https://github.com/login/device', code: 'AB12-CD34' }); }
      if (path.endsWith('/logout')) { state = off; return json({ status: off }); }
      if (init?.method === 'GET' && state.loginPending) { state = { installed: true, connected: true, account: 'aurora-admin', loginPending: false }; return json({ status: { ...off, loginPending: true } }); }
      return json({ status: state });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<DeviceConnection name="github" title="GitHub" description="Read-only repositories." note="gh requests the repo scope." onSessionExpired={vi.fn()} pollMs={10} />);
    expect(await screen.findByText('Not connected')).toBeInTheDocument();
    expect(screen.getByText('gh requests the repo scope.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Connect GitHub' }));
    expect(await screen.findByText('AB12-CD34')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open sign-in page/ })).toHaveAttribute('href', 'https://github.com/login/device');
    expect(await screen.findByText(/Connected as aurora-admin/, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText('AB12-CD34')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    expect(await screen.findByText('Not connected')).toBeInTheDocument();
  });

  it('offers to add the permissions a GitHub sign-in lacks, shows the code, and settles once they are granted', async () => {
    let state: { installed: boolean; connected: boolean; account: string | null; loginPending: boolean; missingScopes?: string[] } = { installed: true, connected: true, account: 'ada', loginPending: false, missingScopes: ['workflow', 'project'] };
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path.endsWith('/login')) { state = { ...state, loginPending: true }; return json({ url: 'https://github.com/login/device', code: 'AB12-CD34' }); }
      if (init?.method === 'GET' && state.loginPending) { state = { installed: true, connected: true, account: 'ada', loginPending: false }; return json({ status: { ...state, loginPending: true, missingScopes: ['workflow', 'project'] } }); }
      return json({ status: state });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<DeviceConnection name="github" title="GitHub" description="Your account." onSessionExpired={vi.fn()} pollMs={10} />);
    expect(await screen.findByText(/lacks permissions your agents need/)).toHaveTextContent('workflow, project');
    expect(screen.getByRole('button', { name: 'Disconnect' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Update permissions' }));
    const login = fetchMock.mock.calls.find(([path]) => String(path).endsWith('/login'))!;
    expect(JSON.parse(String((login[1] as RequestInit).body))).toEqual({ upgrade: true });
    expect(await screen.findByText('AB12-CD34')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('AB12-CD34')).toBeNull(), { timeout: 5000 });
    expect(screen.queryByText(/lacks permissions/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Update permissions' })).toBeNull();
    expect(screen.getByText(/Connected as ada/)).toBeInTheDocument();
  });

  it('cancels a pending sign-in and reports missing CLIs, start failures and expired sessions', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path.endsWith('/login')) return json({ url: 'https://auth.openai.com/codex/device', code: 'JID1-XU7M3' });
      if (path.endsWith('/cancel')) return json({ status: off });
      return json({ status: off });
    }));
    render(<DeviceConnection name="codex" title="Codex" description="ChatGPT plan." onSessionExpired={vi.fn()} pollMs={60_000} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Connect Codex' }));
    await screen.findByText('JID1-XU7M3');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel sign-in' }));
    await waitFor(() => expect(screen.queryByText('JID1-XU7M3')).toBeNull());
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async () => json({ status: { ...off, installed: false } })));
    render(<DeviceConnection name="codex" title="Codex" description="x" onSessionExpired={vi.fn()} />);
    expect(await screen.findByText(/CLI is not installed/)).toBeInTheDocument();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path.endsWith('/login') ? json({ error: 'Login could not start' }, 503) : json({ status: off })));
    render(<DeviceConnection name="codex" title="Codex" description="x" onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Connect Codex' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign-in could not start.');
    cleanup();
    const expire = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'x' }, 401)));
    render(<DeviceConnection name="codex" title="Codex" description="x" onSessionExpired={expire} />);
    await waitFor(() => expect(expire).toHaveBeenCalled());
  });
});

describe('OpenCode connections', () => {
  it('connects both service modes with one secret API key and disconnects them together', async () => {
    let status = { connected: false, configured: false };
    const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => {
      if (init?.method === 'PUT') status = { connected: true, configured: true };
      if (init?.method === 'DELETE') status = { connected: false, configured: false };
      return json({ status });
    });
    const refresh = vi.fn(async () => undefined);
    vi.stubGlobal('fetch', fetchMock);
    const view = render(<OpenCodeProviders onSessionExpired={vi.fn()} onUsageRefresh={refresh} />);
    expect(await screen.findByText('Free models only')).toBeInTheDocument();
    // The key field appears only after pressing the connect button, like the other providers.
    expect(screen.queryByLabelText('OpenCode API key')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Connect OpenCode' }));
    const input = await screen.findByLabelText('OpenCode API key');
    await userEvent.type(input, 'oc_sk_synthetic-secret');
    expect(input).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Connect OpenCode' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/runtime/opencode/key', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ apiKey: 'oc_sk_synthetic-secret' }) }));
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(view.container.textContent).not.toMatch(/\b(?:Go|Zen)\b/);
    expect(screen.queryByLabelText('OpenCode Go API key')).toBeNull();
    expect(screen.queryByLabelText('OpenCode Zen API key')).toBeNull();
    expect(view.container.textContent).not.toContain('oc_sk_synthetic-secret');
    expect(refresh).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/runtime/opencode/key', expect.objectContaining({ method: 'DELETE' }));
    expect(await screen.findByText('Free models only')).toBeInTheDocument();
  });

  it('asks for one key to consolidate an existing split configuration', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ status: { connected: false, configured: true } })));
    render(<OpenCodeProviders onSessionExpired={vi.fn()} />);
    expect(await screen.findByRole('status')).toHaveTextContent('Reconnect with one key');
    expect(screen.queryByLabelText('OpenCode API key')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Connect OpenCode' }));
    expect(await screen.findByLabelText('OpenCode API key')).toBeInTheDocument();
  });

  it('reports rejected keys, unavailable runtimes and expired sessions', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'PUT' ? json({ error: 'Invalid provider or API key' }, 400) : json({ status: { connected: false, configured: false } })));
    render(<OpenCodeProviders onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Connect OpenCode' }));
    await userEvent.type(await screen.findByLabelText('OpenCode API key'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Connect OpenCode' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The API key was rejected.');
    expect(screen.getByLabelText('OpenCode API key')).toHaveValue('short');
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'x' }, 500)));
    render(<OpenCodeProviders onSessionExpired={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/temporarily unavailable/);
    cleanup();
    const expire = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'x' }, 401)));
    render(<OpenCodeProviders onSessionExpired={expire} />);
    await waitFor(() => expect(expire).toHaveBeenCalled());
  });
});
