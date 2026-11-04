ALTER TABLE chat_session ADD COLUMN repositories jsonb NOT NULL DEFAULT '[]'::jsonb;
