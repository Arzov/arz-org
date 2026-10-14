# Specification — Independent Project Repositories

Central work: `Arzov/arz-org#261`

## 1. Intent

| Field | Contract |
|---|---|
| Approval | User approved the plan and requested implementation, including project-local skills and specs under `.ai/projects/` |
| Owner | CEO; human retains closure and destructive-action gates |
| Scope | ORG / TCH; repository names remain independent of work scope |
| Alignment | Connect: shared project knowledge; Transcend: scalable independent repository operation |
| Outcome | Independent sibling repositories; centralized project knowledge; unified GitFlow; repository-owned worktrees |
| Exclusions | No merge, release, deployment, publication, secret processing or credential-state mutation |

## 2. Delivery Plan

1. Inventory local state without reading secret contents; preserve existing changes and repository history.
2. Register projects in `.ai/projects/registry.yaml`; migrate README, knowledge, skills and specs into `.ai/projects/{project}/`.
3. Update canonical governance and runtime adapters together; project skill stubs resolve centralized canonical sources.
4. Create `dev` from verified `main`; this existing `org/261-independent-project-repositories` to `main` PR is the one-time legacy bootstrap exception. New tasks use standard GitFlow after adoption.
5. Make submodule checkouts independent only after state-preserving verification; remove tracked gitlinks and obsolete containers after migration evidence.
6. Validate static references, runtime discovery, independent Git storage and cleanup rules; retain this task route until explicit human closure.

| Location | Contract |
|---|---|
| Project context | `.ai/projects/{project}/README.md`, `knowledge/`, `skills/`, `specs/` |
| Organization context | `.ai/skills/`, `.ai/specs/` |
| Clones | Siblings of primary arz-org by default; portable registry contains no personal absolute path |
| Worktrees | Each repository's ignored `.ai/.worktrees/{SCOPE}-{issue}-{slug}/` |

## 3. Evidence Contract

| Acceptance | Required proof |
|---|---|
| Knowledge preserved | Before/after inventory; migrated project documents and identifiers |
| Skills discoverable | Matching runtime stub names and canonical targets; available native discovery |
| Independent repositories | Expected remotes, HEADs, worktree registrations and self-contained Git directories; preserved dirty/untracked state |
| Unified GitFlow | Remote `dev` receipt; correct source/target grammar and legacy transition |
| Obsolete layout removed | No active gitlinks or `.gitmodules`; no active old paths; historical records explicitly excluded |
| Safe closure | Documented exact per-repository PR, branch and worktree inventory; no force cleanup or permanent-branch removal |

Declarative migration: static/schema/runtime validation, no artificial executable tests. No new imperative automation is planned.

## 4. Work Packages

| Package | Dependencies | Owner / allowed scope |
|---|---|---|
| Inventory | none | CEO: local Git and provider receipts |
| Lifecycle | inventory | Worker: canonical GitFlow, tracking and SDD guidance only |
| Project migration | inventory | CEO: project artifacts, registry and physical repository independence |
| Runtime | migrated paths | Worker: runtime adapters and skill discovery guidance only |
| Fan-in | all packages | CEO: root documentation, remaining references, validation and PR evidence |

## Evidence

- Initial primary HEAD: `68aa0e3f0c038d4dde49a534cbeb65d47c3cfdf2`; primary main fast-forwarded without tree changes.
- Existing unstaged gitlink differences: stg-api `44a7650075eaae28ea77240ac0b50b762f0e1b02`; stg-infra `4a35ed5a0533eb399463059ec3fd839fb8b7e0a5`. They are user state, not migration edits.
- Closure, merge and task-worktree cleanup: pending human acceptance.
