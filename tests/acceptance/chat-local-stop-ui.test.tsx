// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { ChatThread } from '../../apps/web/src/ChatThread';
import { clearChatDrafts } from '../../apps/web/src/chatDrafts';

afterEach(() => { cleanup(); clearChatDrafts(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('keeps Stop available for local work after the agent finishes and waits for shutdown confirmation', async () => {
  const at = '2026-11-12T00:00:00Z';
  let status = 'plan_ready';
  const thread = {
    session: { id: 'chat', title: 'Local work', agentKey: 'ceo', harness: 'claude', model: 'sonnet', effort: null, projectKey: null, repositories: [], createdAt: at, updatedAt: at },
    runs: [{ id: 'run', agentKey: 'ceo', harness: 'claude', model: 'sonnet', effort: null, origin: 'selected', parentRunId: null, status: 'succeeded', description: '', error: null, errorKind: null, stopped: false, startedAt: at, finishedAt: at }],
    messages: [{ id: 'message', runId: 'run', role: 'ceo', authorId: null, body: 'Running the approved local action.', createdAt: at }], activity: [],
  };
  const tool = { available: true };
  const fetchMock = vi.fn(async (path: string) => {
    if (path.endsWith('/stop')) { status = 'stop_requested'; return new Response(JSON.stringify({ stopping: true }), { status: 202 }); }
    if (path.endsWith('/local-review')) return new Response(JSON.stringify({
      offer: { id: 'offer', worktreeId: 'aaaaaaaa', repository: 'Example/project', branch: 'feature' },
      devices: [{ id: 'device', connected: true, capabilities: { platform: 'linux', arch: 'x64', git: tool, githubCli: tool, docker: tool } }], pendingPairing: null, services: [],
      job: { id: 'job', status, commitSha: 'a'.repeat(40), guided: { state: status === 'plan_ready' ? 'running' : 'stopped' } },
    }));
    return new Response(JSON.stringify(thread));
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<ChatThread sessionId="chat" agents={[{ key: 'ceo', name: 'CEO', reportsTo: null, profiles: ['claude'] }]} runtimes={[]} onSessionExpired={vi.fn()} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Stop' }));
  expect(screen.getByRole('button', { name: 'Stopping…' })).toBeDisabled();
  await userEvent.click(screen.getByText('Stopping…'));
  await waitFor(() => expect(screen.getByText('Stopping local actions and services…')).toBeInTheDocument(), { timeout: 4000 });
  expect(fetchMock.mock.calls.some(([path]) => path === '/api/chat/sessions/chat/stop')).toBe(true);
  status = 'stopped';
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Stopping…' })).toBeNull(), { timeout: 4000 });
});
