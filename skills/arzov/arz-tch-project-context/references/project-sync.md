# Arzov Control Project and Repository Policy

`projects/registry.yaml` owns the portable project/repository inventory; `projects/{project}/README.md` owns project context. Arzov Control holds the runtime work state.

| Concern | Rule |
|---|---|
| Arzov | Organizational project, acronym `arz`; `arz-org` is its configuration repository, not a mandatory central workspace for other projects |
| Streeling | Project acronym `stg`; independent `stg-api`, `stg-app`, and `stg-infra` repositories |
| Read context | Use verified `arz-org` checkout; no worktree, branch, or PR solely to read instructions |
| Change code | Worktree only in each repository actually edited; no central/child relationship or submodule prerequisite |
| Change registry/context | Only when explicitly in scope; use `arz-org` worktree because this repository changes |
| Configure a project | Explicit request; verify installed provider support and reconcile declared identity/repos without overwriting unrelated settings |
| Runtime state | IDs, host paths, sessions, secrets, connections, and budgets stay out of the registry |
| Conflict | Record in Arzov Control Task; do not invent identity or mutate unrelated repositories |

## Project Skills

1. Keep all canonical skills under `skills/arzov/{project}-{department}-{capability}/`; project prefix and body define applicability, not the shared library directory.
2. Preserve `stg-tch-deployment` and `stg-tch-mongo-data-modeling` as Streeling-only; select only for matching STG work.
3. Add or modify a skill only through manual human edits or an explicit human request/Task. No candidates, auto-creation, promotion, or automatic Task-to-repository synchronization.
4. Requested source changes use an `arz-org` worktree and authorized PR process. Requested runtime refresh follows bootstrap capabilities and preserves canonical ownership.
