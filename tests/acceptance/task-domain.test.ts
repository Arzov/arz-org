import { describe, expect, it } from 'vitest';
import { TASK_STATUSES, validateTransition } from '../../packages/domain/src/tasks.ts';

describe('task workflow contract', () => {
  it('defines the seven agreed states', () => {
    expect(TASK_STATUSES).toEqual(['backlog', 'todo', 'in_progress', 'in_review', 'blocked', 'done', 'cancelled']);
  });
  it.each([
    ['backlog', 'todo'], ['todo', 'in_progress'], ['in_progress', 'in_review'],
    ['in_progress', 'blocked'], ['blocked', 'todo'], ['in_review', 'in_progress'],
  ] as const)('allows the ordinary transition %s → %s', (from, to) => {
    expect(() => validateTransition({ from, to })).not.toThrow();
  });
  it('requires an explicit confirmation to accept, cancel and reopen, whoever does it', () => {
    expect(() => validateTransition({ from: 'in_review', to: 'done', confirmation: 'accept' })).toThrow('resolution');
    expect(() => validateTransition({ from: 'in_review', to: 'done' })).toThrow('Explicit confirmation required');
    expect(() => validateTransition({ from: 'in_review', to: 'done', confirmation: 'accept', resolution: 'Done' })).not.toThrow();
    expect(() => validateTransition({ from: 'todo', to: 'cancelled', confirmation: 'cancel', resolution: 'Dropped' })).not.toThrow();
    expect(() => validateTransition({ from: 'done', to: 'todo', confirmation: 'reopen' })).not.toThrow();
    expect(() => validateTransition({ from: 'cancelled', to: 'todo', confirmation: 'reopen' })).not.toThrow();
  });
  it('lets a task be closed from any open status, and rejects an unchanged status', () => {
    expect(() => validateTransition({ from: 'backlog', to: 'done', confirmation: 'accept', resolution: 'Done early' })).not.toThrow();
    expect(() => validateTransition({ from: 'todo', to: 'todo' })).toThrow();
  });
});
