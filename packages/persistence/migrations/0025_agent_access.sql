-- Whether agents may run commands and change files (inside a sandbox) or only read. Read-only until an admin decides.
ALTER TABLE organization ADD COLUMN agent_access TEXT NOT NULL DEFAULT 'read' CHECK (agent_access IN ('read', 'write'));
