// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../../apps/web/src/App.tsx';
import { PublishingPage } from '../../apps/web/src/Publishing.tsx';
import { TwoStep } from '../../apps/web/src/Security.tsx';
import { json, sent } from '../ui.ts';

beforeEach(() => { window.history.replaceState({}, '', '/'); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const organization = { id: 'org-test', key: 'ACM', name: 'Acme' };
const base = { id: 'u1', email: 'owner@example.com', name: 'Owner', role: 'admin' as const, instanceOwner: true, mustChangePassword: false, organization, organizations: [{ ...organization, role: 'admin' as const }] };

it('asks for the code only after the password is right, keeps the password for the retry, and signs in with both', async () => {
  let attempts = 0;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/session') return attempts >= 2 ? json({ user: base }) : json({}, 401);
    if (url === '/api/setup') return json({ required: false });
    if (url === '/api/auth/sign-in/email') {
      const body = JSON.parse(String(init!.body));
      attempts++;
      if (!body.code) return json({ error: 'Authentication failed', mfaRequired: true }, 401);
      return body.code === '123456' ? json({ success: true }) : json({ error: 'Authentication failed' }, 401);
    }
    return json({ projects: [], agents: [], skills: [], organization, revision: 'r' });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<App />);
  await userEvent.type(await screen.findByLabelText('Email'), 'owner@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'Synthetic-Passw0rd-2026!');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  const code = await screen.findByLabelText('Verification code');
  await userEvent.type(code, '000000');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/code is not right/);
  expect(screen.queryByLabelText('Verification code')).toBeNull();
  await userEvent.type(screen.getByLabelText('Password'), 'Synthetic-Passw0rd-2026!');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await userEvent.type(await screen.findByLabelText('Verification code'), '123456');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await waitFor(() => expect(sent(fetchMock, '/api/auth/sign-in/email').at(-1)).toMatchObject({ email: 'owner@example.com', code: '123456' }));
});

it('never blocks the workspace for lack of two-step verification, even on a public server', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/session' ? json({ user: { ...base, instanceOwner: false, mfa: false } }) : json({ projects: [], agents: [], skills: [], organization, revision: 'r' })));
  render(<App />);
  expect(await screen.findByRole('navigation', { name: 'Workspace' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Turn on two-step verification' })).toBeNull();
});

it('sets up two-step verification with a locally drawn QR code, the key as a fallback, and backup codes shown once', async () => {
  const changed = vi.fn();
  const fetchMock = vi.fn(async (url: string) => {
    if (url === '/api/account/mfa/start') return json({ secret: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', uri: 'otpauth://totp/x' });
    return json({ backupCodes: ['aaaaa-bbbbb', 'ccccc-ddddd'] });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<TwoStep user={base} onChanged={changed} onSessionExpired={vi.fn()} />);
  await userEvent.type(screen.getByLabelText('Password'), 'Synthetic-Passw0rd-2026!');
  await userEvent.click(screen.getByRole('button', { name: 'Set up two-step verification' }));
  expect(await screen.findByLabelText('Setup key')).toHaveValue('ABCDEFGHIJKLMNOPQRSTUVWXYZ234567');
  const qr = screen.getByRole('img', { name: /QR code to add Arzov Org/ });
  expect(qr.tagName.toLowerCase()).toBe('svg');
  expect(document.querySelector('img')).toBeNull();
  await userEvent.type(screen.getByLabelText('Code'), '123 456');
  await userEvent.click(screen.getByRole('button', { name: 'Turn on' }));
  expect(sent(fetchMock, '/api/account/mfa/confirm')[0]).toEqual({ code: '123 456' });
  expect(await screen.findByRole('list', { name: 'Backup codes' })).toHaveTextContent('aaaaa-bbbbb');
  await userEvent.click(screen.getByRole('button', { name: 'I saved them' }));
  expect(changed).toHaveBeenCalled();
});

it('tells a wrong code from a lockout and from a browser that did not keep the session, and sends the code without spaces', async () => {
  let mode: 'wrong' | 'locked' | 'ok' = 'wrong';
  let session = false;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/session') return session ? json({ user: base }) : json({}, 401);
    if (url === '/api/setup') return json({ required: false });
    if (url === '/api/auth/sign-in/email') {
      const body = JSON.parse(String(init!.body));
      if (!body.code) return json({ error: 'Authentication failed', mfaRequired: true }, 401);
      if (mode === 'wrong') return json({ error: 'That code is not right.', mfaRequired: true }, 401);
      if (mode === 'locked') return json({ error: 'Too many wrong codes. Wait a few minutes and try again.' }, 429);
      return json({ success: true });
    }
    return json({ projects: [], agents: [], skills: [], organization, revision: 'r' });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<App />);
  const signIn = async (needsPassword: boolean) => {
    if (needsPassword) await userEvent.type(screen.getByLabelText('Password'), 'Synthetic-Passw0rd-2026!');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  };
  await userEvent.type(await screen.findByLabelText('Email'), 'owner@example.com');
  await signIn(true);
  await userEvent.type(await screen.findByLabelText('Verification code'), '123 456');
  await signIn(false);
  expect(await screen.findByRole('alert')).toHaveTextContent('That code is not right.');
  expect(sent(fetchMock, '/api/auth/sign-in/email').at(-1)).toMatchObject({ code: '123456' });
  mode = 'locked';
  await userEvent.type(screen.getByLabelText('Verification code'), '654321');
  await signIn(false);
  expect(await screen.findByRole('alert')).toHaveTextContent('Too many wrong codes. Wait a few minutes and try again.');
  expect(screen.getByLabelText('Verification code')).toBeInTheDocument();
  // The code is accepted but the browser keeps no session: say so instead of blaming the code.
  mode = 'ok';
  await userEvent.type(screen.getByLabelText('Verification code'), '111111');
  await signIn(false);
  expect(await screen.findByRole('alert')).toHaveTextContent(/did not keep the session/);
  expect(screen.queryByLabelText('Verification code')).toBeNull();
  session = true;
  await userEvent.type(screen.getByLabelText('Password'), 'Synthetic-Passw0rd-2026!');
  await signIn(false);
  await userEvent.type(await screen.findByLabelText('Verification code'), '222222');
  await signIn(false);
  expect(await screen.findByRole('navigation', { name: 'Workspace' })).toBeInTheDocument();
});

it('shows server reasons, expires the session on 401, and turns two-step verification off with a code', async () => {
  const expired = vi.fn();
  const changed = vi.fn();
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'DELETE') return JSON.parse(String(init.body)).code === 'good' ? json({ success: true }) : json({ error: 'Two-step verification is required while the server is public.' }, 409);
    return json({ error: 'Password is incorrect' }, 403);
  });
  vi.stubGlobal('fetch', fetchMock);
  const { unmount } = render(<TwoStep user={base} onChanged={changed} onSessionExpired={expired} />);
  await userEvent.type(screen.getByLabelText('Password'), 'wrong-password-123');
  await userEvent.click(screen.getByRole('button', { name: 'Set up two-step verification' }));
  expect(await screen.findByText('Password is incorrect')).toBeInTheDocument();
  unmount();
  render(<TwoStep user={{ ...base, mfa: true }} onChanged={changed} onSessionExpired={expired} />);
  await userEvent.type(screen.getByLabelText('Password'), 'Synthetic-Passw0rd-2026!');
  await userEvent.type(screen.getByLabelText('Code or backup code'), 'bad');
  await userEvent.click(screen.getByRole('button', { name: 'Turn off' }));
  expect(await screen.findByText(/required while the server is public/)).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('Password'), 'Synthetic-Passw0rd-2026!');
  await userEvent.type(screen.getByLabelText('Code or backup code'), 'good');
  await userEvent.click(screen.getByRole('button', { name: 'Turn off' }));
  await waitFor(() => expect(changed).toHaveBeenCalled());
  cleanup();
  vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)));
  render(<TwoStep user={base} onChanged={changed} onSessionExpired={expired} />);
  await userEvent.type(screen.getByLabelText('Password'), 'x');
  await userEvent.click(screen.getByRole('button', { name: 'Set up two-step verification' }));
  await waitFor(() => expect(expired).toHaveBeenCalled());
});

const publication = (over: object = {}) => ({ mode: 'off', hostname: null, status: { state: 'stopped', url: null, error: null }, secrets: { cloudflare: false, ngrok: false }, mfa: { you: true, missing: 0 }, ...over });

it('opens a quick link with one click and no fields, showing the address Cloudflare assigned', async () => {
  let state = publication();
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') state = publication({ mode: 'cloudflare-quick', status: { state: 'running', url: 'https://synthetic-words.trycloudflare.com', error: null } });
    return json(state);
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<PublishingPage onSessionExpired={vi.fn()} />);
  await userEvent.click(await screen.findByLabelText('Cloudflare quick link (no domain needed)'));
  expect(screen.queryByLabelText('Cloudflare tunnel token')).toBeNull();
  expect(screen.queryByLabelText('Hostname you routed to the tunnel')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(await screen.findByRole('link', { name: 'https://synthetic-words.trycloudflare.com' })).toBeInTheDocument();
  expect(screen.getByText(/changes when the server restarts/)).toBeInTheDocument();
  expect(sent(fetchMock, '/api/publication', 'PUT')[0]).toEqual({ mode: 'cloudflare-quick' });
});

it('publishes with the own domain: hostname and a write-only token, and keeps a saved token when left blank', async () => {
  let state = publication();
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      const body = JSON.parse(String(init.body));
      state = publication({ mode: body.mode, hostname: body.hostname ?? null, status: { state: 'running', url: `https://${body.hostname}`, error: null }, secrets: { cloudflare: body.mode === 'cloudflare', ngrok: body.mode === 'ngrok' } });
    }
    return json(state);
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<PublishingPage onSessionExpired={vi.fn()} />);
  await userEvent.click(await screen.findByLabelText('Cloudflare Tunnel with my domain'));
  await userEvent.type(screen.getByLabelText('Hostname you routed to the tunnel'), 'org.example.com');
  await userEvent.type(screen.getByLabelText('Cloudflare tunnel token'), 'cf-token-synthetic');
  await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(await screen.findByRole('link', { name: 'https://org.example.com' })).toBeInTheDocument();
  expect(sent(fetchMock, '/api/publication', 'PUT')[0]).toEqual({ mode: 'cloudflare', hostname: 'org.example.com', secret: 'cf-token-synthetic' });
  expect(screen.getByLabelText('Cloudflare tunnel token')).toHaveValue('');
  expect(screen.getByText(/leave blank to keep it/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
  await waitFor(() => expect(sent(fetchMock, '/api/publication', 'PUT')[1]).toEqual({ mode: 'cloudflare', hostname: 'org.example.com' }));
  await userEvent.click(screen.getByLabelText('Off'));
  await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
  await waitFor(() => expect(sent(fetchMock, '/api/publication', 'PUT')[2]).toEqual({ mode: 'off' }));
});

it('warns, without blocking, that a public server has accounts without two-step verification', async () => {
  let state = publication({ mfa: { you: false, missing: 3 } });
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') state = publication({ mode: 'cloudflare-quick', mfa: { you: false, missing: 3 }, status: { state: 'running', url: 'https://x.trycloudflare.com', error: null } });
    return json(state);
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<PublishingPage onSessionExpired={vi.fn()} />);
  await screen.findByLabelText('Off');
  // Nothing to warn about while nothing is public.
  expect(screen.queryByText(/Warning: anyone on the internet/)).toBeNull();
  await userEvent.click(screen.getByLabelText('Cloudflare quick link (no domain needed)'));
  expect(screen.getByText(/Warning: anyone on the internet/)).toHaveTextContent(/3 accounts do not use two-step verification yet, including yours/);
  expect(screen.getByRole('link', { name: 'Security' })).toHaveAttribute('href', '#security');
  // It is only a warning: Apply still works.
  await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(await screen.findByRole('link', { name: 'https://x.trycloudflare.com' })).toBeInTheDocument();
  expect(sent(fetchMock, '/api/publication', 'PUT')[0]).toEqual({ mode: 'cloudflare-quick' });
  cleanup();
  vi.stubGlobal('fetch', vi.fn(async () => json(publication({ mode: 'cloudflare-quick', mfa: { you: true, missing: 1 }, status: { state: 'running', url: 'https://x.trycloudflare.com', error: null } }))));
  render(<PublishingPage onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/Warning: anyone on the internet/)).toHaveTextContent(/1 account does not use two-step verification yet\.\s/);
  expect(screen.getByText(/Warning: anyone on the internet/).textContent).not.toMatch(/including yours/);
});

it('publishes on a fixed ngrok address: domain and write-only authtoken, with the account steps under More info', async () => {
  let state = publication();
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      const body = JSON.parse(String(init.body));
      state = publication({ mode: 'ngrok', hostname: body.hostname, status: { state: 'running', url: `https://${body.hostname}`, error: null }, secrets: { cloudflare: false, ngrok: true } });
    }
    return json(state);
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<PublishingPage onSessionExpired={vi.fn()} />);
  const option = (await screen.findByLabelText('ngrok (free account, fixed address)')).closest('.publish-option') as HTMLElement;
  await userEvent.click(within(option).getByText('More info'));
  expect(within(option).getByRole('link', { name: 'Domains' })).toHaveAttribute('href', 'https://dashboard.ngrok.com/domains');
  expect(within(option).getByRole('link', { name: 'Your Authtoken' })).toBeVisible();
  expect(within(option).getByText(/1 GB of transfer and 20,000 requests/)).toBeVisible();
  await userEvent.click(screen.getByLabelText('ngrok (free account, fixed address)'));
  expect(screen.getByLabelText('Your ngrok domain')).toHaveAttribute('placeholder', 'your-name.ngrok-free.dev');
  await userEvent.type(screen.getByLabelText('Your ngrok domain'), 'fixed-name.ngrok-free.dev');
  await userEvent.type(screen.getByLabelText('ngrok authtoken'), '2abcDEFghiJKLmnoPQRstuVWXyz_0123456789abcdef');
  await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(await screen.findByRole('link', { name: 'https://fixed-name.ngrok-free.dev' })).toBeInTheDocument();
  expect(sent(fetchMock, '/api/publication', 'PUT')[0]).toEqual({ mode: 'ngrok', hostname: 'fixed-name.ngrok-free.dev', secret: '2abcDEFghiJKLmnoPQRstuVWXyz_0123456789abcdef' });
  expect(screen.getByLabelText('ngrok authtoken')).toHaveValue('');
  expect(screen.getByText(/leave blank to keep it/)).toBeInTheDocument();
});

it('draws the ngrok option with ngrok\'s favicon: a white n on a dark rounded tile, as inline SVG', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json(publication())));
  render(<PublishingPage onSessionExpired={vi.fn()} />);
  const label = (await screen.findByLabelText('ngrok (free account, fixed address)')).closest('.publish-option')!.querySelector('label')!;
  const icon = label.querySelector('svg')!;
  expect(icon.getAttribute('viewBox')).toBe('0 0 256 256');
  expect(icon.querySelector('rect')!.getAttribute('fill')).toBe('#121212');
  expect(icon.querySelector('path')!.getAttribute('fill')).toBe('#fff');
  expect(icon.getAttribute('aria-hidden')).toBe('true');
  expect(label.querySelector('img')).toBeNull();
});

it('shows why publishing failed, and handles load failures and expired sessions', async () => {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => init?.method === 'PUT' ? json({ error: 'The Cloudflare tunnel did not connect. Check the token and the tunnel in Cloudflare.' }, 502)
    : json(publication({ status: { state: 'error', url: null, error: 'The Cloudflare tunnel did not connect. Check the token and the tunnel in Cloudflare.' } })));
  vi.stubGlobal('fetch', fetchMock);
  render(<PublishingPage onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/did not connect/)).toBeInTheDocument();
  await userEvent.click(screen.getByLabelText('Cloudflare quick link (no domain needed)'));
  await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
  await waitFor(() => expect(screen.getAllByRole('alert').some(alert => /did not connect/.test(alert.textContent ?? ''))).toBe(true));
  cleanup();
  vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'Access forbidden' }, 403)));
  render(<PublishingPage onSessionExpired={vi.fn()} />);
  expect(await screen.findByText('Access forbidden')).toBeInTheDocument();
  cleanup();
  const expired = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)));
  render(<PublishingPage onSessionExpired={expired} />);
  await waitFor(() => expect(expired).toHaveBeenCalled());
});

it('falls back to plain messages when the server gives no reason', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/account/mfa/start' ? json({ secret: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', uri: 'otpauth://totp/x' }) : json({}, 400)));
  render(<TwoStep user={base} onChanged={vi.fn()} onSessionExpired={vi.fn()} />);
  await userEvent.type(screen.getByLabelText('Password'), 'Synthetic-Passw0rd-2026!');
  await userEvent.click(screen.getByRole('button', { name: 'Set up two-step verification' }));
  await userEvent.type(await screen.findByLabelText('Code'), '000000');
  await userEvent.click(screen.getByRole('button', { name: 'Turn on' }));
  expect(await screen.findByText('Something went wrong. Try again.')).toBeInTheDocument();
  cleanup();
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => init?.method === 'PUT' ? json({}, 400) : json({}, 403)));
  render(<PublishingPage onSessionExpired={vi.fn()} />);
  expect(await screen.findByText('Unable to load publishing settings.')).toBeInTheDocument();
});

it('shows a plain failure when publishing is refused without a reason', async () => {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => init?.method === 'PUT' ? json({}, 400) : json(publication())));
  render(<PublishingPage onSessionExpired={vi.fn()} />);
  await userEvent.click(await screen.findByLabelText('Cloudflare quick link (no domain needed)'));
  await userEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(await screen.findByText('Unable to publish. Try again.')).toBeInTheDocument();
});

it('puts each radio to the left of its option and explains both methods under More info, with no Tailscale', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json(publication())));
  render(<PublishingPage onSessionExpired={vi.fn()} />);
  const named = await screen.findByLabelText('Cloudflare Tunnel with my domain');
  const option = named.closest('.publish-option')!;
  // The radio and its text are siblings in one row: the radio first, then the label and hint.
  expect(option.firstElementChild).toBe(named);
  expect(option.children[1]).toContainElement(screen.getByText('Cloudflare Tunnel with my domain'));
  expect(screen.getAllByRole('radio')).toHaveLength(4);
  expect(document.body.textContent).not.toMatch(/tailscale/i);
  expect(screen.getByLabelText('Off').closest('.publish-option')!.querySelector('details')).toBeNull();
  expect(screen.getAllByText('More info')).toHaveLength(3);
  const quick = screen.getByLabelText('Cloudflare quick link (no domain needed)').closest('.publish-option') as HTMLElement;
  await userEvent.click(within(quick).getByText('More info'));
  expect(within(quick).getByText(/no account, domain or DNS/)).toBeVisible();
  await userEvent.click(within(named.closest('.publish-option') as HTMLElement).getByText('More info'));
  expect(screen.getByText(/tunnel token/, { selector: 'strong' })).toBeVisible();
  expect(screen.getByText('127.0.0.1:3000')).toBeInTheDocument();
  expect(screen.getByText(/Add route/)).toBeInTheDocument();
  // Reading the steps does not choose the method.
  expect(screen.getByLabelText('Off')).toBeChecked();
});

it('draws a deterministic, scannable-looking QR code: square, white quiet zone, finder corner, different per value', async () => {
  const { QrCode } = await import('../../apps/web/src/ui/QrCode.tsx');
  const uri = 'otpauth://totp/Arzov%20Org:owner%40example.com?secret=ABCDEFGHIJKLMNOPQRSTUVWXYZ234567&issuer=Arzov%20Org';
  const { container, rerender } = render(<QrCode value={uri} label="code" />);
  const svg = container.querySelector('svg')!;
  const [, , width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number);
  expect(width).toBe(height);
  // Version n has 17 + 4n modules, plus a 4-module quiet zone on each side.
  expect((width! - 8 - 17) % 4).toBe(0);
  expect(svg.querySelector('rect')!.getAttribute('fill')).toBe('#fff');
  const path = svg.querySelector('path')!.getAttribute('d')!;
  // The top-left module of every QR code is dark (the finder pattern), right after the quiet zone.
  expect(path.startsWith('M4 4h')).toBe(true);
  const first = container.innerHTML;
  rerender(<QrCode value={uri} label="code" />);
  expect(container.innerHTML).toBe(first);
  rerender(<QrCode value={uri.replace('owner', 'other')} label="code" />);
  expect(container.innerHTML).not.toBe(first);
});
