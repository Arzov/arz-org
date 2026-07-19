# Streeling

Football social network for organizing matches, managing teams, and connecting players in their local community.

## Project Boundary

Streeling is an ordinary project and a peer of [Arzov](../arzov/README.md). This directory owns only STG-specific context and artifacts. Company runtime, agents, global skills, governance, and company specifications are owned at the [workspace root](../../README.md), not by this project.

## Scope

`STG` identifies this ordinary project in central Issues and portfolio metadata. Company-wide work uses scope `ORG`. Department options are `ORG`, `TCH`, and `GRW`; field context distinguishes `Scope=ORG` from `Department=ORG`.

## Code

`stg` is the lowercase scope code used in this project's repository names, work IDs, branches, and specification slugs. It does not identify company governance.

## Specifications

Ordinary Streeling specifications live at `projects/streeling/.opencode/specs/stg-{feature}/`; optional STG history lives under `projects/streeling/.opencode/specs/history/`. Company specifications live at root `.opencode/specs/org-{feature}/` and company history under `.opencode/specs/history/`. Legacy `projects/streeling/specs/` is not a specification root.

## Repositories

| Repo | Layer | Description |
|---|---|---|
| [stg-api](https://github.com/Arzov/stg-api) | Backend API | Ktor REST API — auth, users, teams, matches |
| [stg-app](https://github.com/Arzov/stg-app) | Mobile app | Kotlin Multiplatform app (Android + iOS) |
| stg-infra | Infrastructure | Terraform infrastructure scaffold for DEV and PRD; excludes local-only LOC |

## GitHub Artifacts

| Artifact | GitHub location |
|---|---|
| Canonical work, decisions, and evidence | [`Arzov/arz-workspace` Issues](https://github.com/Arzov/arz-workspace/issues) bodies, comments, or attachments |
| Product code, configuration, and versioned documentation | The relevant approved Streeling project repository listed above |
| Durable STG artifacts | An approved Streeling project repository recorded in the canonical Issue, as one versioned Markdown or CSV file |

Issue-only artifacts require no branch. Create a branch only when a versioned artifact changes.
