// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { DriveFiles, DriveViewer, type DriveFile } from '../../apps/web/src/DriveFiles.tsx';
import { json } from '../ui.ts';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const can = { rename: true, trash: true, download: true, addChildren: true };
const folder = (id: string, name: string): DriveFile => ({ id, name, mimeType: 'application/vnd.google-apps.folder', kind: 'folder', size: null, modifiedTime: null, webViewLink: `https://drive.google.com/${id}`, driveId: null, google: false, can });
const doc = (id: string, name: string, extra: Partial<DriveFile> = {}): DriveFile => ({ id, name, mimeType: 'text/plain', kind: 'file', size: 2048, modifiedTime: '2026-11-01T10:00:00Z', webViewLink: `https://drive.google.com/${id}`, driveId: null, google: false, can, ...extra });

function server(options: { status?: object; listing?: (query: URLSearchParams) => DriveFile[]; drives?: { id: string; name: string }[] } = {}) {
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    const url = new URL(path, 'http://localhost');
    const method = init?.method ?? 'GET';
    if (url.pathname === '/api/connections/google-drive') return json(options.status ?? { configured: true, connected: true, needsReconnect: false, account: 'ada@company.example' });
    if (url.pathname === '/api/google-drive/drives') return json({ drives: options.drives ?? [{ id: 'team-drive-1', name: 'Team' }] });
    if (url.pathname === '/api/google-drive/files' && method === 'GET') return json({ files: (options.listing ?? (() => [folder('plans1', 'Plans'), doc('notes1', 'notes.txt')]))(url.searchParams), nextPageToken: null });
    if (url.pathname.endsWith('/import')) return json({ artifact: { name: 'notes.txt' } }, 201);
    if (url.pathname.endsWith('/trash')) return json({ trashed: true });
    if (url.pathname === '/api/google-drive/folders') return json({ file: folder('new1', 'Ideas') }, 201);
    if (url.pathname === '/api/google-drive/files' && method === 'POST') return json({ file: doc('up1', 'a.txt') }, 201);
    if (method === 'PATCH') return json({ file: doc('notes1', JSON.parse(String(init?.body)).name) });
    return json({}, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
const calls = (mock: ReturnType<typeof server>, pathname: string, method?: string) => mock.mock.calls.filter(([path, init]) => new URL(String(path), 'http://localhost').pathname === pathname && ((init as RequestInit | undefined)?.method ?? 'GET') === (method ?? 'GET'));

it('says what to do first when Drive is not set up or not connected, and reads nothing until it is shown', async () => {
  const mock = server({ status: { configured: false, connected: false } });
  const view = render(<DriveFiles active={false} onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(mock).not.toHaveBeenCalled();
  view.rerender(<DriveFiles active onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/not set up for this organization yet/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Connectors' })).toHaveAttribute('href', '#connectors');
  cleanup();
  server({ status: { configured: true, connected: false, needsReconnect: false } });
  render(<DriveFiles onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(await screen.findByText(/Connect your Google account/)).toBeInTheDocument();
});

it('lists My Drive, opens folders with a path back, switches to a shared drive and searches', async () => {
  const mock = server({ listing: query => query.get('search') ? [doc('hit1', 'budget.txt')] : query.get('parent') === 'plans1' ? [doc('plan1', 'q4.txt')] : [folder('plans1', 'Plans'), doc('notes1', 'notes.txt')] });
  const onOpen = vi.fn();
  render(<DriveFiles onOpen={onOpen} onSessionExpired={vi.fn()} />);
  const list = await screen.findByRole('list', { name: 'Files in My Drive' });
  expect(within(list).getAllByRole('listitem').map(item => item.textContent)).toEqual([expect.stringContaining('Plans'), expect.stringContaining('notes.txt')]);
  expect(calls(mock, '/api/google-drive/files')[0]![0]).toBe('/api/google-drive/files?parent=root');
  await userEvent.click(within(list).getByTitle('notes.txt'));
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'notes1', name: 'notes.txt' }));

  await userEvent.click(within(list).getByTitle('Plans'));
  expect(await screen.findByRole('list', { name: 'Files in Plans' })).toBeInTheDocument();
  expect(screen.getByRole('navigation', { name: 'Folder path' })).toHaveTextContent('My DrivePlans');
  expect(calls(mock, '/api/google-drive/files').at(-1)![0]).toBe('/api/google-drive/files?parent=plans1');
  await userEvent.click(screen.getByRole('button', { name: 'My Drive' }));
  expect(await screen.findByRole('list', { name: 'Files in My Drive' })).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Drive' }));
  await userEvent.click(await screen.findByRole('option', { name: 'Team' }));
  await waitFor(() => expect(calls(mock, '/api/google-drive/files').at(-1)![0]).toBe('/api/google-drive/files?parent=team-drive-1&driveId=team-drive-1'));

  await userEvent.type(screen.getByLabelText('Search Google Drive'), 'budget{Enter}');
  expect(await screen.findByRole('list', { name: 'Search results' })).toBeInTheDocument();
  expect(calls(mock, '/api/google-drive/files').at(-1)![0]).toBe('/api/google-drive/files?search=budget');
  await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
  expect(await screen.findByRole('list', { name: 'Files in Team' })).toBeInTheDocument();
});

it('creates a folder, renames, saves a copy to Artifacts and moves to the trash only after asking', async () => {
  const mock = server();
  render(<DriveFiles onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  await screen.findByRole('list', { name: 'Files in My Drive' });
  await userEvent.click(screen.getByRole('button', { name: 'New folder' }));
  await userEvent.type(screen.getByLabelText('Folder name'), 'Ideas');
  await userEvent.click(screen.getByRole('button', { name: 'Create' }));
  await waitFor(() => expect(calls(mock, '/api/google-drive/folders', 'POST')).toHaveLength(1));
  expect(JSON.parse(String((calls(mock, '/api/google-drive/folders', 'POST')[0]![1] as RequestInit).body))).toEqual({ parent: 'root', name: 'Ideas' });

  await userEvent.click(screen.getByRole('button', { name: 'Actions for notes.txt' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Save to Artifacts' }));
  expect(await screen.findByText('Saved to Artifacts as notes.txt.')).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: 'Actions for notes.txt' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }));
  const input = screen.getByLabelText('New name');
  await userEvent.clear(input); await userEvent.type(input, 'renamed.txt');
  await userEvent.click(screen.getByRole('button', { name: 'Rename' }));
  await waitFor(() => expect(calls(mock, '/api/google-drive/files/notes1', 'PATCH')).toHaveLength(1));

  await userEvent.click(screen.getByRole('button', { name: 'Actions for notes.txt' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Move to trash' }));
  expect(calls(mock, '/api/google-drive/files/notes1/trash', 'POST')).toHaveLength(0);
  const confirm = screen.getByRole('alertdialog', { name: /Move notes\.txt to the trash/ });
  await userEvent.click(within(confirm).getByRole('button', { name: 'Move to trash' }));
  expect(await screen.findByText('notes.txt is in the Google Drive trash.')).toBeInTheDocument();
});

it('shows a Drive file in the preview panel with Preview, Code and Open, and Download and Save to Artifacts in the menu', async () => {
  const fetchMock = vi.fn(async (path: string) => path === '/api/google-drive/files/notes1/preview' ? json({ kind: 'text', path: 'notes.txt', size: 5, text: 'hello', sensitive: false })
    : path === '/api/google-drive/files/notes1/import' ? json({ artifact: { name: 'notes.txt' } }, 201) : json({}, 404));
  vi.stubGlobal('fetch', fetchMock);
  const onBack = vi.fn();
  render(<DriveViewer file={doc('notes1', 'notes.txt')} onBack={onBack} onSessionExpired={vi.fn()} />);
  expect(await screen.findByText('hello')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
  expect(await screen.findByRole('menuitem', { name: 'Download' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('menuitem', { name: 'Save to Artifacts' }));
  expect(await screen.findByText('Saved to Artifacts as notes.txt.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Close preview' }));
  expect(onBack).toHaveBeenCalled();
});
