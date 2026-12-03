// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { TaskComments } from '../../apps/web/src/TaskComments.tsx';
import type { TaskComment } from '../../packages/domain/src/tasks.ts';
import { json, sent } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const organization = { id: 'org', key: 'AUR', name: 'Aurora' };
const user = { id: 'me', email: 'me@example.com', name: 'Me', role: 'collaborator' as const, instanceOwner: false, mustChangePassword: false, organization, organizations: [{ ...organization, role: 'collaborator' as const }] };
const comment = (id: string, authorId: string, body: string, extra: Partial<TaskComment> = {}): TaskComment => ({ id, taskId: 't1', author: { id: authorId, name: authorId === 'me' ? 'Me' : 'Ada' }, agentKey: null, body, createdAt: '2026-10-28T10:00:00Z', editedAt: null, ...extra });

it('shows the observations, lets the person write one, and edit or delete only their own', async () => {
  let list = [comment('c1', 'ada', 'Blocked on **design**', { agentKey: 'ceo' }), comment('c2', 'me', 'My note', { editedAt: '2026-10-28T11:00:00Z' })];
  const fetchMock = vi.fn(async (path: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (init?.method === 'POST') { const created = comment('c3', 'me', body.body.trim()); list = [...list, created]; return json({ comment: created }, 201); }
    if (init?.method === 'PATCH') { list = list.map(entry => entry.id === 'c2' ? { ...entry, body: body.body, editedAt: '2026-10-28T12:00:00Z' } : entry); return json({ comment: list[1] }); }
    if (init?.method === 'DELETE') { list = list.filter(entry => !path.endsWith(entry.id)); return json({ deleted: true }); }
    return json({ comments: list });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<TaskComments taskId="t1" user={user} readOnly={false} onSessionExpired={vi.fn()} />);
  const region = await screen.findByRole('region', { name: 'Comments' });
  const first = await within(region).findByRole('article', { name: 'Comment by Ada' });
  expect(first).toHaveTextContent('via ceo');
  expect(within(first).getByText('design').tagName).toBe('STRONG');
  expect(within(first).queryByRole('button', { name: 'Edit comment' })).toBeNull();
  expect(within(first).queryByRole('button', { name: 'Delete comment' })).toBeNull();
  const mine = within(region).getByRole('article', { name: 'Comment by Me' });
  expect(mine).toHaveTextContent('edited');
  const send = within(region).getByRole('button', { name: 'Comment' });
  expect(send).toBeDisabled();
  await userEvent.type(within(region).getByLabelText('Add a comment'), '  Ready for review  ');
  await userEvent.click(send);
  await waitFor(() => expect(within(region).getAllByRole('article')).toHaveLength(3));
  expect(sent(fetchMock, '/api/tasks/t1/comments')[0]).toEqual({ body: '  Ready for review  ' });
  expect(within(region).getByLabelText('Add a comment')).toHaveValue('');
  await userEvent.click(within(mine).getByRole('button', { name: 'Edit comment' }));
  const editor = within(mine).getByLabelText('Edit comment');
  await userEvent.clear(editor);
  await userEvent.type(editor, 'Updated note');
  await userEvent.click(within(mine).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(within(region).getAllByRole('article', { name: 'Comment by Me' })[0]).toHaveTextContent('Updated note'));
  expect(sent(fetchMock, '/api/tasks/t1/comments/c2', 'PATCH')[0]).toEqual({ body: 'Updated note' });
  await userEvent.click(within(within(region).getAllByRole('article', { name: 'Comment by Me' })[0]!).getByRole('button', { name: 'Edit comment' }));
  await userEvent.click(within(region).getByRole('button', { name: 'Cancel' }));
  await userEvent.click(within(within(region).getAllByRole('article', { name: 'Comment by Me' })[0]!).getByRole('button', { name: 'Delete comment' }));
  await waitFor(() => expect(within(region).getAllByRole('article')).toHaveLength(2));
});

it('lets an admin delete anyone\'s comment, and an archived task takes none', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ comments: [comment('c1', 'ada', 'Note')] })));
  render(<TaskComments taskId="t1" user={{ ...user, role: 'admin' }} readOnly onSessionExpired={vi.fn()} />);
  const item = await screen.findByRole('article', { name: 'Comment by Ada' });
  expect(within(item).getByRole('button', { name: 'Delete comment' })).toBeInTheDocument();
  expect(within(item).queryByRole('button', { name: 'Edit comment' })).toBeNull();
  expect(screen.queryByLabelText('Add a comment')).toBeNull();
  expect(screen.getByText('Restore the task to comment on it.')).toBeInTheDocument();
});

it('says when there is nothing yet, reports failures with a retry, and ends the session on 401', async () => {
  const expired = vi.fn();
  let mode: 'empty' | 'fail' | 'reject' | 'expired' = 'fail';
  vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => {
    if (init?.method === 'POST') return mode === 'expired' ? json({}, 401) : json({ error: 'Restore the task before commenting on it' }, 409);
    return mode === 'fail' ? json({ error: 'boom' }, 500) : json({ comments: mode === 'reject' ? 'nope' : [] });
  }));
  render(<TaskComments taskId="t1" user={user} readOnly={false} onSessionExpired={expired} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load comments.');
  mode = 'reject';
  await userEvent.click(screen.getByRole('button', { name: 'Retry comments' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load comments.');
  mode = 'empty';
  await userEvent.click(screen.getByRole('button', { name: 'Retry comments' }));
  expect(await screen.findByText('No comments yet.')).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('Add a comment'), 'Hi');
  await userEvent.click(screen.getByRole('button', { name: 'Comment' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Restore the task before commenting on it');
  mode = 'expired';
  await userEvent.click(screen.getByRole('button', { name: 'Comment' }));
  await waitFor(() => expect(expired).toHaveBeenCalled());
});

it('ends the session when the comments cannot be read for lack of a session, and explains a server failure on save', async () => {
  const expired = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => json({}, 401)));
  const first = render(<TaskComments taskId="t1" user={user} readOnly={false} onSessionExpired={expired} />);
  await waitFor(() => expect(expired).toHaveBeenCalled());
  first.unmount();
  vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => init?.method === 'DELETE' ? json({ error: 'database exploded' }, 500) : json({ comments: [comment('c1', 'me', 'Mine')] })));
  render(<TaskComments taskId="t1" user={user} readOnly={false} onSessionExpired={expired} />);
  const mine = await screen.findByRole('article', { name: 'Comment by Me' });
  await userEvent.click(within(mine).getByRole('button', { name: 'Delete comment' }));
  // A server failure never shows its internal message.
  expect(await screen.findByRole('alert')).toHaveTextContent('The service is temporarily unavailable');
  expect(screen.getByRole('article', { name: 'Comment by Me' })).toBeInTheDocument();
});
