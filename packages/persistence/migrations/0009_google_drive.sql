CREATE TABLE google_drive_client (
  organization_id text PRIMARY KEY REFERENCES organization(id) ON DELETE CASCADE,
  client_id text NOT NULL,
  client_secret_sealed text NOT NULL,
  configured_by text REFERENCES "user"(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE TABLE google_drive_connection (
  organization_id text NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  refresh_token_sealed text NOT NULL,
  scope text NOT NULL,
  account_email text NOT NULL,
  needs_reconnect boolean NOT NULL DEFAULT false,
  connected_at timestamptz NOT NULL,
  PRIMARY KEY (organization_id, user_id)
);
