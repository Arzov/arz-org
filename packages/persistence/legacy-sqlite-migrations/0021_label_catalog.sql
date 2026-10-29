-- Task type and department give way to labels, and labels become an administrator-managed vocabulary per organization.
CREATE TABLE task_label (
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  created_by TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (organization_id, name)
);
--> statement-breakpoint
-- What the old fields said is kept as labels on each task (the default type adds nothing).
UPDATE task SET labels = json_insert(labels, '$[#]', 'type:' || type)
  WHERE type <> 'task' AND NOT EXISTS (SELECT 1 FROM json_each(task.labels) WHERE value = 'type:' || task.type);
--> statement-breakpoint
UPDATE task SET labels = json_insert(labels, '$[#]', 'dept:' || department)
  WHERE department IS NOT NULL AND NOT EXISTS (SELECT 1 FROM json_each(task.labels) WHERE value = 'dept:' || task.department);
--> statement-breakpoint
-- Every label already in use joins its organization's vocabulary, so existing tasks stay editable.
INSERT OR IGNORE INTO task_label (organization_id, name, created_by, created_at)
  SELECT DISTINCT t.organization_id, j.value, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000 FROM task t, json_each(t.labels) j;
--> statement-breakpoint
ALTER TABLE task DROP COLUMN type;
--> statement-breakpoint
ALTER TABLE task DROP COLUMN department;
