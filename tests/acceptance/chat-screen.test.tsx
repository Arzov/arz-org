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
const session = (id: string, title: string, model: ChatSession['model'] = 'sonnet'): ChatSession => ({ id, agentKey: 'ceo', title, harness: 'claude', model, effort: null, createdAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' });
const run = (status: 'running' | 'succeeded' | 'failed', extra = {}) => ({ id: 'r1', agentKey: 'ceo' as const, harness: 'claude' as const, model: 'sonnet', effort: null, origin: 'selected' as const, parentRunId: null, status, description: '', error: null, errorKind: null, startedAt: '2026-10-26T00:00:00Z', finishedAt: null, ...extra });
const message = (role: 'user' | 'ceo' | 'worker', body: string, id = role) => ({ id, role, authorId: null, runId: 'r1', body, createdAt: '2026-10-26T00:00:00Z' });
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const claudeEfforts = ['low', 'medium', 'high', 'xhigh', 'max'];
const runtimes = [
  { harness: 'claude', name: 'Claude Code', installed: true, connected: true, models: ['opus', 'sonnet', 'haiku'].map((id) => ({ id, label: id, efforts: claudeEfforts })) },
  { harness: 'codex', name: 'Codex', installed: false, connected: false, models: [] },
  { harness: 'opencode', name: 'OpenCode', installed: true, connected: true, models: [{ id: 'opencode/big-pickle', label: 'opencode/big-pickle', efforts: ['minimal', 'high'] }, { id: 'openai/gpt-4.1', label: 'openai/gpt-4.1', efforts: ['minimal', 'high'] }] },
];
/** Every chat test also answers the runtime options request. */
function stubFetch(handler: (path: string, init?: RequestInit) => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => path === '/api/runtime/options' ? json({ runtimes }) : handler(path, init)));
}

describe('chat screen', () => {
  it('starts a session with a primary agent only, then sends and renders markdown replies with delegations', async () => {
    const created = { ...session('s1', 'New session'), effort: 'high' as const };
    const running: ChatThread = { session: created, messages: [message('user', 'Plan the release')], runs: [run('running')], activity: [] };
    const finished: ChatThread = {
      session: { ...created, title: 'Plan the release' },
      messages: [message('user', 'Plan the release'), message('worker', 'Checked 3 repos'), message('ceo', 'Here is **the plan**:\n\n- [x] Draft\n- [ ] Ship')],
      runs: [run('succeeded'), run('succeeded', { id: 'r2', agentKey: 'worker', origin: 'inherited', parentRunId: 'r1', description: 'Check repos' })],
      activity: [],
    };
    let threadPolls = 0;
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/chat/sessions' && init?.method === 'POST') return json({ session: created }, 201);
      if (path === '/api/chat/sessions') return json({ sessions: threadPolls > 1 ? [finished.session] : [] });
      if (path.endsWith('/messages')) return json({ thread: running }, 202);
      threadPolls += 1;
      return json(threadPolls === 1 ? { session: created, messages: [], runs: [] } : threadPolls === 2 ? running : finished);
    });
    stubFetch(fetchMock);
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} pollMs={10} />);
    expect(await screen.findByText(/No sessions yet/)).toBeInTheDocument();
    const agent = screen.getByLabelText('Agent');
    expect(within(agent).getAllByRole('option').map((option) => option.textContent)).toEqual(['CEO']);
    await userEvent.selectOptions(agent, 'ceo');
    await userEvent.selectOptions(screen.getByLabelText('Model'), 'sonnet');
    expect(within(screen.getByLabelText('Effort')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Default', 'low', 'medium', 'high', 'xhigh', 'max']);
    await userEvent.selectOptions(screen.getByLabelText('Effort'), 'high');
    await userEvent.click(screen.getByRole('button', { name: 'New session' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/chat/sessions', expect.objectContaining({ method: 'POST', body: JSON.stringify({ agentKey: 'ceo', harness: 'claude', model: 'sonnet', effort: 'high' }) }));
    await userEvent.type(await screen.findByLabelText('Message'), 'Plan the release');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/chat/sessions/s1/messages', expect.objectContaining({ body: JSON.stringify({ body: 'Plan the release', agentKey: 'ceo', harness: 'claude', model: 'sonnet', effort: 'high' }) }));
    expect(await screen.findByText('the plan')).toHaveProperty('tagName', 'STRONG');
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    expect(screen.getByText('Checked 3 repos')).toBeInTheDocument();
    expect(screen.getByText(/Worker · inherited claude\/sonnet · Check repos · succeeded/)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Plan the release/ })).toBeInTheDocument();
  });

  it('opens an existing session, keeps raw HTML inert, and shows run errors and send failures', async () => {
    const existing = session('s2', 'Earlier work', 'opus');
    stubFetch(vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/chat/sessions') return json({ sessions: [existing] });
      if (path.endsWith('/messages') && init?.method === 'POST') return json({ error: 'busy' }, 503);
      return json({ session: existing, messages: [message('ceo', '<img src=x onerror=alert(1)>Hello')], runs: [run('failed', { error: 'Not logged in · Please run /login' })] });
    }));
    const view = render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Earlier work/ }));
    expect(await screen.findByText(/Not logged in · Please run \/login/)).toBeInTheDocument();
    expect(view.container.querySelector('img')).toBeNull();
    expect(screen.getByLabelText('Model')).toHaveValue('opus');
    expect(screen.getByLabelText('Effort')).toHaveValue('');
    await userEvent.type(screen.getByLabelText('Message'), 'Hi');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Claude Code is not available');
    expect(screen.getByLabelText('Message')).toHaveValue('Hi');
  });

  it('blocks sending during an active run and reports conflicts, failures and expired sessions', async () => {
    const busy = session('s3', 'Busy');
    stubFetch(vi.fn(async (path: string, init?: RequestInit) => {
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

    stubFetch(vi.fn(async (path: string, init?: RequestInit) => {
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

    stubFetch(vi.fn(async () => json({ error: 'down' }, 500)));
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/temporarily unavailable/);
    cleanup();

    const expire = vi.fn();
    stubFetch(vi.fn(async () => json({ error: 'auth' }, 401)));
    render(<Chat catalog={catalog} onSessionExpired={expire} />);
    await waitFor(() => expect(expire).toHaveBeenCalled());
  });

  it('handles failed session start, unreadable threads, chosen models, unknown agents and returning to a new session', async () => {
    const legacy = { ...session('s4', 'Legacy agent'), agentKey: 'retired' };
    const sent: string[] = [];
    let threadState: 'invalid' | 'ok' | 'expired' = 'invalid';
    const expire = vi.fn();
    stubFetch(vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/chat/sessions' && init?.method === 'POST') return json({ error: 'down' }, 500);
      if (path === '/api/chat/sessions') return json({ sessions: [legacy] });
      if (path.endsWith('/messages')) { sent.push(String(init?.body)); return json({ error: 'down' }, 500); }
      if (threadState === 'expired') return json({ error: 'auth' }, 401);
      return threadState === 'invalid' ? json({ nope: true }) : json({ session: legacy, messages: [], runs: [] });
    }));
    render(<Chat catalog={catalog} onSessionExpired={expire} />);
    expect(await screen.findByText(/retired · claude · sonnet/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'New session' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/temporarily unavailable/);
    await userEvent.click(screen.getByRole('button', { name: /Legacy agent/ }));
    expect(await screen.findByText('Unable to load this session.')).toBeInTheDocument();
    threadState = 'ok';
    await userEvent.click(screen.getByRole('button', { name: 'Start a new session' }));
    await userEvent.click(screen.getByRole('button', { name: /Legacy agent/ }));
    await userEvent.selectOptions(await screen.findByLabelText('Model'), 'haiku');
    await userEvent.selectOptions(screen.getByLabelText('Effort'), 'low');
    await userEvent.type(screen.getByLabelText('Message'), 'Hi');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/temporarily unavailable/, { selector: '[role="alert"]' })).toBeInTheDocument();
    expect(sent).toEqual([JSON.stringify({ body: 'Hi', agentKey: 'ceo', harness: 'claude', model: 'haiku', effort: 'low' })]);
    threadState = 'expired';
    await userEvent.click(screen.getByRole('button', { name: 'Start a new session' }));
    await userEvent.click(screen.getByRole('button', { name: /Legacy agent/ }));
    await waitFor(() => expect(expire).toHaveBeenCalled());
  });

  it('offers only installed runtimes from the agent profiles and the selected runtime’s models and efforts', async () => {
    const created = { ...session('s5', 'New session', 'opencode/big-pickle'), harness: 'opencode' as const, effort: 'minimal' };
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/chat/sessions' && init?.method === 'POST') return json({ session: created }, 201);
      if (path === '/api/chat/sessions') return json({ sessions: [] });
      return json({ session: created, messages: [], runs: [] });
    });
    stubFetch(fetchMock);
    render(<Chat catalog={{ ...catalog, agents: [{ ...catalog.agents[0]!, profiles: ['claude', 'codex', 'opencode'] }, catalog.agents[1]!] }} onSessionExpired={vi.fn()} />);
    const runtime = await screen.findByLabelText('Runtime');
    await waitFor(() => expect(within(runtime).getAllByRole('option').map((option) => option.textContent)).toEqual(['Claude Code', 'Codex (not installed)', 'OpenCode']));
    expect(within(runtime).getByRole('option', { name: 'Codex (not installed)' })).toBeDisabled();
    await userEvent.selectOptions(runtime, 'opencode');
    expect(within(screen.getByLabelText('Model')).getAllByRole('option').map((option) => option.textContent)).toEqual(['opencode/big-pickle', 'openai/gpt-4.1']);
    expect(within(screen.getByLabelText('Effort')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Default', 'minimal', 'high']);
    await userEvent.selectOptions(screen.getByLabelText('Effort'), 'minimal');
    await userEvent.click(screen.getByRole('button', { name: 'New session' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/chat/sessions', expect.objectContaining({ body: JSON.stringify({ agentKey: 'ceo', harness: 'opencode', model: 'opencode/big-pickle', effort: 'minimal' }) }));
    const model = await screen.findByLabelText('Model');
    await waitFor(() => expect(within(model).getAllByRole('option').map((option) => option.textContent)).toEqual(['opencode/big-pickle', 'openai/gpt-4.1']));
    expect(screen.getByText(/OpenCode/, { selector: '.chat-thread-header span' })).toBeInTheDocument();
  });

  it('keeps New session disabled when runtime options are unavailable or nothing is installed', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path === '/api/runtime/options' ? json({ error: 'x' }, 500) : json({ sessions: [] })));
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
    expect(await screen.findByText(/No sessions yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New session' })).toBeDisabled();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path === '/api/runtime/options' ? json({ runtimes: runtimes.map((entry) => ({ ...entry, installed: false })) }) : json({ sessions: [] })));
    render(<Chat catalog={{ ...catalog, agents: [] }} onSessionExpired={vi.fn()} />);
    await screen.findByText(/No sessions yet/);
    expect(screen.getByRole('button', { name: 'New session' })).toBeDisabled();
  });

  it('switches agent runtime and model in the composer, shows live activity and explains limit and sign-in failures', async () => {
    const current = { ...session('s6', 'Ongoing'), effort: null };
    let state: 'running' | 'limit' | 'auth' = 'running';
    const sent: string[] = [];
    const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/chat/sessions') return json({ sessions: [current] });
      if (path.endsWith('/messages')) { sent.push(String(init?.body)); return json({ thread: { session: current, messages: [], runs: [], activity: [] } }, 202); }
      const runs = state === 'running' ? [run('running')] : [run('failed', { harness: state === 'limit' ? 'codex' : 'claude', error: state === 'limit' ? "You've hit your usage limit." : 'Not logged in', errorKind: state })];
      return json({ session: current, messages: [message('user', 'Go')], runs, activity: [
        { id: 'a1', runId: 'r1', agent: 'ceo', text: 'Read /app/README.md', createdAt: 't' },
        { id: 'a2', runId: 'r1', agent: 'worker', text: 'Grep worker', createdAt: 't' },
      ] });
    });
    stubFetch(fetchMock);
    render(<Chat catalog={{ ...catalog, agents: [{ ...catalog.agents[0]!, profiles: ['claude', 'codex', 'opencode'] }, catalog.agents[1]!] }} onSessionExpired={vi.fn()} pollMs={60_000} />);
    await userEvent.click(await screen.findByRole('button', { name: /Ongoing/ }));
    expect(await screen.findByText('CEO · Read /app/README.md')).toBeInTheDocument();
    expect(screen.getByText('Worker · Grep worker')).toBeInTheDocument();
    cleanup();
    state = 'limit';
    render(<Chat catalog={{ ...catalog, agents: [{ ...catalog.agents[0]!, profiles: ['claude', 'codex', 'opencode'] }, catalog.agents[1]!] }} onSessionExpired={vi.fn()} pollMs={60_000} />);
    await userEvent.click(await screen.findByRole('button', { name: /Ongoing/ }));
    expect(await screen.findByText(/Codex reached its usage or credit limit/)).toBeInTheDocument();
    expect(screen.getByText(/Switch runtime or model/)).toBeInTheDocument();
    expect(screen.getByText(/Activity · 2 steps/)).toBeInTheDocument();
    expect(within(screen.getByLabelText('Agent')).getAllByRole('option').map((option) => option.textContent)).toEqual(['CEO']);
    await userEvent.selectOptions(screen.getByLabelText('Runtime'), 'opencode');
    expect(screen.getByLabelText('Model')).toHaveValue('opencode/big-pickle');
    await userEvent.type(screen.getByLabelText('Message'), 'Continue on OpenCode');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(sent).toEqual([JSON.stringify({ body: 'Continue on OpenCode', agentKey: 'ceo', harness: 'opencode', model: 'opencode/big-pickle', effort: null })]));
    cleanup();
    state = 'auth';
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} pollMs={60_000} />);
    await userEvent.click(await screen.findByRole('button', { name: /Ongoing/ }));
    expect(await screen.findByText(/Claude Code is not connected/)).toBeInTheDocument();
    expect(screen.getByText(/connect it in Connectors/)).toBeInTheDocument();
  });
});
