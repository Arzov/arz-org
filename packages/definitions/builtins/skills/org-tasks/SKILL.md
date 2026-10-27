---
name: org-tasks
description: How to work with Arzov Org tasks through the `arzov` MCP tools. Always active. Use whenever a request plans, records, updates or reports work.
---

# Tasks in Arzov Org

Tasks: organization work record; read/write only through `arzov` MCP `list_tasks`, `get_task`, `create_task`, `update_task`.

| Field | Rule |
|---|---|
| Title | Short outcome |
| Description | Markdown `## Objective`: why/done; `## Tasks`: current `- [ ]` checklist |
| Scope | `projectKey` prefix → identifier (`ARZ-12`); reserved `org`: organization/app skills, agents, projects, connectors, publishing |
| Type/department/priority/target date | When known; never invent dates |
| Labels | Optional normalized `labels`; exact `label` filter; never changes type/status/permissions |
| Repositories | Registered full `owner/name`; legacy short only if unambiguous; own project, `org` organization-wide |
| PRs | Manual `pullRequests: { repository, number }[]`; registered AND attached repository; offline save unverified; remove dependent refs when detaching, preserve historical refs |

## Status
`backlog` → `todo` → `in_progress` → `in_review`; may advance through `in_review`, update checklist, never accept (`done`)/cancel. Human admin only, resolution required; propose in chat: outcome, validation, references, remainder.

- `get_task` first; update current `version`, never duplicate; conflict → reread/reapply.
- Decisions/evidence in Task, not chat alone.
- Limits, normalization, attachment and viewer-only read-only GitHub lookup rules: [task policy](../../../../../skills/arzov/arz-str-work-management/references/task-policy.md#task-record).
