// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { AgentAccess } from '../../apps/web/src/AgentAccess.tsx';
import { json, sent } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const status = (mode: 'read' | 'write', available = true) => ({ mode, sandbox: { available, detail: available ? 'Bubblewrap works.' : 'bwrap: No permissions to creating new namespace' } });

it('shows everyone that agents are read-only, and admins can let them run commands inside the sandbox and take that back', async () => {
  let current = status('read');
  const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => {
    if (init?.method === 'PUT') current = status(JSON.parse(String(init.body)).mode);
    return json(current);
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<AgentAccess admin onSessionExpired={vi.fn()} />);
  expect(await screen.findByText('Read-only')).toBeInTheDocument();
  expect(screen.getByText(/Agents can read files and tasks but cannot change anything/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Let agents run commands' }));
  expect(await screen.findByText('Can run commands')).toBeInTheDocument();
  expect(sent(fetchMock, '/api/organization/agent-access', 'PUT')[0]).toEqual({ mode: 'write' });
  expect(screen.getByText(/private sandbox/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Back to read-only' }));
  expect(await screen.findByText('Read-only')).toBeInTheDocument();
  expect(sent(fetchMock, '/api/organization/agent-access', 'PUT')[1]).toEqual({ mode: 'read' });
});

it('gives members the status only, and explains why the switch is unavailable when the sandbox does not work', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json(status('write'))));
  render(<AgentAccess admin={false} onSessionExpired={vi.fn()} />);
  expect(await screen.findByText('Can run commands')).toBeInTheDocument();
  expect(screen.queryByRole('button')).toBeNull();
  cleanup();
  vi.stubGlobal('fetch', vi.fn(async () => json(status('read', false))));
  render(<AgentAccess admin onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/bwrap: No permissions to creating new namespace/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Let agents run commands' })).toBeDisabled();
});

it('shows the server reason when switching fails, ends the session on 401, and stays hidden when the status cannot be read', async () => {
  const expired = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'PUT' ? json({ error: 'Agents cannot run commands on this server: nope' }, 409) : json(status('read'))));
  render(<AgentAccess admin onSessionExpired={expired} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Let agents run commands' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Agents cannot run commands on this server: nope');
  cleanup();
  vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'PUT' ? json({}, 400) : json(status('read'))));
  render(<AgentAccess admin onSessionExpired={expired} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Let agents run commands' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to change agent access. Try again.');
  cleanup();
  vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'PUT' ? json({}, 401) : json(status('read'))));
  render(<AgentAccess admin onSessionExpired={expired} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Let agents run commands' }));
  await waitFor(() => expect(expired).toHaveBeenCalled());
  cleanup();
  const { container } = render(<AgentAccess admin={false} onSessionExpired={vi.fn()} />);
  vi.stubGlobal('fetch', vi.fn(async () => json({ unexpected: true })));
  expect(container).toBeEmptyDOMElement();
});
