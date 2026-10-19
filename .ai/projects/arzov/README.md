# Arzov
Ordinary product project for Arzov-owned product surfaces and project artifacts.

## Project Boundary

Peer of [Streeling](../streeling/README.md); ARZ context only. Corporate runtime, agents, governance, shared skills and organization specs belong to the [workspace](../../../README.md).

## Scope

`ARZ`: outward-facing Arzov development; `ORG`: internal/corporate organization and workflow. [Departments](../../skills/core/references/standards.md#departments-and-accountability). Repository prefix `arz-` never determines task scope; no `org-*` repositories.

## Code

`arz` is the lowercase project acronym used in this project's repository names, work IDs, branches, and project-skill names. It does not identify company governance.

## Planning and Skills

Active plans and specifications live as versioned `plan` documents in Paperclip Tasks. Project skills use `{project-acronym}-{department-prefix}-{capability}`; knowledge remains under `knowledge/`.

## Repositories

| Repo | Layer | Description |
|---|---|---|
| [arz-credentials](https://github.com/Arzov/arz-credentials) | iOS signing | Private Fastlane Match repository; administrative `main` plus persistent `{project}-{dev|prd}` signing branches |

`arz-credentials` is a tooling exception, not a product-code GitFlow repository. Fastlane Match owns branch selection from its declared `git_branch`; current branches are `streeling-dev` and `streeling-prd`. LOC has no credentials branch, and task cleanup never deletes Match branches.

## GitHub Artifacts

| Artifact | GitHub location |
|---|---|
| Canonical work and terminal resolution | Paperclip Tasks: plan revisions, task thread, evidence, approval, and closure |
| Durable ARZ artifacts | An approved Arzov project repository recorded in the canonical Issue, as one versioned Markdown or CSV file |

Resolve clones through [registry](../registry.yaml) and `core-project-context`; signing access remains separately gated. Repository work follows [Paperclip Task policy](../../paperclip/task-policy.md).
