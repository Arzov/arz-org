export const TASK_STATUSES = ['backlog', 'todo', 'in_progress', 'in_review', 'blocked', 'done', 'cancelled'] as const;
export type TaskStatus = typeof TASK_STATUSES[number];
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
/** Exactly one governed `type:*` label per task. */
export const TASK_TYPES = ['feature', 'task', 'bug', 'chore', 'campaign', 'decision', 'skill-candidate'] as const;
export type TaskType = typeof TASK_TYPES[number];
export const DEPARTMENTS = ['str', 'tch', 'grw', 'dsn', 'lgl', 'fin'] as const;
export type Department = typeof DEPARTMENTS[number];
export type TaskConfirmation = 'accept' | 'cancel' | 'reopen';
/** `agentKey` marks an agent acting on behalf of the authenticated human. */
/** `role` is the person's role in `organizationId`, the organization the request acts in. `agentKey` marks an agent acting for them. */
export interface TaskActor { id: string; role: 'admin' | 'collaborator'; organizationId: string; agentKey?: string }

export interface Task {
  id: string;
  identifier: string;
  title: string;
  description: string;
  projectKey: string;
  priority: TaskPriority;
  type: TaskType;
  department: Department | null;
  /** ISO calendar date `YYYY-MM-DD`. */
  targetDate: string | null;
  /** Repositories the task touches: short GitHub names registered for its project. */
  repositories: string[];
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
  type?: TaskType;
  department?: Department | null;
  targetDate?: string | null;
  repositories?: string[];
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
  type?: TaskType;
  department?: Department | null;
  targetDate?: string | null;
  repositories?: string[];
  status?: TaskStatus;
  confirmation?: TaskConfirmation;
  resolution?: string;
}

export interface TaskQuery {
  projectKey?: string;
  search?: string;
  status?: TaskStatus;
  type?: TaskType;
  department?: Department;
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

export function validateTransition(input: {
  from: TaskStatus; to: TaskStatus; role: TaskActor['role']; confirmation?: TaskConfirmation; resolution?: string;
}): void {
  // Administrators close their own work from any open status; everyone else stops at review.
  const directClose = input.to === 'done' && input.role === 'admin' && !closesTask(input.from);
  if (!directClose && !destinations[input.from]?.includes(input.to)) throw new TaskError(400, 'Invalid status transition');
  const required = input.to === 'done' ? 'accept' : input.to === 'cancelled' ? 'cancel'
    : input.from === 'done' || input.from === 'cancelled' ? 'reopen' : undefined;
  if (required && (input.role !== 'admin' || input.confirmation !== required)) {
    throw new TaskError(403, 'Administrator and explicit confirmation required');
  }
  if (closesTask(input.to) && !input.resolution?.trim()) {
    throw new TaskError(400, 'A resolution comment is required to close or cancel a task');
  }
}
