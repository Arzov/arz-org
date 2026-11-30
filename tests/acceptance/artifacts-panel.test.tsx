// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { ArtifactsPanel } from '../../apps/web/src/ArtifactsPanel.tsx';
import { json } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const projects = [{ key: 'STG', name: 'Streeling' }];
const artifact = (extra: object = {}) => ({ id: 'file-a', projectKey: null, originSessionId: null, name: 'brief.txt', source: 'upload', size: 12, mime: 'text/plain', sha256: 'a'.repeat(64), runId: null, createdAt: new Date().toISOString(), ...extra });

it('orders artifacts newest first even when the response is oldest first', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ artifacts: [artifact({ name: 'old.txt', createdAt: '2026-11-01T10:00:00Z' }), artifact({ id: 'new', name: 'new.txt', createdAt: '2026-11-03T10:00:00Z' })] })));
  render(<ArtifactsPanel projects={projects} onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  await screen.findByText('new.txt');
  expect(screen.getAllByRole('listitem').map(row => row.querySelector('.artifact-name')?.textContent)).toEqual(['new.txt', 'old.txt']);
});

it('lists global uploads and generated deliverables without needing a chat', async () => {
  const fetchMock = vi.fn(async (_path: string) => json({ artifacts: [artifact(), artifact({ id: 'file-b', source: 'generated', name: 'report.html' })] }));
  vi.stubGlobal('fetch', fetchMock);
  render(<ArtifactsPanel projects={projects} onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(await screen.findByText('brief.txt')).toBeInTheDocument();
  expect(screen.getByText('Uploaded')).toBeInTheDocument();
  expect(screen.getByText('Generated')).toBeInTheDocument();
  expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/artifacts?all=true');
  expect(screen.queryByRole('combobox', { name: 'Artifact scope' })).toBeNull();
});

it('uploads globally without creating a chat and checks file size before reading', async () => {
  const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'POST' ? json({ artifact: artifact() }, 201) : json({ artifacts: [] }));
  vi.stubGlobal('fetch', fetchMock);
  render(<ArtifactsPanel projects={projects} onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  await userEvent.upload(screen.getByLabelText('Upload files'), new File(['facts'], 'brief.txt'));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/artifacts', expect.objectContaining({ method: 'POST', body: JSON.stringify({ name: 'brief.txt', base64: 'ZmFjdHM=', projectKey: null }) })));
  await waitFor(() => expect(screen.getByLabelText('Upload files')).toBeEnabled());
  await userEvent.upload(screen.getByLabelText('Upload files'), new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'large.bin'));
  expect(await screen.findByRole('alert')).toHaveTextContent(/10/);
  expect(fetchMock.mock.calls.some(([path]) => path.includes('/chat/'))).toBe(false);
});

it('searches name, project and extension below uploads without a separate project filter', async () => {
  const fetchMock = vi.fn(async () => json({ artifacts: [artifact(), artifact({ id: 'stg-file', name: 'mockup.html', projectKey: 'STG' })] }));
  vi.stubGlobal('fetch', fetchMock);
  render(<ArtifactsPanel projects={projects} onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(await screen.findByText('brief.txt')).toBeInTheDocument();
  expect(screen.getByText('mockup.html')).toBeInTheDocument();
  await userEvent.type(screen.getByRole('searchbox', { name: 'Search artifacts' }), 'mockup');
  expect(screen.queryByText('brief.txt')).toBeNull();
  await userEvent.clear(screen.getByRole('searchbox', { name: 'Search artifacts' }));
  await userEvent.type(screen.getByRole('searchbox', { name: 'Search artifacts' }), 'Streeling html');
  expect(screen.queryByText('brief.txt')).toBeNull();
  expect(screen.getByText('mockup.html')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Filter projects' })).toBeNull();
  expect(screen.getByLabelText('Upload files').compareDocumentPosition(screen.getByRole('searchbox', { name: 'Search artifacts' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('requires confirmation before deleting an artifact and removes it from the list', async () => {
  const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'DELETE' ? json({ removed: true }) : json({ artifacts: [artifact()] }));
  vi.stubGlobal('fetch', fetchMock);
  render(<ArtifactsPanel projects={projects} onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Delete brief.txt' }));
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  const modal = screen.getByRole('dialog');
  expect(modal).toHaveTextContent(/cannot be undone/i);
  await userEvent.click(within(modal).getByRole('button', { name: 'Delete artifact' }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/artifacts/file-a', expect.objectContaining({ method: 'DELETE', body: JSON.stringify({ confirmation: 'delete' }) })));
  await waitFor(() => expect(screen.queryByText('brief.txt')).toBeNull());
});

it('reassigns scope explicitly and opens visible content in the main viewer', async () => {
  const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'PATCH' ? json({ artifact: artifact({ projectKey: 'STG' }) }) : json({ artifacts: [artifact()] }));
  vi.stubGlobal('fetch', fetchMock);
  const onOpen = vi.fn();
  render(<ArtifactsPanel projects={projects} onOpen={onOpen} onSessionExpired={vi.fn()} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Preview brief.txt' }));
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'file-a', name: 'brief.txt' }));
  await userEvent.click(screen.getByRole('button', { name: 'Change project for brief.txt' }));
  await userEvent.click(screen.getByRole('combobox', { name: 'Project for brief.txt' }));
  await userEvent.click(screen.getByRole('option', { name: 'Streeling' }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/artifacts/file-a', expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ projectKey: 'STG' }) })));
});

it('shows only an artifact selected from a chat link, with a way back to all files', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ artifacts: [artifact(), artifact({ id: 'other', name: 'other.txt', projectKey: 'STG' })] })));
  render(<ArtifactsPanel projects={projects} focusArtifact={{ id: 'file-a', version: 1 }} onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  expect(await screen.findByText('brief.txt')).toBeInTheDocument();
  expect(screen.queryByText('other.txt')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Show all artifacts' }));
  expect(screen.getByText('other.txt')).toBeInTheDocument();
});

it('pins an artifact from its menu, lists pinned ones first and filters to them', async () => {
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => path.endsWith('/pin')
    ? json({ artifact: artifact({ id: 'old', name: 'old.txt', createdAt: '2026-11-01T10:00:00Z', pinnedAt: JSON.parse(String(init?.body)).pinned ? '2026-11-29T10:00:00Z' : null }) })
    : json({ artifacts: [artifact({ id: 'old', name: 'old.txt', createdAt: '2026-11-01T10:00:00Z' }), artifact({ id: 'new', name: 'new.txt', createdAt: '2026-11-03T10:00:00Z' })] }));
  vi.stubGlobal('fetch', fetchMock);
  render(<ArtifactsPanel projects={projects} onOpen={vi.fn()} onSessionExpired={vi.fn()} />);
  await screen.findByText('new.txt');
  const names = () => screen.getAllByRole('listitem').map(row => row.querySelector('.artifact-name')?.textContent);
  expect(names()).toEqual(['new.txt', 'old.txt']);
  await userEvent.click(screen.getByRole('button', { name: 'Actions for old.txt' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Pin' }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/artifacts/old/pin', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ pinned: true }) })));
  await waitFor(() => expect(names()).toEqual(['old.txt', 'new.txt']));
  expect(screen.getByRole('img', { name: 'Pinned' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Pinned' }));
  expect(names()).toEqual(['old.txt']);
  await userEvent.click(screen.getByRole('button', { name: 'Actions for old.txt' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Unpin' }));
  expect(await screen.findByText(/No pinned artifacts yet/)).toBeInTheDocument();
});
