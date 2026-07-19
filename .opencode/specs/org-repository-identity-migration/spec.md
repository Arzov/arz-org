# Spec — Repository Identity Migration

Slug: `org-repository-identity-migration` · Status: in-progress · Date: 2026-07-19

Central work: `REPO-RENAME-PREP-2` (local approved preparation; no central Issue mutation)

## Problem

The company-governance repository needs a durable GitHub identity that reflects its Organization role without reclassifying the ordinary ARZ project. Active local contracts, machine validators, operational guidance, and knowledge routing must be ready before a human performs the external rename.

## Decision Filter (≥2/3 required)

Entertain: indirect · Connect: ✅ · Transcend: ✅

## Approved Decision

- The future GitHub identity is `Arzov/arz-org`.
- This is the sole repository-naming exception: its `arz-` prefix does not mean `Scope=ARZ`; the repository owns company/ORG governance and central Issues.
- `ORG` remains company scope. `projects/arzov` remains the ordinary ARZ project, and `projects/streeling` remains the ordinary STG project.
- The local folder may remain `arz-workspace`.
- All future central Issues and `Arzov Work` items target `Arzov/arz-org` only after the human rename is evidenced.

## Requirements

- R1: Replace active GitHub repository identity references and machine contracts with `Arzov/arz-org`, while preserving explicitly historical/superseded records.
- R2: Update fixed GitHub operation shapes, Issue forms/templates, scripts/tests, Actions checkout references, documentation, project READMEs, and knowledge routing.
- R3: Document the naming exception wherever repository naming, scope ownership, or central work identity is defined.
- R4: Provide a human-only runbook with exact rename and remote commands, pause, postcondition, resume, and rollback guidance.
- R5: Keep central GitHub operations paused while external state still uses the pre-rename identity; local policy must not claim external completion.
- R6: Preserve `.git`, product/credential submodules, remotes, Git history, releases, deployments, and all other external state.

## Acceptance Criteria

- [x] AC1: Active local contracts consistently target `Arzov/arz-org`; remaining pre-rename strings are only explicit history or human migration source/rollback instructions.
- [x] AC2: The sole exception is explicit and cannot be confused with ordinary `Scope=ARZ`.
- [x] AC3: GitHub operation permissions and procedures use only fixed future-identity shapes and state the pre-rename pause.
- [x] AC4: Taxonomy, GitFlow, forms/templates, workflows, scripts, and tests agree on the future identity.
- [x] AC5: Human execution, verification, remote update, resume, and rollback are reproducible without implying agent authorization.
- [x] AC6: FAST V1 validation covers name availability, OpenCode config/skill discovery once, active identity scan, JSON/YAML parsing, one targeted contract test, Actions/reusable-workflow references, links, `git diff --check`, and protected submodule status.
- [x] AC7: No external rename, remote change, GitHub mutation, commit, push, PR, release, deployment, product write, credential write, or submodule-pointer change occurs.

## Out of Scope

- Executing or proving the external repository rename.
- Modifying any Git remote or local folder name.
- Changing Project fields/views, Issue lifecycle, repository settings, product repositories, or credential repositories.
- Treating the exception as a reusable repository-naming rule.
