# Arzov Org Task Policy

Arzov Org Tasks are the sole operational record for plans, evidence, status, and closure; tasks are not assigned to agents. GitHub is the repository/PR authority, not a parallel task lifecycle.

## Task Record

| Field | Rule |
|---|---|
| Title | Concise outcome; never prefixes scope or department |
| Description | Markdown: `## Objective` plus a `## Tasks` checklist; keep the checklist current while working |
| Type | Exactly one `type:*` label: `feature`, `task`, `bug`, `chore`, `campaign`, `decision`, `skill-candidate` |
| Project / scope | Project prefix drives identifiers (`ARZ-n` Arzov, `STG-n` Streeling); changes affect new tasks only. Reserved `ORG`: organization/app definitions, connectors, publishing; admin direct changes record closed `ORG` tasks |
| Tags | Optional department (`str`, `tch`, `grw`, `dsn`, `lgl`, `fin`), priority, target date |
| Repositories | Repositories the task touches, chosen from its project's registry entries (short names such as `stg-api`) |
| Pull requests | Linked automatically: put the task identifier in the PR branch (`feat/stg-12-topic`), title or description |
| Resolution | Required comment to accept (`done`) or cancel: outcome, validation, references, omissions, residual risk |
| Archive / delete | Archive hides a task from the board and makes it read-only until restored (any collaborator; history kept). Delete is permanent, administrator-only, with typed `delete`; prefer archive to keep the record. Agents can do neither |

Work happens in Chat sessions with a selected primary agent; a Task has no chat of its own. Agents read and update Tasks through the Arzov Org MCP tools and may move them up to `in_review`; only a human administrator accepts or cancels. Collaborators stop at `in_review`; administrators may close (accept) their work from any open status, always with a resolution comment.

Database owns definitions/history. Admins directly manage agents/projects/repositories and organization skills; collaborator publication records an `in_review` `ORG` task. Before accept (`done`, publishes)/cancel (rejects), admin reviews immutable submitted snapshot in Task details; personal edits never change it. Current `version` required; stale `409` → reload.

## Lifecycle

1. Use conversation for Ask-mode planning; no automatic repository worktree. A started Task defines intent, scope, acceptance, evidence, dependencies, and human gates in Arzov Org.
2. CEO prepares the delivery plan and independent packages; production waits for approved scope and acceptance.
3. Create the worktree only when work on the Task starts (`in_progress`), and only in repositories whose files will change. Read agents/skills from a verified `arz-org` checkout without creating a central route. An explicit change to `arz-org` uses its own worktree like any other repository.
4. Implement only the approved package; record actual results and skipped checks. Commit, push, and open PRs only when requested or explicitly authorized.
5. CEO reconciles evidence in the Task/plan, links relevant PRs, and requests applicable human acceptance. Close, cancel, or reopen in Arzov Org only under the applicable human decision; never infer closure from a GitHub PR or Issue state.

## Roles and Repository Scope

| Concern | Rule |
|---|---|
| CEO | `ceo` role; selected Claude, Codex, or OpenCode harness; sole decisions, planning, delegation, fan-in, and human routing |
| Direct subagents | Optional, nondelegating; inherit primary's harness/model/account; reject deeper graphs. New organizations start with CEO + `ORG`, no required Worker; imported Worker uses `skills/arzov/arz-str-worker/SKILL.md` |
| Worker bounds | Complete independent package; no nested delegation, lifecycle changes, work acceptance, or inferred merge/deploy/publication/spend/outreach/cleanup authorization |
| Repository instructions | Assigned roles override default CEO entrypoint; do not promote a worker |
| Task routes | Repository-local worktree and branch, using the Arzov Org Task reference; no mandatory numeric GitHub Issue or central/child routing |
| GitHub | Repositories, branches, commits, labels, PRs; links support Task evidence but do not own resolution |
| Skill/agent edits | Manual user edit or explicit human request/Task only; code work never triggers an incidental `arz-org` change |

## Skills
- Database owns active skills; `skills/arzov/{project}-{department}-{capability}/SKILL.md`/[catalog](../../../../SKILLS.md) are import/library sources. Immutable `org-*` system skills: always included.
- No candidate registry, automatic creation, promotion, synchronization, or mandatory repository update after project work. Keep task-specific observations in the Task.
- Requested source edits: `arz-org` worktree/review; database edits: definition controls. Explicit maintenance only; no automatic runtime-to-source overwrite. Personal skills: owner-private; forks never shadow organization runtime skills.
- Project scope remains explicit: `arz-*` belongs to organizational Arzov; `stg-*` applies only to Streeling.

## Safety

- Secrets remain in the approved runtime store, never repository files, Task comments, prompts, or PRs.
- Use least necessary permissions, connector access, budgets, and actual provider capability; availability is not authorization.
- Applicable exact approvals remain required for irreversible, broad, credential-exposing, production, deployment, publication, outreach, and spend actions.
