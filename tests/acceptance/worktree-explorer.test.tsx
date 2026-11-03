// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { FileViewer, WorktreeFiles } from '../../apps/web/src/WorktreeFiles.tsx';
import { json } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const worktree = (id: string, extra: object = {}) => ({ id, repository: 'acme/web', branch: `topic-${id}`, task: null, since: '2026-10-28T10:00:00Z', mine: true, person: { id: 'me', name: 'Ada' }, changes: { uncommitted: false, unpushed: false }, ...extra });
const entry = (path: string, type: 'dir' | 'file' = 'file', extra: object = {}) => ({ name: path.split('/').pop(), path, type, size: type === 'file' ? 12 : null, status: null, sensitive: false, ...extra });

function server(options: { worktrees?: object[]; tree?: Record<string, object[]>; failTree?: boolean; file?: object } = {}) {
  const worktrees = options.worktrees ?? [worktree('aaaa1111')];
  const trees = options.tree ?? {
    '': [entry('src', 'dir'), entry('.env', 'file', { status: 'ignored', sensitive: true }), entry('README.md', 'file', { status: 'modified' })],
    src: [entry('src/main.ts', 'file', { status: 'untracked' })],
  };
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const parsed = new URL(url, 'http://localhost');
    if (parsed.pathname === '/api/worktrees/mine') return json({ worktrees });
    if (parsed.pathname === '/api/worktrees') return json({ worktrees });
    if (parsed.pathname === '/api/environments') return json({ environments: [{ id: (worktrees[0] as { id: string }).id, services: [{ name: 'postgres', running: true }] }] });
    if (parsed.pathname.endsWith('/tree')) {
      if (options.failTree) return json({ error: 'The workspace is not running on this server.' }, 503);
      return json({ path: parsed.searchParams.get('path') ?? '', entries: trees[parsed.searchParams.get('path') ?? ''] ?? [], truncated: false });
    }
    if (parsed.pathname.endsWith('/file')) return json(options.file ?? { path: parsed.searchParams.get('path'), size: 30, text: 'one\ntwo\n', sensitive: parsed.searchParams.get('path') === '.env' });
    if (parsed.pathname.startsWith('/api/environments/') && init?.method === 'POST') return json({ stopped: true });
    if (parsed.pathname.startsWith('/api/worktrees/') && init?.method === 'DELETE') return json({ removed: true });
    return json({}, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

it('shows the server worktree tree, ignored files and Git state, and opens a file instead of downloading it', async () => {
  const fetchMock = server();
  const onOpen = vi.fn();
  render(<WorktreeFiles onOpen={onOpen} onSessionExpired={vi.fn()} />);
  const tree = await screen.findByRole('list', { name: /Files in acme\/web/ });
  // Folders first, then files by name; .git is never listed and ignored files are still visible.
  await waitFor(() => expect(within(tree).getAllByRole('button').map(button => button.textContent)).toEqual(['src', '.env•', 'README.mdM']));
  expect(within(tree).getByRole('button', { name: /\.env/ })).toHaveAttribute('title', 'This file may hold credentials');
  await userEvent.click(within(tree).getByRole('button', { name: /src/ }));
  await waitFor(() => expect(within(tree).getByRole('button', { name: /main\.ts\?/ })).toBeInTheDocument());
  await userEvent.click(within(tree).getByRole('button', { name: /main\.ts/ }));
  expect(onOpen).toHaveBeenCalledWith({ worktreeId: 'aaaa1111', label: 'acme/web · topic-aaaa1111', path: 'src/main.ts' });
  expect(fetchMock.mock.calls.some(([url]) => String(url) === '/api/worktrees/aaaa1111/tree?path=src')).toBe(true);
});

it('renders image previews as images, not active markup or source text', async () => {
  server({ file: { kind: 'image', path: 'logo.svg', size: 100, mime: 'image/svg+xml', dataUrl: 'data:image/svg+xml;base64,PHN2Zy8+', sensitive: false } });
  render(<FileViewer worktreeId="aaaa1111" label="acme/web" path="logo.svg" onBack={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('img', { name: 'logo.svg' })).toHaveAttribute('src', 'data:image/svg+xml;base64,PHN2Zy8+');
  expect(screen.queryByText(/lines ·/)).toBeNull();
  expect(screen.getByRole('button', { name: /Back to chat/ })).toBeInTheDocument();
});

it('uses the shared themed dropdown to switch worktrees', async () => {
  server({ worktrees: [worktree('aaaa1111'), worktree('bbbb2222')] });
  render(<WorktreeFiles onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  const selector = await screen.findByRole('combobox', { name: 'Worktree' });
  expect(selector).toHaveClass('select-trigger');
  await userEvent.click(selector);
  await userEvent.click(screen.getByRole('option', { name: 'acme/web · topic-bbbb2222' }));
  expect(selector).toHaveTextContent('acme/web · topic-bbbb2222');
  expect(await screen.findByRole('list', { name: 'Files in acme/web · topic-bbbb2222' })).toBeInTheDocument();
});

it('keeps worktree management in the files panel and confirms destructive removal', async () => {
  const fetchMock = server({ worktrees: [worktree('bbbb2222', { changes: { uncommitted: true, unpushed: false } })] });
  render(<WorktreeFiles onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  await screen.findByRole('list', { name: /Files in/ });
  await userEvent.click(screen.getByRole('button', { name: 'Manage worktree' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Stop environment' }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url) === '/api/environments/bbbb2222/down')).toBe(true));
  await userEvent.click(screen.getByRole('button', { name: 'Remove worktree' }));
  expect(await screen.findByRole('dialog')).toHaveTextContent('uncommitted changes will be lost');
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove worktree' }));
  await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url) === '/api/worktrees/bbbb2222?force=true')).toBe(true));
});

it('replaces the conversation with a read-only viewer and returns with Back to chat or Escape', async () => {
  server();
  const onBack = vi.fn();
  const { rerender } = render(<FileViewer worktreeId="aaaa1111" label="acme/web · topic" path="README.md" onBack={onBack} onSessionExpired={vi.fn()} />);
  expect(await screen.findByText('one')).toBeInTheDocument();
  expect(screen.getByText('two')).toBeInTheDocument();
  expect(screen.getByText('2 lines · 30 bytes')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /Back to chat/ }));
  expect(onBack).toHaveBeenCalledTimes(1);
  rerender(<FileViewer worktreeId="aaaa1111" label="acme/web · topic" path=".env" onBack={onBack} onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/may hold credentials/)).toBeInTheDocument();
  await userEvent.keyboard('{Escape}');
  expect(onBack).toHaveBeenCalledTimes(2);
});
