CREATE TABLE chat_session (
  id TEXT PRIMARY KEY NOT NULL,
  agent_key TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
  harness TEXT NOT NULL CHECK (harness IN ('claude')),
  model TEXT NOT NULL CHECK (model IN ('opus', 'sonnet', 'haiku')),
  claude_session_id TEXT NOT NULL UNIQUE,
  session_started INTEGER NOT NULL DEFAULT 0 CHECK (session_started IN (0, 1)),
  titled INTEGER NOT NULL DEFAULT 0 CHECK (titled IN (0, 1)),
  created_by TEXT NOT NULL REFERENCES user(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX chat_session_owner_idx ON chat_session(created_by, updated_at);
--> statement-breakpoint
CREATE TABLE chat_run (
  id TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL REFERENCES chat_session(id),
  parent_run_id TEXT REFERENCES chat_run(id),
  external_ref TEXT,
  agent_key TEXT NOT NULL,
  harness TEXT NOT NULL CHECK (harness IN ('claude')),
  model TEXT NOT NULL,
  origin TEXT NOT NULL CHECK (origin IN ('selected', 'inherited')),
  status TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'failed')),
  description TEXT NOT NULL DEFAULT '',
  error TEXT,
  initiated_by TEXT NOT NULL REFERENCES user(id),
  started_at INTEGER NOT NULL,
  finished_at INTEGER
);
--> statement-breakpoint
CREATE INDEX chat_run_session_idx ON chat_run(session_id);
--> statement-breakpoint
CREATE UNIQUE INDEX chat_run_active_idx ON chat_run(session_id) WHERE status = 'running' AND parent_run_id IS NULL;
--> statement-breakpoint
CREATE TABLE chat_message (
  id TEXT PRIMARY KEY NOT NULL,
  session_id TEXT NOT NULL REFERENCES chat_session(id),
  seq INTEGER NOT NULL CHECK (seq >= 1),
  role TEXT NOT NULL CHECK (role IN ('user', 'ceo', 'worker')),
  author_id TEXT REFERENCES user(id),
  run_id TEXT REFERENCES chat_run(id),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 100000),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX chat_message_seq_idx ON chat_message(session_id, seq);
--> statement-breakpoint
-- Task-bound conversations become ordinary CEO sessions titled after their task.
INSERT INTO chat_session (id, agent_key, title, harness, model, claude_session_id, session_started, titled, created_by, created_at, updated_at)
  SELECT c.id, 'ceo', substr(t.identifier || ' · ' || t.title, 1, 80), c.harness, c.model, c.session_id, c.session_started, 1, c.created_by, c.created_at, c.created_at
  FROM agent_conversation c JOIN task t ON t.id = c.task_id;
--> statement-breakpoint
INSERT INTO chat_run (id, session_id, parent_run_id, external_ref, agent_key, harness, model, origin, status, description, error, initiated_by, started_at, finished_at)
  SELECT id, conversation_id, NULL, external_ref, agent_key, harness, model, origin, status, description, error, initiated_by, started_at, finished_at
  FROM agent_run WHERE parent_run_id IS NULL;
--> statement-breakpoint
INSERT INTO chat_run (id, session_id, parent_run_id, external_ref, agent_key, harness, model, origin, status, description, error, initiated_by, started_at, finished_at)
  SELECT id, conversation_id, parent_run_id, external_ref, agent_key, harness, model, origin, status, description, error, initiated_by, started_at, finished_at
  FROM agent_run WHERE parent_run_id IS NOT NULL;
--> statement-breakpoint
INSERT INTO chat_message (id, session_id, seq, role, author_id, run_id, body, created_at)
  SELECT id, conversation_id, seq, role, author_id, run_id, body, created_at FROM agent_message;
--> statement-breakpoint
DROP TABLE agent_message;
--> statement-breakpoint
DROP TABLE agent_run;
--> statement-breakpoint
DROP TABLE agent_conversation;
