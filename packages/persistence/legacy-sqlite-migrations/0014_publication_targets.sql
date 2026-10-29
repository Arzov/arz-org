-- Keep the submitted target identity/version immutable. Zero means no target existed;
-- legacy proposals remain unknown (-1) and must be cancelled and resubmitted before approval.
ALTER TABLE skill_publication ADD COLUMN target_skill_id TEXT;
--> statement-breakpoint
ALTER TABLE skill_publication ADD COLUMN target_version INTEGER NOT NULL DEFAULT -1 CHECK (target_version >= -1);
