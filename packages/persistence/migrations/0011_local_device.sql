CREATE TABLE local_device (
  id text PRIMARY KEY,
  organization_id text NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  capabilities jsonb NOT NULL,
  worktrees_root text,
  created_at timestamptz NOT NULL,
  last_connected_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE INDEX local_device_owner_idx ON local_device(organization_id, user_id, last_connected_at);
