-- The random Cloudflare quick link is retired: a named tunnel on your own domain, or ngrok. A server that used it is left off.
CREATE TABLE publication_next (
  id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
  mode TEXT NOT NULL CHECK (mode IN ('off', 'cloudflare', 'ngrok')),
  hostname TEXT,
  updated_by TEXT,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO publication_next (id, mode, hostname, updated_by, updated_at)
  SELECT id, CASE WHEN mode = 'cloudflare-quick' THEN 'off' ELSE mode END, CASE WHEN mode = 'cloudflare-quick' THEN NULL ELSE hostname END, updated_by, updated_at FROM publication;
--> statement-breakpoint
DROP TABLE publication;
--> statement-breakpoint
ALTER TABLE publication_next RENAME TO publication;
