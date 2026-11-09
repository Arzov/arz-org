// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { GoogleCloudCard } from '../../apps/web/src/GoogleCloud.tsx';
import { json } from '../ui.ts';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const off = { installed: true, connected: false, account: null, project: null, loginPending: false, needsReconnect: false };
const on = { ...off, connected: true, account: 'ada@company.example', project: 'acme-prod' };

it('signs in with Google\'s link and a pasted code, then lets the person choose the default project', async () => {
  let status: typeof off | typeof on = off;
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    if (path === '/api/runtime/gcloud/login') return json({ url: 'https://accounts.google.com/o/oauth2/auth?state=abc' });
    if (path === '/api/runtime/gcloud/login/code') { status = { ...on, project: null as never }; return json({ status }); }
    if (path === '/api/runtime/gcloud/projects') return json({ projects: [{ id: 'acme-prod', name: 'Acme Prod' }, { id: 'sandbox-1234', name: 'sandbox-1234' }] });
    if (path === '/api/runtime/gcloud/project' && init?.method === 'PUT') { status = { ...on, project: JSON.parse(String(init.body)).project }; return json({ status }); }
    return json({ status });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<GoogleCloudCard onSessionExpired={vi.fn()} />);
  expect(await screen.findByText('Not connected')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Connect Google Cloud' }));
  expect(await screen.findByRole('link', { name: /Open the Google sign-in/ })).toHaveAttribute('href', 'https://accounts.google.com/o/oauth2/auth?state=abc');
  await userEvent.type(screen.getByLabelText('Verification code'), '4/0AGOODCODE123');
  await userEvent.click(screen.getByRole('button', { name: 'Complete sign-in' }));
  expect(await screen.findByText(/Connected as ada@company.example/)).toBeInTheDocument();
  const code = fetchMock.mock.calls.find(([path]) => path === '/api/runtime/gcloud/login/code')!;
  expect(JSON.parse(String((code[1] as RequestInit).body))).toEqual({ code: '4/0AGOODCODE123' });
  expect(screen.queryByLabelText('Verification code')).toBeNull();
  await userEvent.click(await screen.findByRole('button', { name: 'Default project' }));
  await userEvent.click(await screen.findByRole('option', { name: /Acme Prod/ }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([path, init]) => path === '/api/runtime/gcloud/project' && (init as RequestInit | undefined)?.method === 'PUT' && String((init as RequestInit).body) === JSON.stringify({ project: 'acme-prod' }))).toBe(true));
  expect(screen.getByText(/use this project unless they are told another one/)).toBeInTheDocument();
});

it('says when the CLI is missing or Google ended the sign-in', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ status: { ...off, installed: false } })));
  render(<GoogleCloudCard onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/CLI is not installed/)).toBeInTheDocument();
  cleanup();
  vi.stubGlobal('fetch', vi.fn(async () => json({ status: { ...on, connected: false, needsReconnect: true } })));
  render(<GoogleCloudCard onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/Google ended this sign-in/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Reconnect Google Cloud' })).toBeInTheDocument();
});
