# Persistence Ownership

| Owner | Data |
|---|---|
| Git | Application source, forward migrations, immutable built-in system skills/default CEO, Docker configuration, tests and optional import templates; not active organization definitions |
| SQLite, per organization | Agents, skills, projects, repositories and change records; agent/skill versions; tasks including normalized `labels`, registered full repository identities and manual `pullRequests` references; memberships, authentication identities/sessions and invitation digests/expiry |
| Private data volume | Database/WAL, persistent auth secret and initial one-time setup token |
| Private agent-home volume | Per-user CLI authentication and native runtime state; never definition source or Git content |

New organizations start with CEO and reserved `ORG` scope. Built-in `org-*` skills are immutable and always included; personal skills remain private and forks never shadow organization runtime skills. Admin direct changes record closed `ORG` tasks; collaborator publication records `in_review`. Admin reviews the immutable submitted snapshot in Task details before closing accept/cancel. Edits require current `version`; stale writes return `409`.

Git folders are [explicit import inputs](../installation/local.md#explicit-definition-import-and-upgrades), not startup reconciliation or bidirectional sync. Repeated imports add agent/skill versions, not an idempotent backup; historical snapshot/reconciliation evidence is no preservation guarantee. Deployed `0013_definitions.sql` and `0014_publication_targets.sql` stay unchanged; forward `0015_task_attachments.sql` adds JSON-array columns `labels` and `pull_requests`, default `[]`, retaining tasks/references/versions/events/counters. Operator backup and explicit import remain required for definition transfer; no reset or automatic recovery.

HTTP/MCP always return `labels`/`pullRequests`; omitted legacy fields mean `[]`. Saved PR references are offline, unverified records, not proof of existence/access. GitHub metadata is read-only through the viewer's own connection/cache, never persisted here. [Attachment consistency and historical-reference policy](../../packages/definitions/builtins/skills/org-tasks/references/task-policy.md#task-record). Phase 4 is included in the current local Docker image; browser acceptance, deployed-data migration/backup/restore and live-provider checks are not evidenced by this documentation.
