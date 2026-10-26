// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Chat } from '../../apps/web/src/Chat.tsx';
import type { ChatSession, ChatThread } from '../../packages/domain/src/chat.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const catalog = {
  organization: { key: 'arzov', name: 'Arzov' }, revision: 'test', projects: [], skills: [],
  agents: [{ key: 'ceo', name: 'CEO', role: 'ceo' }, { key: 'worker', name: 'Worker', role: 'general', reportsTo: 'ceo' }],
};
const session = (id: string, title: string, model: ChatSession['model'] = 'sonnet'): ChatSession => ({ id, agentKey: 'ceo', title, harness: 'claude', model, createdAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' });
const run = (status: 'running' | 'succeeded' | 'failed', extra = {}) => ({ id: 'r1', agentKey: 'ceo' as const, harness: 'claude' as const, model: 'sonnet', origin: 'selected' as const, parentRunId: null, status, description: '', error: null, startedAt: '2026-10-26T00:00:00Z', finishedAt: null, ...extra });
const message = (role: 'user' | 'ceo' | 'worker', body: string, id = role) => ({ id, role, authorId: null, runId: 'r1', body, createdAt: '2026-10-26T00:00:00Z' });
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });

describe('chat screen', () => {
  it('starts a session with a primary agent only, then sends and renders markdown replies with delegations', async () => {
    const created = session('s1', 'New session');
    const running: ChatThread = { session: created, messages: [message('user', 'Plan the release')], runs: [run('running')] };
    const finished: ChatThread = {
      session: { ...created, title: 'Plan the release' },
      messages: [message('user', 'Plan the release'), message('worker', 'Checked 3 repos'), message('ceo', 'Here is **the plan**:\n\n- [x] Draft\n- [ ] Ship')],
      runs: [run('succeeded'), run('succeeded', { id: 'r2', agentKey: 'worker', origin: 'inherited', parentRunId: 'r1', description: 'Check repos' })],
    };
    let threadPolls = 0;
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/chat/sessions' && init?.method === 'POST') return json({ session: created }, 201);
      if (path === '/api/chat/sessions') return json({ sessions: threadPolls > 1 ? [finished.session] : [] });
      if (path.endsWith('/messages')) return json({ thread: running }, 202);
      threadPolls += 1;
      return json(threadPolls === 1 ? { session: created, messages: [], runs: [] } : threadPolls === 2 ? running : finished);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} pollMs={10} />);
    expect(await screen.findByText(/No sessions yet/)).toBeInTheDocument();
    const agent = screen.getByLabelText('Agent');
    expect(within(agent).getAllByRole('option').map((option) => option.textContent)).toEqual(['CEO']);
    await userEvent.selectOptions(agent, 'ceo');
    await userEvent.selectOptions(screen.getByLabelText('Model'), 'sonnet');
    await userEvent.click(screen.getByRole('button', { name: 'New session' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/chat/sessions', expect.objectContaining({ method: 'POST', body: JSON.stringify({ agentKey: 'ceo', model: 'sonnet' }) }));
    await userEvent.type(await screen.findByLabelText('Message'), 'Plan the release');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/chat/sessions/s1/messages', expect.objectContaining({ body: JSON.stringify({ body: 'Plan the release', model: 'sonnet' }) }));
    expect(await screen.findByText('the plan')).toHaveProperty('tagName', 'STRONG');
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    expect(screen.getByText('Checked 3 repos')).toBeInTheDocument();
    expect(screen.getByText(/Worker · inherited claude\/sonnet · Check repos · succeeded/)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Plan the release/ })).toBeInTheDocument();
  });

  it('opens an existing session, keeps raw HTML inert, and shows run errors and send failures', async () => {
    const existing = session('s2', 'Earlier work', 'opus');
    vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/chat/sessions') return json({ sessions: [existing] });
      if (path.endsWith('/messages') && init?.method === 'POST') return json({ error: 'busy' }, 503);
      return json({ session: existing, messages: [message('ceo', '<img src=x onerror=alert(1)>Hello')], runs: [run('failed', { error: 'Not logged in · Please run /login' })] });
    }));
    const view = render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Earlier work/ }));
    expect(await screen.findByText(/Not logged in · Please run \/login/)).toBeInTheDocument();
    expect(view.container.querySelector('img')).toBeNull();
    expect(screen.getByLabelText('Model')).toHaveValue('opus');
    await userEvent.type(screen.getByLabelText('Message'), 'Hi');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Claude Code is not available');
    expect(screen.getByLabelText('Message')).toHaveValue('Hi');
  });

  it('blocks sending during an active run and reports conflicts, failures and expired sessions', async () => {
    const busy = session('s3', 'Busy');
    vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/chat/sessions') return json({ sessions: [busy] });
      if (init?.method === 'POST') return json({ error: 'conflict' }, 409);
      return json({ session: busy, messages: [message('user', 'Hi')], runs: [run('running')] });
    }));
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} pollMs={60_000} />);
    await userEvent.click(await screen.findByRole('button', { name: /Busy/ }));
    expect(await screen.findByText(/CEO is working/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Message'), 'More');
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    cleanup();

    vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/chat/sessions') return json({ sessions: [busy] });
      if (init?.method === 'POST') return json({ error: 'conflict' }, 409);
      return json({ session: busy, messages: [], runs: [] });
    }));
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Busy/ }));
    await userEvent.type(await screen.findByLabelText('Message'), 'More');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already working');
    cleanup();

    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'down' }, 500)));
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/temporarily unavailable/);
    cleanup();

    const expire = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'auth' }, 401)));
    render(<Chat catalog={catalog} onSessionExpired={expire} />);
    await waitFor(() => expect(expire).toHaveBeenCalled());
  });

  it('handles failed session start, unreadable threads, chosen models, unknown agents and returning to a new session', async () => {
    const legacy = { ...session('s4', 'Legacy agent'), agentKey: 'retired' };
    const sent: string[] = [];
    let threadState: 'invalid' | 'ok' | 'expired' = 'invalid';
    const expire = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/chat/sessions' && init?.method === 'POST') return json({ error: 'down' }, 500);
      if (path === '/api/chat/sessions') return json({ sessions: [legacy] });
      if (path.endsWith('/messages')) { sent.push(String(init?.body)); return json({ error: 'down' }, 500); }
      if (threadState === 'expired') return json({ error: 'auth' }, 401);
      return threadState === 'invalid' ? json({ nope: true }) : json({ session: legacy, messages: [], runs: [] });
    }));
    render(<Chat catalog={catalog} onSessionExpired={expire} />);
    expect(await screen.findByText(/retired · sonnet/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'New session' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/temporarily unavailable/);
    await userEvent.click(screen.getByRole('button', { name: /Legacy agent/ }));
    expect(await screen.findByText('Unable to load this session.')).toBeInTheDocument();
    threadState = 'ok';
    await userEvent.click(screen.getByRole('button', { name: 'Start a new session' }));
    await userEvent.click(screen.getByRole('button', { name: /Legacy agent/ }));
    await userEvent.selectOptions(await screen.findByLabelText('Model'), 'haiku');
    await userEvent.type(screen.getByLabelText('Message'), 'Hi');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/temporarily unavailable/, { selector: '[role="alert"]' })).toBeInTheDocument();
    expect(sent).toEqual([JSON.stringify({ body: 'Hi', model: 'haiku' })]);
    threadState = 'expired';
    await userEvent.click(screen.getByRole('button', { name: 'Start a new session' }));
    await userEvent.click(screen.getByRole('button', { name: /Legacy agent/ }));
    await waitFor(() => expect(expire).toHaveBeenCalled());
  });
});
