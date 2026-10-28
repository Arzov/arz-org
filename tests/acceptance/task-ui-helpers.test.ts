import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../apps/web/src/api.ts';
import { dragTransition, isTask, requiredConfirmation, statusChoices, taskFailure, taskRecord, type Task } from '../../apps/web/src/tasks.ts';

const task: Task = { id: 'id', identifier: 'ARZ-1', title: 'Synthetic', description: '', projectKey: 'ARZ', status: 'todo', priority: 'medium', assigneeId: null, assignee: null, targetDate: null, repositories: [], resolution: null, archivedAt: null, version: 1, createdBy: 'actor', createdAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' };
afterEach(() => vi.unstubAllGlobals());

describe('task presentation boundary', () => {
  it('validates DTOs without accepting partial, invalid status or unsafe versions', () => {
    expect(isTask(task)).toBe(true);
    for (const invalid of [null, 'task', {}, { ...task, title: 1 }, { ...task, repositories: 'x' }, { ...task, status: 'unknown' }, { ...task, priority: 'unknown' }, { ...task, version: 0 }, { ...task, version: 1.5 }, { ...task, version: '1' }]) expect(isTask(invalid)).toBe(false);
  });
  it('prepares exact terminal confirmations and distinguishes drag outcomes', () => {
    expect(requiredConfirmation('todo', 'todo')).toBeUndefined();
    expect(requiredConfirmation('todo', 'in_progress')).toBeUndefined();
    expect(requiredConfirmation('in_review', 'done')).toBe('accept');
    expect(requiredConfirmation('todo', 'cancelled')).toBe('cancel');
    expect(requiredConfirmation('done', 'todo')).toBe('reopen');
    expect(requiredConfirmation('cancelled', 'todo')).toBe('reopen');
    expect(dragTransition(task, 'todo', 'admin')).toBe('unchanged');
    expect(dragTransition(task, 'in_progress', 'collaborator')).toBe('move');
    expect(dragTransition(task, 'done', 'admin')).toBe('confirmation');
    expect(dragTransition(task, 'done', 'collaborator')).toBe('invalid');
    expect(dragTransition(task, 'cancelled', 'admin')).toBe('confirmation');
    expect(statusChoices({ ...task, status: 'in_review' }, 'admin')).toContain('done');
    expect(statusChoices({ ...task, status: 'in_review' }, 'collaborator')).not.toContain('done');
    expect(statusChoices({ ...task, status: 'in_progress' }, 'admin')).toContain('done');
    expect(statusChoices({ ...task, status: 'in_progress' }, 'collaborator')).toEqual(['todo', 'in_progress', 'in_review', 'blocked']);
  });
  it.each([400, 403, 404, 409, 429, 500])('maps HTTP %s to a non-sensitive actionable error', (status) => {
    const message = taskFailure(new ApiError(status), 'fallback');
    expect(message).not.toBe('fallback');
    expect(message).not.toContain('password');
  });
  it('preserves fallback and rejects malformed successful task responses', async () => {
    expect(taskFailure(new Error('private detail'), 'fallback')).toBe('fallback');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"task":{}}', { status: 200 })));
    await expect(taskRecord('/api/tasks/id')).rejects.toThrow('Invalid task response');
  });
});
