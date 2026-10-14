# Arzov

Ordinary product project for Arzov-owned product surfaces and project artifacts.

## Project Boundary

Arzov is an ordinary project and a peer of [Streeling](../streeling/README.md). This directory owns only ARZ-specific context and artifacts. Company runtime, agents, global skills, governance, and company specifications are owned at the [workspace root](../../README.md), not by this project.

## Scope

`ARZ` identifies the Arzov company/project context in central Issues and portfolio metadata. It includes company-wide governance and Arzov's own developments. Department options are `TCH` and `GRW`.

## Code

`arz` is the lowercase scope code used in this project's repository names, work IDs, branches, and specification slugs. It does not identify company governance.

## Specifications

Ordinary Arzov specifications live at `projects/arzov/.ai/specs/arz-{feature}/`; completed records stay flat in that root (`Status: done` marks completion). Company specifications live flat at root `.ai/specs/org-{feature}/`. The legacy `projects/arzov/specs/` directory must not exist.

## Repositories

| Repo | Layer | Description |
|---|---|---|
| [arz-credentials](https://github.com/Arzov/arz-credentials) | iOS signing | Private Fastlane Match repository; administrative `main` plus persistent `{project}-{dev|prd}` signing branches |

`arz-credentials` is a tooling exception, not a product-code GitFlow repository. Fastlane Match owns branch selection from its declared `git_branch`; current branches are `streeling-dev` and `streeling-prd`. LOC has no credentials branch, and task cleanup never deletes Match branches.

## GitHub Artifacts

| Artifact | GitHub location |
|---|---|
| Canonical work and terminal resolution | [`Arzov/arz-org` Issues](https://github.com/Arzov/arz-org/issues): Objective and Tasks in the body, one Resolution comment at closure, and attachments when needed |
| Durable ARZ artifacts | An approved Arzov project repository recorded in the canonical Issue, as one versioned Markdown or CSV file |

Tracked ARZ tasks get a central `arz-org` route before clarification; add an Arzov child route only for a versioned child artifact. Conversation and explicit user tracking opt-out follow `.ai/skills/work-management/references/work-management.md` → *Tracking Mode — Before Kickoff* at the workspace root; create no tracking against that choice.
