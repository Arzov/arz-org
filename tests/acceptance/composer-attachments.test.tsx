// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { Composer } from '../../apps/web/src/Composer.tsx';
import { MessageAttachments } from '../../apps/web/src/MessageAttachments.tsx';
import { useChatAttachments } from '../../apps/web/src/useChatAttachments.ts';
import { json } from '../ui.ts';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const props = () => ({ body: '', onBody: vi.fn(), choice: { agentKey: 'ceo', harness: 'claude' as const, model: 'sonnet', effort: '' }, onChoice: vi.fn(), agents: [{ key: 'ceo', name: 'CEO', profiles: ['claude'] }], runtimes: [{ harness: 'claude' as const, name: 'Claude Code', installed: true, connected: true, models: [{ id: 'sonnet', label: 'Sonnet', efforts: [] }] }], running: false, sending: false, onSend: vi.fn(), placeholder: 'Message' });

it('acquires picker and clipboard files through the same handler, preserving ordinary text paste', async () => {
  const add = vi.fn();
  render(<Composer {...props()} onAddFiles={add} />);
  const file = new File(['image'], 'shot.png', { type: 'image/png' });
  await userEvent.upload(screen.getByLabelText('Attach files'), file);
  expect(add).toHaveBeenCalledWith([file]);
  fireEvent.paste(screen.getByLabelText('Message'), { clipboardData: { files: [file] } });
  expect(add).toHaveBeenCalledTimes(2);
  fireEvent.paste(screen.getByLabelText('Message'), { clipboardData: { files: [], getData: () => 'plain text' } });
  expect(add).toHaveBeenCalledTimes(2);
});

it('shows removable draft thumbnails and allows an attachment-only message', async () => {
  const remove = vi.fn(); const base = props();
  render(<Composer {...base} attachments={[{ clientId: 'draft', name: 'shot.png', size: 100, mime: 'image/png', previewUrl: 'data:image/png;base64,AAAA', status: 'ready' }]} onRemoveAttachment={remove} />);
  expect(screen.getByRole('img', { name: 'shot.png' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled();
  await userEvent.click(screen.getByRole('button', { name: 'Remove attachment shot.png' }));
  expect(remove).toHaveBeenCalledWith('draft');
});

it('blocks send while attachments are uploading and renders persisted image thumbnails beside message files', async () => {
  const base = props();
  const { unmount } = render(<Composer {...base} body="Read this" attachmentsBusy />);
  expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled(); unmount();
  vi.stubGlobal('fetch', vi.fn(async () => json({ kind: 'image', path: 'shot.png', size: 100, mime: 'image/png', dataUrl: 'data:image/png;base64,AAAA', sensitive: false })));
  render(<MessageAttachments attachments={[{ id: 'file', name: 'shot.png', size: 100, mime: 'image/png', previewKind: 'image' }]} onSessionExpired={vi.fn()} />);
  expect(await screen.findByRole('img', { name: 'shot.png' })).toHaveAttribute('src', 'data:image/png;base64,AAAA');
});

it.each([false, true])('defers staged cleanup during an in-flight send (accepted=%s)', async accepted => {
  const fetchMock = vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'POST' ? json({ attachment: { id: 'staged-file' } }, 201) : json({ removed: true }));
  vi.stubGlobal('fetch', fetchMock);
  const { result, unmount } = renderHook(() => useChatAttachments(vi.fn()));
  act(() => result.current.add([new File(['text'], 'notes.txt', { type: 'text/plain' })]));
  await waitFor(() => expect(result.current.items[0]?.status).toBe('ready'));
  await act(async () => { await result.current.upload(); });
  const release = result.current.holdForSend();
  unmount();
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  release(accepted);
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(!accepted);
});
