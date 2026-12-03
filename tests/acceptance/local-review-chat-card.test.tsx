// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { LocalReviewCard } from '../../apps/web/src/LocalReviewCard.tsx';
import { json } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

const capabilities = { platform: 'darwin', arch: 'arm64', git: { available: true }, githubCli: { available: true }, docker: { available: true } };
const launcher = { version: '0123456789ab', posix: 'curl -fsSL http://localhost:3000/api/local-review/runner.mjs?v=0123456789ab -o "${TMPDIR:-/tmp}/aur-runner.mjs" && node "${TMPDIR:-/tmp}/aur-runner.mjs" --offer 11111111-1111-4111-8111-111111111111', windows: 'curl.exe -fsSL http://localhost:3000/api/local-review/runner.mjs?v=0123456789ab -o "$env:TEMP\\aur-runner.mjs"; node "$env:TEMP\\aur-runner.mjs" --offer 11111111-1111-4111-8111-111111111111', fallback: 'pnpm exec tsx apps/local-runner/src/cli.ts --api http://localhost:3000 --offer 11111111-1111-4111-8111-111111111111' };
const offer = { id: '11111111-1111-4111-8111-111111111111', worktreeId: 'aaaabbbb', repository: 'Acme/flutter-demo', branch: 'main', worktree: { changes: { uncommitted: false, unpushed: false } } };

it('shows the exact command to start the runner and contacts nothing by itself', async () => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => json({ offer, launcher, pendingPairing: null, devices: [], job: null }));
  vi.stubGlobal('fetch', fetchMock);
  render(<LocalReviewCard sessionId="session-1" onSessionExpired={vi.fn()} />);
  expect(await screen.findByText('Test this on your computer')).toBeInTheDocument();
  expect(screen.getAllByText(/runner.mjs\?v=0123456789ab/).length).toBeGreaterThanOrEqual(2);
  expect(screen.getAllByText(/--offer 11111111-1111-4111-8111-111111111111/).length).toBeGreaterThanOrEqual(2);
  expect(screen.getAllByRole('button', { name: /copy/i }).length).toBeGreaterThan(0);
  expect(screen.getByText('View instructions')).toBeInTheDocument();
  expect(fetchMock.mock.calls.every(([url, init]) => String(url).endsWith('/local-review') && (init as RequestInit | undefined)?.method !== 'POST')).toBe(true);
});

it('approves the computer only on a click and starts the review from the card', async () => {
  let view: Record<string, unknown> = { offer, launcher, pendingPairing: { code: 'AbCdEf1234', capabilities, expiresAt: '2026-11-01T12:05:00.000Z', authorized: false }, devices: [], job: null };
  const posted: { url: string; body: unknown }[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      posted.push({ url, body: init.body ? JSON.parse(String(init.body)) : undefined });
      if (url === '/api/local-review/pairings/AbCdEf1234/authorize') {
        view = { offer: { ...offer, autonomy: 'repository-user' }, launcher, pendingPairing: null, devices: [{ id: 'device-1', capabilities, connected: true }], job: null };
        return json({ authorized: true });
      }
      if (url === '/api/local-review/worktrees/aaaabbbb/jobs') {
        view = { offer, launcher, pendingPairing: null, devices: [{ id: 'device-1', capabilities, connected: true }], job: { id: 'job-1', status: 'queued', commitSha: 'b'.repeat(40), sourceKind: 'published-commit' } };
        return json({ job: { id: 'job-1' } }, 201);
      }
      return json({ error: 'not found' }, 404);
    }
    return json(view);
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<LocalReviewCard sessionId="session-1" onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/A computer is asking to connect: darwin · arm64/)).toBeInTheDocument();
  expect(posted).toEqual([]);
  await userEvent.click(screen.getByRole('button', { name: 'Allow and start local session' }));
  await waitFor(() => expect(posted[0]).toEqual({ url: '/api/local-review/pairings/AbCdEf1234/authorize', body: { scope: 'repository-user' } }));
  await waitFor(() => expect(posted.at(-1)).toEqual({ url: '/api/local-review/worktrees/aaaabbbb/jobs', body: { deviceId: 'device-1', offerId: offer.id } }));
  expect(await screen.findByText(/Status: queued/)).toBeInTheDocument();
});

it('explains a failed inspection with the exact fix instead of a silent card', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ offer, launcher, pendingPairing: null,
    devices: [{ id: 'device-1', capabilities, connected: true }],
    job: { id: 'job-1', status: 'failed', failure: 'github-unauthenticated', commitSha: 'b'.repeat(40), sourceKind: 'published-commit' } })));
  render(<LocalReviewCard sessionId="chat-local" onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/Inspection failed \(github-unauthenticated\)/)).toBeInTheDocument();
  expect(screen.getByText(/Run gh auth login, then paste the command again/)).toBeInTheDocument();
});

it('reports when automatic follow-ups paused instead of implying the agent kept working', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ offer: { ...offer, autonomy: 'repository-user' }, launcher, pendingPairing: null,
    devices: [{ id: 'device-1', capabilities, connected: true }], job: null, automationPaused: true,
    automationError: 'The agent did not resume automatically. Send a message in this chat to continue.' })));
  render(<LocalReviewCard sessionId="chat-local" onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/did not resume automatically/)).toBeInTheDocument();
  expect(screen.getByText(/Automatic follow-ups are paused/)).toBeInTheDocument();
});

it('renders runner output as plain text with truncation and privacy notices', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ offer, pendingPairing: null,
    devices: [{ id: 'device-1', capabilities, connected: true }],
    job: { id: 'job-1', status: 'plan_ready', commitSha: 'b'.repeat(40), output: { text: '<img src=x onerror=alert(1)>', truncated: true } } })));
  render(<LocalReviewCard sessionId="chat-local" onSessionExpired={vi.fn()} />);
  const output = await screen.findByLabelText('Local command output');
  expect(output).toHaveTextContent('<img src=x onerror=alert(1)>');
  expect(output.querySelector('img')).toBeNull();
  expect(screen.getByText(/Output truncated/)).toBeInTheDocument();
  expect(screen.getByText(/may contain sensitive information/)).toBeInTheDocument();
});

it('shows local status without a duplicate work block or stop button', async () => {
  let status = 'inspecting';
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/local-review/jobs/job-1/stop' && init?.method === 'POST') {
      status = 'stop_requested';
      return json({ job: { id: 'job-1', status } });
    }
    return json({ offer, pendingPairing: null, devices: [{ id: 'device-1', capabilities, connected: true }],
      job: { id: 'job-1', status, commitSha: 'b'.repeat(40), sourceKind: 'published-commit' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<LocalReviewCard sessionId="chat-local" onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/Status: inspecting/)).toBeInTheDocument();
  expect(screen.queryByText('Working locally')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Stop local review' })).toBeNull();
});

it('shows a failed local review with its actual error and explicit retry', async () => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => json({ offer: { ...offer, autonomy: 'repository-user' }, pendingPairing: null,
    devices: [{ id: 'device-1', capabilities, connected: true }],
    job: { id: 'job-1', status: 'failed', failure: 'github-denied', commitSha: 'b'.repeat(40) } }));
  vi.stubGlobal('fetch', fetchMock);
  render(<LocalReviewCard sessionId="chat-local" onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/Inspection failed/)).toBeInTheDocument();
  expect(screen.queryByText('Worked locally')).toBeNull();
  expect(screen.getByText(/GitHub refused this repository/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Retry local review' })).toBeInTheDocument();
  expect(fetchMock.mock.calls.every(([, init]) => (init as RequestInit | undefined)?.method !== 'POST')).toBe(true);
});

it('focuses the approval control and locks it while the computer is being allowed', async () => {
  let release!: () => void;
  let connected = false;
  const gate = new Promise<void>(resolve => { release = resolve; });
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'POST') { await gate; connected = true; return json({ authorized: true }); }
    return json({ offer, launcher, pendingPairing: connected ? null : { code: 'AbCdEf1234', capabilities, expiresAt: '2026-11-01T12:05:00.000Z', authorized: false }, devices: connected ? [{ id: 'device-1', capabilities, connected: true }] : [], job: null });
  }));
  render(<LocalReviewCard sessionId="session-1" onSessionExpired={vi.fn()} />);
  const button = await screen.findByRole('button', { name: 'Allow and start local session' });
  await waitFor(() => expect(button).toHaveFocus());
  await userEvent.click(button);
  await waitFor(() => expect(button).toBeDisabled());
  expect(button).toHaveTextContent('Allowing…');
  release();
  // The control keeps loading until the runner is actually connected, then the session starts on its own.
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Allow and start local session' })).toBeNull());
});

it('installs a missing tool with one confirmation instead of asking the person to type a command', async () => {
  const posted: { url: string; body: unknown }[] = [];
  const digest = 'a'.repeat(64);
  const job = { id: 'job-1', status: 'plan_ready', commitSha: 'b'.repeat(40), guided: { state: 'awaiting_approval', digest,
    proposal: { executable: 'brew', args: ['install', 'flutter'], cwd: '.', target: 'host', privilege: 'user', network: 'required',
      effects: ['Install the Flutter SDK'], installation: true, source: 'Homebrew', version: '4.6.0', expiresAt: '2026-11-01T12:05:00.000Z' } } };
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') { posted.push({ url, body: init.body ? JSON.parse(String(init.body)) : undefined }); return json({ job }); }
    return json({ offer, launcher, pendingPairing: null, devices: [{ id: 'device-1', capabilities, connected: true }], job });
  }));
  render(<LocalReviewCard sessionId="session-1" onSessionExpired={vi.fn()} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Install and continue' }));
  await waitFor(() => expect(posted[0]).toEqual({ url: '/api/local-review/jobs/job-1/actions/approve', body: { digest, confirmation: 'install' } }));
  expect(screen.queryByLabelText(/Type install/)).toBeNull();
});

it('marks an administrator session and still requires a click for each elevated action', async () => {
  const digest = 'c'.repeat(64);
  const job = { id: 'job-2', status: 'plan_ready', commitSha: 'b'.repeat(40), guided: { state: 'awaiting_approval', digest,
    proposal: { executable: 'brew', args: ['install', 'flutter'], cwd: '.', target: 'host', privilege: 'elevated', network: 'required',
      effects: ['Install Flutter'], installation: true, source: 'Homebrew', version: '4.6.0', expiresAt: '2026-11-01T12:05:00.000Z' } } };
  vi.stubGlobal('fetch', vi.fn(async () => json({ offer, launcher: { ...launcher, posixElevated: 'sudo node runner.mjs' }, pendingPairing: null,
    devices: [{ id: 'device-1', capabilities: { ...capabilities, elevated: true }, connected: true }], job })));
  render(<LocalReviewCard sessionId="session-1" onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/actions you approve run with full system privileges/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Install and continue' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Approve this action' })).toBeNull();
});

it('always gives the administrator command, without a normal-session choice', async () => {
  const elevatedCommand = 'curl -fsSL "http://localhost:3000/api/local-review/runner.mjs?v=0123456789ab" -o "${TMPDIR:-/tmp}/aur-runner.mjs" && sudo env "PATH=$PATH" node "${TMPDIR:-/tmp}/aur-runner.mjs" --offer 11111111-1111-4111-8111-111111111111';
  vi.stubGlobal('fetch', vi.fn(async () => json({ offer, launcher: { ...launcher, posixElevated: elevatedCommand }, pendingPairing: null, devices: [], job: null })));
  render(<LocalReviewCard sessionId='session-1' onSessionExpired={vi.fn()} />);
  await screen.findByText(/Paste this in any folder/);
  expect(screen.getAllByText(elevatedCommand).length).toBeGreaterThan(0);
  expect(screen.queryByRole('button', { name: 'Normal session' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Administrator session' })).toBeNull();
  expect(screen.getByText(/every action still waits for your click here/i)).toBeInTheDocument();
});

it('keeps offering the administrator command while a normal session is already connected', async () => {
  const elevatedCommand = 'sudo env "PATH=$PATH" node "${TMPDIR:-/tmp}/aur-runner.mjs" --offer 11111111-1111-4111-8111-111111111111';
  vi.stubGlobal('fetch', vi.fn(async () => json({ offer, launcher: { ...launcher, posixElevated: elevatedCommand }, pendingPairing: null,
    devices: [{ id: 'device-1', capabilities, connected: true }], job: null })));
  render(<LocalReviewCard sessionId='session-1' onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/connected without administrator rights/i)).toBeInTheDocument();
  expect(screen.getAllByText(elevatedCommand).length).toBeGreaterThan(0);
});

it('starts the session by itself after the computer connects, without a second button', async () => {
  const posted: string[] = [];
  // Each offer starts automatically once per page, so this test uses its own offer.
  const offerWithConsent = { ...offer, id: '22222222-2222-4222-8222-222222222222', autonomy: 'repository-user' as const };
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') { posted.push(String(url)); return json({ job: { id: 'job-1' } }, 201); }
    return json({ offer: offerWithConsent, launcher, pendingPairing: null, devices: [{ id: 'device-1', capabilities, connected: true }], job: null });
  }));
  render(<LocalReviewCard sessionId="session-1" onSessionExpired={vi.fn()} />);
  await waitFor(() => expect(posted.some(url => url.endsWith('/jobs'))).toBe(true));
  expect(screen.queryByRole('button', { name: 'Start local review' })).toBeNull();
});

it('keeps working while the agent prepares the next action and shows the runner activity log', async () => {
  const job = { id: 'job-1', status: 'plan_ready', commitSha: 'b'.repeat(40), sourceKind: 'published-commit', createdAt: '2026-11-03T21:00:00.000Z', updatedAt: '2026-11-03T21:00:05.000Z',
    guided: { state: 'awaiting_proposal' },
    activity: [{ at: '2026-11-03T21:00:02.000Z', text: 'Detected flutter in 42 files' }, { at: '2026-11-03T21:00:05.000Z', text: 'Inspection sent; the agent is preparing the next action' }] };
  vi.stubGlobal('fetch', vi.fn(async () => json({ offer: { ...offer, autonomy: 'repository-user' }, launcher, pendingPairing: null, devices: [{ id: 'device-1', capabilities, connected: true }], job })));
  render(<LocalReviewCard sessionId="session-1" mode="work" onSessionExpired={vi.fn()} />);
  expect(await screen.findByText('Working Local')).toBeInTheDocument();
  expect(screen.queryByText('Worked Local')).toBeNull();
  const log = screen.getByLabelText('Local runner activity');
  expect(log).toHaveTextContent('Detected flutter in 42 files');
  expect(log).toHaveTextContent('the agent is preparing the next action');
});

it('holds a proposed action until the agent finishes its turn, and says so when it expired', async () => {
  const proposal = (expiresAt: string) => ({ id: 'job-3', status: 'plan_ready', commitSha: 'b'.repeat(40), guided: { state: 'awaiting_approval', digest: 'd'.repeat(64),
    proposal: { executable: 'npm', args: ['test'], cwd: '.', target: 'host', privilege: 'user', network: 'none', effects: ['Run the tests'], expiresAt } } });
  let job = proposal(new Date(Date.now() + 600_000).toISOString());
  vi.stubGlobal('fetch', vi.fn(async () => json({ offer, launcher, pendingPairing: null, devices: [{ id: 'device-1', capabilities, connected: true }], job })));
  const { rerender } = render(<LocalReviewCard sessionId="session-1" mode="work" approvalReady={false} onSessionExpired={vi.fn()} />);
  // No disabled placeholder: the approval appears once, already usable, when the agent stops.
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(screen.queryByRole('button', { name: 'Approve this action' })).toBeNull();
  rerender(<LocalReviewCard sessionId="session-1" mode="work" onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('button', { name: 'Approve this action' })).toBeEnabled();
  cleanup();
  job = proposal(new Date(Date.now() - 1_000).toISOString());
  render(<LocalReviewCard sessionId="session-1" mode="work" onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/proposal expired/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Approve this action' })).toBeNull();
});

it('starts an offer once even when the side panel and the chat card are both open', async () => {
  const posted: string[] = [];
  const shared = { ...offer, id: '33333333-3333-4333-8333-333333333333', autonomy: 'repository-user' as const };
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') { posted.push(String(url)); return json({ job: { id: 'job-1' } }, 201); }
    return json({ offer: shared, launcher, pendingPairing: null, devices: [{ id: 'device-1', capabilities, connected: true }], job: null });
  }));
  const panel = render(<LocalReviewCard onSessionExpired={vi.fn()} />);
  render(<LocalReviewCard sessionId="session-1" mode="work" onSessionExpired={vi.fn()} />);
  await waitFor(() => expect(posted.filter(url => url.endsWith('/jobs'))).toHaveLength(1));
  // A card that remounts (moved into another turn) does not start it again.
  panel.unmount();
  render(<LocalReviewCard onSessionExpired={vi.fn()} />);
  await new Promise(resolve => setTimeout(resolve, 50));
  expect(posted.filter(url => url.endsWith('/jobs'))).toHaveLength(1);
});
