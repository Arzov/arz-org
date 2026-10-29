-- One server, several organizations: memberships carry the role; projects, tasks, chats and invitations belong to one organization.
CREATE TABLE organization (
  id TEXT PRIMARY KEY NOT NULL,
  key TEXT NOT NULL UNIQUE CHECK (length(key) BETWEEN 2 AND 32 AND key GLOB '[a-z]*' AND key NOT GLOB '*[^a-z0-9-]*'),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 400),
  created_by TEXT REFERENCES user(id),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE membership (
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'collaborator')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (organization_id, user_id)
);
--> statement-breakpoint
CREATE INDEX membership_user_idx ON membership(user_id);
--> statement-breakpoint
ALTER TABLE user ADD COLUMN instance_owner INTEGER NOT NULL DEFAULT 0 CHECK (instance_owner IN (0, 1));
--> statement-breakpoint
-- Application-maintained (cleared when a membership ends), so the column stays a plain reference.
ALTER TABLE user ADD COLUMN last_organization_id TEXT;
--> statement-breakpoint
-- An existing installation becomes its first organization; its earliest administrator owns the instance.
INSERT INTO organization (id, key, name, description, created_by, created_at)
  SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))),
    json_extract(snapshot, '$.organization.key'), json_extract(snapshot, '$.organization.name'), '',
    (SELECT id FROM user WHERE role = 'admin' ORDER BY created_at LIMIT 1), initialized_at
  FROM installation WHERE id = 1 AND EXISTS (SELECT 1 FROM user);
--> statement-breakpoint
INSERT INTO membership (organization_id, user_id, role, created_at)
  SELECT organization.id, user.id, user.role, user.created_at FROM user, organization;
--> statement-breakpoint
UPDATE user SET instance_owner = 1 WHERE id = (SELECT id FROM user WHERE role = 'admin' ORDER BY created_at LIMIT 1);
--> statement-breakpoint
-- Projects are per organization; their prefix scopes task identifiers. `ORG` is the reserved system scope.
CREATE TABLE task_project_next (
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  prefix TEXT NOT NULL CHECK (length(prefix) BETWEEN 2 AND 5 AND prefix NOT GLOB '*[^A-Z]*'),
  system INTEGER NOT NULL DEFAULT 0 CHECK (system IN (0, 1)),
  counter INTEGER NOT NULL DEFAULT 0 CHECK (counter >= 0),
  PRIMARY KEY (organization_id, key),
  UNIQUE (organization_id, prefix)
);
--> statement-breakpoint
INSERT INTO task_project_next (organization_id, key, prefix, system, counter)
  SELECT (SELECT id FROM organization), key, acronym, 0, counter FROM task_project WHERE EXISTS (SELECT 1 FROM organization);
--> statement-breakpoint
INSERT INTO task_project_next (organization_id, key, prefix, system, counter) SELECT id, 'org', 'ORG', 1, 0 FROM organization;
--> statement-breakpoint
CREATE TABLE task_next (
  id TEXT PRIMARY KEY NOT NULL,
  organization_id TEXT NOT NULL REFERENCES organization(id),
  identifier TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 180),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 8000),
  project_key TEXT NOT NULL,
  assignee_agent_key TEXT REFERENCES task_agent(key),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'backlog' CHECK (status IN ('backlog', 'todo', 'in_progress', 'in_review', 'blocked', 'done', 'cancelled')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by TEXT NOT NULL REFERENCES user(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  type TEXT NOT NULL DEFAULT 'task' CHECK (type IN ('feature', 'task', 'bug', 'chore', 'campaign', 'decision', 'skill-candidate')),
  department TEXT CHECK (department IS NULL OR department IN ('str', 'tch', 'grw', 'dsn', 'lgl', 'fin')),
  target_date TEXT CHECK (target_date IS NULL OR target_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  resolution TEXT CHECK (resolution IS NULL OR length(resolution) BETWEEN 1 AND 8000),
  archived_at INTEGER,
  repositories TEXT NOT NULL DEFAULT '[]',
  UNIQUE (organization_id, identifier),
  FOREIGN KEY (organization_id, project_key) REFERENCES task_project_next(organization_id, key)
);
--> statement-breakpoint
INSERT INTO task_next (id, organization_id, identifier, title, description, project_key, assignee_agent_key, priority, status, version, created_by, created_at, updated_at, type, department, target_date, resolution, archived_at, repositories)
  SELECT id, (SELECT id FROM organization), identifier, title, description, project_key, assignee_agent_key, priority, status, version, created_by, created_at, updated_at, type, department, target_date, resolution, archived_at, repositories FROM task;
--> statement-breakpoint
DROP TABLE task;
--> statement-breakpoint
ALTER TABLE task_next RENAME TO task;
--> statement-breakpoint
DROP TABLE task_project;
--> statement-breakpoint
ALTER TABLE task_project_next RENAME TO task_project;
--> statement-breakpoint
CREATE INDEX task_project_idx ON task(organization_id, project_key);
--> statement-breakpoint
CREATE INDEX task_created_idx ON task(created_at);
--> statement-breakpoint
CREATE INDEX task_archived_idx ON task(archived_at);
--> statement-breakpoint
ALTER TABLE chat_session ADD COLUMN organization_id TEXT;
--> statement-breakpoint
UPDATE chat_session SET organization_id = (SELECT id FROM organization);
--> statement-breakpoint
CREATE INDEX chat_session_organization_idx ON chat_session(organization_id, created_by, updated_at);
--> statement-breakpoint
-- Invitations join one organization, always as collaborator; an email may be invited by several organizations.
CREATE TABLE invitation_next (
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_by TEXT NOT NULL REFERENCES user(id),
  PRIMARY KEY (organization_id, email)
);
--> statement-breakpoint
INSERT INTO invitation_next (organization_id, email, name, token_hash, expires_at, created_by)
  SELECT (SELECT id FROM organization), email, name, token_hash, expires_at, created_by FROM invitation WHERE EXISTS (SELECT 1 FROM organization);
--> statement-breakpoint
DROP TABLE invitation;
--> statement-breakpoint
ALTER TABLE invitation_next RENAME TO invitation;
