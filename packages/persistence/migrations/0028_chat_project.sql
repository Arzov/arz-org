-- A chat may work on one project (optional): the agent is told about it and its repositories.
ALTER TABLE chat_session ADD COLUMN project_key TEXT;
