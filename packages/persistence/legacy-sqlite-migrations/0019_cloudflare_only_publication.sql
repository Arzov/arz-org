-- Publishing is Cloudflare only: a quick tunnel (no domain) or a named tunnel on the person's own domain.
-- Tailscale settings fall back to off.
CREATE TABLE publication_next (
  id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
  mode TEXT NOT NULL CHECK (mode IN ('off', 'cloudflare-quick', 'cloudflare')),
  hostname TEXT,
  updated_by TEXT,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO publication_next (id, mode, hostname, updated_by, updated_at)
  SELECT id, CASE WHEN mode = 'cloudflare' THEN 'cloudflare' ELSE 'off' END, CASE WHEN mode = 'cloudflare' THEN hostname END, updated_by, updated_at FROM publication;
--> statement-breakpoint
DROP TABLE publication;
--> statement-breakpoint
ALTER TABLE publication_next RENAME TO publication;
