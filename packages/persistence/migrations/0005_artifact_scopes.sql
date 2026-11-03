ALTER TABLE chat_artifact DROP CONSTRAINT chat_artifact_session_id_fkey;
--> statement-breakpoint
ALTER TABLE chat_artifact RENAME COLUMN session_id TO origin_session_id;
--> statement-breakpoint
ALTER TABLE chat_artifact ALTER COLUMN origin_session_id DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE chat_artifact ADD COLUMN project_key text;
--> statement-breakpoint
UPDATE chat_artifact a SET project_key = s.project_key FROM chat_session s WHERE a.origin_session_id = s.id;
--> statement-breakpoint
ALTER TABLE chat_artifact ADD CONSTRAINT chat_artifact_origin_session_id_chat_session_id_fk FOREIGN KEY (origin_session_id) REFERENCES chat_session(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE chat_artifact ADD CONSTRAINT chat_artifact_project_fk FOREIGN KEY (organization_id, project_key) REFERENCES task_project(organization_id, key) ON DELETE RESTRICT;
--> statement-breakpoint
CREATE TABLE artifact_run_context (
 run_id text PRIMARY KEY,
 owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
 organization_id text NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
 origin_session_id text REFERENCES chat_session(id) ON DELETE SET NULL,
 project_key text,
 created_at timestamp with time zone NOT NULL,
 position bigserial NOT NULL
);
--> statement-breakpoint
ALTER TABLE artifact_run_context ADD CONSTRAINT artifact_run_context_project_fk FOREIGN KEY (organization_id, project_key) REFERENCES task_project(organization_id, key) ON DELETE RESTRICT;
--> statement-breakpoint
CREATE INDEX artifact_run_context_session_idx ON artifact_run_context(origin_session_id);
--> statement-breakpoint
INSERT INTO artifact_run_context (run_id, owner_id, organization_id, origin_session_id, project_key, created_at)
SELECT r.id, s.created_by, s.organization_id, s.id, s.project_key, r.started_at
FROM chat_run r JOIN chat_session s ON s.id = r.session_id
WHERE r.parent_run_id IS NULL AND r.status = 'running' AND s.organization_id IS NOT NULL
ORDER BY r.position;
