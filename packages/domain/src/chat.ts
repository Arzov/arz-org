import type { Harness, RunErrorKind } from './runtimes.ts';

/** Model ids and effort levels are validated per harness (see runtimes.ts); `null` effort keeps the model default. */
export type ChatModel = string;
export type ChatEffort = string;
export type ChatRole = 'user' | 'ceo' | 'worker';
export type RunStatus = 'running' | 'succeeded' | 'failed';

export interface ChatSession {
  id: string;
  /** A primary (non-subagent) agent; subagents are reached only through delegation. */
  agentKey: string;
  title: string;
  harness: Harness;
  model: ChatModel;
  effort: ChatEffort | null;
  /** The project this chat works on, or null for none. */
  projectKey: string | null;
  /** GitHub owner/name repositories the person picked as reference for this chat; empty for none. */
  repositories: string[];
  /** Task context is optional; old chats remain unlinked. */
  taskId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatAttachment {
  id: string; name: string; size: number; mime: string; previewKind: 'image' | 'text' | 'file';
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  authorId: string | null;
  runId: string | null;
  body: string;
  attachments?: ChatAttachment[];
  createdAt: string;
}

export interface AgentRun {
  id: string;
  agentKey: 'ceo' | 'worker';
  harness: Harness;
  model: string;
  effort: ChatEffort | null;
  origin: 'selected' | 'inherited' | 'local-event';
  parentRunId: string | null;
  status: RunStatus;
  description: string;
  error: string | null;
  errorKind: RunErrorKind | null;
  stopped: boolean;
  startedAt: string;
  finishedAt: string | null;
}

/** `output`: live output of a command run in the workspace. */
export type ActivityKind = 'tool' | 'thinking' | 'delegation' | 'output';
export interface ChatActivity { id: string; runId: string; agent: 'ceo' | 'worker'; kind: ActivityKind; text: string; createdAt: string }

export interface ChatThread {
  session: ChatSession;
  messages: ChatMessage[];
  runs: AgentRun[];
  /** Recent tool-use lines (oldest first) for the live activity log. */
  activity: ChatActivity[];
  /** A UI history page. Absence means all available turns fit; this never changes the runtime's conversation. */
  history?: { hasMore: boolean; before: string | null };
}
