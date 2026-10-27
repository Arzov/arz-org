ALTER TABLE chat_run ADD COLUMN error_kind TEXT CHECK (error_kind IS NULL OR error_kind IN ('limit', 'auth'));
--> statement-breakpoint
CREATE TABLE chat_activity (
  id TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL REFERENCES chat_session(id),
  run_id TEXT NOT NULL REFERENCES chat_run(id),
  seq INTEGER NOT NULL CHECK (seq >= 1),
  agent TEXT NOT NULL CHECK (agent IN ('ceo', 'worker')),
  text TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 400),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX chat_activity_seq_idx ON chat_activity(session_id, seq);
--> statement-breakpoint
-- One CLI session per (chat session, agent, runtime); synced_seq is the last chat message that runtime has seen.
CREATE TABLE chat_runtime_session (
  session_id TEXT NOT NULL REFERENCES chat_session(id),
  agent_key TEXT NOT NULL,
  harness TEXT NOT NULL CHECK (harness IN ('claude', 'codex', 'opencode')),
  runtime_session_id TEXT,
  started INTEGER NOT NULL DEFAULT 0 CHECK (started IN (0, 1)),
  synced_seq INTEGER NOT NULL DEFAULT 0 CHECK (synced_seq >= 0),
  PRIMARY KEY (session_id, agent_key, harness)
);
--> statement-breakpoint
INSERT INTO chat_runtime_session (session_id, agent_key, harness, runtime_session_id, started, synced_seq)
  SELECT s.id, s.agent_key, s.harness, s.runtime_session_id, s.session_started,
    CASE WHEN s.session_started = 1 THEN COALESCE((SELECT max(m.seq) FROM chat_message m WHERE m.session_id = s.id), 0) ELSE 0 END
  FROM chat_session s;
