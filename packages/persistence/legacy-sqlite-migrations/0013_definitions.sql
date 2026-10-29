-- Organization definitions live in the database, versioned: agents (organization-wide), skills (organization or personal),
-- projects (task scopes with name and description) and their repositories. Built-in `org-` skills ship with the app.
CREATE TABLE skill (
  id TEXT PRIMARY KEY NOT NULL,
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  owner_user_id TEXT REFERENCES user(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 64 AND name GLOB '[a-z]*' AND name NOT GLOB '*[^a-z0-9-]*' AND name NOT GLOB 'org-*'),
  archived_at INTEGER,
  published_from TEXT REFERENCES skill(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX skill_organization_name_idx ON skill(organization_id, name) WHERE owner_user_id IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX skill_personal_name_idx ON skill(organization_id, owner_user_id, name) WHERE owner_user_id IS NOT NULL;
--> statement-breakpoint
CREATE TABLE skill_version (
  id TEXT PRIMARY KEY NOT NULL,
  skill_id TEXT NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  number INTEGER NOT NULL CHECK (number >= 1),
  description TEXT NOT NULL CHECK (length(trim(description)) BETWEEN 1 AND 1024),
  files TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  author_id TEXT NOT NULL REFERENCES user(id),
  task_id TEXT,
  note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 800),
  created_at INTEGER NOT NULL,
  UNIQUE (skill_id, number)
);
--> statement-breakpoint
-- A collaborator's request to publish a personal skill version to the organization, decided by an admin through its ORG task.
CREATE TABLE skill_publication (
  id TEXT PRIMARY KEY NOT NULL,
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  source_skill_id TEXT NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  source_version_id TEXT NOT NULL REFERENCES skill_version(id) ON DELETE CASCADE,
  task_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'published', 'rejected')),
  created_at INTEGER NOT NULL,
  decided_at INTEGER
);
--> statement-breakpoint
CREATE TABLE agent (
  id TEXT PRIMARY KEY NOT NULL,
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  key TEXT NOT NULL CHECK (length(key) BETWEEN 2 AND 40 AND key GLOB '[a-z]*' AND key NOT GLOB '*[^a-z0-9-]*'),
  archived_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (organization_id, key)
);
--> statement-breakpoint
CREATE TABLE agent_version (
  id TEXT PRIMARY KEY NOT NULL,
  agent_id TEXT NOT NULL REFERENCES agent(id) ON DELETE CASCADE,
  number INTEGER NOT NULL CHECK (number >= 1),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 60),
  description TEXT NOT NULL CHECK (length(trim(description)) BETWEEN 1 AND 400),
  reports_to TEXT,
  skills TEXT NOT NULL DEFAULT '[]',
  instructions TEXT NOT NULL CHECK (length(trim(instructions)) BETWEEN 1 AND 20000),
  author_id TEXT NOT NULL REFERENCES user(id),
  task_id TEXT,
  note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 800),
  created_at INTEGER NOT NULL,
  UNIQUE (agent_id, number)
);
--> statement-breakpoint
ALTER TABLE task_project ADD COLUMN name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE task_project ADD COLUMN description TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
UPDATE task_project SET name = CASE WHEN system = 1 THEN 'Organization' ELSE upper(substr(key, 1, 1)) || substr(key, 2) END;
--> statement-breakpoint
CREATE TABLE repository (
  id TEXT PRIMARY KEY NOT NULL,
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  project_key TEXT NOT NULL,
  github TEXT NOT NULL CHECK (github GLOB '[A-Za-z0-9]*/[A-Za-z0-9._-]*' AND length(github) <= 140),
  layer TEXT NOT NULL CHECK (length(trim(layer)) BETWEEN 1 AND 60),
  purpose TEXT NOT NULL CHECK (length(trim(purpose)) BETWEEN 1 AND 400),
  branch_model TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (organization_id, github),
  FOREIGN KEY (organization_id, project_key) REFERENCES task_project(organization_id, key) ON DELETE CASCADE
);
