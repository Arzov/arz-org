CREATE TABLE "chat_artifact" (
 "id" text PRIMARY KEY,
 "organization_id" text NOT NULL REFERENCES "organization"("id") ON DELETE CASCADE,
 "owner_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
 "session_id" text NOT NULL REFERENCES "chat_session"("id") ON DELETE CASCADE,
 "name" text NOT NULL,
 "size" integer NOT NULL CHECK ("size" >= 0 AND "size" <= 10485760),
 "mime" text NOT NULL,
 "sha256" text NOT NULL,
 "source" text NOT NULL CHECK ("source" IN ('upload', 'generated')),
 "run_id" text,
 "created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "chat_artifact_session_idx" ON "chat_artifact" ("session_id");
