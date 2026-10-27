-- Rebuild chat tables so sessions and runs accept every harness (foreign keys are verified after migrating).
CREATE TABLE chat_session_next (
  id TEXT PRIMARY KEY NOT NULL,
  agent_key TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
  harness TEXT NOT NULL CHECK (harness IN ('claude', 'codex', 'opencode')),
  model TEXT NOT NULL CHECK (length(model) BETWEEN 1 AND 160),
  effort TEXT CHECK (effort IS NULL OR effort IN ('minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra')),
  runtime_session_id TEXT UNIQUE,
  session_started INTEGER NOT NULL DEFAULT 0 CHECK (session_started IN (0, 1)),
  titled INTEGER NOT NULL DEFAULT 0 CHECK (titled IN (0, 1)),
  created_by TEXT NOT NULL REFERENCES user(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO chat_session_next (id, agent_key, title, harness, model, effort, runtime_session_id, session_started, titled, created_by, created_at, updated_at)
  SELECT id, agent_key, title, harness, model, effort, claude_session_id, session_started, titled, created_by, created_at, updated_at FROM chat_session;
--> statement-breakpoint
CREATE TABLE chat_run_next (
  id TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL REFERENCES chat_session(id),
  parent_run_id TEXT REFERENCES chat_run(id),
  external_ref TEXT,
  agent_key TEXT NOT NULL,
  harness TEXT NOT NULL CHECK (harness IN ('claude', 'codex', 'opencode')),
  model TEXT NOT NULL,
  effort TEXT CHECK (effort IS NULL OR effort IN ('minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra')),
  origin TEXT NOT NULL CHECK (origin IN ('selected', 'inherited')),
  status TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'failed')),
  description TEXT NOT NULL DEFAULT '',
  error TEXT,
  initiated_by TEXT NOT NULL REFERENCES user(id),
  started_at INTEGER NOT NULL,
  finished_at INTEGER
);
--> statement-breakpoint
INSERT INTO chat_run_next SELECT id, session_id, parent_run_id, external_ref, agent_key, harness, model, effort, origin, status, description, error, initiated_by, started_at, finished_at FROM chat_run;
--> statement-breakpoint
DROP TABLE chat_run;
--> statement-breakpoint
DROP TABLE chat_session;
--> statement-breakpoint
ALTER TABLE chat_session_next RENAME TO chat_session;
--> statement-breakpoint
ALTER TABLE chat_run_next RENAME TO chat_run;
--> statement-breakpoint
CREATE INDEX chat_session_owner_idx ON chat_session(created_by, updated_at);
--> statement-breakpoint
CREATE INDEX chat_run_session_idx ON chat_run(session_id);
--> statement-breakpoint
CREATE UNIQUE INDEX chat_run_active_idx ON chat_run(session_id) WHERE status = 'running' AND parent_run_id IS NULL;
