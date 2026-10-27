import { TASK_STATUSES, TaskError, normalizeTaskLabels, validateTransition, type Department, type Task, type TaskConfirmation, type TaskStatus, type TaskPullRequest } from '../../../packages/domain/src/tasks';
import { ApiError, failureMessage, request, type User } from './api';

export { TASK_STATUSES, normalizeTaskLabels };
export type { Task, TaskEvent, TaskStatus, TaskPriority, CreateTaskInput, PatchTaskInput, TaskPullRequest } from '../../../packages/domain/src/tasks';

const repositoryPattern = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
export function isTaskPullRequest(value: unknown): value is TaskPullRequest {
  if (!value || typeof value !== 'object') return false;
  const ref = value as Record<string, unknown>;
  return typeof ref.repository === 'string' && repositoryPattern.exec(ref.repository)?.[0] === ref.repository
    && !['.', '..'].includes(ref.repository.split('/')[1]!)
    && typeof ref.number === 'number' && Number.isSafeInteger(ref.number) && ref.number > 0;
}

/** Resolve legacy short names only within the eligible registry, never by guessing an owner. */
export function resolveRepository(value: string, options: string[]): string | undefined {
  const key = value.toLowerCase();
  const matches = options.filter(option => (value.includes('/') ? option : option.split('/')[1])?.toLowerCase() === key);
  return matches.length === 1 ? matches[0] : undefined;
}

export function parsePullRequestUrl(value: string): TaskPullRequest | null {
  const match = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)\/pull\/([1-9][0-9]*)\/?$/.exec(value);
  if (!match || match[0] !== value) return null;
  const ref = { repository: match[1]!, number: Number(match[2]) };
  return isTaskPullRequest(ref) ? ref : null;
}

export const pullRequestKey = (ref: TaskPullRequest) => `${ref.repository.toLowerCase()}#${ref.number}`;
export const pullRequestUrl = (ref: TaskPullRequest) => `https://github.com/${ref.repository}/pull/${ref.number}`;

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
  if (task.labels !== undefined) {
    if (!Array.isArray(task.labels) || !task.labels.every(label => typeof label === 'string')) return false;
    try {
      if (JSON.stringify(normalizeTaskLabels(task.labels)) !== JSON.stringify(task.labels)) return false;
    } catch { return false; }
  }
  if (task.pullRequests !== undefined && (!Array.isArray(task.pullRequests) || task.pullRequests.length > 20
    || !task.pullRequests.every(isTaskPullRequest)
    || new Set(task.pullRequests.map(pullRequestKey)).size !== task.pullRequests.length)) return false;
  return ['id', 'identifier', 'title', 'description', 'projectKey', 'createdBy', 'createdAt', 'updatedAt'].every(key => typeof task[key] === 'string')
    && TASK_STATUSES.includes(task.status as TaskStatus)
    && ['low', 'medium', 'high', 'urgent'].includes(task.priority as string)
    && typeof task.version === 'number' && Number.isSafeInteger(task.version) && task.version >= 1
    && typeof task.type === 'string' && (task.department === null || typeof task.department === 'string')
    && (task.targetDate === null || typeof task.targetDate === 'string') && Array.isArray(task.repositories) && task.repositories.every(repository => typeof repository === 'string') && (task.resolution === null || typeof task.resolution === 'string');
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
