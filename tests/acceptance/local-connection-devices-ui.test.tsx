// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { LocalReviewCard } from '../../apps/web/src/LocalReviewCard';
import { localLauncherCommands } from '../../packages/domain/src/local-launcher.ts';

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const tool = { available: true, version: null };
const capabilities = (platform: string, root: string) => ({ platform, arch: 'arm64', git: tool, githubCli: tool, docker: tool, worktreesRoot: root });

it('lists remembered computers with their work folder and reconnects the selected one', async () => {
  const launcher = localLauncherCommands('https://zorg.example', 'offer', 'version');
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
    offer: { id: 'offer', worktreeId: '', repository: '', branch: '', connectionOnly: true, connectExpiresAt: new Date(Date.now() + 600_000).toISOString() },
    launcher,
    pendingPairing: null,
    devices: [
      { id: 'aaaa1111-1111-4111-8111-111111111111', capabilities: capabilities('darwin', '/Users/ana/Zorg'), worktreesRoot: '/Users/ana/Zorg', lastConnectedAt: '2026-11-01T12:00:00.000Z', connected: true },
      { id: 'bbbb2222-2222-4222-8222-222222222222', capabilities: capabilities('linux', '/home/ana/Zorg'), worktreesRoot: '/home/ana/Zorg', lastConnectedAt: '2026-10-01T12:00:00.000Z', connected: false },
    ],
    services: [{ id: 'service', executable: 'pnpm', args: ['dev'], repository: 'Acme/app', target: 'host', revision: 'b'.repeat(40), status: 'running', startedAt: '2026-11-01T12:00:00.000Z', output: { text: 'local log', truncated: false } }],
    job: null,
  }), { headers: { 'content-type': 'application/json' } })));
  const { container } = render(<LocalReviewCard onSessionExpired={vi.fn()} />);

  expect((await screen.findAllByText('/Users/ana/Zorg')).length).toBeGreaterThan(0);
  expect(screen.getAllByText('/home/ana/Zorg').length).toBeGreaterThan(0);
  expect(screen.getByText('darwin · arm64')).toBeTruthy();
  expect(screen.queryByText('Local services')).toBeNull();
  expect(screen.queryByText('local log')).toBeNull();
  expect(screen.queryByLabelText('Work folder')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Connect local' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Disconnect' })).toBeTruthy();

  await userEvent.click(screen.getByRole('button', { name: 'Reconnect this computer (linux · arm64)' }));
  const expected = localLauncherCommands(launcher.origin, launcher.offerId, launcher.version, '/home/ana/Zorg', false, 'bbbb2222-2222-4222-8222-222222222222');
  const commands = [...container.querySelectorAll('.device-code-value')].map(element => element.textContent!);
  expect(commands[0]).toBe(expected.posixElevated);
  expect(commands).toContain(expected.windows);
  expect(screen.getByRole('button', { name: 'Cancel connection' })).toBeTruthy();
});
