import { TASK_STATUSES, TaskError, validateTransition, type Department, type Task, type TaskConfirmation, type TaskStatus } from '../../../packages/domain/src/tasks';
import { ApiError, failureMessage, request, type User } from './api';

export { TASK_STATUSES };
export type { Task, TaskEvent, TaskStatus, TaskPriority, CreateTaskInput, PatchTaskInput } from '../../../packages/domain/src/tasks';

export const departmentNames: Record<Department, string> = { str: 'Strategy', tch: 'Technology', grw: 'Growth', dsn: 'Design', lgl: 'Legal', fin: 'Finance' };

export const statusNames: Record<TaskStatus, string> = {
  backlog: 'Backlog', todo: 'Todo', in_progress: 'In progress', in_review: 'In review', blocked: 'Blocked', done: 'Done', cancelled: 'Cancelled',
};

export function requiredConfirmation(from: TaskStatus, to: TaskStatus): TaskConfirmation | undefined {
  if (from === to) return undefined;
  return to === 'done' ? 'accept' : to === 'cancelled' ? 'cancel' : from === 'done' || from === 'cancelled' ? 'reopen' : undefined;
}

export function statusChoices(task: Task, role: User['role']) {
  return TASK_STATUSES.filter(to => {
    if (to === task.status) return true;
    // The details form collects the resolution comment, so only transition and authority rules decide availability.
    try { validateTransition({ from: task.status, to, role, confirmation: requiredConfirmation(task.status, to), resolution: 'provided in form' }); return true; }
    catch { return false; }
  });
}

export function dragTransition(task: Task, to: TaskStatus, role: User['role']): 'unchanged' | 'move' | 'confirmation' | 'invalid' {
  if (task.status === to) return 'unchanged';
  try {
    // Dragging never supplies a terminal confirmation, even for administrators.
    validateTransition({ from: task.status, to, role });
    return 'move';
  } catch (error) {
    if (error instanceof TaskError && error.statusCode === 403) return 'confirmation';
    return 'invalid';
  }
}

export async function taskJson<T>(path: string, body?: object, signal?: AbortSignal, method?: 'PATCH'): Promise<T> {
  return (await request(path, body, signal, method)).json() as Promise<T>;
}

export function isTask(value: unknown): value is Task {
  if (!value || typeof value !== 'object') return false;
  const task = value as Record<string, unknown>;
  return ['id', 'identifier', 'title', 'description', 'projectKey', 'createdBy', 'createdAt', 'updatedAt'].every(key => typeof task[key] === 'string')
    && TASK_STATUSES.includes(task.status as TaskStatus)
    && ['low', 'medium', 'high', 'urgent'].includes(task.priority as string)
    && typeof task.version === 'number' && Number.isSafeInteger(task.version) && task.version >= 1
    && typeof task.type === 'string' && (task.department === null || typeof task.department === 'string')
    && (task.targetDate === null || typeof task.targetDate === 'string') && Array.isArray(task.repositories) && (task.resolution === null || typeof task.resolution === 'string');
}

export async function taskRecord(path: string, body?: object, signal?: AbortSignal, method?: 'PATCH'): Promise<Task> {
  const data = await taskJson<{ task: unknown }>(path, body, signal, method);
  if (!isTask(data.task)) throw new Error('Invalid task response');
  return data.task;
}

export function taskFailure(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    if (error.status === 409) return 'This task changed since you opened it. Reload the task before saving again; your changes have not been saved.';
    if (error.status === 403) return 'You do not have permission for this change. Terminal changes require an administrator and exact confirmation.';
    if (error.status === 400) return 'The server rejected this change. Check the fields and allowed status transition, then reload if needed.';
    if (error.status === 404) return 'This task is no longer available. Reload tasks to see the current collection.';
  }
  return failureMessage(error, fallback);
}
