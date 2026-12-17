import { bigserial, boolean, check, customType, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { HARNESSES } from '../../domain/src/runtimes.ts';
import type { CustomBranchModel } from '../../domain/src/branch-model.ts';
import type { LocalRunnerCapabilities } from '../../domain/src/local-review.ts';
import { TASK_STATUSES, type TaskPullRequest } from '../../domain/src/tasks.ts';

/** Emails compare without case, as people type them. */
const citext = customType<{ data: string }>({ dataType: () => 'citext' });
const bytea = customType<{ data: Buffer; driverData: Uint8Array }>({ dataType: () => 'bytea', fromDriver: (value) => Buffer.from(value) });
const at = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
/** Insertion order, to break ties between rows with the same timestamp. */
const position = () => bigserial('position', { mode: 'number' }).notNull();

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: citext('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: at('created_at').notNull(),
  updatedAt: at('updated_at').notNull(),
  role: text('role', { enum: ['admin', 'collaborator'] }).notNull().default('collaborator'),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  /** Legacy single-organization role; the role that counts is the membership's. */
  instanceOwner: boolean('instance_owner').notNull().default(false),
  lastOrganizationId: text('last_organization_id'),
}, (table) => [uniqueIndex('single_admin_idx').on(table.role).where(sql`${table.role} = 'admin'`)]);

export const organization = pgTable('organization', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  /** Legacy data retained in-place for compatibility; no current product route or query reads/writes it. */
  legacyGithubOrganization: text('github_organization'),
  /** When the photo last changed (the image itself is in `organization_logo`); null without one. */
  logoUpdatedAt: at('logo_updated_at'),
  createdBy: text('created_by').references(() => user.id),
  createdAt: at('created_at').notNull(),
});

export const organizationLogo = pgTable('organization_logo', {
  organizationId: text('organization_id').primaryKey().references(() => organization.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  data: bytea('data').notNull(),
  updatedAt: at('updated_at').notNull(),
});

export const membership = pgTable('membership', {
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['admin', 'collaborator'] }).notNull(),
  createdAt: at('created_at').notNull(),
}, (table) => [primaryKey({ columns: [table.organizationId, table.userId] }), index('membership_user_idx').on(table.userId)]);

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: at('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: at('created_at').notNull(),
  updatedAt: at('updated_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
}, (table) => [index('session_user_idx').on(table.userId)]);

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: at('access_token_expires_at'),
  refreshTokenExpiresAt: at('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: at('created_at').notNull(),
  updatedAt: at('updated_at').notNull(),
}, (table) => [index('account_user_idx').on(table.userId), uniqueIndex('account_provider_idx').on(table.providerId, table.accountId)]);

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: at('expires_at').notNull(),
  createdAt: at('created_at').notNull(),
  updatedAt: at('updated_at').notNull(),
}, (table) => [index('verification_identifier_idx').on(table.identifier)]);

export const installation = pgTable('installation', {
  id: integer('id').primaryKey(),
  revision: text('revision').notNull(),
  snapshot: text('snapshot').notNull(),
  initializedAt: at('initialized_at').notNull(),
});

export const configurationChange = pgTable('configuration_change', {
  key: text('key').primaryKey(),
  kind: text('kind', { enum: ['consolidate-workers', 'content-only', 'skills-added'] }).notNull(),
  fromRevision: text('from_revision').notNull(),
  toRevision: text('to_revision').notNull(),
  beforeSnapshot: text('before_snapshot').notNull(),
  appliedAt: at('applied_at').notNull(),
});


export const invitation = pgTable('invitation', {
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  email: citext('email').notNull(),
  name: text('name').notNull(),
  /** The role the person gets in the organization when they accept. */
  role: text('role', { enum: ['admin', 'collaborator'] }).notNull().default('collaborator'),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: at('expires_at').notNull(),
  createdBy: text('created_by').notNull().references(() => user.id),
}, (table) => [primaryKey({ columns: [table.organizationId, table.email] })]);

/** Task scopes: one per project, identified by its prefix (`WEB-12`), plus the reserved system scope `ORG`. */
export const taskProject = pgTable('task_project', {
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  prefix: text('prefix').notNull(),
  system: boolean('system').notNull().default(false),
  counter: integer('counter').notNull().default(0),
  name: text('name').notNull().default(''),
  description: text('description').notNull().default(''),
}, (table) => [primaryKey({ columns: [table.organizationId, table.key] }), uniqueIndex('task_project_prefix_idx').on(table.organizationId, table.prefix)]);

export const taskAgent = pgTable('task_agent', {
  key: text('key').primaryKey(),
});

export const task = pgTable('task', {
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
  repositories: jsonb('repositories').$type<string[]>().notNull().default([]),
  labels: jsonb('labels').$type<string[]>().notNull().default([]),
  pullRequests: jsonb('pull_requests').$type<TaskPullRequest[]>().notNull().default([]),
  resolution: text('resolution'),
  /** Archived tasks are hidden from the default list and read-only until restored. */
  archivedAt: at('archived_at'),
  status: text('status', { enum: TASK_STATUSES }).notNull().default('backlog'),
  version: integer('version').notNull().default(1),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: at('created_at').notNull(),
  updatedAt: at('updated_at').notNull(),
  position: position(),
}, (table) => [foreignKey({ columns: [table.organizationId, table.projectKey], foreignColumns: [taskProject.organizationId, taskProject.key] }),
  uniqueIndex('task_identifier_idx').on(table.organizationId, table.identifier), index('task_project_idx').on(table.organizationId, table.projectKey), index('task_created_idx').on(table.createdAt)]);

export const taskEvent = pgTable('task_event', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => task.id),
  actorId: text('actor_id').notNull().references(() => user.id),
  action: text('action', { enum: ['created', 'updated', 'transitioned'] }).notNull(),
  fromStatus: text('from_status', { enum: TASK_STATUSES }),
  toStatus: text('to_status', { enum: TASK_STATUSES }).notNull(),
  version: integer('version').notNull(),
  note: text('note'),
  agentKey: text('agent_key'),
  createdAt: at('created_at').notNull(),
}, (table) => [uniqueIndex('task_event_version_idx').on(table.taskId, table.version)]);

export const taskComment = pgTable('task_comment', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => task.id, { onDelete: 'cascade' }),
  authorId: text('author_id').notNull().references(() => user.id),
  agentKey: text('agent_key'),
  body: text('body').notNull(),
  createdAt: at('created_at').notNull(),
  editedAt: at('edited_at'),
}, (table) => [index('task_comment_task_idx').on(table.taskId, table.createdAt)]);

export const chatSession = pgTable('chat_session', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id'),
  agentKey: text('agent_key').notNull(),
  title: text('title').notNull(),
  harness: text('harness', { enum: HARNESSES }).notNull(),
  model: text('model').notNull(),
  effort: text('effort'),
  /** The project this chat works on, if any. */
  projectKey: text('project_key'),
  /** Reference repositories (owner/name) the person picked for this chat. */
  repositories: jsonb('repositories').$type<string[]>().notNull().default([]),
  /** Legacy single-runtime columns (pre-0008); runtime sessions now live in `chat_runtime_session`. */
  runtimeSessionId: text('runtime_session_id').unique(),
  sessionStarted: boolean('session_started').notNull().default(false),
  titled: boolean('titled').notNull().default(false),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: at('created_at').notNull(),
  updatedAt: at('updated_at').notNull(),
  position: position(),
}, (table) => [index('chat_session_owner_idx').on(table.createdBy, table.updatedAt)]);

export const chatArtifact = pgTable('chat_artifact', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  originSessionId: text('origin_session_id').references(() => chatSession.id, { onDelete: 'set null' }),
  projectKey: text('project_key'),
  name: text('name').notNull(),
  size: integer('size').notNull(),
  mime: text('mime').notNull(),
  sha256: text('sha256').notNull(),
  source: text('source').$type<'upload' | 'generated'>().notNull(),
  runId: text('run_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  /** When the owner pinned it; null when not pinned. */
  pinnedAt: timestamp('pinned_at', { withTimezone: true }),
}, table => [index('chat_artifact_session_idx').on(table.originSessionId), foreignKey({ columns: [table.organizationId, table.projectKey], foreignColumns: [taskProject.organizationId, taskProject.key] }).onDelete('restrict'), check('chat_artifact_source_check', sql`${table.source} in ('upload', 'generated')`), check('chat_artifact_size_check', sql`${table.size} >= 0 AND ${table.size} <= 10485760`)]);

export const artifactRunContext = pgTable('artifact_run_context', {
  runId: text('run_id').primaryKey(),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  originSessionId: text('origin_session_id').references(() => chatSession.id, { onDelete: 'set null' }),
  projectKey: text('project_key'),
  createdAt: at('created_at').notNull(),
  position: position(),
}, table => [foreignKey({ columns: [table.organizationId, table.projectKey], foreignColumns: [taskProject.organizationId, taskProject.key] }).onDelete('restrict'), index('artifact_run_context_session_idx').on(table.originSessionId)]);

export const chatTaskLink = pgTable('chat_task_link', {
  sessionId: text('session_id').primaryKey().references(() => chatSession.id, { onDelete: 'cascade' }),
  taskId: text('task_id').notNull().references(() => task.id, { onDelete: 'cascade' }),
});

export const chatRun = pgTable('chat_run', {
  id: text('id').primaryKey(),
  sessionId: text('session_id').notNull().references(() => chatSession.id),
  parentRunId: text('parent_run_id').references((): AnyPgColumn => chatRun.id),
  externalRef: text('external_ref'),
  agentKey: text('agent_key').notNull(),
  harness: text('harness', { enum: HARNESSES }).notNull(),
  model: text('model').notNull(),
  effort: text('effort'),
  origin: text('origin', { enum: ['selected', 'inherited', 'local-event'] }).notNull(),
  status: text('status', { enum: ['running', 'succeeded', 'failed'] }).notNull(),
  description: text('description').notNull().default(''),
  error: text('error'),
  errorKind: text('error_kind', { enum: ['limit', 'auth'] }),
  /** True when a user stopped the run. */
  stopped: boolean('stopped').notNull().default(false),
  initiatedBy: text('initiated_by').notNull().references(() => user.id),
  startedAt: at('started_at').notNull(),
  finishedAt: at('finished_at'),
  position: position(),
}, (table) => [index('chat_run_session_idx').on(table.sessionId), uniqueIndex('chat_run_active_idx').on(table.sessionId).where(sql`${table.status} = 'running' AND ${table.parentRunId} IS NULL`)]);

export const chatMessage = pgTable('chat_message', {
  id: text('id').primaryKey(),
  sessionId: text('session_id').notNull().references(() => chatSession.id),
  seq: integer('seq').notNull(),
  role: text('role', { enum: ['user', 'ceo', 'worker'] }).notNull(),
  authorId: text('author_id').references(() => user.id),
  runId: text('run_id').references(() => chatRun.id),
  body: text('body').notNull(),
  clientMessageId: text('client_message_id'),
  requestPayload: text('request_payload'),
  createdAt: at('created_at').notNull(),
}, (table) => [uniqueIndex('chat_message_seq_idx').on(table.sessionId, table.seq), uniqueIndex('chat_message_client_idx').on(table.sessionId, table.authorId, table.clientMessageId)]);

export const chatAttachment = pgTable('chat_attachment', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  ownerId: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  sessionId: text('session_id').references(() => chatSession.id, { onDelete: 'cascade' }),
  name: text('name').notNull(), size: integer('size').notNull(), sha256: text('sha256').notNull(), mime: text('mime').notNull(),
  previewKind: text('preview_kind', { enum: ['image', 'text', 'file'] }).notNull(),
  createdAt: at('created_at').notNull(),
}, table => [index('chat_attachment_owner_idx').on(table.ownerId, table.organizationId), index('chat_attachment_session_idx').on(table.sessionId),
  check('chat_attachment_size_check', sql`${table.size} >= 0 AND ${table.size} <= 10485760`),
  check('chat_attachment_kind_check', sql`${table.previewKind} in ('image', 'text', 'file')`)]);

export const chatMessageAttachment = pgTable('chat_message_attachment', {
  messageId: text('message_id').notNull().references(() => chatMessage.id, { onDelete: 'cascade' }),
  attachmentId: text('attachment_id').notNull().references(() => chatAttachment.id, { onDelete: 'cascade' }),
  order: integer('sort_order').notNull(),
}, table => [primaryKey({ columns: [table.messageId, table.attachmentId] }), uniqueIndex('chat_message_attachment_order_idx').on(table.messageId, table.order)]);

export const chatActivity = pgTable('chat_activity', {
  id: text('id').primaryKey(),
  sessionId: text('session_id').notNull().references(() => chatSession.id),
  runId: text('run_id').notNull().references(() => chatRun.id),
  seq: integer('seq').notNull(),
  agent: text('agent', { enum: ['ceo', 'worker'] }).notNull(),
  kind: text('kind', { enum: ['tool', 'thinking', 'delegation', 'output'] }).notNull().default('tool'),
  text: text('text').notNull(),
  createdAt: at('created_at').notNull(),
}, (table) => [uniqueIndex('chat_activity_seq_idx').on(table.sessionId, table.seq)]);

/** One CLI session per (chat session, agent, runtime); `syncedSeq` is the last chat message it has seen. */
export const chatRuntimeSession = pgTable('chat_runtime_session', {
  sessionId: text('session_id').notNull().references(() => chatSession.id),
  agentKey: text('agent_key').notNull(),
  harness: text('harness', { enum: HARNESSES }).notNull(),
  runtimeSessionId: text('runtime_session_id'),
  started: boolean('started').notNull().default(false),
  syncedSeq: integer('synced_seq').notNull().default(0),
}, (table) => [primaryKey({ columns: [table.sessionId, table.agentKey, table.harness] })]);

/** Skills: organization-wide (`ownerUserId` null) or personal to one member. Content lives in immutable versions. */
export const skill = pgTable('skill', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  ownerUserId: text('owner_user_id').references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  archivedAt: at('archived_at'),
  publishedFrom: text('published_from').references((): AnyPgColumn => skill.id, { onDelete: 'set null' }),
  createdAt: at('created_at').notNull(),
  updatedAt: at('updated_at').notNull(),
}, (table) => [
  uniqueIndex('skill_organization_name_idx').on(table.organizationId, table.name).where(sql`${table.ownerUserId} IS NULL`),
  uniqueIndex('skill_personal_name_idx').on(table.organizationId, table.ownerUserId, table.name).where(sql`${table.ownerUserId} IS NOT NULL`),
]);

export const skillVersion = pgTable('skill_version', {
  id: text('id').primaryKey(),
  skillId: text('skill_id').notNull().references(() => skill.id, { onDelete: 'cascade' }),
  number: integer('number').notNull(),
  description: text('description').notNull(),
  files: jsonb('files').$type<Record<string, string>>().notNull(),
  contentHash: text('content_hash').notNull(),
  authorId: text('author_id').notNull().references(() => user.id),
  taskId: text('task_id'),
  note: text('note').notNull().default(''),
  createdAt: at('created_at').notNull(),
}, (table) => [uniqueIndex('skill_version_number_idx').on(table.skillId, table.number)]);

export const skillPublication = pgTable('skill_publication', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  sourceSkillId: text('source_skill_id').notNull().references(() => skill.id, { onDelete: 'cascade' }),
  sourceVersionId: text('source_version_id').notNull().references(() => skillVersion.id, { onDelete: 'cascade' }),
  // Identity is retained even if a target disappears; -1 marks legacy proposals without a target snapshot.
  targetSkillId: text('target_skill_id'),
  targetVersion: integer('target_version').notNull().default(-1),
  taskId: text('task_id').notNull().unique(),
  status: text('status', { enum: ['pending', 'published', 'rejected'] }).notNull().default('pending'),
  createdAt: at('created_at').notNull(),
  decidedAt: at('decided_at'),
});

/** Agents are organization-wide; their definition lives in immutable versions. */
export const agent = pgTable('agent', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  archivedAt: at('archived_at'),
  createdAt: at('created_at').notNull(),
  updatedAt: at('updated_at').notNull(),
}, (table) => [uniqueIndex('agent_key_idx').on(table.organizationId, table.key)]);

export const agentVersion = pgTable('agent_version', {
  id: text('id').primaryKey(),
  agentId: text('agent_id').notNull().references(() => agent.id, { onDelete: 'cascade' }),
  number: integer('number').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  reportsTo: text('reports_to'),
  avatar: text('avatar'),
  skills: jsonb('skills').$type<string[]>().notNull().default([]),
  instructions: text('instructions').notNull(),
  authorId: text('author_id').notNull().references(() => user.id),
  taskId: text('task_id'),
  note: text('note').notNull().default(''),
  createdAt: at('created_at').notNull(),
}, (table) => [uniqueIndex('agent_version_number_idx').on(table.agentId, table.number)]);

export const repository = pgTable('repository', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  projectKey: text('project_key').notNull(),
  github: text('github').notNull(),
  purpose: text('purpose').notNull(),
  branchModel: jsonb('branch_model').$type<CustomBranchModel>(),
  createdAt: at('created_at').notNull(),
}, (table) => [
  foreignKey({ columns: [table.organizationId, table.projectKey], foreignColumns: [taskProject.organizationId, taskProject.key] }).onDelete('cascade'),
  uniqueIndex('repository_github_idx').on(table.organizationId, table.github),
]);

export const userMfa = pgTable('user_mfa', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  /** Encrypted TOTP secret. */
  secret: text('secret').notNull(),
  confirmedAt: at('confirmed_at'),
  /** Last accepted 30-second step: a code works once. */
  lastStep: integer('last_step').notNull().default(0),
  /** JSON array of SHA-256 hashes of unused backup codes. */
  backupCodes: text('backup_codes').notNull().default('[]'),
});

export const publication = pgTable('publication', {
  id: integer('id').primaryKey(),
  mode: text('mode', { enum: ['off', 'cloudflare', 'ngrok'] }).notNull(),
  hostname: text('hostname'),
  updatedBy: text('updated_by'),
  updatedAt: at('updated_at').notNull(),
});

/** The labels an organization's tasks may carry: only administrators add or remove them. */
export const taskLabel = pgTable('task_label', {
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  createdBy: text('created_by'),
  createdAt: at('created_at').notNull(),
}, (table) => [primaryKey({ columns: [table.organizationId, table.name] })]);

/** A worktree an agent works in on someone's behalf; the registry exists to warn about collisions, not to name anything. */
export const worktree = pgTable('worktree', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  repository: text('repository').notNull(),
  branch: text('branch').notNull(),
  taskId: text('task_id').references(() => task.id, { onDelete: 'set null' }),
  path: text('path').notNull(),
  createdAt: at('created_at').notNull(),
}, (table) => [uniqueIndex('worktree_person_branch_idx').on(table.organizationId, table.userId, table.repository, table.branch), index('worktree_branch_idx').on(table.organizationId, table.repository, table.branch)]);

export const localValidationRevision = pgTable('local_validation_revision', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => task.id, { onDelete: 'cascade' }),
  requestId: text('request_id').notNull().unique(),
  payload: jsonb('payload').$type<Record<string, string>>().notNull(),
  repository: text('repository').notNull(), branch: text('branch').notNull(), commitSha: text('commit_sha').notNull(),
  instructions: text('instructions').notNull(),
  createdBy: text('created_by').notNull().references(() => user.id), authorName: text('author_name').notNull(),
  createdAt: at('created_at').notNull(), position: position(),
}, table => [index('local_validation_revision_task_idx').on(table.taskId, table.position),
  check('local_validation_revision_sha', sql`${table.commitSha} ~ '^[a-fA-F0-9]{40}$'`),
  check('local_validation_revision_instructions', sql`length(trim(${table.instructions})) > 0 AND length(${table.instructions}) <= 8000`)]);

export const localValidationReport = pgTable('local_validation_report', {
  id: text('id').primaryKey(),
  revisionId: text('revision_id').notNull().references(() => localValidationRevision.id, { onDelete: 'cascade' }),
  requestId: text('request_id').notNull().unique(), payload: jsonb('payload').$type<Record<string, string>>().notNull(),
  outcome: text('outcome', { enum: ['passed', 'changes_requested', 'blocked'] }).notNull(),
  feedback: text('feedback').notNull(), environment: text('environment').notNull(),
  createdBy: text('created_by').notNull().references(() => user.id), authorName: text('author_name').notNull(),
  createdAt: at('created_at').notNull(), position: position(),
}, table => [index('local_validation_report_revision_idx').on(table.revisionId, table.position),
  check('local_validation_report_outcome', sql`${table.outcome} IN ('passed', 'changes_requested', 'blocked')`),
  check('local_validation_report_feedback', sql`length(trim(${table.feedback})) > 0 AND length(${table.feedback}) <= 8000`),
  check('local_validation_report_environment', sql`length(trim(${table.environment})) > 0 AND length(${table.environment}) <= 2000`)]);

/** A computer that connected once: its profile and work-folder preference, never its logs or process state. */
export const localDevice = pgTable('local_device', {
  id: text('id').primaryKey(),
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  capabilities: jsonb('capabilities').$type<LocalRunnerCapabilities>().notNull(),
  worktreesRoot: text('worktrees_root'),
  createdAt: at('created_at').notNull(),
  lastConnectedAt: at('last_connected_at').notNull(),
}, (table) => [index('local_device_owner_idx').on(table.organizationId, table.userId, table.lastConnectedAt)]);

/** An organization's own Google OAuth client, for its people's Drive connections. The secret is stored sealed, never readable back. */
export const googleDriveClient = pgTable('google_drive_client', {
  organizationId: text('organization_id').primaryKey().references(() => organization.id, { onDelete: 'cascade' }),
  clientId: text('client_id').notNull(),
  clientSecretSealed: text('client_secret_sealed').notNull(),
  configuredBy: text('configured_by').references(() => user.id, { onDelete: 'set null' }),
  updatedAt: at('updated_at').notNull(),
});

/** One person's Drive connection in one organization: their refresh token (sealed) and the account it belongs to. */
export const googleDriveConnection = pgTable('google_drive_connection', {
  organizationId: text('organization_id').notNull().references(() => organization.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  refreshTokenSealed: text('refresh_token_sealed').notNull(),
  scope: text('scope').notNull(),
  accountEmail: text('account_email').notNull(),
  needsReconnect: boolean('needs_reconnect').notNull().default(false),
  connectedAt: at('connected_at').notNull(),
}, (table) => [primaryKey({ columns: [table.organizationId, table.userId] })]);
