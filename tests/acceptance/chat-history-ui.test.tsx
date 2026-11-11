// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { ChatThread } from '../../apps/web/src/ChatThread';
import { Chat } from '../../apps/web/src/Chat';
import { clearChatDrafts } from '../../apps/web/src/chatDrafts';
import type { ChatThread as Thread } from '../../packages/domain/src/chat';

const markdownRender = vi.hoisted(() => vi.fn());
vi.mock('../../apps/web/src/Markdown', async importOriginal => {
  const actual = await importOriginal<typeof import('../../apps/web/src/Markdown')>();
  return { Markdown: (props: Parameters<typeof actual.Markdown>[0]) => { markdownRender(); return <actual.Markdown {...props} />; } };
});
afterEach(() => { cleanup(); clearChatDrafts(); vi.unstubAllGlobals(); vi.restoreAllMocks(); markdownRender.mockClear(); });

const at = '2026-11-11T00:00:00Z';
const session = { id: 'history-chat', title: 'Long conversation', agentKey: 'ceo', harness: 'claude' as const, model: 'sonnet', effort: null, projectKey: null, repositories: [], createdAt: at, updatedAt: at };
const run = (id: string) => ({ id, agentKey: 'ceo' as const, harness: 'claude' as const, model: 'sonnet', effort: null, origin: 'selected' as const, parentRunId: null, status: 'succeeded' as const, description: '', error: null, errorKind: null, stopped: false, startedAt: at, finishedAt: at });
const message = (id: string, body: string) => ({ id: `message-${id}`, runId: id, role: 'ceo' as const, authorId: null, body, createdAt: at });
const latest: Thread = { session, runs: [run('recent')], messages: [message('recent', 'Recent answer')], activity: [], history: { hasMore: true, before: 'run:recent' } };
const older: Thread = { session, runs: [run('old')], messages: [message('old', 'Earlier answer')], activity: [{ id: 'old-tool', runId: 'old', agent: 'ceo', kind: 'output', text: 'Historical tool output', createdAt: at }], history: { hasMore: false, before: null } };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
const runtimes = [{ harness: 'claude' as const, name: 'Claude', installed: true, connected: true, models: [{ id: 'sonnet', label: 'Sonnet', efforts: [] }] }];
const noReview = { offer: null, devices: [], pendingPairing: null, job: null };
const agents = [{ key: 'ceo', name: 'CEO', role: 'ceo', profiles: ['claude'] }];

/** Gives the scroller a real size and reads upward, as a person would. */
function scrollUp(height: number | (() => number)) {
  const element = document.querySelector('.chat-scroll') as HTMLDivElement;
  Object.defineProperty(element, 'scrollHeight', { get: typeof height === 'function' ? height : () => height });
  Object.defineProperty(element, 'clientHeight', { value: 100 });
  element.scrollTop = 40; fireEvent.scroll(element);
  return element;
}

it('loads older turns when scrolling up, preserving the draft and reading position, and can return to recent turns', async () => {
  const fetchMock = vi.fn(async (path: string) => path.includes('local-review') ? json(noReview) : json(path.includes('?before=') ? older : latest));
  vi.stubGlobal('fetch', fetchMock);
  render(<ChatThread sessionId={session.id} agents={agents} runtimes={runtimes} onSessionExpired={vi.fn()} />);
  await screen.findByText('Recent answer');
  expect(screen.queryByText('Earlier answer')).toBeNull();
  expect(fetchMock.mock.calls.some(([path]) => path.includes('?before='))).toBe(false);
  await userEvent.type(screen.getByLabelText('Message'), 'Keep this draft');
  const scroller = scrollUp(() => screen.queryByText('Earlier answer') ? 800 : 400);
  await screen.findByText('Earlier answer');
  expect(screen.getByLabelText('Message')).toHaveValue('Keep this draft');
  expect(scroller.scrollTop).toBe(440);
  expect(screen.queryByText('Historical tool output')).toBeNull();
  await userEvent.click(screen.getByText('Worked for 1s'));
  expect(await screen.findByText('Historical tool output')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Load earlier messages' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Back to recent messages' }));
  expect(screen.queryByText('Earlier answer')).toBeNull();
  expect(screen.getByText('Recent answer')).toBeInTheDocument();
  expect(screen.getByLabelText('Message')).toHaveValue('Keep this draft');
});

it('keeps loading older turns when the first page does not fill the viewport', async () => {
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
    return this.classList.contains('chat-scroll') && !screen.queryByText('Earlier answer') ? 400 : 1000;
  });
  vi.stubGlobal('fetch', vi.fn(async (path: string) => path.includes('local-review') ? json(noReview) : json(path.includes('?before=') ? older : latest)));
  render(<ChatThread sessionId={session.id} agents={agents} runtimes={runtimes} onSessionExpired={vi.fn()} />);
  expect(await screen.findByText('Earlier answer')).toBeInTheDocument();
});

it('keeps shown history and the draft after an older-page error, then allows retry', async () => {
  let fail = true;
  vi.stubGlobal('fetch', vi.fn(async (path: string) => path.includes('local-review') ? json(noReview) : path.includes('?before=') ? fail ? json({ error: 'Temporary error' }, 503) : json(older) : json(latest)));
  render(<ChatThread sessionId={session.id} agents={agents} runtimes={runtimes} onSessionExpired={vi.fn()} />);
  await screen.findByText('Recent answer');
  await userEvent.type(screen.getByLabelText('Message'), 'Unsent text');
  scrollUp(400);
  expect(await screen.findByText('Unable to load earlier messages. Try again.')).toBeInTheDocument();
  expect(screen.getByText('Recent answer')).toBeInTheDocument();
  expect(screen.getByLabelText('Message')).toHaveValue('Unsent text');
  fail = false;
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Earlier answer')).toBeInTheDocument();
});

it('does not render shown answers or request history again for every typed character', async () => {
  const catalog = { organization: { key: 'EXA', name: 'Example' }, revision: 'test', projects: [], skills: [], agents };
  const fetchMock = vi.fn(async (path: string) => {
    if (path === '/api/chat/sessions') return json({ sessions: [session] });
    if (path === '/api/runtime/options') return json({ runtimes });
    if (path === '/api/repositories') return json({ repositories: [] });
    if (path.includes('local-review')) return json(noReview);
    return json(latest);
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<Chat catalog={catalog} onSessionExpired={vi.fn()} pollMs={60_000} />);
  await userEvent.click(await screen.findByRole('button', { name: /Long conversation/ }));
  await screen.findByText('Recent answer'); await act(async () => {});
  markdownRender.mockClear(); fetchMock.mockClear();
  await userEvent.type(screen.getByLabelText('Message'), 'Typing should not process the conversation.');
  expect(markdownRender.mock.calls.length).toBe(0);
  expect(fetchMock.mock.calls.length).toBe(0);
  await waitFor(() => expect(screen.getByLabelText('Message')).toHaveValue('Typing should not process the conversation.'));
});

it('keeps earlier turns when polling receives overlapping live updates', async () => {
  let live: Thread = { ...latest, runs: [{ ...run('recent'), status: 'running', finishedAt: null }], messages: [{ ...message('recent', 'Current request'), role: 'user' }] };
  vi.stubGlobal('fetch', vi.fn(async (path: string) => path.includes('local-review') ? json(noReview) : json(path.includes('?before=') ? older : live)));
  render(<ChatThread sessionId={session.id} agents={agents} runtimes={runtimes} onSessionExpired={vi.fn()} pollMs={40} />);
  await screen.findByText('Current request');
  scrollUp(400);
  await screen.findByText('Earlier answer');
  live = { ...latest, messages: [message('recent', 'Finished live answer')] };
  expect(await screen.findByText('Finished live answer')).toBeInTheDocument();
  expect(screen.getAllByText('Earlier answer')).toHaveLength(1);
  expect(screen.queryByRole('button', { name: 'Load earlier messages' })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Back to recent messages' }));
  expect(screen.queryByText('Earlier answer')).toBeNull();
  expect(screen.getByText('Finished live answer')).toBeInTheDocument();
});

it('ignores a late older-page response after switching chats', async () => {
  let resolveOlder!: (response: Response) => void;
  const pending = new Promise<Response>(resolve => { resolveOlder = resolve; });
  const other: Thread = { ...latest, session: { ...session, id: 'other-chat', title: 'Other conversation' }, messages: [message('recent', 'Other answer')], history: undefined };
  vi.stubGlobal('fetch', vi.fn(async (path: string) => path.includes('local-review') ? json(noReview) : path.includes('?before=') ? pending : json(path.includes('other-chat') ? other : latest)));
  const expired = vi.fn();
  const view = render(<ChatThread sessionId={session.id} agents={agents} runtimes={runtimes} onSessionExpired={expired} />);
  await screen.findByText('Recent answer');
  scrollUp(400);
  view.rerender(<ChatThread sessionId="other-chat" agents={agents} runtimes={runtimes} onSessionExpired={expired} />);
  await screen.findByText('Other answer');
  await act(async () => { resolveOlder(json(older)); await pending; });
  expect(screen.queryByText('Earlier answer')).toBeNull();
  expect(screen.getByText('Other answer')).toBeInTheDocument();
});

it('does not silently join disjoint history windows after many new turns arrive', async () => {
  let live: Thread = { ...latest, runs: [{ ...run('recent'), status: 'running', finishedAt: null }], messages: [{ ...message('recent', 'Current request'), role: 'user' }] };
  vi.stubGlobal('fetch', vi.fn(async (path: string) => path.includes('local-review') ? json(noReview) : json(path.includes('?before=') ? older : live)));
  render(<ChatThread sessionId={session.id} agents={agents} runtimes={runtimes} onSessionExpired={vi.fn()} pollMs={40} />);
  await screen.findByText('Current request');
  scrollUp(() => screen.queryByText('Earlier answer') ? 800 : 400);
  await screen.findByText('Earlier answer');
  live = { ...latest, runs: [run('much-newer')], messages: [message('much-newer', 'Much newer answer')], history: { hasMore: true, before: 'run:much-newer' } };
  await screen.findByText('Much newer answer');
  expect(screen.getByText(/More messages arrived while you were away/)).toBeInTheDocument();
  expect(screen.queryByText('Earlier answer')).toBeNull();
  const element = document.querySelector('.chat-scroll') as HTMLDivElement;
  element.scrollTop = 40; fireEvent.scroll(element);
  expect(await screen.findByText('Earlier answer')).toBeInTheDocument();
});
