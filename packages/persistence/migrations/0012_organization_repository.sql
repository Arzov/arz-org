-- Commit of the central organization repository a snapshot came from; NULL for configuration baked into the image.
ALTER TABLE installation ADD COLUMN source_commit TEXT;
--> statement-breakpoint
ALTER TABLE configuration_change ADD COLUMN from_commit TEXT;
--> statement-breakpoint
ALTER TABLE configuration_change ADD COLUMN to_commit TEXT;
--> statement-breakpoint
-- Single row: the latest repository sync attempt and the last successful one.
CREATE TABLE organization_sync (
  id INTEGER PRIMARY KEY NOT NULL,
  last_attempt_at INTEGER NOT NULL,
  last_sync_at INTEGER,
  error TEXT
);
