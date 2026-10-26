// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TaskChat } from '../../apps/web/src/TaskChat.tsx';
import type { ChatThread } from '../../packages/domain/src/chat.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });
const empty: ChatThread = { conversation: null, messages: [], runs: [] };
const conversation = { id: 'c', taskId: 'task', harness: 'claude' as const, model: 'sonnet' as const, createdAt: '2026-10-26T00:00:00Z' };
const run = (status: 'running' | 'succeeded' | 'failed', extra = {}) => ({ id: 'r1', agentKey: 'ceo' as const, harness: 'claude' as const, model: 'sonnet', origin: 'selected' as const, parentRunId: null, status, description: '', error: null, startedAt: '2026-10-26T00:00:00Z', finishedAt: null, ...extra });
const message = (role: 'user' | 'ceo' | 'worker', body: string, id = role) => ({ id, role, authorId: null, runId: 'r1', body, createdAt: '2026-10-26T00:00:00Z' });
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });

describe('CEO chat inside task details', () => {
  it('sends a message with the selected model and polls until the CEO run settles', async () => {
    const running: ChatThread = { conversation, messages: [message('user', 'Plan the release')], runs: [run('running')] };
    const finished: ChatThread = {
      conversation,
      messages: [message('user', 'Plan the release'), message('worker', 'Checked 3 repos'), message('ceo', 'Here is the plan')],
      runs: [run('succeeded'), run('succeeded', { id: 'r2', agentKey: 'worker', origin: 'inherited', parentRunId: 'r1', description: 'Check repos' })],
    };
    let polls = 0;
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return json({ thread: running }, 202);
      polls += 1;
      return json(polls === 1 ? empty : polls === 2 ? running : finished);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<TaskChat taskId="task" onSessionExpired={vi.fn()} pollMs={10} />);
    expect(await screen.findByText(/No messages yet/)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Model'), 'sonnet');
    await userEvent.type(screen.getByLabelText('Message to the CEO'), 'Plan the release');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/tasks/task/chat', expect.objectContaining({ method: 'POST', body: JSON.stringify({ body: 'Plan the release', model: 'sonnet' }) }));
    expect(screen.getByLabelText('Message to the CEO')).toHaveValue('');
    expect(await screen.findByText('Here is the plan')).toBeInTheDocument();
    expect(screen.getByText('Checked 3 repos')).toBeInTheDocument();
    expect(screen.getByText(/Worker · inherited claude\/sonnet · Check repos · succeeded/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });

  it('blocks sending while a run is active and shows a failed run error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ conversation, messages: [message('user', 'Hi')], runs: [run('running')] })));
    render(<TaskChat taskId="task" onSessionExpired={vi.fn()} pollMs={60_000} />);
    expect(await screen.findByText(/CEO is working/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Message to the CEO'), 'More');
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async () => json({ conversation, messages: [], runs: [run('failed', { error: 'Not logged in · Please run /login' })] })));
    render(<TaskChat taskId="task" onSessionExpired={vi.fn()} />);
    expect(await screen.findByText(/Not logged in · Please run \/login/)).toBeInTheDocument();
  });

  it('reports load and send failures and expires the session on 401', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ task: {} })));
    render(<TaskChat taskId="task" onSessionExpired={vi.fn()} />);
    expect(await screen.findByText('Unable to load the CEO chat.')).toBeInTheDocument();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => init?.method === 'POST' ? json({ error: 'busy' }, 503) : json(empty)));
    render(<TaskChat taskId="task" onSessionExpired={vi.fn()} />);
    await userEvent.type(await screen.findByLabelText('Message to the CEO'), 'Hi');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/Claude Code is not available/)).toBeInTheDocument();
    expect(screen.getByLabelText('Message to the CEO')).toHaveValue('Hi');
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => init?.method === 'POST' ? json({ error: 'conflict' }, 409) : json(empty)));
    render(<TaskChat taskId="task" onSessionExpired={vi.fn()} />);
    await userEvent.type(await screen.findByLabelText('Message to the CEO'), 'Hi');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/already working/)).toBeInTheDocument();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => init?.method === 'POST' ? json({ error: 'down' }, 500) : json(empty)));
    render(<TaskChat taskId="task" onSessionExpired={vi.fn()} />);
    await userEvent.type(await screen.findByLabelText('Message to the CEO'), 'Hi');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/temporarily unavailable/)).toBeInTheDocument();
    cleanup();
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => init?.method === 'POST' ? json({}, 202) : json(empty)));
    render(<TaskChat taskId="task" onSessionExpired={vi.fn()} />);
    await userEvent.type(await screen.findByLabelText('Message to the CEO'), 'Hi');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(screen.getByLabelText('Message to the CEO')).toHaveValue(''));
    expect(screen.getByText(/No messages yet/)).toBeInTheDocument();
    cleanup();
    const expire = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'auth' }, 401)));
    render(<TaskChat taskId="task" onSessionExpired={expire} />);
    await waitFor(() => expect(expire).toHaveBeenCalled());
    cleanup();
    const expireOnSend = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => init?.method === 'POST' ? json({ error: 'auth' }, 401) : json(empty)));
    render(<TaskChat taskId="task" onSessionExpired={expireOnSend} />);
    await userEvent.type(await screen.findByLabelText('Message to the CEO'), 'Hi');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(expireOnSend).toHaveBeenCalled());
  });
});
