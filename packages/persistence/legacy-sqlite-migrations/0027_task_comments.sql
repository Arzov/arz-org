-- Observations people (or their agents) write on a task. They never change the task or its version.
CREATE TABLE task_comment (
  id TEXT PRIMARY KEY NOT NULL,
  task_id TEXT NOT NULL REFERENCES task(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES user(id),
  agent_key TEXT,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  edited_at INTEGER
);
--> statement-breakpoint
CREATE INDEX task_comment_task_idx ON task_comment(task_id, created_at);
