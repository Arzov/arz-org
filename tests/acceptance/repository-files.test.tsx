// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { FileViewer, RepositoryFiles } from '../../apps/web/src/RepositoryFiles.tsx';
import { choose, json, optionsOf } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const worktree = (id: string, extra: object = {}) => ({ id, repository: 'acme/web', branch: `topic-${id}`, task: null, since: '2026-10-28T10:00:00Z', mine: true, person: { id: 'me', name: 'Ada' }, changes: { uncommitted: false, unpushed: false }, ...extra });
const entry = (path: string, type: 'dir' | 'file' = 'file', extra: object = {}) => ({ name: path.split('/').pop(), path, type, size: type === 'file' ? 12 : null, status: null, sensitive: false, ...extra });

function server(options: { worktrees?: object[]; repositories?: object[] | 'disconnected'; branches?: Record<string, string[]>; file?: object } = {}) {
  const worktrees = options.worktrees ?? [worktree('aaaa1111')];
  const repositories = options.repositories ?? [{ fullName: 'acme/web', defaultBranch: 'main' }, { fullName: 'acme/api', defaultBranch: 'dev' }];
  const branches = options.branches ?? { 'acme/web': ['main', 'topic-aaaa1111'], 'acme/api': ['main', 'dev'] };
  const fetchMock = vi.fn(async (url: string) => {
    const parsed = new URL(url, 'http://localhost');
    const path = parsed.searchParams.get('path') ?? '';
    if (parsed.pathname === '/api/worktrees/mine') return json({ worktrees });
    if (parsed.pathname === '/api/repositories') return repositories === 'disconnected' ? json({ error: 'Connect GitHub in Connectors to see repositories.' }, 503) : json({ repositories });
    const repository = /^\/api\/repositories\/([^/]+\/[^/]+)\/(branches|tree|file)$/.exec(parsed.pathname);
    if (repository?.[2] === 'branches') return json({ branches: branches[repository[1]!] ?? [] });
    if (repository?.[2] === 'tree') return json({ entries: path ? [] : [entry('lib', 'dir'), entry(`${parsed.searchParams.get('ref')}.md`)], truncated: false });
    if (parsed.pathname.endsWith('/tree')) return json({ path, entries: path === 'src' ? [entry('src/main.ts', 'file', { status: 'untracked' })] : [entry('src', 'dir'), entry('.env', 'file', { status: 'ignored', sensitive: true }), entry('README.md', 'file', { status: 'modified' })], truncated: false });
    if (parsed.pathname.endsWith('/file')) return json(options.file ?? { path, size: 30, text: 'one\ntwo\n', sensitive: path === '.env' });
    return json({}, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
const called = (fetchMock: ReturnType<typeof server>, url: string) => fetchMock.mock.calls.some(([value]) => String(value) === url);

it('opens on the person’s worktree and shows its local tree with Git state and likely secrets', async () => {
  const fetchMock = server();
  const onOpen = vi.fn();
  render(<RepositoryFiles onOpen={onOpen} onSessionExpired={vi.fn()} />);
  const tree = await screen.findByRole('list', { name: 'Files in acme/web · topic-aaaa1111' });
  await waitFor(() => expect(within(tree).getAllByRole('button').map(button => button.textContent)).toEqual(['src', '.env•', 'README.mdM']));
  expect(within(tree).getByRole('button', { name: /\.env/ })).toHaveAttribute('title', 'This file may hold credentials');
  await userEvent.click(within(tree).getByRole('button', { name: /src/ }));
  await userEvent.click(await within(tree).findByRole('button', { name: /main\.ts/ }));
  expect(onOpen).toHaveBeenCalledWith({ source: { kind: 'worktree', worktreeId: 'aaaa1111' }, label: 'acme/web · topic-aaaa1111', path: 'src/main.ts' });
  expect(called(fetchMock, '/api/worktrees/aaaa1111/tree?path=src')).toBe(true);
  // Worktree management moved out of this panel.
  expect(screen.queryByRole('button', { name: 'Manage worktree' })).toBeNull();
});

it('lists the worktree among the branches and reads any other branch from GitHub', async () => {
  const fetchMock = server();
  const onOpen = vi.fn();
  render(<RepositoryFiles onOpen={onOpen} onSessionExpired={vi.fn()} />);
  const branch = await screen.findByRole('combobox', { name: 'Branch' });
  await waitFor(async () => expect((await optionsOf(userEvent, branch)).labels).toEqual(['topic-aaaa1111 · worktree', 'main']));
  await choose(userEvent, branch, 'main');
  const tree = await screen.findByRole('list', { name: 'Files in acme/web · main' });
  await userEvent.click(await within(tree).findByRole('button', { name: /main\.md/ }));
  expect(onOpen).toHaveBeenCalledWith({ source: { kind: 'repository', repository: 'acme/web', ref: 'main' }, label: 'acme/web · main', path: 'main.md' });
  expect(called(fetchMock, '/api/repositories/acme/web/tree?ref=main&path=')).toBe(true);
});

it('switches to any repository the person reaches on GitHub, starting at its default branch', async () => {
  server();
  render(<RepositoryFiles onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  const repository = await screen.findByRole('button', { name: 'Repository' });
  await choose(userEvent, repository, 'acme/api');
  expect(await screen.findByRole('list', { name: 'Files in acme/api · dev' })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Branch' })).toHaveTextContent('dev');
});

it('still browses worktrees when GitHub is not connected, and says why other repositories are missing', async () => {
  server({ repositories: 'disconnected', branches: {} });
  render(<RepositoryFiles onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('list', { name: 'Files in acme/web · topic-aaaa1111' })).toBeInTheDocument();
  expect(screen.getByText('Connect GitHub in Connectors to see repositories.')).toBeInTheDocument();
});

it('shows a failed branch read with a way to try again instead of keeping it as an empty list', async () => {
  let fail = true;
  const fetchMock = vi.fn(async (url: string) => {
    const parsed = new URL(url, 'http://localhost');
    if (parsed.pathname === '/api/worktrees/mine') return json({ worktrees: [] });
    if (parsed.pathname === '/api/repositories') return json({ repositories: [{ fullName: 'acme/web', defaultBranch: 'main' }] });
    if (parsed.pathname === '/api/repositories/acme/web/branches') return fail ? json({ error: 'GitHub is busy' }, 503) : json({ branches: ['main', 'dev'] });
    if (parsed.pathname === '/api/repositories/acme/web/tree') return json({ entries: [entry('README.md')], truncated: false });
    return json({}, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<RepositoryFiles onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load the branches.');
  expect(screen.queryByText('Loading branches…')).toBeNull();
  const reads = () => fetchMock.mock.calls.filter(([url]) => String(url) === '/api/repositories/acme/web/branches').length;
  expect(reads()).toBe(1);
  fail = false;
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('list', { name: 'Files in acme/web · main' })).toBeInTheDocument();
  expect(reads()).toBe(2);
});

it('reads worktrees and branches again when the panel comes back or Refresh is pressed, so branches made meanwhile show up', async () => {
  let worktrees = [worktree('aaaa1111')];
  let branches = ['main', 'topic-aaaa1111'];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const parsed = new URL(url, 'http://localhost');
    if (parsed.pathname === '/api/worktrees/mine') return json({ worktrees });
    if (parsed.pathname === '/api/repositories') return json({ repositories: [{ fullName: 'acme/web', defaultBranch: 'main' }] });
    if (parsed.pathname === '/api/repositories/acme/web/branches') return json({ branches });
    if (parsed.pathname.endsWith('/tree')) return json({ entries: [entry('README.md')], truncated: false });
    return json({}, 404);
  }));
  const view = render(<RepositoryFiles active onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  const branch = await screen.findByRole('combobox', { name: 'Branch' });
  await waitFor(async () => expect((await optionsOf(userEvent, branch)).labels).toEqual(['topic-aaaa1111 · worktree', 'main']));
  // An agent pushes a branch and starts a worktree while the person looks at something else.
  branches = ['main', 'topic-aaaa1111', 'feat/new'];
  worktrees = [worktree('aaaa1111'), worktree('bbbb2222', { branch: 'feat/new' })];
  view.rerender(<RepositoryFiles active={false} onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  view.rerender(<RepositoryFiles active onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  await waitFor(async () => expect((await optionsOf(userEvent, await screen.findByRole('combobox', { name: 'Branch' }))).labels).toEqual(['topic-aaaa1111 · worktree', 'feat/new · worktree', 'main']));
  branches = [...branches, 'late'];
  await userEvent.click(screen.getByRole('button', { name: 'Refresh files' }));
  await waitFor(async () => expect((await optionsOf(userEvent, await screen.findByRole('combobox', { name: 'Branch' }))).labels).toContain('late'));
});

it('shows a README as formatted text in the viewer, with the source behind Code', async () => {
  server({ file: { path: 'README.md', size: 24, text: '# Hello\n\nA **repo**.\n', sensitive: false } });
  const { container } = render(<FileViewer source={{ kind: 'repository', repository: 'acme/api', ref: 'dev' }} label="acme/api · dev" path="README.md" onBack={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('heading', { name: 'Hello' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Code' }));
  expect(container.querySelector('.file-content')).toHaveTextContent('# Hello');
});

it('renders image previews as images, not active markup or source text', async () => {
  server({ file: { kind: 'image', path: 'logo.svg', size: 100, mime: 'image/svg+xml', dataUrl: 'data:image/svg+xml;base64,PHN2Zy8+', sensitive: false } });
  render(<FileViewer source={{ kind: 'worktree', worktreeId: 'aaaa1111' }} label="acme/web" path="logo.svg" onBack={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('img', { name: 'logo.svg' })).toHaveAttribute('src', 'data:image/svg+xml;base64,PHN2Zy8+');
  expect(screen.queryByText(/lines ·/)).toBeNull();
});

it('reads a branch file from GitHub and closes with Close preview or Escape', async () => {
  const fetchMock = server();
  const onBack = vi.fn();
  const { rerender } = render(<FileViewer source={{ kind: 'repository', repository: 'acme/api', ref: 'dev' }} label="acme/api · dev" path="notes.txt" onBack={onBack} onSessionExpired={vi.fn()} />);
  expect(await screen.findByText('one')).toBeInTheDocument();
  expect(screen.getByText('2 lines · 30 bytes')).toBeInTheDocument();
  expect(called(fetchMock, '/api/repositories/acme/api/file?ref=dev&path=notes.txt')).toBe(true);
  await userEvent.click(screen.getByRole('button', { name: /Close preview/ }));
  expect(onBack).toHaveBeenCalledTimes(1);
  rerender(<FileViewer source={{ kind: 'worktree', worktreeId: 'aaaa1111' }} label="acme/web · topic" path=".env" onBack={onBack} onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/may hold credentials/)).toBeInTheDocument();
  await userEvent.keyboard('{Escape}');
  expect(onBack).toHaveBeenCalledTimes(2);
});
