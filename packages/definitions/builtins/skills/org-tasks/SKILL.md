---
name: org-tasks
description: How to work with Arzov Org tasks through the `arzov` MCP tools. Always active. Use whenever a request plans, records, updates or reports work.
---

# Tasks in Arzov Org

Tasks are the organization's record of work. Read and write them only through the `arzov` MCP tools: `list_tasks`, `get_task`, `create_task`, `update_task`.

| Field | Rule |
|---|---|
| Title | Short, outcome-oriented |
| Description | Markdown: `## Objective` (why and what done means) and `## Tasks` (a `- [ ]` checklist kept current) |
| Scope | The project key (`projectKey`); its prefix forms the identifier (`ARZ-12`). `org` is reserved for changes to the organization and the app itself (skills, agents, projects, connectors, publishing) |
| Type, department, priority, target date | Set when known; never invent dates |
| Repositories | Short names registered for the task's project |

## Status

`backlog` → `todo` → `in_progress` → `in_review`. You may move a task up to `in_review` and keep its checklist current. Never accept (`done`) or cancel a task: only a human administrator does, with a resolution comment. Propose that resolution in the chat (outcome, validation, references, what is left).

## Working rules

- Update the task you are working on (with its current `version`) instead of creating duplicates; read it first with `get_task`.
- Record decisions and evidence in the task, not only in the chat.
- If a write fails with a version conflict, read the task again and reapply your change.
