# Arzov
Organizational Arzov project: company agents, skills, policies, and explicitly requested organizational deliverables.

## Project Boundary

Peer of [Streeling](../streeling/README.md). `arz` owns organizational/company procedures; `stg` owns Streeling-specific procedures. Canonical source: [workspace](../../README.md).

## Scope

Project acronym `arz` covers Arzov as an organization. Existing work-scope codes `ARZ` and `ORG` remain distinct from the project acronym; [departments and scope](../../skills/arzov/arz-str-core/references/standards.md). Repository prefix never creates additional authority.

## Code

`arz` is the project acronym used in organizational skill names. `arz-org` stores company agents, skills, and policies; it is not a central worktree prerequisite for other projects.

## Planning and Skills

Plans, evidence, acceptance, and closure live in Arzov Control Tasks. Repository inventory: [registry](../registry.yaml). Company skills use `skills/arzov/arz-{department}-{capability}/SKILL.md`; new or changed skills require manual human edits or an explicit human request/Task. Knowledge remains under `knowledge/`.

## Repositories

| Repo | Layer | Description |
|---|---|---|
| [arz-org](https://github.com/Arzov/arz-org) | Company configuration | Canonical agents, skills, policies, registry and project context; worktree only when explicitly edited |
| [arz-credentials](https://github.com/Arzov/arz-credentials) | iOS signing | Private Fastlane Match repository; administrative `main` plus persistent `{project}-{dev|prd}` signing branches |

`arz-credentials` is a tooling exception, not a product-code GitFlow repository. Fastlane Match owns branch selection from its declared `git_branch`; current branches are `streeling-dev` and `streeling-prd`. LOC has no credentials branch, and task cleanup never deletes Match branches.

## Work and Artifacts

| Artifact | Canonical location |
|---|---|
| Canonical work and terminal resolution | Arzov Control Tasks: plan revisions, task thread, evidence, approval, and closure |
| Durable ARZ artifacts | An approved Arzov project repository recorded in the Arzov Control Task, as one versioned Markdown or CSV file |

Resolve clones through the registry and `arzov/arz-tch-project-context`; signing access remains separately gated. Worktrees only in repositories actually edited; reading configuration needs no additional route. Follow [Arzov Control Task policy](../../skills/arzov/arz-str-work-management/references/task-policy.md); lifecycle and closure stay in Arzov Control.
