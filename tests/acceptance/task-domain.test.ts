import { describe, expect, it } from 'vitest';
import { TASK_STATUSES, validateTransition } from '../../packages/domain/src/tasks.ts';

describe('task workflow contract', () => {
  it('defines the seven agreed states', () => {
    expect(TASK_STATUSES).toEqual(['backlog', 'todo', 'in_progress', 'in_review', 'blocked', 'done', 'cancelled']);
  });
  it.each([
    ['backlog', 'todo'], ['todo', 'in_progress'], ['in_progress', 'in_review'],
    ['in_progress', 'blocked'], ['blocked', 'todo'], ['in_review', 'in_progress'],
  ] as const)('allows a normal collaborator transition %s → %s', (from, to) => {
    expect(() => validateTransition({ from, to, role: 'collaborator' })).not.toThrow();
  });
  it('requires explicit admin acceptance, cancellation and reopening', () => {
    expect(() => validateTransition({ from: 'in_review', to: 'done', role: 'collaborator', confirmation: 'accept' })).toThrow();
    expect(() => validateTransition({ from: 'in_review', to: 'done', role: 'admin' })).toThrow();
    expect(() => validateTransition({ from: 'in_review', to: 'done', role: 'admin', confirmation: 'accept', resolution: 'Done' })).not.toThrow();
    expect(() => validateTransition({ from: 'todo', to: 'cancelled', role: 'admin', confirmation: 'cancel', resolution: 'Dropped' })).not.toThrow();
    expect(() => validateTransition({ from: 'done', to: 'todo', role: 'admin', confirmation: 'reopen' })).not.toThrow();
    expect(() => validateTransition({ from: 'cancelled', to: 'todo', role: 'admin', confirmation: 'reopen' })).not.toThrow();
  });
  it('rejects skipping review or changing an unchanged status', () => {
    expect(() => validateTransition({ from: 'backlog', to: 'done', role: 'admin', confirmation: 'accept' })).toThrow();
    expect(() => validateTransition({ from: 'todo', to: 'todo', role: 'admin' })).toThrow();
  });
});
