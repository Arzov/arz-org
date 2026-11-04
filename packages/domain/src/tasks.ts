export const TASK_STATUSES = ['backlog', 'todo', 'in_progress', 'in_review', 'blocked', 'done', 'cancelled'] as const;
export type TaskStatus = typeof TASK_STATUSES[number];
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskConfirmation = 'accept' | 'cancel' | 'reopen';
/** `agentKey` marks an agent acting on behalf of the authenticated human. */
/** `role` is the person's role in `organizationId`, the organization the request acts in. `agentKey` marks an agent acting for them. */
export interface TaskActor { id: string; role: 'admin' | 'collaborator'; organizationId: string; agentKey?: string }

export interface TaskPullRequest { repository: string; number: number }

export interface Task {
  id: string;
  identifier: string;
  title: string;
  description: string;
  projectKey: string;
  priority: TaskPriority;
  /** The one person responsible for the task (at most one, so work is not duplicated), or null. */
  assigneeId: string | null;
  assignee: { id: string; name: string } | null;
  /** ISO calendar date `YYYY-MM-DD`. */
  targetDate: string | null;
  /** Registered full GitHub identities; historical short names remain readable. */
  repositories: string[];
  /** Optional only for legacy transport fixtures; persistence always returns arrays. */
  labels?: string[];
  pullRequests?: TaskPullRequest[];
  /** Closing comment recorded when the task is accepted or cancelled. */
  resolution: string | null;
  /** ISO timestamp when archived; archived tasks are hidden by default and read-only until restored. */
  archivedAt: string | null;
  status: TaskStatus;
  version: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

/** An observation written on a task. Comments never change the task or its version. */
export interface TaskComment {
  id: string;
  taskId: string;
  author: { id: string; name: string };
  /** Set when an agent wrote it on behalf of the author. */
  agentKey: string | null;
  body: string;
  createdAt: string;
  editedAt: string | null;
}
export const COMMENT_MAX_LENGTH = 10_000;

export interface TaskEvent {
  id: string;
  taskId: string;
  actorId: string;
  action: 'created' | 'updated' | 'transitioned';
  fromStatus: TaskStatus | null;
  toStatus: TaskStatus;
  version: number;
  note: string | null;
  /** Set when an agent acted on behalf of the actor. */
  agentKey: string | null;
  createdAt: string;
}

export interface CreateTaskInput {
  title: string;
  projectKey: string;
  description?: string;
  priority?: TaskPriority;
  assigneeId?: string | null;
  targetDate?: string | null;
  repositories?: string[];
  labels?: string[];
  pullRequests?: TaskPullRequest[];
  /** Server-side only: proposals that need administrator approval start in review; direct admin changes are recorded done. */
  status?: 'backlog' | 'in_review' | 'done';
  /** Server-side only, with `status: 'done'`. */
  resolution?: string;
}

export interface PatchTaskInput {
  version: number;
  title?: string;
  description?: string;
  priority?: TaskPriority;
  assigneeId?: string | null;
  targetDate?: string | null;
  repositories?: string[];
  labels?: string[];
  pullRequests?: TaskPullRequest[];
  status?: TaskStatus;
  confirmation?: TaskConfirmation;
  resolution?: string;
}

export interface TaskQuery {
  projectKey?: string;
  search?: string;
  status?: TaskStatus;
  /** A person's id, or `none` for tasks nobody is responsible for. */
  assigneeId?: string;
  label?: string;
  /** `true` lists only archived tasks; otherwise archived tasks are excluded. */
  archived?: boolean;
  limit: number;
  offset: number;
}

export class TaskError extends Error {
  constructor(readonly statusCode: 400 | 403 | 404 | 409, message: string) {
    super(message);
    this.name = 'TaskError';
  }
}

export function normalizeTaskLabels(labels: string[]): string[] {
  if (!Array.isArray(labels) || labels.length > 20) throw new TaskError(400, 'At most 20 labels are allowed');
  const normalized = Array.from(labels, (label) => {
    if (typeof label !== 'string' || /[\p{Cc}\p{Cf}]/u.test(label)) throw new TaskError(400, 'Invalid label');
    const value = label.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
    if (!value.length || value.length > 40) throw new TaskError(400, 'Labels must contain 1–40 characters');
    return value;
  });
  return [...new Set(normalized)];
}

/** Resolve only registered identities; never bind a legacy short name to a global owner. */
export function resolveTaskRepository(name: string, registered: readonly string[]): string | undefined {
  if (typeof name !== 'string') return undefined;
  const full = name.includes('/');
  if (!(full ? /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/ : /^[A-Za-z0-9._-]{1,100}$/).test(name)
    || ['.', '..'].includes(name.split('/').at(-1)!)) return undefined;
  const matches = registered.filter((repository) => (full ? repository : repository.split('/')[1])?.toLowerCase() === name.toLowerCase());
  return matches.length === 1 ? matches[0] : undefined;
}

const destinations: Record<TaskStatus, readonly TaskStatus[]> = {
  backlog: ['todo', 'cancelled'],
  todo: ['backlog', 'in_progress', 'blocked', 'cancelled'],
  in_progress: ['todo', 'in_review', 'blocked', 'cancelled'],
  in_review: ['in_progress', 'blocked', 'done', 'cancelled'],
  blocked: ['todo', 'in_progress', 'cancelled'],
  done: ['todo'],
  cancelled: ['todo'],
};

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export const closesTask = (status: TaskStatus) => status === 'done' || status === 'cancelled';

/**
 * Anyone manages tasks the same way: the transition must exist, closing, cancelling and reopening need an explicit
 * confirmation, and closing needs a resolution. Who may do it is not a rule of the product.
 */
export function validateTransition(input: {
  from: TaskStatus; to: TaskStatus; confirmation?: TaskConfirmation; resolution?: string;
}): void {
  // Done is reachable from any open status.
  const directClose = input.to === 'done' && !closesTask(input.from);
  if (!directClose && !destinations[input.from]?.includes(input.to)) throw new TaskError(400, 'Invalid status transition');
  const required = input.to === 'done' ? 'accept' : input.to === 'cancelled' ? 'cancel'
    : input.from === 'done' || input.from === 'cancelled' ? 'reopen' : undefined;
  if (required && input.confirmation !== required) throw new TaskError(403, 'Explicit confirmation required');
  if (closesTask(input.to) && !input.resolution?.trim()) {
    throw new TaskError(400, 'A resolution comment is required to close or cancel a task');
  }
}
