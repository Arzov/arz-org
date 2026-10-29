-- An organization's photo: kept apart so reading organizations never loads the image; the row only knows when it changed.
CREATE TABLE organization_logo (
  organization_id TEXT PRIMARY KEY NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  data BLOB NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
ALTER TABLE organization ADD COLUMN logo_updated_at INTEGER;
