# Persistence Ownership

| Owner | Data |
|---|---|
| Git | Application source, forward migrations, immutable built-in system skills/default CEO, Docker configuration, tests and optional import templates; not active organization definitions |
| PostgreSQL, per organization | Agents, skills, projects, repositories and change records; agent/skill versions; tasks including normalized `labels`, registered full repository identities and manual `pullRequests` references; memberships, authentication identities/sessions and invitation digests/expiry |
| Private `db-data` volume | PostgreSQL storage only; no application files, auth secrets or CLI logins |
| Private `app-data` volume | Persistent auth secret, initial one-time setup token and private runtime files; retained unchanged, never reset for upgrade repair |
| Private agent-home volume | Per-user CLI authentication and native runtime state; never definition source or Git content |

New organizations start with CEO and reserved `ORG` scope. Built-in `org-*` skills are immutable and always included; personal skills remain private and forks never shadow organization runtime skills. Admin direct changes record closed `ORG` tasks; collaborator publication records `in_review`. Admin reviews the immutable submitted snapshot in Skills → Pending publications; the tracking task never decides publication. Edits require current `version`; stale writes return `409`.

Git folders are [explicit import inputs](../installation/local.md#explicit-definition-import-and-upgrades), not startup reconciliation or bidirectional sync. Repeated imports add agent/skill versions, not an idempotent backup or database transfer. Historical SQLite migrations and snapshot/reconciliation evidence are no PostgreSQL preservation guarantee. Legacy SQLite migrations and dependency remain solely for explicit offline transfer.

The runtime uses an asynchronous persistence `Connection` and requires a `postgres://` or `postgresql://` `DATABASE_URL`. Compose's db is healthchecked, unpublished and reachable only on the private internal api/db network, never from front or workspace. Its role password is operator-provided through ignored `.env`; no checked-in default credential.

Existing installations must back up SQLite including WAL/SHM, matching auth secret and all private volumes before any upgrade. Startup fails closed when `ARZ_DATA_DIR/app.sqlite` exists; do not move/delete it to bypass the guard or reset `app-data`. The tested `apps/api/src/database-cli.ts` supports explicitly authorized snapshot, transfer and full-content verification. The human-approved local migration uses a separate application volume and preserves the original SQLite volume; [operator receipts](postgres-cutover.md) record the cutover. No automatic migration or recovery.

HTTP/MCP always return `labels`/`pullRequests`; omitted legacy fields mean `[]`. Saved PR references are offline, unverified records, not proof of existence/access. GitHub metadata is read-only through the viewer's own connection/cache, never persisted here. [Attachment consistency and historical-reference policy](../../packages/definitions/builtins/skills/org-tasks/references/task-policy.md#task-record). Phase 4 is included in the current local Docker image; browser acceptance, deployed-data migration/backup/restore and live-provider checks are not evidenced by this documentation.
