export const CHAT_MODELS = ['opus', 'sonnet', 'haiku'] as const;
export type ChatModel = typeof CHAT_MODELS[number];
export type ChatRole = 'user' | 'ceo' | 'worker';
export type RunStatus = 'running' | 'succeeded' | 'failed';

export interface Conversation {
  id: string;
  taskId: string;
  harness: 'claude';
  model: ChatModel;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  authorId: string | null;
  runId: string | null;
  body: string;
  createdAt: string;
}

export interface AgentRun {
  id: string;
  agentKey: 'ceo' | 'worker';
  harness: 'claude';
  model: string;
  origin: 'selected' | 'inherited';
  parentRunId: string | null;
  status: RunStatus;
  description: string;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface ChatThread {
  conversation: Conversation | null;
  messages: ChatMessage[];
  runs: AgentRun[];
}
