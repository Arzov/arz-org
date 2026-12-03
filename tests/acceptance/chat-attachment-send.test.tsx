// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { Chat } from '../../apps/web/src/Chat.tsx';
import { json } from '../ui.ts';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('retains screenshot and text after first-send failure and retries the same chat/upload/key', async () => {
  localStorage.clear();
  const fileId = '11111111-1111-4111-8111-111111111111';
  const at = new Date().toISOString();
  const session = { id: 'chat', agentKey: 'ceo', title: 'Image discussion', harness: 'claude', model: 'sonnet', effort: null, projectKey: null, createdAt: at, updatedAt: at };
  const attachment = { id: fileId, name: 'shot.png', size: 5, mime: 'image/png', previewKind: 'image' };
  let attempts = 0;
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    if (path === '/api/runtime/options') return json({ runtimes: [{ harness: 'claude', name: 'Claude Code', installed: true, connected: true, models: [{ id: 'sonnet', label: 'Sonnet', efforts: [] }] }] });
    if (path === '/api/chat/attachments') return json({ attachment }, 201);
    if (path === '/api/chat/sessions' && init?.method === 'POST') return json({ session }, 201);
    if (path === '/api/chat/sessions') return json({ sessions: [] });
    if (path.endsWith('/messages')) {
      if (++attempts === 1) return json({ error: 'Temporary failure' }, 503);
      return json({ thread: { session, messages: [{ id: 'message', role: 'user', body: 'Look at this', createdAt: at, attachments: [attachment] }], runs: [], activity: [] } }, 202);
    }
    if (path === '/api/chat/sessions/chat') return json({ session, messages: [{ id: 'message', role: 'user', body: 'Look at this', createdAt: at, attachments: [attachment] }], runs: [], activity: [] });
    if (path.endsWith('/preview')) return json({ kind: 'image', dataUrl: 'data:image/png;base64,AAAA' });
    return json({});
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<Chat catalog={{ organization: { key: 'AUR', name: 'Aurora' }, revision: 'test', projects: [], skills: [], agents: [{ key: 'ceo', name: 'CEO', profiles: ['claude'] }] }} onSessionExpired={vi.fn()} />);
  await waitFor(() => expect(screen.getByLabelText('Model')).toHaveTextContent('Sonnet'));
  await userEvent.type(screen.getByLabelText('Message'), 'Look at this');
  await userEvent.upload(screen.getByLabelText('Attach files'), new File(['image'], 'shot.png', { type: 'image/png' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled());
  await userEvent.click(screen.getByRole('button', { name: 'Send' }));
  await screen.findByRole('alert');
  expect(screen.getByLabelText('Message')).toHaveValue('Look at this');
  expect(screen.getByRole('img', { name: 'shot.png' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Send' }));
  await screen.findByRole('heading', { name: 'Image discussion' });
  expect(await screen.findByRole('img', { name: 'shot.png' })).toBeInTheDocument();
  const messages = fetchMock.mock.calls.filter(([path]) => path.endsWith('/messages')).map(([, init]) => JSON.parse(String(init?.body)));
  expect(messages).toHaveLength(2); expect(messages[0].clientMessageId).toBe(messages[1].clientMessageId);
  expect(messages[0].attachmentIds).toEqual([fileId]);
  expect(fetchMock.mock.calls.filter(([path]) => path === '/api/chat/attachments')).toHaveLength(1);
  expect(fetchMock.mock.calls.filter(([path, init]) => path === '/api/chat/sessions' && init?.method === 'POST')).toHaveLength(1);
});
