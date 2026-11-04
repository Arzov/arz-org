// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { GitIdentityCard } from '../../apps/web/src/GitIdentity.tsx';
import { json, sent } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('shows who the person\'s commits are signed as, and lets them change it', async () => {
  let identity: object | null = { name: 'Ada Lovelace', email: 'ada@company.example', from: 'github' };
  const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => {
    if (init?.method === 'PUT') { identity = { ...JSON.parse(String(init.body)), from: 'custom' }; }
    return json({ identity });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<GitIdentityCard onSessionExpired={vi.fn()} />);
  const region = await screen.findByRole('region', { name: 'Git identity' });
  await waitFor(() => expect(region).toHaveTextContent('Ada Lovelace <ada@company.example>'));
  expect(region).toHaveTextContent('From your GitHub account');
  expect(region).toHaveTextContent(/your agent can change it/i);
  await userEvent.click(screen.getByRole('button', { name: 'Change' }));
  expect(screen.getByLabelText('Name')).toHaveValue('Ada Lovelace');
  await userEvent.clear(screen.getByLabelText('Email'));
  await userEvent.type(screen.getByLabelText('Email'), 'ada@corp.example');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(region).toHaveTextContent('Ada Lovelace <ada@corp.example>'));
  expect(region).toHaveTextContent('Set by you');
  expect(sent(fetchMock, '/api/runtime/github/identity', 'PUT')[0]).toEqual({ name: 'Ada Lovelace', email: 'ada@corp.example' });
  await userEvent.click(screen.getByRole('button', { name: 'Change' }));
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByLabelText('Email')).toBeNull();
});

it('explains an empty identity, shows a refused change, and ends the session on 401', async () => {
  const expired = vi.fn();
  let put = 400;
  vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'PUT'
    ? json(put === 400 ? { error: 'Use a valid email address.' } : {}, put) : json({ identity: null })));
  render(<GitIdentityCard onSessionExpired={expired} />);
  expect(await screen.findByText(/Connect GitHub to take its name and email/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Set it' }));
  await userEvent.type(screen.getByLabelText('Name'), 'Ada');
  await userEvent.type(screen.getByLabelText('Email'), 'nope@x.y');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Use a valid email address.');
  put = 401;
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(expired).toHaveBeenCalled());
});

it('stays out of the way when the server has no Git, and ends the session when reading it needs a sign-in', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'Runtime connection unavailable' }, 503)));
  const { container, unmount } = render(<GitIdentityCard onSessionExpired={vi.fn()} />);
  await waitFor(() => expect(container).toBeEmptyDOMElement());
  unmount();
  const expired = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)));
  render(<GitIdentityCard onSessionExpired={expired} />);
  await waitFor(() => expect(expired).toHaveBeenCalled());
});
