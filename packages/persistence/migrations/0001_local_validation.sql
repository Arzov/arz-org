CREATE TABLE local_validation_revision (
  id text PRIMARY KEY,
  task_id text NOT NULL REFERENCES task(id) ON DELETE CASCADE,
  request_id text NOT NULL UNIQUE,
  payload jsonb NOT NULL,
  repository text NOT NULL,
  branch text NOT NULL,
  commit_sha text NOT NULL,
  instructions text NOT NULL,
  created_by text NOT NULL REFERENCES "user"(id),
  author_name text NOT NULL,
  created_at timestamptz NOT NULL,
  position bigserial NOT NULL,
  CONSTRAINT local_validation_revision_sha CHECK (commit_sha ~ '^[a-fA-F0-9]{40}$'),
  CONSTRAINT local_validation_revision_instructions CHECK (length(trim(instructions)) > 0 AND length(instructions) <= 8000)
);
--> statement-breakpoint
CREATE INDEX local_validation_revision_task_idx ON local_validation_revision(task_id, position);
--> statement-breakpoint
CREATE TABLE local_validation_report (
  id text PRIMARY KEY,
  revision_id text NOT NULL REFERENCES local_validation_revision(id) ON DELETE CASCADE,
  request_id text NOT NULL UNIQUE,
  payload jsonb NOT NULL,
  outcome text NOT NULL,
  feedback text NOT NULL,
  environment text NOT NULL,
  created_by text NOT NULL REFERENCES "user"(id),
  author_name text NOT NULL,
  created_at timestamptz NOT NULL,
  position bigserial NOT NULL,
  CONSTRAINT local_validation_report_outcome CHECK (outcome IN ('passed', 'changes_requested', 'blocked')),
  CONSTRAINT local_validation_report_feedback CHECK (length(trim(feedback)) > 0 AND length(feedback) <= 8000),
  CONSTRAINT local_validation_report_environment CHECK (length(trim(environment)) > 0 AND length(environment) <= 2000)
);
--> statement-breakpoint
CREATE INDEX local_validation_report_revision_idx ON local_validation_report(revision_id, position);
