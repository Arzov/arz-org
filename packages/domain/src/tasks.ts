export const TASK_STATUSES = ['backlog', 'todo', 'in_progress', 'in_review', 'blocked', 'done', 'cancelled'] as const;
export type TaskStatus = typeof TASK_STATUSES[number];
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskConfirmation = 'accept' | 'cancel' | 'reopen';
export interface TaskActor { id: string; role: 'admin' | 'collaborator' }

export interface Task {
  id: string;
  identifier: string;
  title: string;
  description: string;
  projectKey: string;
  assigneeAgentKey: string | null;
  priority: TaskPriority;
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
  createdAt: string;
}

export interface CreateTaskInput {
  title: string;
  projectKey: string;
  description?: string;
  assigneeAgentKey?: string | null;
  priority?: TaskPriority;
}

export interface PatchTaskInput {
  version: number;
  title?: string;
  description?: string;
  assigneeAgentKey?: string | null;
  priority?: TaskPriority;
  status?: TaskStatus;
  confirmation?: TaskConfirmation;
}

export interface TaskQuery {
  projectKey?: string;
  search?: string;
  status?: TaskStatus;
  assigneeAgentKey?: string;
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

export function validateTransition(input: {
  from: TaskStatus; to: TaskStatus; role: TaskActor['role']; confirmation?: TaskConfirmation;
}): void {
  if (!destinations[input.from]?.includes(input.to)) throw new TaskError(400, 'Invalid status transition');
  const required = input.to === 'done' ? 'accept' : input.to === 'cancelled' ? 'cancel'
    : input.from === 'done' || input.from === 'cancelled' ? 'reopen' : undefined;
  if (required && (input.role !== 'admin' || input.confirmation !== required)) {
    throw new TaskError(403, 'Administrator and explicit confirmation required');
  }
}
