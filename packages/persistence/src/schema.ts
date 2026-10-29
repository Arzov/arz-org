import { blob, foreignKey, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { HARNESSES } from '../../domain/src/runtimes.ts';
import type { CustomBranchModel } from '../../domain/src/branch-model.ts';
import { TASK_STATUSES, type TaskPullRequest } from '../../domain/src/tasks.ts';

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
  /** Legacy single-organization role; the role that counts is the membership's. */
  instanceOwner: integer('instance_owner', { mode: 'boolean' }).notNull().default(false),
  lastOrganizationId: text('last_organization_id'),
});

export const organization = sqliteTable('organization', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  githubOrganization: text('github_organization'),
  /** When the photo last changed (the image itself is in `organization_logo`); null without one. */
  logoUpdatedAt: integer('logo_updated_at', { mode: 'timestamp_ms' }),
  createdBy: text('created_by'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
});

export const organizationLogo = sqliteTable('organization_logo', {
  organizationId: text('organization_id').primaryKey().references(() => organization.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  data: blob('data', { mode: 'buffer' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});

export const membership = sqliteTable('membership', {
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['admin', 'collaborator'] }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [primaryKey({ columns: [table.organizationId, table.userId] }), index('membership_user_idx').on(table.userId)]);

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
  kind: text('kind', { enum: ['consolidate-workers', 'content-only', 'skills-added'] }).notNull(),
  fromRevision: text('from_revision').notNull(),
  toRevision: text('to_revision').notNull(),
  beforeSnapshot: text('before_snapshot').notNull(),
  appliedAt: integer('applied_at', { mode: 'timestamp_ms' }).notNull(),
});


export const invitation = sqliteTable('invitation', {
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  name: text('name').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  createdBy: text('created_by').notNull().references(() => user.id),
}, (table) => [primaryKey({ columns: [table.organizationId, table.email] })]);

/** Task scopes: one per project, identified by its prefix (`WEB-12`), plus the reserved system scope `ORG`. */
export const taskProject = sqliteTable('task_project', {
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  prefix: text('prefix').notNull(),
  system: integer('system', { mode: 'boolean' }).notNull().default(false),
  counter: integer('counter').notNull().default(0),
  name: text('name').notNull().default(''),
  description: text('description').notNull().default(''),
}, (table) => [primaryKey({ columns: [table.organizationId, table.key] }), uniqueIndex('task_project_prefix_idx').on(table.organizationId, table.prefix)]);

export const taskAgent = sqliteTable('task_agent', {
  key: text('key').primaryKey(),
});

export const task = sqliteTable('task', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id),
  identifier: text('identifier').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  projectKey: text('project_key').notNull(),
  assigneeAgentKey: text('assignee_agent_key').references(() => taskAgent.key),
  /** The one person responsible for this task, if any. */
  assigneeId: text('assignee_id').references(() => user.id, { onDelete: 'set null' }),
  priority: text('priority', { enum: ['low', 'medium', 'high', 'urgent'] }).notNull().default('medium'),
  targetDate: text('target_date'),
  /** Full registered GitHub identities; historical short names remain readable. */
  repositories: text('repositories', { mode: 'json' }).$type<string[]>().notNull().default([]),
  labels: text('labels', { mode: 'json' }).$type<string[]>().notNull().default([]),
  pullRequests: text('pull_requests', { mode: 'json' }).$type<TaskPullRequest[]>().notNull().default([]),
  resolution: text('resolution'),
  /** Archived tasks are hidden from the default list and read-only until restored. */
  archivedAt: integer('archived_at', { mode: 'timestamp_ms' }),
  status: text('status', { enum: TASK_STATUSES }).notNull().default('backlog'),
  version: integer('version').notNull().default(1),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [foreignKey({ columns: [table.organizationId, table.projectKey], foreignColumns: [taskProject.organizationId, taskProject.key] }),
  uniqueIndex('task_identifier_idx').on(table.organizationId, table.identifier), index('task_project_idx').on(table.organizationId, table.projectKey), index('task_created_idx').on(table.createdAt)]);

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

export const taskComment = sqliteTable('task_comment', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => task.id, { onDelete: 'cascade' }),
  authorId: text('author_id').notNull().references(() => user.id),
  agentKey: text('agent_key'),
  body: text('body').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  editedAt: integer('edited_at', { mode: 'timestamp_ms' }),
}, (table) => [index('task_comment_task_idx').on(table.taskId, table.createdAt)]);

export const chatSession = sqliteTable('chat_session', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id'),
  agentKey: text('agent_key').notNull(),
  title: text('title').notNull(),
  harness: text('harness', { enum: HARNESSES }).notNull(),
  model: text('model').notNull(),
  effort: text('effort'),
  /** The project this chat works on, if any. */
  projectKey: text('project_key'),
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
  kind: text('kind', { enum: ['tool', 'thinking', 'delegation', 'output'] }).notNull().default('tool'),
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

/** Skills: organization-wide (`ownerUserId` null) or personal to one member. Content lives in immutable versions. */
export const skill = sqliteTable('skill', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  ownerUserId: text('owner_user_id').references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  archivedAt: integer('archived_at', { mode: 'timestamp_ms' }),
  publishedFrom: text('published_from'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});

export const skillVersion = sqliteTable('skill_version', {
  id: text('id').primaryKey(),
  skillId: text('skill_id').notNull().references(() => skill.id, { onDelete: 'cascade' }),
  number: integer('number').notNull(),
  description: text('description').notNull(),
  files: text('files', { mode: 'json' }).$type<Record<string, string>>().notNull(),
  contentHash: text('content_hash').notNull(),
  authorId: text('author_id').notNull().references(() => user.id),
  taskId: text('task_id'),
  note: text('note').notNull().default(''),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [uniqueIndex('skill_version_number_idx').on(table.skillId, table.number)]);

export const skillPublication = sqliteTable('skill_publication', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  sourceSkillId: text('source_skill_id').notNull().references(() => skill.id, { onDelete: 'cascade' }),
  sourceVersionId: text('source_version_id').notNull().references(() => skillVersion.id, { onDelete: 'cascade' }),
  // Identity is retained even if a target disappears; -1 marks legacy proposals without a target snapshot.
  targetSkillId: text('target_skill_id'),
  targetVersion: integer('target_version').notNull().default(-1),
  taskId: text('task_id').notNull().unique(),
  status: text('status', { enum: ['pending', 'published', 'rejected'] }).notNull().default('pending'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  decidedAt: integer('decided_at', { mode: 'timestamp_ms' }),
});

/** Agents are organization-wide; their definition lives in immutable versions. */
export const agent = sqliteTable('agent', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  archivedAt: integer('archived_at', { mode: 'timestamp_ms' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [uniqueIndex('agent_key_idx').on(table.organizationId, table.key)]);

export const agentVersion = sqliteTable('agent_version', {
  id: text('id').primaryKey(),
  agentId: text('agent_id').notNull().references(() => agent.id, { onDelete: 'cascade' }),
  number: integer('number').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  reportsTo: text('reports_to'),
  skills: text('skills', { mode: 'json' }).$type<string[]>().notNull().default([]),
  instructions: text('instructions').notNull(),
  authorId: text('author_id').notNull().references(() => user.id),
  taskId: text('task_id'),
  note: text('note').notNull().default(''),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [uniqueIndex('agent_version_number_idx').on(table.agentId, table.number)]);

export const repository = sqliteTable('repository', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  projectKey: text('project_key').notNull(),
  github: text('github').notNull(),
  layer: text('layer').notNull(),
  purpose: text('purpose').notNull(),
  branchModel: text('branch_model', { mode: 'json' }).$type<CustomBranchModel>(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [
  foreignKey({ columns: [table.organizationId, table.projectKey], foreignColumns: [taskProject.organizationId, taskProject.key] }),
  uniqueIndex('repository_github_idx').on(table.organizationId, table.github),
]);

export const userMfa = sqliteTable('user_mfa', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  /** Encrypted TOTP secret. */
  secret: text('secret').notNull(),
  confirmedAt: integer('confirmed_at', { mode: 'timestamp_ms' }),
  /** Last accepted 30-second step: a code works once. */
  lastStep: integer('last_step').notNull().default(0),
  /** JSON array of SHA-256 hashes of unused backup codes. */
  backupCodes: text('backup_codes').notNull().default('[]'),
});

export const publication = sqliteTable('publication', {
  id: integer('id').primaryKey(),
  mode: text('mode', { enum: ['off', 'cloudflare', 'ngrok'] }).notNull(),
  hostname: text('hostname'),
  updatedBy: text('updated_by'),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});

/** The labels an organization's tasks may carry: only administrators add or remove them. */
export const taskLabel = sqliteTable('task_label', {
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  createdBy: text('created_by'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [primaryKey({ columns: [table.organizationId, table.name] })]);

/** A worktree an agent works in on someone's behalf; the registry exists to warn about collisions, not to name anything. */
export const worktree = sqliteTable('worktree', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  repository: text('repository').notNull(),
  branch: text('branch').notNull(),
  taskId: text('task_id').references(() => task.id, { onDelete: 'set null' }),
  path: text('path').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
}, (table) => [uniqueIndex('worktree_person_branch_idx').on(table.organizationId, table.userId, table.repository, table.branch), index('worktree_branch_idx').on(table.organizationId, table.repository, table.branch)]);
