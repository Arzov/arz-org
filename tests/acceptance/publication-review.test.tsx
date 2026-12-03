// @vitest-environment jsdom
import React from 'react';
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TaskDetails } from '../../apps/web/src/TaskForms.tsx';
import type { Task } from '../../packages/domain/src/tasks.ts';
import { json } from '../ui.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it.each([3, null])('shows exact submitted files for target version %s in task details', async (targetVersion) => {
  const task: Task = { id: 'review-task', identifier: 'ORG-12', projectKey: 'ORG', title: 'Publish skill reviewable', description: 'Review the proposed files.', priority: 'medium', assigneeId: null, assignee: null, targetDate: null, repositories: [], resolution: null, archivedAt: null, status: 'in_review', version: 1, createdBy: 'member', createdAt: '2026-10-27T00:00:00Z', updatedAt: '2026-10-27T00:00:00Z' };
  const publication = { name: 'reviewable', description: 'Submitted description.', sourceVersion: 2, targetVersion, status: 'pending', files: { 'SKILL.md': '# Submitted guide\n\nReview these exact rules.', 'references/checklist.md': 'Immutable submitted checklist.' } };
  const organization = { id: 'org-aurora', key: 'AUR', name: 'Aurora' };
  const user = { id: 'admin', email: 'admin@example.com', role: 'admin' as const, mustChangePassword: false, name: 'Synthetic Admin', instanceOwner: false, organization, organizations: [{ ...organization, role: 'admin' as const }] };
  vi.stubGlobal('fetch', vi.fn(async (path: string) => path.includes('/events') ? json({ events: [] }) : path.includes('pull-requests') ? json({ pullRequests: {}, inaccessible: [] }) : json({ task, publication })));
  render(<TaskDetails initialTask={task} catalog={{ organization, revision: 'r', projects: [{ key: 'ORG', name: 'Organization', acronym: 'ORG', repositories: [] }], agents: [], skills: [] }} user={user} onClose={vi.fn()} onSaved={vi.fn()} onSessionExpired={vi.fn()} />);
  const snapshot = await screen.findByRole('region', { name: 'Submitted skill version' });
  expect(within(snapshot).getByText('Submitted description.')).toBeInTheDocument();
  expect(snapshot).toHaveTextContent(/source.*2/i);
  expect(snapshot).toHaveTextContent(targetVersion === null ? /New organization skill/ : /target.*3/i);
  expect(snapshot).toHaveTextContent('Review these exact rules.');
  expect(snapshot).toHaveTextContent('references/checklist.md');
  expect(snapshot).toHaveTextContent('Immutable submitted checklist.');
  expect(snapshot).toHaveTextContent(/approves or rejects it in Skills/);
});
