ALTER TABLE task ADD COLUMN type TEXT NOT NULL DEFAULT 'task' CHECK (type IN ('feature', 'task', 'bug', 'chore', 'campaign', 'decision', 'skill-candidate'));
--> statement-breakpoint
ALTER TABLE task ADD COLUMN department TEXT CHECK (department IS NULL OR department IN ('str', 'tch', 'grw', 'dsn', 'lgl', 'fin'));
--> statement-breakpoint
ALTER TABLE task ADD COLUMN target_date TEXT CHECK (target_date IS NULL OR target_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]');
--> statement-breakpoint
ALTER TABLE task ADD COLUMN resolution TEXT CHECK (resolution IS NULL OR length(resolution) BETWEEN 1 AND 8000);
--> statement-breakpoint
ALTER TABLE task_event ADD COLUMN note TEXT CHECK (note IS NULL OR length(note) <= 8000);
--> statement-breakpoint
ALTER TABLE task_event ADD COLUMN agent_key TEXT;
