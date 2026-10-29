-- Who is working where, so agents working in parallel on one repository warn instead of colliding.
CREATE TABLE worktree (
  id TEXT PRIMARY KEY NOT NULL,
  organization_id TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  repository TEXT NOT NULL,
  branch TEXT NOT NULL,
  task_id TEXT REFERENCES task(id) ON DELETE SET NULL,
  path TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (organization_id, user_id, repository, branch)
);
--> statement-breakpoint
CREATE INDEX worktree_branch_idx ON worktree(organization_id, repository, branch);
