# Arzov Org Task Contract

What the app guarantees about tasks, whatever the company's way of working. How an organization branches, opens pull requests, merges, deploys or closes work lives in its own skills; nothing here prescribes it.

Tasks are the work record: plans, evidence, status and resolution. GitHub is the authority on repositories, branches and pull requests; its state never changes a task's status.

## Task record
| Field | Rule |
|---|---|
| Title | Concise outcome |
| Description | Markdown `## Objective` + current `## Tasks` checklist |
| Project / scope | The project's prefix drives new identifiers only (`KEY-n`). Reserved `ORG`: organization and app changes (skills, agents, projects, connectors, publishing); admin direct changes record closed `ORG` tasks |
| Tags | Optional priority, target date |
| Labels | Optional `labels` from the organization's vocabulary (admin management through Tasks → Configuration or `create_label`/`remove_label`; no mandatory app-level type/department). ≤20 raw entries; NFKC, trim, collapse spaces, lowercase; 1–40 JavaScript characters after normalization; reject control/format characters; deduplicate in first order. An admin may create a required organizational label then assign it without manual UI steps. Unknown vocabulary entries are rejected unless already on the task. Exact `label` filter; labels never change status or permissions |
| Repositories | Registered full `owner/name`; legacy short names only if unambiguous in the eligible registry, never rebind owners. Ordinary scopes: the project's repositories; `ORG`: the organization's registry union. Admins may register directly under `ORG`; prefix/project identity is immutable |
| Pull requests | Automatic identifier matching: branch, title or body. Manual `pullRequests: { repository, number }[]`: ≤20, positive safe-integer numbers; repository registered AND attached; case-insensitive identity deduplication. Offline save is unverified. Detach only with dependent refs removed in the same versioned patch; historical stranded refs and unrelated edits are preserved |
| Responsible | At most one person per task, so work is not duplicated (agents are never assigned). A collaborator takes a free task for themselves or lets go of their own; admins assign any member. Removing someone from the organization frees their tasks. `assignee: "me"` in the MCP tools means the person the agent acts for |
| Resolution | Accepting (`done`) or cancelling requires a resolution: outcome, validation, references, omissions, residual risk |
| Comments | Observations on a task (`add_task_comment`, `list_task_comments`), written as the person you act for and marked with your agent key. They never change the task or its version. Only the author edits; the author or an admin deletes; archived tasks take none |
| Visual review | Optional conversation in Chat after implementation, only for changes requiring human visual review and a verified LOC preview; user acceptance precedes preview preparation. No task Testing panel, automatic Chat card, revision-selection requirement or feedback form. Historical validation records remain preserved; agents never fabricate human reports or infer lifecycle changes |
| Archive / delete | Members may archive/restore through UI or tools with current version. Permanent deletion is admin-only and requires explicit human intent plus typed `delete`; agents never infer permission from task completion |

## Status and permissions
- Statuses: `backlog` → `todo` → `in_progress` → `in_review` (also `blocked`), then `done` or `cancelled`.
- Admins and collaborators manage tasks the same way, and agents act with the permissions of the person they work for: any status change is allowed, including `done` from any open status, `cancelled` and reopening. Closing (`accept`) or cancelling (`cancel`) needs an explicit confirmation and a resolution comment; reopening (`reopen`) needs its confirmation. Finished work stays editable.
- A task is only for tracking: no task has its own approval flow. Approving a skill publication is a separate admin action in Skills; the tracking task is closed for traceability, and closing it by hand never publishes anything.
- When to close, and what follows (merging, notifying), is the organization's own way of working, defined in its skills.
- Updates carry the current `version`; a stale version answers `409`: reload and reapply. Never duplicate a task.
- The app never infers status from GitHub (a merged PR does not close a task).
- Archiving hides a task (any collaborator); permanent deletion removes it and its activity and is admin-only.

## Chats and agents
- Chats start from a selected primary agent; there is no task-owned chat. Agents read and update tasks through the `arzov` MCP tools, with the permissions of the person they act for.
- Primary agents talk with people; subagents are their direct reports (not deeper graphs) and inherit the primary's runtime, model and account.
- An agent creates or edits a task only when the person asks.

## Definitions and skills
- Agents, skills, projects and repositories are database definitions with version history. Admins manage them; each change is recorded as a closed `ORG` task. A collaborator's request to publish a skill creates an `in_review` `ORG` task; the admin accepts (publishes) or cancels (rejects) from the immutable snapshot.
- Skills are organization-wide or personal (owner-private). Personal forks never shadow organization skills. Built-in `org-*` skills are immutable and always included.

## Safety
- Secrets belong in the runtime's credential store: never in tasks, comments, prompts or pull requests.
- Having a capability is not authorization: act within the permissions the person actually has.
