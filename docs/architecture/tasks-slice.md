# Workspace and Persisted Tasks — Frozen Contract

Scope: existing ORG-280 branch/worktree, preserve all uncommitted first-slice work and running installation data. No new worktree, commit, push, external accounts, agent execution, archive/deletion or public exposure. Read Paperclip layout as reference only; do not copy branded assets or substantial upstream source.

## API

All Task routes require authentication and completed password rotation. Mutations retain exact same-origin checks. Single Arzov organization; all active collaborators currently share its two projects. Per-project restricted membership is not implemented; do not claim such isolation.

| Endpoint | Response / contract |
|---|---|
| `GET /api/tasks` | `{tasks: Task[], total: number}`; filters `projectKey`, `search`, `status`, `assigneeAgentKey`; `limit` 1–100 default100, `offset` >=0; newest first |
| `POST /api/tasks` | Strict `{title,projectKey,description?,assigneeAgentKey?,priority?}`; 201 `{task}`; server sets backlog/version1/createdBy/identifier |
| `GET /api/tasks/:id` | 200 `{task}` or404 |
| `PATCH /api/tasks/:id` | Strict `{version,title?,description?,assigneeAgentKey?,priority?,status?,confirmation?}`; 200 `{task}`, stale409, invalid400, authorization403; no project reassignment |
| `GET /api/tasks/:id/events` | `{events}` chronological; audit and task update in one SQLite transaction |

Task fields: `id`, `identifier` (ARZ-N/STG-N), `title`, `description`, `projectKey`, `assigneeAgentKey` nullable, `priority` low/medium/high/urgent, `status`, `version`, `createdBy`, `createdAt`, `updatedAt`. No run/provider execution state. Agent references use active catalog; no user-assignee endpoint in this slice.

## Transitions

| From | Allowed destinations |
|---|---|
| backlog | todo, cancelled |
| todo | backlog, in_progress, blocked, cancelled |
| in_progress | todo, in_review, blocked, cancelled |
| in_review | in_progress, blocked, done, cancelled |
| blocked | todo, in_progress, cancelled |
| done | todo |
| cancelled | todo |

Admin + exact confirmation required: done=`accept`, cancelled=`cancel`, reopening=`reopen`. Invalid adjacency400 precedes authorization403. Collaborators can create/edit/advance nonterminal work only. Assignment never starts a run. Audit fields: id, taskId, actorId, action created/updated/transitioned, fromStatus nullable, toStatus, version, createdAt.

## UI and Ownership

Default authenticated route: Tasks board. Sidebar fixed Arzov, Tasks/Projects/Agents/Skills/Overview and admin-only Collaborators; no multi-company switcher or fake Chat/Connectors. Hash routes are acceptable first slice. Existing `#overview` retains catalog/invitation regression coverage. Board/List share one collection, searchable/filterable, persisted create/detail/edit/status. Accessible menu is required independent of drag. Terminal changes show explicit confirmation; failure/conflict does not silently retain an optimistic state. Light/dark theme persists only harmless preference, never credentials.

CEO freezes `task-domain.test.ts`, `tasks.test.ts` and upcoming workspace component tests before delegated production. Shared domain exports `TASK_STATUSES`, `TaskStatus`, `Task`, `TaskEvent`, `validateTransition`. Backend and UI path-disjoint implementation after observed Red. Uniform worktree location remains each owning checkout's ignored `.ai/.worktrees/{reference}-{slug}/`, never nested inside a task worktree.
