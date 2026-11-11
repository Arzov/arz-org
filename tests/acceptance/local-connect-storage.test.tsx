// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { LocalReviewCard } from '../../apps/web/src/LocalReviewCard';
import { localLauncherCommands } from '../../packages/domain/src/local-launcher.ts';

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it.each([false, true])('uses the selected Work folder in every displayed launcher (Windows=%s)', async windows => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(windows ? 'Windows' : 'Linux');
  const launcher = localLauncherCommands('https://zorg.example', 'offer', 'version');
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
    offer: { id: 'offer', worktreeId: '', repository: '', branch: '', connectionOnly: true, connectExpiresAt: new Date(Date.now() + 600_000).toISOString() },
    launcher, pendingPairing: null, devices: [], job: null,
  }), { headers: { 'content-type': 'application/json' } })));
  const { container } = render(<LocalReviewCard onSessionExpired={vi.fn()} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Connect my first computer' }));
  const root = windows ? "C:\\My work\\Ada's" : "/tmp/My work/Ada's";
  await userEvent.type(await screen.findByLabelText('Work folder'), root);
  await userEvent.click(screen.getByRole('checkbox', { name: /Copy tools from the old/ }));
  const commands = [...container.querySelectorAll('.device-code-value')].map(element => element.textContent!);
  const expected = localLauncherCommands(launcher.origin, launcher.offerId, launcher.version, root, true);
  expect(commands[0]).toBe(windows ? expected.windows : expected.posixElevated);
  expect(commands).toContain(expected.windows);
  expect(commands).toContain(expected.posix);
  expect(commands.every(command => !command.includes('arz-runner.mjs'))).toBe(true);
});
