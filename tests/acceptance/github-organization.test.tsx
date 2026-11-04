// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { RuntimePage } from '../../apps/web/src/ClaudeRuntime.tsx';
import { json } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const status = { status: { available: true, installed: true, loggedIn: false, connected: false, account: null, email: null, loginPending: false }, usage: [], providers: [], runtimes: [] };

it.each([true, false])('shows only each person’s own GitHub connector (admin=%s)', async admin => {
  const fetchMock = vi.fn(async (path: string) => json(status));
  vi.stubGlobal('fetch', fetchMock);
  render(<RuntimePage admin={admin} onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('heading', { name: 'Connectors' })).toBeInTheDocument();
  expect(await screen.findByRole('heading', { name: 'GitHub' })).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: 'Connect GitHub' })).toBeEnabled();
  expect(screen.queryByRole('tab', { name: 'Organization' })).toBeNull();
  expect(screen.queryByRole('heading', { name: 'GitHub organization' })).toBeNull();
  expect(screen.queryByLabelText('GitHub organization name')).toBeNull();
  expect(fetchMock.mock.calls.some(([path]) => path === '/api/organization/github')).toBe(false);
});
