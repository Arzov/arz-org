ALTER TABLE chat_run DROP CONSTRAINT chat_run_origin_check;
--> statement-breakpoint
ALTER TABLE chat_run ADD CONSTRAINT chat_run_origin_check CHECK (origin IN ('selected', 'inherited', 'local-event'));
