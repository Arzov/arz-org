-- Repositories (short GitHub names from the project registry) a task touches; JSON array.
ALTER TABLE task ADD COLUMN repositories TEXT NOT NULL DEFAULT '[]';
