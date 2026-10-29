-- Two-step verification (TOTP) per person, and the single instance-wide publication setting.
CREATE TABLE user_mfa (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  secret TEXT NOT NULL,
  confirmed_at INTEGER,
  last_step INTEGER NOT NULL DEFAULT 0,
  backup_codes TEXT NOT NULL DEFAULT '[]'
);
--> statement-breakpoint
CREATE TABLE publication (
  id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
  mode TEXT NOT NULL CHECK (mode IN ('off', 'tailscale-private', 'tailscale-public', 'cloudflare')),
  hostname TEXT,
  updated_by TEXT,
  updated_at INTEGER NOT NULL
);
