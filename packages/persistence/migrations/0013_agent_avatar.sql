-- Agents without an explicit character keep their automatic appearance.
ALTER TABLE agent_version ADD COLUMN avatar text;
