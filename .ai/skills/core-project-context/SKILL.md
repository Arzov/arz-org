---
name: core-project-context
description: "Route-first project bootstrap. Read the README during kickoff; ask missing-context questions only after routes exist."
---
# Project Context Bootstrap

- Tracking: `.ai/skills/work-management/references/work-management.md` → *Tracking Mode — Before Kickoff*. Tracked routes precede questions; untracked work uses authorized deliverables/detached workspaces, never invented records.
- Trigger: project start/resume or missing functional, structural, boundary context. No envelope expansion or gate bypass.

## Discovery and Kickoff

| Context | Entrypoint |
|---|---|
| Organization/workspace | Root `README.md`; ORG internal/corporate work |
| Project | `.ai/projects/{project}/README.md`; registered scope, ARZ public/external Arzov development, STG Streeling |
| Repository | Resolved clone's `README.md`; code, tests and execution commands |

1. CEO resolves `.ai/projects/registry.yaml` (`schema_version: 1`); portable repository directory/name and GitHub identifiers, `workspace.clone_root` relative to primary `arz-org`, default `..`.
2. Before repository reads/mutations, verify expected remote and local Git identity; missing clone → exact registered GitHub repository at verified unused target using active user's permissions. Wrong/dirty target → stop/preserve; no overwrite, eager recursive clone, submodule, gitlink or identity change. Credentials repository remains separately gated; no secret processing. See `.ai/skills/core/references/desktop-workspaces.md` → *Common Preflight*.
3. Read applicable context before selecting child routes; request + README determine scope/repositories, missing facts become assumptions. README never replaces code/tests or central Issue.
4. Materialize central/known child routes before questions; newly discovered routes join during Planning. Missing context never delays bounded kickoff.

## Missing Context and Capture

| Role | Action |
|---|---|
| CEO | Group questions after kickoff receipts/context inspection; durable answers in owning README, transient facts in Issue/spec or untracked deliverable; preserve structure/language; authorized route edits; continue/re-dispatch, new routes through GitFlow |
| Worker | Report gaps to CEO; stop affected package only; never ask human, exceed allowed writes or own fan-in |
