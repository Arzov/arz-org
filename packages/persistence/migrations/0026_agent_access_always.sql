-- Agents may always run commands and change files where the host's sandbox works, so the per-organization switch goes.
ALTER TABLE organization DROP COLUMN agent_access;
