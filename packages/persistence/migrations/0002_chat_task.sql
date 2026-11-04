CREATE TABLE chat_task_link (
  session_id text PRIMARY KEY REFERENCES chat_session(id) ON DELETE CASCADE,
  task_id text NOT NULL REFERENCES task(id) ON DELETE CASCADE
);
