-- A task has at most one person responsible, so work is not duplicated. Agents are never assigned.
ALTER TABLE task ADD COLUMN assignee_id TEXT REFERENCES user(id) ON DELETE SET NULL;
--> statement-breakpoint
CREATE INDEX task_assignee_idx ON task(organization_id, assignee_id);
