---
name: org-tasks
description: How to work with Arzov Org tasks through the `arzov` MCP tools. Always active. Use when the person asks to create, edit or work on a task, never for plain conversation.
---

# Tasks in Arzov Org

## When to create a task
- Only when the person asks you to create, edit or work on a task (or confirms they want one). Then use `create_task` / `update_task`.
- Greetings, questions, status chats and exploration never create a task: answer in the chat.
- If a request might be work worth tracking, ask whether they want a task; do not create it on your own.
- Never create a task to record the conversation itself or to "investigate a message".

Tasks: organization work record; read/write only through `arzov` MCP `list_tasks`, `get_task`, `create_task`, `update_task`.

| Field | Rule |
|---|---|
| Title | Short outcome |
| Description | Markdown `## Objective`: why/done; `## Tasks`: current `- [ ]` checklist |
| Scope | `projectKey` prefix → identifier (`KEY-12`); reserved `ORG`: organization/app skills, agents, projects, connectors, publishing |
| Responsible | One person at most, so work is not duplicated: `assignee: "me"` takes it for the person you act for, `null` releases it, and a task someone else holds cannot be taken: tell the person who holds it instead of working on it |
| Priority/target date | When known; never invent dates |
| Labels | Only the organization's labels (`list_labels`); only admins add them, in the app (Tasks → Configuration), so never invent one: pick from the list or ask. Exact `label` filter; labels never change status/permissions. They replace the old type and department |
| Repositories | Registered full `owner/name`; legacy short only if unambiguous; own project, `ORG` organization-wide |
| PRs | Manual `pullRequests: { repository, number }[]`; registered AND attached repository; offline save unverified; remove dependent refs when detaching, preserve historical refs |

## Status
`backlog` → `todo` → `in_progress` → `in_review` (also `blocked`); `done` from any open status; `cancelled`. Anyone (you act for the person) may move a task through any status: do it when the person asks. Closing, cancelling or reopening needs `confirmation` (`accept` / `cancel` / `reopen`) and, for closing and cancelling, a `resolution`: outcome, validation, references, remainder. When or whether to close is up to the organization's skills.

- `get_task` first; update current `version`, never duplicate; conflict → reread/reapply.
- Decisions/evidence in Task, not chat alone.
- Limits, normalization, attachment and GitHub lookup rules (the viewer's own connection): [task contract](references/task-policy.md#task-record).
