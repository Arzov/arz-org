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

Tasks: organization work record; read/write through `arzov` MCP. Work in Chat opens an unsent task reference, not a testing workflow.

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
- Existing local-validation records remain optional historical evidence. Do not require revision publication, a commit selector, or a feedback form for ordinary visual review in Chat.
- Never infer acceptance, close a task, or change its status from visual feedback alone.
- Limits, normalization, attachment and GitHub lookup rules (the viewer's own connection): [task contract](references/task-policy.md#task-record).

## Optional visual review in LOC

| Condition | Action |
|---|---|
| Implementation finished | Summarize the changes and actual automated checks first |
| User-visible layout, styling or interaction needs human visual review AND the intended preview environment is verified as LOC | Ask naturally in Chat: "The changes are implemented. Would you like to test them locally to review how they look?" |
| Backend-only work, nonvisual changes, DEV or PRD | Do not offer local visual testing automatically |
| Preview environment unknown | Verify available application/deployment context; if unavailable, ask whether the intended preview is LOC before offering or starting it |
| LOC evidence | Explicit user confirmation or trusted execution/deployment context; a localhost URL, loopback API, server-side workspace or Docker container alone is not proof of the user's local environment |
| User accepts | Prepare or update only the authorized local preview, provide its actual URL and brief visual checks, and receive feedback conversationally; no automatic installation, publication, device control or real-installation replacement |
| User declines or has not answered | Do not start or update a preview |
| Feedback received | Discuss or implement requested adjustments within the approved task; human acceptance and task closure remain separate |
