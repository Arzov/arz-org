-- Timeline entries now distinguish tool use, provider thinking and delegation; thinking may be long or withheld.
CREATE TABLE chat_activity_next (
  id TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL REFERENCES chat_session(id),
  run_id TEXT NOT NULL REFERENCES chat_run(id),
  seq INTEGER NOT NULL CHECK (seq >= 1),
  agent TEXT NOT NULL CHECK (agent IN ('ceo', 'worker')),
  kind TEXT NOT NULL DEFAULT 'tool' CHECK (kind IN ('tool', 'thinking', 'delegation')),
  text TEXT NOT NULL CHECK (length(text) <= 20000),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO chat_activity_next (id, session_id, run_id, seq, agent, kind, text, created_at)
  SELECT id, session_id, run_id, seq, agent, 'tool', text, created_at FROM chat_activity;
--> statement-breakpoint
DROP TABLE chat_activity;
--> statement-breakpoint
ALTER TABLE chat_activity_next RENAME TO chat_activity;
--> statement-breakpoint
CREATE UNIQUE INDEX chat_activity_seq_idx ON chat_activity(session_id, seq);
--> statement-breakpoint
ALTER TABLE chat_run ADD COLUMN stopped INTEGER NOT NULL DEFAULT 0 CHECK (stopped IN (0, 1));
