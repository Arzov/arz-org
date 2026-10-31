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
| Labels | Read `list_labels`; reuse normalized existing names. When an admin requests a task that needs a new label, use `create_label` then assign it with `create_task`/`update_task`; no manual UI prerequisite. Collaborators can assign existing labels but cannot change vocabulary. `remove_label` requires explicit `remove` confirmation and retains historical task labels |
| Repositories | Registered full `owner/name`; legacy short only if unambiguous; own project, `ORG` organization-wide |
| PRs | Manual `pullRequests: { repository, number }[]`; registered AND attached repository; offline save unverified; remove dependent refs when detaching, preserve historical refs |

## Status
`backlog` → `todo` → `in_progress` → `in_review` (also `blocked`); `done` from any open status; `cancelled`. Anyone (you act for the person) may move a task through any status: do it when the person asks. Closing, cancelling or reopening needs `confirmation` (`accept` / `cancel` / `reopen`) and, for closing and cancelling, a `resolution`: outcome, validation, references, remainder. When or whether to close is up to the organization's skills.

- `get_task` first; update current `version`, never duplicate; conflict → reread/reapply.
- Decisions/evidence in Task, not chat alone.
- Existing local-validation records remain optional historical evidence. Do not require revision publication, a commit selector, or a feedback form for ordinary visual review in Chat.
- Never infer acceptance, close a task, or change its status from visual feedback alone.
- Limits, normalization, attachment and GitHub lookup rules (the viewer's own connection): [task contract](references/task-policy.md#task-record).

## Interface Management Through Chat

| Concern | Tools and authority |
|---|---|
| Current permissions | Discovery hides admin-only tools from collaborators; every call rechecks the user's current membership/role in the run organization and denies direct unauthorized calls; a former admin cannot retain authority through an older run token. Mixed personal/organization skill tools remain visible for personal work and enforce scope/ownership in the store |
| Assignment and listing | `list_members` discovers people; admins may provide `assigneeId` for a current member, collaborators retain existing claim/release rules. Do not combine `assigneeId` and `assignee`. `list_tasks` supports bounded `offset`/`limit`, `archived` and assignee filtering |
| Task maintenance | `archive_task`, `restore_task` require current version; `delete_task` requires admin plus exact `delete` confirmation and explicit human intent; never delete merely to resolve a conflict |
| Observations | `edit_task_comment` only edits the initiating author's words; `delete_task_comment` allows author/admin with exact `delete` confirmation; `list_task_events` reads history |
| Organization | `organization_get`, `organization_list`, `list_members` read current authorized context; listing another organization does not retarget the active run |
| Members | `member_set_role` requires admin and `change-role` confirmation; `member_remove` requires admin and `remove` confirmation; last-admin protection remains |
| Diagnostics | `connection_status`, `runtime_options`, `runtime_usage` read the initiating person's services when available; `worktrees_mine` inspects their workspace state |
| Existing administration | Use agent, skill, project, repository and publication tools listed by the runtime; update current versions and preserve actual role checks |
| Sensitive or unavailable operations | Password/MFA/provider login secrets and codes remain user-mediated. No automatic public exposure, recursive Chat execution, invitation token handling or human-result attestation. Name missing capabilities instead of claiming every interface action has a tool |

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
