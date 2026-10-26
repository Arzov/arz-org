import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { TASK_STATUSES } from '../../domain/src/tasks.ts';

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
});

export const configurationChange = sqliteTable('configuration_change', {
  key: text('key').primaryKey(),
  kind: text('kind', { enum: ['consolidate-workers', 'content-only'] }).notNull(),
  fromRevision: text('from_revision').notNull(),
  toRevision: text('to_revision').notNull(),
  beforeSnapshot: text('before_snapshot').notNull(),
  appliedAt: integer('applied_at', { mode: 'timestamp_ms' }).notNull(),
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
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [uniqueIndex('task_event_version_idx').on(table.taskId, table.version)]);
