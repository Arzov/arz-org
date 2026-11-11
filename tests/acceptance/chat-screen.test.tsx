// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Chat } from '../../apps/web/src/Chat.tsx';
import type { ChatActivity, ChatSession, ChatThread } from '../../packages/domain/src/chat.ts';
import { choose, optionsOf } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const catalog = {
  organization: { key: 'ARZ', name: 'Arzov' }, revision: 'test', projects: [], skills: [],
  agents: [{ key: 'ceo', name: 'CEO', role: 'ceo', profiles: ['claude', 'codex', 'opencode'] }, { key: 'worker', name: 'Worker', role: 'general', reportsTo: 'ceo' }],
};
const at = '2026-10-26T00:00:00Z';
const session = (id: string, title: string, extra: Partial<ChatSession> = {}): ChatSession => ({ id, agentKey: 'ceo', title, harness: 'claude', model: 'sonnet', effort: null, projectKey: null, repositories: [], createdAt: at, updatedAt: at, ...extra });
const run = (status: 'running' | 'succeeded' | 'failed', extra = {}) => ({ id: 'r1', agentKey: 'ceo' as const, harness: 'claude' as const, model: 'sonnet', effort: null, origin: 'selected' as const, parentRunId: null, status, description: '', error: null, errorKind: null, stopped: false, startedAt: at, finishedAt: status === 'running' ? null : '2026-10-26T00:00:12Z', ...extra });
const message = (role: 'user' | 'ceo' | 'worker', body: string, id: string = role) => ({ id, role, authorId: null, runId: 'r1', body, createdAt: at });
const step = (id: string, kind: ChatActivity['kind'], agent: 'ceo' | 'worker', text: string): ChatActivity => ({ id, runId: 'r1', kind, agent, text, createdAt: at });
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const runtimes = [
  { harness: 'claude', name: 'Claude Code', installed: true, connected: true, models: ['opus', 'sonnet', 'haiku'].map((id) => ({ id, label: id, efforts: ['low', 'medium', 'high', 'xhigh', 'max'] })) },
  { harness: 'codex', name: 'Codex', installed: false, connected: false, models: [] },
  { harness: 'opencode', name: 'OpenCode', installed: true, connected: true, models: [{ id: 'opencode/big-pickle', label: 'opencode/big-pickle', efforts: ['minimal', 'high'] }] },
];
/** Every chat test also answers the runtime options request. */
function stubFetch(handler: (path: string, init?: RequestInit) => Promise<Response>) {
  const mock = vi.fn(async (path: string, init?: RequestInit) => path === '/api/runtime/options' ? json({ runtimes }) : handler(path, init));
  vi.stubGlobal('fetch', mock);
  return mock;
}
const bodyOf = (mock: ReturnType<typeof vi.fn>, path: string) => mock.mock.calls.filter(([url, init]) => url === path && (init as RequestInit | undefined)?.method === 'POST').map(([, init]) => JSON.parse(String((init as RequestInit).body)));

describe('chat screen', () => {
  it('collapses and restores the chats list while keeping the composer', async () => {
    stubFetch(async () => json({ sessions: [] }));
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
    await screen.findByRole('heading', { name: 'What should we work on?' });
    const resizer = screen.getByRole('separator', { name: 'Resize sidebar' });
    fireEvent.pointerDown(resizer, { pointerId: 1, clientX: 288 });
    fireEvent.pointerMove(resizer, { pointerId: 1, clientX: 248 });
    fireEvent.pointerUp(resizer, { pointerId: 1 });
    expect(JSON.parse(localStorage.getItem('arz-panel-chats')!)).toMatchObject({ width: 248 });
    await userEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(screen.getByLabelText('Message')).toBeInTheDocument();
    // Collapsed, the sidebar is a rail with one icon per section; any of them opens it again.
    await userEvent.click(screen.getByRole('button', { name: 'Show chats panel' }));
    expect(screen.getByRole('tab', { name: 'Chats' })).toHaveAttribute('aria-selected', 'true');
  });
  it('starts a chat by typing, then shows the answer with a collapsible log of thinking, tools and Worker delegation', async () => {
    const created = session('s1', 'New session', { effort: 'high' });
    const finished: ChatThread = {
      session: { ...created, title: 'Plan the release' },
      messages: [message('user', 'Plan the release'), message('worker', 'Checked 3 repos'), message('ceo', 'Here is **the plan**:\n\n- [x] Draft\n- [ ] Ship')],
      runs: [run('succeeded', { effort: 'high' }), run('succeeded', { id: 'r2', agentKey: 'worker', origin: 'inherited', parentRunId: 'r1', description: 'Check repos' })],
      activity: [step('a1', 'thinking', 'ceo', ''), step('a2', 'tool', 'ceo', 'Read README.md'), step('a3', 'delegation', 'worker', 'Delegated: Check repos'), step('a4', 'tool', 'worker', 'Grep release'), step('a5', 'output', 'ceo', '12 passing\n0 failing')],
    };
    let sent = false;
    const fetchMock = stubFetch(async (path, init) => {
      if (path === '/api/chat/sessions' && init?.method === 'POST') return json({ session: created }, 201);
      if (path === '/api/chat/sessions') return json({ sessions: sent ? [finished.session] : [] });
      if (path.endsWith('/messages')) { sent = true; return json({ thread: finished }, 202); }
      return json(finished);
    });
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
    expect(await screen.findByRole('heading', { name: 'What should we work on?' })).toBeInTheDocument();
    expect(await screen.findByText('No chats yet.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Model')).toHaveTextContent('Opus'));
    expect((await optionsOf(userEvent, 'Agent')).labels).toEqual(['CEO']);
    await choose(userEvent, 'Model', 'Sonnet');
    await choose(userEvent, 'Effort', 'high');
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Message'), 'Plan the release');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(bodyOf(fetchMock, '/api/chat/sessions')).toEqual([{ agentKey: 'ceo', harness: 'claude', model: 'sonnet', effort: 'high' }]);
    expect(bodyOf(fetchMock, '/api/chat/sessions/s1/messages')).toEqual([{ body: 'Plan the release', agentKey: 'ceo', harness: 'claude', model: 'sonnet', effort: 'high' }]);
    expect(await screen.findByText('the plan')).toHaveProperty('tagName', 'STRONG');
    expect(screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    expect(screen.getByText('5 steps · delegated to Worker')).toBeInTheDocument();
    await userEvent.click(screen.getByText('Worked for 12s'));
    expect(screen.getByText('Thinking (content withheld by the provider)')).toBeInTheDocument();
    expect(screen.getByText('Read README.md')).toBeInTheDocument();
    expect(screen.getByText('Delegated: Check repos')).toBeInTheDocument();
    expect(screen.getByText('Grep release')).toBeInTheDocument();
    // What a workspace command printed, as it printed it.
    expect(screen.getByLabelText('Command output')).toHaveTextContent('12 passing 0 failing');
    expect(screen.getByText('Checked 3 repos')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Plan the release/ })).toBeInTheDocument();
  });

  it('works on an optional project: chosen for a new chat, shown in the list, and changed or cleared on a later message', async () => {
    const withProjects = { ...catalog, projects: [{ key: 'STG', name: 'Streeling', acronym: 'STG', repositories: [] }, { key: 'ORG', name: 'Organization', acronym: 'ORG', system: true, repositories: [] }] };
    const created = session('s1', 'Plan', { projectKey: 'STG' });
    let current = created;
    const fetchMock = stubFetch(async (path, init) => {
      if (path === '/api/chat/sessions' && init?.method === 'POST') return json({ session: created }, 201);
      if (path === '/api/chat/sessions') return json({ sessions: [current] });
      if (path.endsWith('/messages')) {
        const sent = JSON.parse(String(init!.body));
        if (sent.projectKey !== undefined) current = { ...current, projectKey: sent.projectKey };
        return json({ thread: { session: current, messages: [], runs: [], activity: [] } }, 202);
      }
      return json({ session: current, messages: [], runs: [], activity: [] });
    });
    render(<Chat catalog={withProjects} onSessionExpired={vi.fn()} />);
    await waitFor(() => expect(screen.getByLabelText('Model')).toHaveTextContent('Opus'));
    expect(screen.getByLabelText('Project')).toHaveTextContent('No project');
    // The reserved organization scope is not offered as a project.
    expect((await optionsOf(userEvent, 'Project')).labels).toEqual(['No project', 'Streeling']);
    await choose(userEvent, 'Project', 'Streeling');
    await userEvent.type(screen.getByLabelText('Message'), 'Plan');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(bodyOf(fetchMock, '/api/chat/sessions')[0]).toMatchObject({ projectKey: 'STG' });
    // The session already has it: the first message does not repeat it.
    expect(bodyOf(fetchMock, '/api/chat/sessions/s1/messages')[0]).not.toHaveProperty('projectKey');
    expect(await screen.findByText(/Streeling ·/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Project')).toHaveTextContent('Streeling'));
    await choose(userEvent, 'Project', 'No project');
    await userEvent.type(screen.getByLabelText('Message'), 'Without it');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(bodyOf(fetchMock, '/api/chat/sessions/s1/messages')[1]).toMatchObject({ body: 'Without it', projectKey: null }));
  });

  it('references one or more repositories: picked for a new chat from the person’s GitHub, then changed on a later message', async () => {
    const created = session('s1', 'Compare', { repositories: ['acme/web', 'acme/api'] });
    let current = created;
    const fetchMock = stubFetch(async (path, init) => {
      if (path === '/api/repositories') return json({ repositories: [{ fullName: 'acme/web' }, { fullName: 'acme/api' }, { fullName: 'acme/docs' }] });
      if (path === '/api/chat/sessions' && init?.method === 'POST') return json({ session: created }, 201);
      if (path === '/api/chat/sessions') return json({ sessions: [current] });
      if (path.endsWith('/messages')) {
        const sent = JSON.parse(String(init!.body));
        if (sent.repositories !== undefined) current = { ...current, repositories: sent.repositories };
        return json({ thread: { session: current, messages: [], runs: [], activity: [] } }, 202);
      }
      return json({ session: current, messages: [], runs: [], activity: [] });
    });
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
    const picker = await screen.findByRole('button', { name: 'Reference repositories' });
    expect(picker).toHaveTextContent('No repositories');
    await userEvent.click(picker);
    await userEvent.click(await screen.findByRole('checkbox', { name: 'acme/web' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'acme/api' }));
    await userEvent.keyboard('{Escape}');
    expect(picker).toHaveTextContent('2 repositories');
    await userEvent.type(screen.getByLabelText('Message'), 'Compare');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(bodyOf(fetchMock, '/api/chat/sessions')[0]).toMatchObject({ repositories: ['acme/web', 'acme/api'] });
    expect(bodyOf(fetchMock, '/api/chat/sessions/s1/messages')[0]).not.toHaveProperty('repositories');
    const thread = await screen.findByRole('button', { name: 'Reference repositories' });
    await waitFor(() => expect(thread).toHaveTextContent('2 repositories'));
    await userEvent.click(thread);
    await userEvent.click(await screen.findByRole('checkbox', { name: 'acme/web' }));
    await userEvent.keyboard('{Escape}');
    // The pick is kept on the chat right away, so leaving or reloading before sending does not lose it.
    await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => url === '/api/chat/sessions/s1' && (init as RequestInit | undefined)?.method === 'PATCH' && String((init as RequestInit).body) === JSON.stringify({ repositories: ['acme/api'] }))).toBe(true));
    await userEvent.type(screen.getByLabelText('Message'), 'Only the API');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(bodyOf(fetchMock, '/api/chat/sessions/s1/messages')[1]).toMatchObject({ body: 'Only the API', repositories: ['acme/api'] }));
  });

  it('names each project without counting its repositories', async () => {
    const withRepos = { ...catalog, projects: [{ key: 'STG', name: 'Streeling', acronym: 'STG', repositories: [{ id: 'a', github: 'Arzov/stg-api' }, { id: 'b', github: 'Arzov/stg-app' }, { id: 'c', github: 'Arzov/stg-infra' }] }, { key: 'WEB', name: 'Website', acronym: 'WEB', repositories: [{ id: 'd', github: 'Arzov/web' }] }] };
    const fetchMock = stubFetch(async (path) => path === '/api/chat/sessions' ? json({ sessions: [] }) : json({}));
    render(<Chat catalog={withRepos as never} onSessionExpired={vi.fn()} />);
    await waitFor(async () => expect((await optionsOf(userEvent, 'Project')).labels).toEqual(['No project', 'Streeling', 'Website']));
    expect(fetchMock.mock.calls.some(([path]) => String(path).startsWith('/api/projects/access'))).toBe(false);
  });

  it('sends on Enter, keeps Shift+Enter for new lines, and keeps the draft when sending fails', async () => {
    const existing = session('s2', 'Earlier work', { model: 'opus' });
    const fetchMock = stubFetch(async (path, init) => {
      if (path === '/api/chat/sessions') return json({ sessions: [existing] });
      if (path.endsWith('/messages') && init?.method === 'POST') return json({ error: 'busy' }, 503);
      return json({ session: existing, messages: [message('ceo', '<img src=x onerror=alert(1)>Hello')], runs: [run('failed', { error: 'Model overloaded' })], activity: [] });
    });
    const view = render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Earlier work/ }));
    expect(await screen.findByText(/Run failed: Model overloaded/)).toBeInTheDocument();
    expect(view.container.querySelector('img')).toBeNull();
    expect(screen.getByLabelText('Model')).toHaveTextContent('Opus');
    await userEvent.type(screen.getByLabelText('Message'), 'Line one{Shift>}{Enter}{/Shift}line two');
    expect(screen.getByLabelText('Message')).toHaveValue('Line one\nline two');
    expect(bodyOf(fetchMock, '/api/chat/sessions/s2/messages')).toEqual([]);
    await userEvent.type(screen.getByLabelText('Message'), '{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Claude Code is not available');
    expect(bodyOf(fetchMock, '/api/chat/sessions/s2/messages')).toEqual([{ body: 'Line one\nline two', agentKey: 'ceo', harness: 'claude', model: 'opus', effort: null }]);
    expect(screen.getByLabelText('Message')).toHaveValue('Line one\nline two');
  });

  it('keeps what the agent said on its way to the answer inside the work log, and only the final message as the answer', async () => {
    const done = session('s4', 'Narrated');
    const later = (seconds: number) => `2026-10-26T00:00:${String(seconds).padStart(2, '0')}Z`;
    stubFetch(async (path) => {
      if (path === '/api/chat/sessions') return json({ sessions: [done] });
      return json({ session: done, messages: [message('user', 'Go'), { ...message('ceo', 'Now looking at the ranking', 'n1'), createdAt: later(2) }, { ...message('ceo', 'All done: the ranking is fixed', 'n2'), createdAt: later(9) }],
        runs: [run('succeeded')], activity: [{ ...step('a1', 'tool', 'ceo', 'Read ranking.ts'), createdAt: later(4) }] });
    });
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} pollMs={60_000} />);
    await userEvent.click(await screen.findByRole('button', { name: /Narrated/ }));
    const answer = await screen.findByText('All done: the ranking is fixed');
    expect(answer.closest('details')).toBeNull();
    expect(screen.queryByText('Now looking at the ranking')).toBeNull();
    await userEvent.click(screen.getByText('Worked for 12s'));
    expect((await screen.findByText('Now looking at the ranking')).closest('details')).not.toBeNull();
    expect(screen.getByText('2 steps')).toBeInTheDocument();
  });

  it('shows live work while the agent runs and stops it on request', async () => {
    const busy = session('s3', 'Busy');
    let stopped = false;
    const fetchMock = stubFetch(async (path) => {
      if (path === '/api/chat/sessions') return json({ sessions: [busy] });
      if (path.endsWith('/stop')) { stopped = true; return json({ stopping: true }, 202); }
      return json({ session: busy, messages: [message('user', 'Go'), message('ceo', 'Here is what I have so far')],
        runs: [stopped ? run('failed', { error: 'Stopped by the user', stopped: true }) : run('running')],
        activity: [step('a1', 'thinking', 'ceo', 'Plan the steps first'), step('a2', 'tool', 'ceo', 'Run ls skills')] });
    });
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} pollMs={60_000} />);
    await userEvent.click(await screen.findByRole('button', { name: /Busy/ }));
    expect(await screen.findByText('Working')).toBeInTheDocument();
    // While it runs, what the agent writes belongs to the work log, not the chat: it never shows up there and then moves.
    expect(screen.queryByText('Here is what I have so far')).toBeNull();
    await userEvent.click(screen.getByText('Working'));
    expect((await screen.findByText('Here is what I have so far')).closest('details')).not.toBeNull();
    expect(screen.getByText('Plan the steps first')).toBeInTheDocument();
    expect(screen.getByText('Run ls skills')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(bodyOf(fetchMock, '/api/chat/sessions/s3/stop')).toEqual([{}]);
    expect(await screen.findByText('Stopped. Send a new message to continue.')).toBeInTheDocument();
    expect(screen.getByText('Stopped')).toBeInTheDocument();
    // Once finished, the last message is the answer, after the log of the work.
    expect(screen.getByText('Here is what I have so far').closest('details')).toBeNull();
    expect(screen.getByText('Stopped').compareDocumentPosition(screen.getByText('Here is what I have so far')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('2 steps')).toBeInTheDocument();
  });

  it('explains limit and sign-in failures and continues on another runtime from the composer', async () => {
    const current = session('s4', 'Ongoing');
    let kind: 'limit' | 'auth' = 'limit';
    const fetchMock = stubFetch(async (path, init) => {
      if (path === '/api/chat/sessions') return json({ sessions: [current] });
      if (path.endsWith('/messages') && init?.method === 'POST') return json({ thread: { session: current, messages: [], runs: [], activity: [] } }, 202);
      return json({ session: current, messages: [message('user', 'Go')], runs: [run('failed', { harness: kind === 'limit' ? 'codex' : 'claude', error: kind === 'limit' ? "You've hit your usage limit." : 'Not logged in', errorKind: kind })], activity: [] });
    });
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} pollMs={60_000} />);
    await userEvent.click(await screen.findByRole('button', { name: /Ongoing/ }));
    expect(await screen.findByText(/Codex reached its usage or credit limit/)).toBeInTheDocument();
    await choose(userEvent, 'Model', 'Big Pickle');
    // The provider is the group heading, so the trigger shows the short model label.
    expect(screen.getByLabelText('Model')).toHaveTextContent('Big Pickle');
    await userEvent.type(screen.getByLabelText('Message'), 'Continue on OpenCode');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(bodyOf(fetchMock, '/api/chat/sessions/s4/messages')).toEqual([{ body: 'Continue on OpenCode', agentKey: 'ceo', harness: 'opencode', model: 'opencode/big-pickle', effort: null }]));
    cleanup();
    kind = 'auth';
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} pollMs={60_000} />);
    await userEvent.click(await screen.findByRole('button', { name: /Ongoing/ }));
    expect(await screen.findByText(/Claude Code is not connected .* Connect it in Connectors/)).toBeInTheDocument();
  });

  it('deletes a chat from its menu after confirmation, and refuses while it runs', async () => {
    const doomed = session('s7', 'Old chat');
    let deleted = false;
    let busy = false;
    const fetchMock = stubFetch(async (path, init) => {
      if (init?.method === 'DELETE') { if (busy) return json({ error: 'running' }, 409); deleted = true; return json({ deleted: true }); }
      if (path === '/api/chat/sessions') return json({ sessions: deleted ? [] : [doomed] });
      return json({ session: doomed, messages: [], runs: [], activity: [] });
    });
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: /Old chat/ }));
    expect(await screen.findByText(/No messages yet/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Chat actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete chat' }));
    await userEvent.click(within(screen.getByRole('alertdialog', { name: 'Delete chat' })).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    busy = true;
    await userEvent.click(screen.getByRole('button', { name: 'Chat actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete chat' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete chat' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Wait for the agent to finish before deleting this chat.');
    busy = false;
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete chat' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/chat/sessions/s7', expect.objectContaining({ method: 'DELETE' }));
    expect(await screen.findByRole('heading', { name: 'What should we work on?' })).toBeInTheDocument();
    expect(await screen.findByText('No chats yet.')).toBeInTheDocument();
  });

  it('handles failed starts, failed first messages, unreadable chats, stop races and expired sessions', async () => {
    const legacy = session('s5', 'Legacy agent', { agentKey: 'retired', model: 'haiku' });
    let thread: 'invalid' | 'ok' | 'expired' | 'running' = 'invalid';
    let start: 'fail' | 'message-fails' = 'fail';
    const expire = vi.fn();
    stubFetch(async (path, init) => {
      if (path === '/api/chat/sessions' && init?.method === 'POST') return start === 'fail' ? json({ error: 'down' }, 500) : json({ session: legacy }, 201);
      if (path === '/api/chat/sessions') return json({ sessions: [legacy] });
      if (path.endsWith('/messages')) return json({ error: 'down' }, 500);
      if (path.endsWith('/stop')) return json({ error: 'finished' }, 409);
      if (thread === 'expired') return json({ error: 'auth' }, 401);
      if (thread === 'running') return json({ session: legacy, messages: [], runs: [run('running')], activity: [] });
      return thread === 'invalid' ? json({ nope: true }) : json({ session: legacy, messages: [], runs: [], activity: [] });
    });
    render(<Chat catalog={catalog} onSessionExpired={expire} pollMs={60_000} />);
    expect(await screen.findByText(/retired · Claude Code · haiku/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Model')).toHaveTextContent('Opus'));
    await userEvent.type(screen.getByLabelText('Message'), 'Hello');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/temporarily unavailable/);
    start = 'message-fails';
    thread = 'ok';
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled());
    expect(screen.getByLabelText('Message')).toHaveValue('Hello');
    expect(screen.getByRole('alert')).toHaveTextContent(/temporarily unavailable/);
    thread = 'invalid';
    await userEvent.click(screen.getByRole('button', { name: 'New chat' }));
    await userEvent.click(screen.getByRole('button', { name: /Legacy agent/ }));
    expect(await screen.findByText('Unable to load this chat.')).toBeInTheDocument();
    thread = 'running';
    await userEvent.click(screen.getByRole('button', { name: 'New chat' }));
    await userEvent.click(screen.getByRole('button', { name: /Legacy agent/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The run already finished.');
    thread = 'expired';
    await userEvent.click(screen.getByRole('button', { name: 'New chat' }));
    await userEvent.click(screen.getByRole('button', { name: /Legacy agent/ }));
    await waitFor(() => expect(expire).toHaveBeenCalled());
  });

  it('lists chats with relative times, labels each kind of step, and switches agents to a runtime they support', async () => {
    const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
    const recent = session('s8', 'Fresh', { updatedAt: ago(0), effort: 'low' });
    const sessions = [recent, session('s9', 'Minutes', { updatedAt: ago(5) }), session('s10', 'Hours', { updatedAt: ago(180) }), session('s11', 'Days', { updatedAt: '2026-01-05T12:00:00Z' })];
    const team = { ...catalog, agents: [...catalog.agents, { key: 'cmo', name: 'CMO', role: 'cmo', profiles: ['opencode'] }] };
    const fetchMock = stubFetch(async (path, init) => {
      if (path === '/api/chat/sessions') return json({ sessions });
      if (path.endsWith('/messages') && init?.method === 'POST') return json({ error: 'busy' }, 409);
      return json({ session: recent, messages: [{ ...message('user', 'Imported note'), id: 'm0', runId: null }, message('ceo', 'See [the docs](https://example.com/docs)')],
        runs: [run('succeeded', { finishedAt: '2026-10-26T00:01:05Z' })],
        activity: [step('a1', 'tool', 'ceo', 'Run npm test'), step('a2', 'tool', 'ceo', 'Glob **/*.md'), step('a3', 'tool', 'ceo', 'zorg · list_tasks'), step('a4', 'tool', 'ceo', 'Edit README.md')] });
    });
    render(<Chat catalog={team} onSessionExpired={vi.fn()} pollMs={60_000} />);
    expect(await screen.findByText(/sonnet · low · now/)).toBeInTheDocument();
    expect(screen.getByText(/sonnet · 5m/)).toBeInTheDocument();
    expect(screen.getByText(/sonnet · 3h/)).toBeInTheDocument();
    expect(screen.getByText(/sonnet · Jan 5/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Fresh/ }));
    expect(await screen.findByText('Imported note')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'the docs' })).toHaveAttribute('rel', 'noopener noreferrer');
    await userEvent.click(screen.getByText('Worked for 1m 5s'));
    for (const text of ['Run npm test', 'Glob **/*.md', 'zorg · list_tasks', 'Edit README.md']) expect(screen.getByText(text)).toBeInTheDocument();
    const box = screen.getByLabelText('Message');
    await userEvent.type(box, '{Enter}');
    expect(bodyOf(fetchMock, '/api/chat/sessions/s8/messages')).toEqual([]);
    await userEvent.type(box, 'Next');
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true }));
    expect(bodyOf(fetchMock, '/api/chat/sessions/s8/messages')).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The agent is already working in this session.');
    await choose(userEvent, 'Agent', 'CMO');
    expect(screen.getByLabelText('Model')).toHaveTextContent('Big Pickle');
    await choose(userEvent, 'Agent', 'CEO');
    expect(screen.getByLabelText('Model')).toHaveTextContent('Big Pickle');    await userEvent.click(screen.getByRole('button', { name: 'All chats' }));
    expect(screen.getByRole('heading', { name: 'What should we work on?' })).toBeInTheDocument();
  });

  it('tries the runtime options again after a passing failure, so runtimes do not look disconnected', async () => {
    let failures = 2;
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path === '/api/runtime/options' ? (failures-- > 0 ? json({ error: 'busy' }, 503) : json({ runtimes })) : json({ sessions: [] })));
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} retryMs={1} />);
    await userEvent.type(await screen.findByLabelText('Message'), 'Hello');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled());
  });

  it('reads the runtimes again while one looks disconnected and when the tab becomes visible', async () => {
    let reads = 0;
    const options = vi.fn(async () => json({ runtimes: reads++ === 0 ? runtimes.map(runtime => ({ ...runtime, connected: false })) : runtimes }));
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path === '/api/runtime/options' ? options() : json({ sessions: [] })));
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} recheckMs={1} />);
    await userEvent.type(await screen.findByLabelText('Message'), 'Hello');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled());
    const settled = options.mock.calls.length;
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(options.mock.calls.length).toBeGreaterThan(settled));
  });

  it('keeps sending disabled when runtime options are unavailable', async () => {
    const options = vi.fn(async () => json({ error: 'x' }, 500));
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path === '/api/runtime/options' ? options() : json({ sessions: [] })));
    const { unmount } = render(<Chat catalog={catalog} onSessionExpired={vi.fn()} retryMs={1} />);
    await userEvent.type(await screen.findByLabelText('Message'), 'Hello');
    // Three tries, then it stops asking; sending stays disabled.
    await waitFor(() => expect(options).toHaveBeenCalledTimes(3));
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    unmount();
    // Leaving the chat stops any try still waiting.
    const late = vi.fn(async () => json({ error: 'x' }, 500));
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path === '/api/runtime/options' ? late() : json({ sessions: [] })));
    const second = render(<Chat catalog={catalog} onSessionExpired={vi.fn()} retryMs={50} />);
    await waitFor(() => expect(late).toHaveBeenCalledTimes(1));
    second.unmount();
    await new Promise(resolve => setTimeout(resolve, 120));
    expect(late).toHaveBeenCalledTimes(1);
    cleanup();
    const expire = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'auth' }, 401)));
    render(<Chat catalog={catalog} onSessionExpired={expire} />);
    await waitFor(() => expect(expire).toHaveBeenCalled());
  });
});

describe('message actions', () => {
  const current = session('s9', 'Plan the release');
  const thread = (status: 'running' | 'succeeded' = 'succeeded'): ChatThread => ({
    session: current,
    messages: [message('user', 'Plan the release\nwith two steps', 'u1'), message('ceo', 'Here is **the plan**:\n\n- [x] Draft', 'c1')],
    runs: [run(status)], activity: [],
  });
  const open = async (view: () => ChatThread, onMessage?: (init: RequestInit) => Response) => {
    const fetchMock = stubFetch(async (path, init) => {
      if (path === '/api/chat/sessions') return json({ sessions: [current] });
      if (path.endsWith('/messages') && init?.method === 'POST') return onMessage ? onMessage(init) : json({ thread: view() }, 202);
      return json(view());
    });
    render(<Chat catalog={catalog} onSessionExpired={vi.fn()} pollMs={60_000} />);
    await userEvent.click(await screen.findByRole('button', { name: /Plan the release/ }));
    await screen.findByRole('button', { name: 'Resend message' });
    return fetchMock;
  };
  const stubClipboard = (write: (text: string) => Promise<void>) => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(write) }, configurable: true }); return navigator.clipboard.writeText as ReturnType<typeof vi.fn>; };

  it('copies a message with an icon button that confirms briefly, the answer as its original markdown', async () => {
    const writeText = stubClipboard(async () => {});
    await open(() => thread());
    const user = screen.getByRole('button', { name: 'Copy your message' });
    expect(user.querySelector('svg')).not.toBeNull();
    await userEvent.click(user);
    expect(writeText).toHaveBeenLastCalledWith('Plan the release\nwith two steps');
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Copy answer' }));
    expect(writeText).toHaveBeenLastCalledWith('Here is **the plan**:\n\n- [x] Draft');
  });

  it('says so when the browser refuses to copy, and still works through the fallback when the clipboard API is missing', async () => {
    stubClipboard(async () => { throw new Error('denied'); });
    await open(() => thread());
    await userEvent.click(screen.getByRole('button', { name: 'Copy your message' }));
    expect(await screen.findByRole('button', { name: 'Copy failed' })).toBeInTheDocument();
    cleanup();
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    const exec = vi.fn(() => true);
    Object.defineProperty(document, 'execCommand', { value: exec, configurable: true });
    await open(() => thread());
    await userEvent.click(screen.getByRole('button', { name: 'Copy answer' }));
    expect(exec).toHaveBeenCalledWith('copy');
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('resends a message of yours as a new message with the runtime currently chosen, without touching the draft', async () => {
    const fetchMock = await open(() => thread());
    await userEvent.type(screen.getByLabelText('Message'), 'half-written follow-up');
    await choose(userEvent, 'Model', 'Haiku');
    await userEvent.click(screen.getByRole('button', { name: 'Resend message' }));
    await waitFor(() => expect(bodyOf(fetchMock, '/api/chat/sessions/s9/messages')).toEqual([{ body: 'Plan the release\nwith two steps', agentKey: 'ceo', harness: 'claude', model: 'haiku', effort: null }]));
    expect(screen.getByLabelText('Message')).toHaveValue('half-written follow-up');
    // Answers can be copied but not resent.
    expect(screen.getAllByRole('button', { name: 'Resend message' })).toHaveLength(1);
  });

  it('cannot resend while the agent is running, and reports a failed resend', async () => {
    await open(() => thread('running'));
    expect(screen.getByRole('button', { name: 'Resend message' })).toBeDisabled();
    cleanup();
    await open(() => thread(), () => json({ error: 'nope' }, 400));
    await userEvent.click(screen.getByRole('button', { name: 'Resend message' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Unable to send the message/);
  });
});

it('renames a chat from its menu without touching the conversation', async () => {
  const original = session('s9', 'Untitled chat');
  let title = original.title;
  const fetchMock = stubFetch(async (path, init) => {
    if (init?.method === 'PATCH') {
      const body = JSON.parse(String(init.body)) as { title: string };
      title = body.title;
      return json({ session: { ...original, title } });
    }
    if (path === '/api/chat/sessions') return json({ sessions: [{ ...original, title }] });
    return json({ session: { ...original, title }, messages: [], runs: [], activity: [] });
  });
  render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
  await userEvent.click(await screen.findByRole('button', { name: /Untitled chat/ }));
  await screen.findByText(/No messages yet/);
  await userEvent.click(screen.getByRole('button', { name: 'Chat actions' }));
  await userEvent.click(screen.getByRole('menuitem', { name: 'Rename chat' }));
  const input = screen.getByLabelText('Chat title');
  await userEvent.clear(input);
  await userEvent.type(input, 'Release planning');
  await userEvent.click(screen.getByRole('button', { name: 'Save title' }));
  expect(fetchMock).toHaveBeenCalledWith('/api/chat/sessions/s9', expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ title: 'Release planning' }) }));
  expect(await screen.findByRole('heading', { name: 'Release planning' })).toBeInTheDocument();
  expect(screen.queryByRole('form', { name: 'Rename chat' })).toBeNull();
});

it('keeps Local Connect on the Chats screen, independent of a selected conversation', async () => {
  let finishConnection!: (response: Response) => void;
  const connection = new Promise<Response>(resolve => { finishConnection = resolve; });
  const fetchMock = stubFetch(async (path, init) => {
    if (path === '/api/chat/sessions') return json({ sessions: [] });
    if (path === '/api/local-review') return json({ offer: null, pendingPairing: null, devices: [], job: null });
    if (path === '/api/local-review/connections' && init?.method === 'POST') return connection;
    throw new Error(`Unexpected request: ${path}`);
  });
  render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
  await screen.findByRole('heading', { name: 'What should we work on?' });
  await userEvent.click(screen.getByRole('tab', { name: 'Local Connect' }));
  expect(screen.queryByText('Inspector panel')).toBeNull();
  await userEvent.click(screen.getByRole('tab', { name: 'Repositories' }));
  expect(screen.getByRole('tab', { name: 'Repositories' })).toHaveAttribute('aria-selected', 'true');
  await userEvent.click(screen.getByRole('tab', { name: 'Local Connect' }));
  expect(screen.getByRole('tab', { name: 'Local Connect' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByText('Connect your computer so the agent can clone repositories and run local checks. Nothing runs until you approve an action.')).toBeInTheDocument();
  expect(fetchMock.mock.calls.some(([path, init]) => path === '/api/local-review/connections' && (init as RequestInit | undefined)?.method === 'POST')).toBe(false);
  await userEvent.click(screen.getByRole('button', { name: 'Connect local' }));
  expect(screen.getByRole('button', { name: 'Connecting…' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Connecting…' })).toHaveAttribute('aria-busy', 'true');
  finishConnection(json({ offer: { id: '11111111-1111-4111-8111-111111111111' } }, 201));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Connect local' })).toBeEnabled());
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/local-review/connections', expect.objectContaining({ method: 'POST' })));
});

it('uploads global artifacts without creating a chat or changing its draft', async () => {
  localStorage.clear();
  const fetchMock = stubFetch(async (path, init) => {
    if (path === '/api/chat/sessions') return json({ sessions: [] });
    if (path.endsWith('/artifacts') && init?.method === 'POST') return json({ artifact: { id: 'file', name: 'brief.txt', source: 'upload', size: 5 } }, 201);
    if (path.startsWith('/api/artifacts?')) return json({ artifacts: [] });
    return json({});
  });
  render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
  await waitFor(() => expect(screen.getByLabelText('Model')).toHaveTextContent('Opus'));
  await userEvent.type(screen.getByLabelText('Message'), 'Use this brief');
  await userEvent.click(screen.getByRole('tab', { name: 'Artifacts' }));
  expect(screen.getByRole('tab', { name: 'Artifacts' })).toHaveAttribute('aria-selected', 'true');
  await userEvent.upload(screen.getByLabelText('Upload files'), new File(['facts'], 'brief.txt'));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/artifacts', expect.objectContaining({ method: 'POST' })));
  expect(screen.getByLabelText('Message')).toHaveValue('Use this brief');
  expect(fetchMock.mock.calls.some(([path]) => path.endsWith('/messages'))).toBe(false);
  expect(fetchMock.mock.calls.some(([path, init]) => path === '/api/chat/sessions' && init?.method === 'POST')).toBe(false);
});

it('opens artifact previews beside the chat, keeping the composer, and closes them', async () => {
  localStorage.clear();
  const fetchMock = stubFetch(async (path, init) => {
    if (path === '/api/chat/sessions') return json({ sessions: [] });
    if (path === '/api/artifacts?all=true') return json({ artifacts: [{ id: 'file', name: 'brief.txt', projectKey: null, source: 'upload', size: 5 }] });
    if (path === '/api/artifacts/file/preview') return json({ kind: 'text', path: 'brief.txt', size: 5, text: 'Facts', sensitive: false });
    return json({});
  });
  render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
  await waitFor(() => expect(screen.getByLabelText('Model')).toHaveTextContent('Opus'));
  await userEvent.type(screen.getByLabelText('Message'), 'First draft');
  await userEvent.click(screen.getByRole('tab', { name: 'Artifacts' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Preview brief.txt' }));
  expect(await screen.findByText('Facts')).toBeInTheDocument();
  // The preview sits on the right; the conversation and its draft stay where they were.
  expect(screen.getByLabelText('Message')).toBeVisible();
  expect(screen.getByLabelText('Message')).toHaveValue('First draft');
  await userEvent.click(screen.getByRole('button', { name: 'Close preview' }));
  expect(screen.queryByText('Facts')).toBeNull();
  expect(screen.getByLabelText('Message')).toHaveValue('First draft');
  expect(fetchMock.mock.calls.some(([path, init]) => path === '/api/chat/sessions' && init?.method === 'POST')).toBe(false);
});

it('opens the Artifacts panel filtered by the file linked in an answer', async () => {
  localStorage.clear();
  const current = session('linked-chat', 'Document work');
  stubFetch(async path => {
    if (path === '/api/chat/sessions') return json({ sessions: [current] });
    if (path === '/api/chat/sessions/linked-chat') return json({ session: current, messages: [message('ceo', '[Open report](/api/artifacts/report-id/download)')], runs: [], activity: [] });
    if (path === '/api/artifacts?all=true') return json({ artifacts: [
      { id: 'report-id', name: 'report.html', projectKey: 'STG', source: 'generated', size: 12 },
      { id: 'other-id', name: 'other.txt', projectKey: null, source: 'upload', size: 12 },
    ] });
    return json({});
  });
  render(<Chat catalog={catalog} onSessionExpired={vi.fn()} />);
  await userEvent.click(await screen.findByRole('button', { name: /Document work/ }));
  await userEvent.click(await screen.findByRole('link', { name: 'Open report' }));
  expect(screen.getByRole('tab', { name: 'Artifacts' })).toHaveAttribute('aria-selected', 'true');
  expect(await screen.findByText('report.html')).toBeInTheDocument();
  expect(screen.queryByText('other.txt')).toBeNull();
  expect(screen.getByRole('button', { name: 'Show all artifacts' })).toBeInTheDocument();
});
