ALTER TABLE chat_message ADD COLUMN client_message_id text;
--> statement-breakpoint
ALTER TABLE chat_message ADD COLUMN request_payload text;
--> statement-breakpoint
CREATE UNIQUE INDEX chat_message_client_idx ON chat_message(session_id, author_id, client_message_id);
--> statement-breakpoint
CREATE TABLE chat_attachment (
  id text PRIMARY KEY,
  organization_id text NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  session_id text REFERENCES chat_session(id) ON DELETE CASCADE,
  name text NOT NULL, size integer NOT NULL CHECK (size >= 0 AND size <= 10485760),
  sha256 text NOT NULL, mime text NOT NULL,
  preview_kind text NOT NULL CHECK (preview_kind IN ('image', 'text', 'file')),
  created_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE INDEX chat_attachment_owner_idx ON chat_attachment(owner_id, organization_id);
--> statement-breakpoint
CREATE INDEX chat_attachment_session_idx ON chat_attachment(session_id);
--> statement-breakpoint
CREATE TABLE chat_message_attachment (
  message_id text NOT NULL REFERENCES chat_message(id) ON DELETE CASCADE,
  attachment_id text NOT NULL REFERENCES chat_attachment(id) ON DELETE CASCADE,
  sort_order integer NOT NULL,
  PRIMARY KEY (message_id, attachment_id)
);
--> statement-breakpoint
CREATE UNIQUE INDEX chat_message_attachment_order_idx ON chat_message_attachment(message_id, sort_order);
--> statement-breakpoint
ALTER TABLE chat_message DROP CONSTRAINT chat_message_body_check;
--> statement-breakpoint
ALTER TABLE chat_message ADD CONSTRAINT chat_message_body_check CHECK (length(body) <= 100000 AND (role = 'user' OR length(body) >= 1));
