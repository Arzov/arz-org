// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeviceConnection } from '../../apps/web/src/DeviceConnection.tsx';
import { OpenCodeProviders } from '../../apps/web/src/OpenCodeProviders.tsx';
import { Repositories } from '../../apps/web/src/Repositories.tsx';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const off = { installed: true, connected: false, account: null as string | null, loginPending: false };

describe('device-code connections (Codex, GitHub)', () => {
  it('shows the code and sign-in link, polls until connected, then disconnects', async () => {
    let state = off;
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path.endsWith('/login')) { state = { ...off, loginPending: true }; return json({ url: 'https://github.com/login/device', code: 'AB12-CD34' }); }
      if (path.endsWith('/logout')) { state = off; return json({ status: off }); }
      if (init?.method === 'GET' && state.loginPending) { state = { installed: true, connected: true, account: 'arzov-admin', loginPending: false }; return json({ status: { ...off, loginPending: true } }); }
      return json({ status: state });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<DeviceConnection name="github" title="GitHub" description="Read-only repositories." note="gh requests the repo scope." onSessionExpired={vi.fn()} pollMs={10} />);
    expect(await screen.findByText('Not connected')).toBeInTheDocument();
    expect(screen.getByText('gh requests the repo scope.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Connect GitHub' }));
    expect(await screen.findByText('AB12-CD34')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open sign-in page/ })).toHaveAttribute('href', 'https://github.com/login/device');
    expect(await screen.findByText(/Connected as arzov-admin/, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText('AB12-CD34')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    expect(await screen.findByText('Not connected')).toBeInTheDocument();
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

describe('OpenCode Go connection', () => {
  it('connects the OpenCode Go subscription with an API key that is never shown again, and disconnects', async () => {
    let providers: { provider: string; type: string }[] = [];
    const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => {
      if (init?.method === 'PUT') providers = [{ provider: 'opencode-go', type: 'api' }];
      if (init?.method === 'DELETE') providers = [];
      return json({ providers });
    });
    vi.stubGlobal('fetch', fetchMock);
    const view = render(<OpenCodeProviders onSessionExpired={vi.fn()} />);
    expect(await screen.findByText('Free models only')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /opencode.ai\/auth/ })).toHaveAttribute('href', 'https://opencode.ai/auth');
    expect(screen.getByText(/free OpenCode Zen models/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('OpenCode Go API key'), 'sk-go-synthetic-secret');
    expect(screen.getByLabelText('OpenCode Go API key')).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Connect OpenCode Go' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/runtime/opencode/providers/opencode-go', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ apiKey: 'sk-go-synthetic-secret' }) }));
    expect(await screen.findByText('Connected to OpenCode Go')).toBeInTheDocument();
    expect(screen.queryByLabelText('OpenCode Go API key')).toBeNull();
    expect(view.container.textContent).not.toContain('sk-go-synthetic-secret');
    await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/runtime/opencode/providers/opencode-go', expect.objectContaining({ method: 'DELETE' }));
    expect(await screen.findByText('Free models only')).toBeInTheDocument();
  });

  it('reports rejected keys, unavailable runtimes and expired sessions', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'PUT' ? json({ error: 'Invalid provider or API key' }, 400) : json({ providers: [] })));
    render(<OpenCodeProviders onSessionExpired={vi.fn()} />);
    await userEvent.type(await screen.findByLabelText('OpenCode Go API key'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Connect OpenCode Go' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The API key was rejected.');
    expect(screen.getByLabelText('OpenCode Go API key')).toHaveValue('');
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

describe('repositories', () => {
  const repo = { fullName: 'Arzov/arz-org', name: 'arz-org', description: 'Org config', private: true, defaultBranch: 'main', updatedAt: '2026-10-26T00:00:00Z', url: 'https://github.com/Arzov/arz-org', language: 'TypeScript', archived: false };
  it('lists repositories and opens one with its README, branches and open pull requests', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path === '/api/repositories' ? json({ repositories: [repo] }) : json({
      repository: repo, readme: '# Arzov\n\nThe **org** repo.', branches: [{ name: 'main', protected: true }, { name: 'dev', protected: false }],
      pullRequests: [{ number: 281, title: 'Port to Arzov Org', author: 'franco', url: 'https://github.com/Arzov/arz-org/pull/281', draft: false, branch: 'feat', updatedAt: '2026-10-26T00:00:00Z' }],
    })));
    render(<Repositories onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /arz-org/ }));
    expect(await screen.findByRole('heading', { name: 'Arzov' })).toBeInTheDocument();
    expect(screen.getByText('org')).toHaveProperty('tagName', 'STRONG');
    expect(screen.getByText(/main · protected/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /#281 Port to Arzov Org/ })).toHaveAttribute('href', 'https://github.com/Arzov/arz-org/pull/281');
    await userEvent.click(screen.getByRole('button', { name: 'All repositories' }));
    expect(screen.getByRole('button', { name: /arz-org/ })).toBeInTheDocument();
  });

  it('explains how to connect GitHub, handles empty lists, missing READMEs and expired sessions', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'Runtime connection unavailable' }, 503)));
    render(<Repositories onSessionExpired={vi.fn()} />);
    expect(await screen.findByText('Connect GitHub in Connectors to see repositories.')).toBeInTheDocument();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: "You don't have access to Arzov/stg-infra on GitHub." }, 403)));
    render(<Repositories onSessionExpired={vi.fn()} />);
    expect(await screen.findByText("You don't have access to Arzov/stg-infra on GitHub.")).toBeInTheDocument();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 503 })));
    render(<Repositories onSessionExpired={vi.fn()} />);
    expect(await screen.findByText('Connect GitHub in Connectors to see repositories.')).toBeInTheDocument();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path === '/api/repositories' ? json({ repositories: [{ ...repo, description: null, language: null, archived: true }] }) : json({ repository: repo, readme: null, branches: [], pullRequests: [] })));
    render(<Repositories onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /arz-org/ }));
    expect(await screen.findByText('No README.')).toBeInTheDocument();
    expect(screen.getByText('No open pull requests.')).toBeInTheDocument();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async () => json({ repositories: [] })));
    render(<Repositories onSessionExpired={vi.fn()} />);
    expect(await screen.findByText('No repositories found.')).toBeInTheDocument();
    cleanup();
    const expire = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'x' }, 401)));
    render(<Repositories onSessionExpired={expire} />);
    await waitFor(() => expect(expire).toHaveBeenCalled());
  });

  it('shows public repositories, draft pull requests without authors, and load failures', async () => {
    const publicRepo = { ...repo, private: false };
    let detailFails = true;
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path === '/api/repositories') return json({ repositories: [publicRepo] });
      if (detailFails) return json({ error: 'x' }, 500);
      return json({ repository: publicRepo, readme: '# R', branches: [], pullRequests: [{ number: 2, title: 'Draft', author: null, url: 'u', draft: true, branch: null, updatedAt: 't' }] });
    }));
    render(<Repositories onSessionExpired={vi.fn()} />);
    expect(await screen.findByText(/public · TypeScript/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /arz-org/ }));
    expect(await screen.findByRole('status')).toHaveTextContent(/temporarily unavailable/);
    detailFails = false;
    await userEvent.click(screen.getByRole('button', { name: /arz-org/ }));
    expect(await screen.findByText(/unknown · draft/)).toBeInTheDocument();
  });
});

describe('local copies of repositories', () => {
  const repo = { fullName: 'Arzov/stg-api', name: 'stg-api', description: null, private: true, defaultBranch: 'main', updatedAt: '2026-10-26T00:00:00Z', url: 'https://github.com/Arzov/stg-api', language: null, archived: false };
  const detail = { repository: repo, readme: null, branches: [], pullRequests: [] };
  const copy = { repository: 'Arzov/stg-api', path: '~/repos/Arzov/stg-api', branch: 'main', updatedAt: '2026-10-28T00:00:00.000Z' };
  const open = async () => { render(<Repositories onSessionExpired={vi.fn()} />); await userEvent.click(await screen.findByRole('button', { name: /stg-api/ })); return screen.findByRole('region', { name: 'Local copy' }); };

  it('clones a repository into the person\'s own folder, shows where it is and what they may do, updates it and removes it', async () => {
    let copies: object[] = [];
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/clones' && init?.method === 'POST') { copies = [{ ...copy, permissions: { pull: true, push: true, admin: false } }]; return json({ clone: copies[0] }, 201); }
      if (path.startsWith('/api/clones/') && init?.method === 'DELETE') { copies = []; return json({ removed: true }); }
      if (path === '/api/clones') return json({ clones: copies });
      return path === '/api/repositories' ? json({ repositories: [repo] }) : json(detail);
    });
    vi.stubGlobal('fetch', fetchMock);
    const section = await open();
    expect(within(section).getByText(/Copies the repository into your private folder/)).toBeInTheDocument();
    await userEvent.click(within(section).getByRole('button', { name: 'Clone' }));
    expect(await within(section).findByText('~/repos/Arzov/stg-api')).toBeInTheDocument();
    expect(within(section).getByText(/Branch main .* you can push/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/clones', expect.objectContaining({ method: 'POST', body: JSON.stringify({ repository: 'Arzov/stg-api' }) }));
    await userEvent.click(within(section).getByRole('button', { name: 'Update' }));
    await waitFor(() => expect(fetchMock.mock.calls.filter(([path, init]) => path === '/api/clones' && init?.method === 'POST')).toHaveLength(2));
    await userEvent.click(within(section).getByRole('button', { name: 'Remove copy' }));
    expect(await within(section).findByRole('button', { name: 'Clone' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/clones/Arzov/stg-api', expect.objectContaining({ method: 'DELETE' }));
  });

  it('shows an existing copy from the start, read-only access, and the reason when cloning or removing is refused', async () => {
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/clones' && init?.method === 'POST') return json({ error: "You don't have access to Arzov/stg-api on GitHub." }, 403);
      if (path.startsWith('/api/clones/') && init?.method === 'DELETE') return json({ error: 'Arzov/stg-api has uncommitted changes. Commit and push or discard them first.' }, 409);
      if (path === '/api/clones') return json({ clones: [copy] });
      return path === '/api/repositories' ? json({ repositories: [repo] }) : json(detail);
    });
    vi.stubGlobal('fetch', fetchMock);
    const section = await open();
    expect(await within(section).findByText('~/repos/Arzov/stg-api')).toBeInTheDocument();
    await userEvent.click(within(section).getByRole('button', { name: 'Remove copy' }));
    expect(await within(section).findByRole('alert')).toHaveTextContent('has uncommitted changes');
    await userEvent.click(within(section).getByRole('button', { name: 'Update' }));
    expect(await within(section).findByRole('alert')).toHaveTextContent("You don't have access to Arzov/stg-api on GitHub.");
    expect(within(section).getByText('~/repos/Arzov/stg-api')).toBeInTheDocument();
  });

  it('falls back to plain messages, tolerates a missing clones list, shows read-only access, and ends the session on 401', async () => {
    const expired = vi.fn();
    let status = 500;
    vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/clones' && init?.method === 'POST') return status === 401 ? json({}, 401) : status === 201 ? json({ clone: { ...copy, permissions: { pull: true, push: false, admin: false } } }, 201) : json({}, status);
      if (path === '/api/clones') return json({});
      return path === '/api/repositories' ? json({ repositories: [repo] }) : json(detail);
    }));
    render(<Repositories onSessionExpired={expired} />);
    await userEvent.click(await screen.findByRole('button', { name: /stg-api/ }));
    const section = await screen.findByRole('region', { name: 'Local copy' });
    await userEvent.click(within(section).getByRole('button', { name: 'Clone' }));
    expect(await within(section).findByRole('alert')).toHaveTextContent('temporarily unavailable');
    status = 201;
    await userEvent.click(within(section).getByRole('button', { name: 'Clone' }));
    expect(await within(section).findByText(/read-only access/)).toBeInTheDocument();
    status = 401;
    await userEvent.click(within(section).getByRole('button', { name: 'Update' }));
    await waitFor(() => expect(expired).toHaveBeenCalled());
  });
});

