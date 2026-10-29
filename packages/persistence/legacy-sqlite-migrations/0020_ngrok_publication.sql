-- ngrok joins the publishing modes: a free account's fixed domain.
CREATE TABLE publication_next (
  id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
  mode TEXT NOT NULL CHECK (mode IN ('off', 'cloudflare-quick', 'cloudflare', 'ngrok')),
  hostname TEXT,
  updated_by TEXT,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO publication_next (id, mode, hostname, updated_by, updated_at) SELECT id, mode, hostname, updated_by, updated_at FROM publication;
--> statement-breakpoint
DROP TABLE publication;
--> statement-breakpoint
ALTER TABLE publication_next RENAME TO publication;
