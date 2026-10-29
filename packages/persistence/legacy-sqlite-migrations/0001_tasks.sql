CREATE TABLE task_project (
  key TEXT PRIMARY KEY NOT NULL,
  acronym TEXT NOT NULL UNIQUE,
  counter INTEGER NOT NULL DEFAULT 0 CHECK (counter >= 0)
);
--> statement-breakpoint
CREATE TABLE task_agent (
  key TEXT PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE task (
  id TEXT PRIMARY KEY NOT NULL,
  identifier TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 180),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 8000),
  project_key TEXT NOT NULL REFERENCES task_project(key),
  assignee_agent_key TEXT REFERENCES task_agent(key),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'backlog' CHECK (status IN ('backlog', 'todo', 'in_progress', 'in_review', 'blocked', 'done', 'cancelled')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by TEXT NOT NULL REFERENCES user(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX task_project_idx ON task(project_key);
--> statement-breakpoint
CREATE INDEX task_created_idx ON task(created_at);
--> statement-breakpoint
CREATE TABLE task_event (
  id TEXT PRIMARY KEY NOT NULL,
  task_id TEXT NOT NULL REFERENCES task(id),
  actor_id TEXT NOT NULL REFERENCES user(id),
  action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'transitioned')),
  from_status TEXT CHECK (from_status IN ('backlog', 'todo', 'in_progress', 'in_review', 'blocked', 'done', 'cancelled')),
  to_status TEXT NOT NULL CHECK (to_status IN ('backlog', 'todo', 'in_progress', 'in_review', 'blocked', 'done', 'cancelled')),
  version INTEGER NOT NULL CHECK (version >= 1),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX task_event_version_idx ON task_event(task_id, version);
