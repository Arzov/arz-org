CREATE TABLE agent_conversation (
  id TEXT PRIMARY KEY NOT NULL,
  task_id TEXT NOT NULL UNIQUE REFERENCES task(id),
  harness TEXT NOT NULL CHECK (harness IN ('claude')),
  model TEXT NOT NULL CHECK (model IN ('opus', 'sonnet', 'haiku')),
  session_id TEXT NOT NULL UNIQUE,
  session_started INTEGER NOT NULL DEFAULT 0 CHECK (session_started IN (0, 1)),
  created_by TEXT NOT NULL REFERENCES user(id),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE agent_run (
  id TEXT PRIMARY KEY NOT NULL,
  conversation_id TEXT NOT NULL REFERENCES agent_conversation(id),
  parent_run_id TEXT REFERENCES agent_run(id),
  external_ref TEXT,
  agent_key TEXT NOT NULL CHECK (agent_key IN ('ceo', 'worker')),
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
CREATE INDEX agent_run_conversation_idx ON agent_run(conversation_id);
--> statement-breakpoint
CREATE UNIQUE INDEX agent_run_active_idx ON agent_run(conversation_id) WHERE status = 'running' AND parent_run_id IS NULL;
--> statement-breakpoint
CREATE TABLE agent_message (
  id TEXT PRIMARY KEY NOT NULL,
  conversation_id TEXT NOT NULL REFERENCES agent_conversation(id),
  seq INTEGER NOT NULL CHECK (seq >= 1),
  role TEXT NOT NULL CHECK (role IN ('user', 'ceo', 'worker')),
  author_id TEXT REFERENCES user(id),
  run_id TEXT REFERENCES agent_run(id),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 100000),
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX agent_message_seq_idx ON agent_message(conversation_id, seq);
