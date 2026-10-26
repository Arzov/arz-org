---
name: arz-tch-project-context
key: arzov/arz-tch-project-context
description: "Project context and repository preflight. Read configuration without a worktree; allocate worktrees only in repositories actually edited."
---
# Project Context Bootstrap

- Task policy: `skills/arzov/arz-str-work-management/references/task-policy.md`. Arzov Control Tasks precede repository work; conversation uses Ask mode and no worktree.
- Trigger: project start/resume or missing functional, structural, boundary context. No envelope expansion or gate bypass.

## Discovery and Kickoff

| Context | Entrypoint |
|---|---|
| Organization/workspace | Root `README.md`; ORG internal/corporate work |
| Project | `projects/{project}/README.md`; `arz` organizational Arzov, `stg` Streeling; project identity is separate from retained `ORG`/`ARZ`/`STG` work-scope codes |
| Repository | Resolved clone's `README.md`; code, tests and execution commands |

1. CEO resolves `projects/registry.yaml` (`schema_version: 1`); portable repository directory/name and GitHub identifiers, `workspace.clone_root` relative to primary `arz-org`, default `..`.
2. Before reads/mutations, verify expected remote/local Git identity; missing clone → exact registered repository at verified unused target within authorization. Wrong/dirty target → stop/preserve; no overwrite, recursive clone, submodule, gitlink, or identity change. Credentials separately gated; no secret processing. Preflight: `skills/arzov/arz-str-core/references/desktop-workspaces.md`.
3. Read applicable context before selecting repository routes; request + README determine scope/repositories, missing facts become assumptions. README never replaces code/tests or the Arzov Control Task.
4. Worktrees only in edited repositories within approved plan; read `arz-org` checkout as configuration without one. No central/child prerequisite. No default commit/push. Report gaps to CEO; skills/agents require explicit human request/manual change, never incidental updates or syncing.

## Missing Context and Capture

| Role | Action |
|---|---|
| CEO | Group questions after context inspection; durable answers in owning README, transient facts in Arzov Control Task/plan; preserve structure/language; authorized route edits; continue/re-dispatch, new routes through GitFlow |
| Worker | Report gaps to CEO; stop affected package only; never ask human, exceed allowed writes or own fan-in |
