import type { Task } from './tasks';

export interface TaskChatDraft { id: string; identifier: string; projectKey: string; taskId?: string }

/** Carry only a validated reference; task prose is fetched under the server agent's permissions. */
export function taskChatPrompt(task: Pick<Task, 'identifier'>): string {
  if (!/^[A-Z]{2,5}-[1-9][0-9]*$/.test(task.identifier) || /[\r\n]/.test(task.identifier)) throw new Error('Invalid task identifier');
  return `Let's work on task ${task.identifier}. Please review its current status and suggest the next steps.`;
}
