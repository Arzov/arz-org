// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { GoogleDriveCard } from '../../apps/web/src/GoogleDrive.tsx';
import { json } from '../ui.ts';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState(null, '', '/'); });

const admin = { source: null, clientId: null, updatedAt: null, redirectUri: 'http://localhost:3000/api/connections/google-drive/callback', scopes: ['https://www.googleapis.com/auth/drive'] };
const stub = (status: object, extra: (path: string, init?: RequestInit) => Response | undefined = () => undefined) => {
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => extra(path, init) ?? json(status));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

it('tells a person that the instance owner has to set Google Drive up, and shows no setup to them', async () => {
  stub({ configured: false, connected: false, needsReconnect: false, account: null });
  render(<GoogleDriveCard onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/not set up for this organization yet\. The owner of this instance/)).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Not set up');
  expect(screen.queryByLabelText('Client ID')).toBeNull();
  expect(screen.queryByRole('button', { name: /Connect Google Drive/ })).toBeNull();
});

it('lets the instance owner add the organization client with the redirect address to copy, and never shows the secret again', async () => {
  let configured = false;
  const fetchMock = stub({}, (path, init) => {
    if (path === '/api/connections/google-drive/client' && init?.method === 'PUT') { configured = true; return json({ validated: true }); }
    if (path === '/api/connections/google-drive') return json(configured
      ? { configured: true, connected: false, needsReconnect: false, account: null, admin: { ...admin, source: 'organization', clientId: '123-abc.apps.googleusercontent.com' } }
      : { configured: false, connected: false, needsReconnect: false, account: null, admin });
    return undefined;
  });
  render(<GoogleDriveCard onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(admin.redirectUri)).toBeInTheDocument();
  expect(screen.getByText(/Internal/)).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('Client ID'), '123-abc.apps.googleusercontent.com');
  await userEvent.type(screen.getByLabelText('Client secret'), 'GOCSPX-secret');
  expect(screen.getByLabelText('Client secret')).toHaveAttribute('type', 'password');
  await userEvent.click(screen.getByRole('button', { name: 'Save client' }));
  expect(await screen.findByText('Saved. Google recognized the client.')).toBeInTheDocument();
  const put = fetchMock.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === 'PUT')!;
  expect(JSON.parse(String((put[1] as RequestInit).body))).toEqual({ clientId: '123-abc.apps.googleusercontent.com', clientSecret: 'GOCSPX-secret' });
  expect(screen.getByRole('button', { name: 'Connect Google Drive' })).toBeInTheDocument();
  expect(screen.getByText('123-abc.apps.googleusercontent.com')).toBeInTheDocument();
  expect(screen.queryByText('GOCSPX-secret')).toBeNull();
  expect(screen.queryByLabelText('Client secret')).toBeNull();
});

it('connects by sending the person to Google, and disconnects', async () => {
  let connected = false;
  stub({}, (path) => {
    if (path === '/api/connections/google-drive/connect') return json({ url: 'https://accounts.google.com/o/oauth2/v2/auth?state=abc' });
    if (path === '/api/connections/google-drive/disconnect') { connected = false; return json({ connected: false }); }
    if (path === '/api/connections/google-drive') return json({ configured: true, connected, needsReconnect: false, account: connected ? 'ada@company.example' : null });
    return undefined;
  });
  const navigate = vi.fn();
  render(<GoogleDriveCard onSessionExpired={vi.fn()} navigate={navigate} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Connect Google Drive' }));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?state=abc'));
  cleanup();
  connected = true;
  render(<GoogleDriveCard onSessionExpired={vi.fn()} navigate={navigate} />);
  expect(await screen.findByText('ada@company.example')).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Connected');
  // Another account replaces this one through Google's account chooser, without disconnecting first.
  navigate.mockClear();
  await userEvent.click(screen.getByRole('button', { name: 'Change account' }));
  await waitFor(() => expect(navigate).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?state=abc'));
  await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
  expect(await screen.findByRole('button', { name: 'Connect Google Drive' })).toBeInTheDocument();
});

it('asks to reconnect when Google ended the connection, and reports what Google sent the browser back with once', async () => {
  window.history.replaceState(null, '', '/?google=denied#connectors');
  stub({ configured: true, connected: false, needsReconnect: true, account: 'ada@company.example' });
  render(<GoogleDriveCard onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/Drive access was not allowed/)).toBeInTheDocument();
  expect(screen.getByText(/Google ended this connection/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Reconnect Google Drive' })).toBeInTheDocument();
  expect(window.location.search).toBe('');
  expect(window.location.hash).toBe('#connectors');
});
