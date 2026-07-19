# Streeling

Football social network for organizing matches, managing teams, and connecting players in their local community.

## Code

`stg` — used as prefix for all repos, artifacts, and documents related to this project.

## Repos

| Repo | Layer | Description |
|---|---|---|
| [stg-api](https://github.com/Arzov/stg-api) | Backend API | Ktor REST API — auth, users, teams, matches |
| [stg-app](https://github.com/Arzov/stg-app) | Mobile app | Kotlin Multiplatform app (Android + iOS) |
| stg-infra | Infrastructure | Terraform infrastructure scaffold for DEV and PRD; excludes local-only LOC |

## GitHub Artifacts

| Artifact | GitHub location |
|---|---|
| Canonical work, decisions, and evidence | [`Arzov/arz-workspace` Issues](https://github.com/Arzov/arz-workspace/issues) bodies, comments, or attachments |
| Product code, configuration, and versioned documentation | The relevant approved Streeling repository listed above |
| Durable Growth calendars or reports | An approved Streeling repository recorded in the canonical Issue, as one versioned Markdown or CSV file |

Issue-only artifacts require no branch. Create a branch only when a versioned artifact changes.
