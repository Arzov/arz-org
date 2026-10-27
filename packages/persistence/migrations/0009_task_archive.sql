ALTER TABLE task ADD COLUMN archived_at INTEGER;
--> statement-breakpoint
CREATE INDEX task_archived_idx ON task(archived_at);
