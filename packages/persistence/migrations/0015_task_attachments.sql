ALTER TABLE task ADD COLUMN labels TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE task ADD COLUMN pull_requests TEXT NOT NULL DEFAULT '[]';
