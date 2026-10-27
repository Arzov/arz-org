# Persistence Ownership

| Owner | Data |
|---|---|
| Git | Application source, forward migrations, immutable built-in system skills/default CEO, Docker configuration, tests and optional import templates; not active organization definitions |
| SQLite, per organization | Agents, skills, projects, repositories and their change records; agent/skill version history; tasks, memberships, authentication identities/sessions and invitation digests/expiry |
| Private data volume | Database/WAL, persistent auth secret and initial one-time setup token |
| Private agent-home volume | Per-user CLI authentication and native runtime state; never definition source or Git content |

New organizations start with CEO and reserved `ORG` scope. Built-in `org-*` skills are immutable and always included; personal skills remain private and forks never shadow organization runtime skills. Admin direct changes record closed `ORG` tasks; collaborator publication records `in_review`. Admin reviews the immutable submitted snapshot in Task details before closing accept/cancel. Edits require current `version`; stale writes return `409`.

Git folders are [explicit import inputs](../installation/local.md#explicit-definition-import-and-upgrades), not startup reconciliation or a bidirectional sync target. Repeated imports add agent/skill versions, not an idempotent backup. Earlier snapshot/reconciliation records remain historical evidence, not a data-preservation guarantee. Deployed migration `0013_definitions.sql` stays unchanged; upgrades require operator backup and explicit import where definitions must be transferred. No automatic recovery is provided.
