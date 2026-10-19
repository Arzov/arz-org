# Paperclip Project Synchronization

## Canonical Direction

`.ai/projects/registry.yaml` is the canonical project inventory. Paperclip Projects are its runtime projection.

## Repository to Paperclip

Paperclip installation and reconciliation read the registry. For each entry, the operator creates or updates the corresponding Paperclip Project with its repositories, project workspace, branch base, and isolated-worktree settings. Reconciliation must not invent a registry entry or overwrite a conflicting project identity.

## Paperclip to Repository

Creating a project from Paperclip starts a Task in the `arz-org` Paperclip Project. That Task must:

1. create or identify the required repository route;
2. update `.ai/projects/registry.yaml` and project context through an isolated `arz-org` worktree;
3. push a branch and open a pull request; and
4. after approved integration, create or reconcile the matching Paperclip Project.

No Paperclip Project becomes an active Arzov project until its registry entry is accepted in `arz-org`.

## Project Skill Synchronization

Paperclip may create project skills as part of Task work. The Task must synchronize each accepted reusable skill to `.ai/projects/{project}/skills/{project-acronym}-{department-prefix}-{capability}/SKILL.md` through its isolated `arz-org` worktree and pull request. After integration, Paperclip refreshes the repository-backed source. Paperclip-only copies are provisional and never the durable source of truth.

## Reconciliation Rules

- Project names, scope, context path, repositories, and roles must agree with the registry.
- Provider IDs, local paths, secrets, runtime sessions, budgets, and connection settings are runtime state and do not enter the registry.
- A mismatch blocks automatic mutation and requires a Task decision.
- Archived or historical GitHub records may be linked to Paperclip Tasks but are not recreated as active GitHub tracking.
