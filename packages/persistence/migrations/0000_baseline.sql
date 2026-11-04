-- PostgreSQL baseline: the schema SQLite reached at its migration 0031 (see legacy-sqlite-migrations), translated as is.
-- `position` keeps insertion order where SQLite used its rowid to break ties.
CREATE EXTENSION IF NOT EXISTS citext;
--> statement-breakpoint
CREATE TABLE "user" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email CITEXT NOT NULL UNIQUE,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  image TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  role TEXT NOT NULL DEFAULT 'collaborator' CHECK (role IN ('admin', 'collaborator')),
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  instance_owner BOOLEAN NOT NULL DEFAULT FALSE,
  last_organization_id TEXT
);
--> statement-breakpoint
CREATE UNIQUE INDEX single_admin_idx ON "user"(role) WHERE role = 'admin';
--> statement-breakpoint
CREATE TABLE organization (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE CHECK (key ~ '^[A-Z]{3}$'),
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 400),
  created_by TEXT REFERENCES "user"(id),
  created_at TIMESTAMPTZ NOT NULL,
  github_organization TEXT,
  logo_updated_at TIMESTAMPTZ
);
--> statement-breakpoint
CREATE TABLE organization_logo (
  organization_id TEXT PRIMARY KEY REFERENCES organization(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  data BYTEA NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
--> statement-breakpoint
CREATE TABLE membership (
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'collaborator')),
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (organization_id, user_id)
);
--> statement-breakpoint
CREATE INDEX membership_user_idx ON membership(user_id);
--> statement-breakpoint
CREATE TABLE session (
  id TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL,
  token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX session_user_idx ON session(user_id);
--> statement-breakpoint
CREATE TABLE account (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  access_token TEXT,
  refresh_token TEXT,
  id_token TEXT,
  access_token_expires_at TIMESTAMPTZ,
  refresh_token_expires_at TIMESTAMPTZ,
  scope TEXT,
  password TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX account_provider_idx ON account(provider_id, account_id);
--> statement-breakpoint
CREATE INDEX account_user_idx ON account(user_id);
--> statement-breakpoint
CREATE TABLE verification (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
--> statement-breakpoint
CREATE INDEX verification_identifier_idx ON verification(identifier);
--> statement-breakpoint
CREATE TABLE installation (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision TEXT NOT NULL,
  snapshot TEXT NOT NULL,
  initialized_at TIMESTAMPTZ NOT NULL
);
--> statement-breakpoint
CREATE TABLE configuration_change (
  key TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  from_revision TEXT NOT NULL,
  to_revision TEXT NOT NULL,
  before_snapshot TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL
);
--> statement-breakpoint
CREATE TABLE invitation (
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  email CITEXT NOT NULL,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_by TEXT NOT NULL REFERENCES "user"(id),
  PRIMARY KEY (organization_id, email)
);
--> statement-breakpoint
CREATE TABLE task_project (
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  prefix TEXT NOT NULL CHECK (length(prefix) BETWEEN 2 AND 5 AND prefix ~ '^[A-Z]*$'),
  system BOOLEAN NOT NULL DEFAULT FALSE,
  counter INTEGER NOT NULL DEFAULT 0 CHECK (counter >= 0),
  name TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (organization_id, key),
  UNIQUE (organization_id, prefix)
);
--> statement-breakpoint
CREATE TABLE task_agent (
  key TEXT PRIMARY KEY
);
--> statement-breakpoint
CREATE TABLE task (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organization(id),
  identifier TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 180),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 8000),
  project_key TEXT NOT NULL,
  assignee_agent_key TEXT REFERENCES task_agent(key),
  assignee_id TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  target_date TEXT CHECK (target_date IS NULL OR target_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  repositories JSONB NOT NULL DEFAULT '[]',
  labels JSONB NOT NULL DEFAULT '[]',
  pull_requests JSONB NOT NULL DEFAULT '[]',
  resolution TEXT CHECK (resolution IS NULL OR length(resolution) BETWEEN 1 AND 8000),
  archived_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'backlog' CHECK (status IN ('backlog', 'todo', 'in_progress', 'in_review', 'blocked', 'done', 'cancelled')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by TEXT NOT NULL REFERENCES "user"(id),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  position BIGSERIAL NOT NULL,
  UNIQUE (organization_id, identifier),
  FOREIGN KEY (organization_id, project_key) REFERENCES task_project(organization_id, key)
);
--> statement-breakpoint
CREATE INDEX task_project_idx ON task(organization_id, project_key);
--> statement-breakpoint
CREATE INDEX task_created_idx ON task(created_at);
--> statement-breakpoint
CREATE INDEX task_archived_idx ON task(archived_at);
--> statement-breakpoint
CREATE INDEX task_assignee_idx ON task(organization_id, assignee_id);
--> statement-breakpoint
CREATE TABLE task_event (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES task(id),
  actor_id TEXT NOT NULL REFERENCES "user"(id),
  action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'transitioned')),
  from_status TEXT CHECK (from_status IN ('backlog', 'todo', 'in_progress', 'in_review', 'blocked', 'done', 'cancelled')),
  to_status TEXT NOT NULL CHECK (to_status IN ('backlog', 'todo', 'in_progress', 'in_review', 'blocked', 'done', 'cancelled')),
  version INTEGER NOT NULL CHECK (version >= 1),
  note TEXT CHECK (note IS NULL OR length(note) <= 8000),
  agent_key TEXT,
  created_at TIMESTAMPTZ NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX task_event_version_idx ON task_event(task_id, version);
--> statement-breakpoint
CREATE TABLE task_comment (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES task(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES "user"(id),
  agent_key TEXT,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  edited_at TIMESTAMPTZ
);
--> statement-breakpoint
CREATE INDEX task_comment_task_idx ON task_comment(task_id, created_at);
--> statement-breakpoint
CREATE TABLE task_label (
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (organization_id, name)
);
--> statement-breakpoint
CREATE TABLE chat_session (
  id TEXT PRIMARY KEY,
  organization_id TEXT,
  agent_key TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
  harness TEXT NOT NULL CHECK (harness IN ('claude', 'codex', 'opencode')),
  model TEXT NOT NULL CHECK (length(model) BETWEEN 1 AND 160),
  effort TEXT CHECK (effort IS NULL OR effort IN ('minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra')),
  project_key TEXT,
  runtime_session_id TEXT UNIQUE,
  session_started BOOLEAN NOT NULL DEFAULT FALSE,
  titled BOOLEAN NOT NULL DEFAULT FALSE,
  created_by TEXT NOT NULL REFERENCES "user"(id),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  position BIGSERIAL NOT NULL
);
--> statement-breakpoint
CREATE INDEX chat_session_owner_idx ON chat_session(created_by, updated_at);
--> statement-breakpoint
CREATE INDEX chat_session_organization_idx ON chat_session(organization_id, created_by, updated_at);
--> statement-breakpoint
CREATE TABLE chat_run (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES chat_session(id),
  parent_run_id TEXT REFERENCES chat_run(id),
  external_ref TEXT,
  agent_key TEXT NOT NULL,
  harness TEXT NOT NULL CHECK (harness IN ('claude', 'codex', 'opencode')),
  model TEXT NOT NULL,
  effort TEXT CHECK (effort IS NULL OR effort IN ('minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra')),
  origin TEXT NOT NULL CHECK (origin IN ('selected', 'inherited')),
  status TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'failed')),
  description TEXT NOT NULL DEFAULT '',
  error TEXT,
  error_kind TEXT CHECK (error_kind IS NULL OR error_kind IN ('limit', 'auth')),
  stopped BOOLEAN NOT NULL DEFAULT FALSE,
  initiated_by TEXT NOT NULL REFERENCES "user"(id),
  started_at TIMESTAMPTZ NOT NULL,
  finished_at TIMESTAMPTZ,
  position BIGSERIAL NOT NULL
);
--> statement-breakpoint
CREATE INDEX chat_run_session_idx ON chat_run(session_id);
--> statement-breakpoint
CREATE UNIQUE INDEX chat_run_active_idx ON chat_run(session_id) WHERE status = 'running' AND parent_run_id IS NULL;
--> statement-breakpoint
CREATE TABLE chat_message (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES chat_session(id),
  seq INTEGER NOT NULL CHECK (seq >= 1),
  role TEXT NOT NULL CHECK (role IN ('user', 'ceo', 'worker')),
  author_id TEXT REFERENCES "user"(id),
  run_id TEXT REFERENCES chat_run(id),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 100000),
  created_at TIMESTAMPTZ NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX chat_message_seq_idx ON chat_message(session_id, seq);
--> statement-breakpoint
CREATE TABLE chat_activity (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES chat_session(id),
  run_id TEXT NOT NULL REFERENCES chat_run(id),
  seq INTEGER NOT NULL CHECK (seq >= 1),
  agent TEXT NOT NULL CHECK (agent IN ('ceo', 'worker')),
  kind TEXT NOT NULL DEFAULT 'tool' CHECK (kind IN ('tool', 'thinking', 'delegation', 'output')),
  text TEXT NOT NULL CHECK (length(text) <= 20000),
  created_at TIMESTAMPTZ NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX chat_activity_seq_idx ON chat_activity(session_id, seq);
--> statement-breakpoint
CREATE TABLE chat_runtime_session (
  session_id TEXT NOT NULL REFERENCES chat_session(id),
  agent_key TEXT NOT NULL,
  harness TEXT NOT NULL CHECK (harness IN ('claude', 'codex', 'opencode')),
  runtime_session_id TEXT,
  started BOOLEAN NOT NULL DEFAULT FALSE,
  synced_seq INTEGER NOT NULL DEFAULT 0 CHECK (synced_seq >= 0),
  PRIMARY KEY (session_id, agent_key, harness)
);
--> statement-breakpoint
CREATE TABLE skill (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  owner_user_id TEXT REFERENCES "user"(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 64 AND name ~ '^[a-z][a-z0-9-]*$' AND name NOT LIKE 'org-%'),
  archived_at TIMESTAMPTZ,
  published_from TEXT REFERENCES skill(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX skill_organization_name_idx ON skill(organization_id, name) WHERE owner_user_id IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX skill_personal_name_idx ON skill(organization_id, owner_user_id, name) WHERE owner_user_id IS NOT NULL;
--> statement-breakpoint
CREATE TABLE skill_version (
  id TEXT PRIMARY KEY,
  skill_id TEXT NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  number INTEGER NOT NULL CHECK (number >= 1),
  description TEXT NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 1024),
  files JSONB NOT NULL,
  content_hash TEXT NOT NULL,
  author_id TEXT NOT NULL REFERENCES "user"(id),
  task_id TEXT,
  note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 800),
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE (skill_id, number)
);
--> statement-breakpoint
CREATE TABLE skill_publication (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  source_skill_id TEXT NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  source_version_id TEXT NOT NULL REFERENCES skill_version(id) ON DELETE CASCADE,
  target_skill_id TEXT,
  target_version INTEGER NOT NULL DEFAULT -1 CHECK (target_version >= -1),
  task_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL,
  decided_at TIMESTAMPTZ
);
--> statement-breakpoint
CREATE TABLE agent (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  key TEXT NOT NULL CHECK (length(key) BETWEEN 2 AND 40 AND key ~ '^[a-z][a-z0-9-]*$'),
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  UNIQUE (organization_id, key)
);
--> statement-breakpoint
CREATE TABLE agent_version (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agent(id) ON DELETE CASCADE,
  number INTEGER NOT NULL CHECK (number >= 1),
  name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 60),
  description TEXT NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 400),
  reports_to TEXT,
  skills JSONB NOT NULL DEFAULT '[]',
  instructions TEXT NOT NULL CHECK (length(btrim(instructions)) BETWEEN 1 AND 20000),
  author_id TEXT NOT NULL REFERENCES "user"(id),
  task_id TEXT,
  note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 800),
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE (agent_id, number)
);
--> statement-breakpoint
CREATE TABLE repository (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  project_key TEXT NOT NULL,
  github TEXT NOT NULL CHECK (github ~ '^[A-Za-z0-9].*/[A-Za-z0-9._-]' AND length(github) <= 140),
  layer TEXT NOT NULL CHECK (length(btrim(layer)) BETWEEN 1 AND 60),
  purpose TEXT NOT NULL CHECK (length(btrim(purpose)) BETWEEN 1 AND 400),
  branch_model JSONB,
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE (organization_id, github),
  FOREIGN KEY (organization_id, project_key) REFERENCES task_project(organization_id, key) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE user_mfa (
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  secret TEXT NOT NULL,
  confirmed_at TIMESTAMPTZ,
  last_step INTEGER NOT NULL DEFAULT 0,
  backup_codes TEXT NOT NULL DEFAULT '[]'
);
--> statement-breakpoint
CREATE TABLE publication (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  mode TEXT NOT NULL CHECK (mode IN ('off', 'cloudflare', 'ngrok')),
  hostname TEXT,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL
);
--> statement-breakpoint
CREATE TABLE worktree (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  repository TEXT NOT NULL,
  branch TEXT NOT NULL,
  task_id TEXT REFERENCES task(id) ON DELETE SET NULL,
  path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE (organization_id, user_id, repository, branch)
);
--> statement-breakpoint
CREATE INDEX worktree_branch_idx ON worktree(organization_id, repository, branch);
