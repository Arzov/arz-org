import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { HARNESSES } from '../../domain/src/runtimes.ts';
import { DEPARTMENTS, TASK_STATUSES, TASK_TYPES } from '../../domain/src/tasks.ts';

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  role: text('role', { enum: ['admin', 'collaborator'] }).notNull().default('collaborator'),
  mustChangePassword: integer('must_change_password', { mode: 'boolean' }).notNull().default(false),
});

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
}, (table) => [index('session_user_idx').on(table.userId)]);

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp_ms' }),
  refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp_ms' }),
  scope: text('scope'),
  password: text('password'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [index('account_user_idx').on(table.userId), uniqueIndex('account_provider_idx').on(table.providerId, table.accountId)]);

export const verification = sqliteTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [index('verification_identifier_idx').on(table.identifier)]);

export const installation = sqliteTable('installation', {
  id: integer('id').primaryKey(),
  revision: text('revision').notNull(),
  snapshot: text('snapshot').notNull(),
  initializedAt: integer('initialized_at', { mode: 'timestamp_ms' }).notNull(),
  /** Central repository commit of the snapshot; null when it came from the configuration baked into the image. */
  sourceCommit: text('source_commit'),
});

export const configurationChange = sqliteTable('configuration_change', {
  key: text('key').primaryKey(),
  kind: text('kind', { enum: ['consolidate-workers', 'content-only', 'skills-added', 'repository-sync'] }).notNull(),
  fromRevision: text('from_revision').notNull(),
  toRevision: text('to_revision').notNull(),
  fromCommit: text('from_commit'),
  toCommit: text('to_commit'),
  beforeSnapshot: text('before_snapshot').notNull(),
  appliedAt: integer('applied_at', { mode: 'timestamp_ms' }).notNull(),
});

/** Single row (id 1): the latest central repository sync attempt. */
export const organizationSync = sqliteTable('organization_sync', {
  id: integer('id').primaryKey(),
  lastAttemptAt: integer('last_attempt_at', { mode: 'timestamp_ms' }).notNull(),
  lastSyncAt: integer('last_sync_at', { mode: 'timestamp_ms' }),
  error: text('error'),
});

export const invitation = sqliteTable('invitation', {
  email: text('email').primaryKey(),
  name: text('name').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  createdBy: text('created_by').notNull().references(() => user.id),
});

// Read-only references projected from the installation snapshot, not a new catalog authority.
export const taskProject = sqliteTable('task_project', {
  key: text('key').primaryKey(),
  acronym: text('acronym').notNull().unique(),
  counter: integer('counter').notNull().default(0),
});

export const taskAgent = sqliteTable('task_agent', {
  key: text('key').primaryKey(),
});

export const task = sqliteTable('task', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  projectKey: text('project_key').notNull().references(() => taskProject.key),
  assigneeAgentKey: text('assignee_agent_key').references(() => taskAgent.key),
  priority: text('priority', { enum: ['low', 'medium', 'high', 'urgent'] }).notNull().default('medium'),
  type: text('type', { enum: TASK_TYPES }).notNull().default('task'),
  department: text('department', { enum: DEPARTMENTS }),
  targetDate: text('target_date'),
  /** Short GitHub repository names from the task project's registry. */
  repositories: text('repositories', { mode: 'json' }).$type<string[]>().notNull().default([]),
  resolution: text('resolution'),
  /** Archived tasks are hidden from the default list and read-only until restored. */
  archivedAt: integer('archived_at', { mode: 'timestamp_ms' }),
  status: text('status', { enum: TASK_STATUSES }).notNull().default('backlog'),
  version: integer('version').notNull().default(1),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [index('task_project_idx').on(table.projectKey), index('task_created_idx').on(table.createdAt)]);

export const taskEvent = sqliteTable('task_event', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => task.id),
  actorId: text('actor_id').notNull().references(() => user.id),
  action: text('action', { enum: ['created', 'updated', 'transitioned'] }).notNull(),
  fromStatus: text('from_status', { enum: TASK_STATUSES }),
  toStatus: text('to_status', { enum: TASK_STATUSES }).notNull(),
  version: integer('version').notNull(),
  note: text('note'),
  agentKey: text('agent_key'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [uniqueIndex('task_event_version_idx').on(table.taskId, table.version)]);

export const chatSession = sqliteTable('chat_session', {
  id: text('id').primaryKey(),
  agentKey: text('agent_key').notNull(),
  title: text('title').notNull(),
  harness: text('harness', { enum: HARNESSES }).notNull(),
  model: text('model').notNull(),
  effort: text('effort'),
  /** Legacy single-runtime columns (pre-0008); runtime sessions now live in `chat_runtime_session`. */
  runtimeSessionId: text('runtime_session_id').unique(),
  sessionStarted: integer('session_started', { mode: 'boolean' }).notNull().default(false),
  titled: integer('titled', { mode: 'boolean' }).notNull().default(false),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [index('chat_session_owner_idx').on(table.createdBy, table.updatedAt)]);

export const chatRun = sqliteTable('chat_run', {
  id: text('id').primaryKey(),
  sessionId: text('session_id').notNull().references(() => chatSession.id),
  parentRunId: text('parent_run_id'),
  externalRef: text('external_ref'),
  agentKey: text('agent_key').notNull(),
  harness: text('harness', { enum: HARNESSES }).notNull(),
  model: text('model').notNull(),
  effort: text('effort'),
  origin: text('origin', { enum: ['selected', 'inherited'] }).notNull(),
  status: text('status', { enum: ['running', 'succeeded', 'failed'] }).notNull(),
  description: text('description').notNull().default(''),
  error: text('error'),
  errorKind: text('error_kind', { enum: ['limit', 'auth'] }),
  /** True when a user stopped the run. */
  stopped: integer('stopped', { mode: 'boolean' }).notNull().default(false),
  initiatedBy: text('initiated_by').notNull().references(() => user.id),
  startedAt: integer('started_at', { mode: 'timestamp_ms' }).notNull(),
  finishedAt: integer('finished_at', { mode: 'timestamp_ms' }),
}, (table) => [index('chat_run_session_idx').on(table.sessionId)]);

export const chatMessage = sqliteTable('chat_message', {
  id: text('id').primaryKey(),
  sessionId: text('session_id').notNull().references(() => chatSession.id),
  seq: integer('seq').notNull(),
  role: text('role', { enum: ['user', 'ceo', 'worker'] }).notNull(),
  authorId: text('author_id').references(() => user.id),
  runId: text('run_id').references(() => chatRun.id),
  body: text('body').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [uniqueIndex('chat_message_seq_idx').on(table.sessionId, table.seq)]);

export const chatActivity = sqliteTable('chat_activity', {
  id: text('id').primaryKey(),
  sessionId: text('session_id').notNull().references(() => chatSession.id),
  runId: text('run_id').notNull().references(() => chatRun.id),
  seq: integer('seq').notNull(),
  agent: text('agent', { enum: ['ceo', 'worker'] }).notNull(),
  kind: text('kind', { enum: ['tool', 'thinking', 'delegation'] }).notNull().default('tool'),
  text: text('text').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [uniqueIndex('chat_activity_seq_idx').on(table.sessionId, table.seq)]);

/** One CLI session per (chat session, agent, runtime); `syncedSeq` is the last chat message it has seen. */
export const chatRuntimeSession = sqliteTable('chat_runtime_session', {
  sessionId: text('session_id').notNull().references(() => chatSession.id),
  agentKey: text('agent_key').notNull(),
  harness: text('harness', { enum: HARNESSES }).notNull(),
  runtimeSessionId: text('runtime_session_id'),
  started: integer('started', { mode: 'boolean' }).notNull().default(false),
  syncedSeq: integer('synced_seq').notNull().default(0),
}, (table) => [primaryKey({ columns: [table.sessionId, table.agentKey, table.harness] })]);
