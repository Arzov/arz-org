-- Organization and project keys are three uppercase letters (ARZ). Existing keys convert: organizations to their first
-- three letters, projects to their task prefix (the reserved system scope becomes ORG).
CREATE TABLE organization_next (
  id TEXT PRIMARY KEY NOT NULL,
  key TEXT NOT NULL UNIQUE CHECK (key GLOB '[A-Z][A-Z][A-Z]'),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 400),
  created_by TEXT REFERENCES user(id),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO organization_next (id, key, name, description, created_by, created_at)
  SELECT id, upper(substr(replace(key, '-', ''), 1, 3)), name, description, created_by, created_at FROM organization;
--> statement-breakpoint
DROP TABLE organization;
--> statement-breakpoint
ALTER TABLE organization_next RENAME TO organization;
--> statement-breakpoint
CREATE TABLE project_key_map AS
  SELECT organization_id, key AS old_key,
    CASE WHEN system = 1 THEN 'ORG' WHEN length(prefix) = 3 THEN prefix ELSE upper(substr(replace(key, '-', ''), 1, 3)) END AS new_key
  FROM task_project;
--> statement-breakpoint
UPDATE task SET project_key = (SELECT new_key FROM project_key_map m WHERE m.organization_id = task.organization_id AND m.old_key = task.project_key);
--> statement-breakpoint
UPDATE repository SET project_key = (SELECT new_key FROM project_key_map m WHERE m.organization_id = repository.organization_id AND m.old_key = repository.project_key);
--> statement-breakpoint
UPDATE task_project SET key = (SELECT new_key FROM project_key_map m WHERE m.organization_id = task_project.organization_id AND m.old_key = task_project.key);
--> statement-breakpoint
DROP TABLE project_key_map;
