ALTER TABLE chat_session ADD COLUMN effort TEXT CHECK (effort IS NULL OR effort IN ('low', 'medium', 'high', 'xhigh', 'max'));
--> statement-breakpoint
ALTER TABLE chat_run ADD COLUMN effort TEXT CHECK (effort IS NULL OR effort IN ('low', 'medium', 'high', 'xhigh', 'max'));
