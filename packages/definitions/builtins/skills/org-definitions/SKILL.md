---
name: org-definitions
description: How skills, agents and projects are defined and changed in Arzov Org. Always active. Use when someone asks to create or change a skill, an agent, a project or a repository.
---

# Organization definitions

Per-organization database owns definitions/history; admin direct changes record closed `ORG` tasks. New organizations start with CEO and reserved `ORG` scope. Edits require current `version`; stale `409` → reload.

| Definition | Who changes it | How |
|---|---|---|
| Personal skill | Owner only | Private chats; forks never shadow organization runtime skills |
| Organization skill | Admins directly; collaborators propose | Fork → edit → publish; collaborator creates `in_review` `ORG` task; admin inspects immutable submitted snapshot in Task details before `done` (publish) or cancel (reject) |
| Agent | Admins only | Organization-wide; ≥1 primary remains; primary → direct nondelegating subagents only; deeper graphs rejected |
| Project, repository | Admins only | Prefix scopes new task identifiers; issued identifiers unchanged |
| Built-in `org-*` skills | Nobody | Shipped immutable; always included on every agent |

## Requests
1. Clarify purpose, audience, success.
2. Draft in chat: skill `SKILL.md` (name, one-line trigger description, instructions), optional references; agent name, purpose, manager, skills, instructions.
3. Record `org` request via `create_task`: Objective, checklist, draft for human review; never apply definition changes yourself.
