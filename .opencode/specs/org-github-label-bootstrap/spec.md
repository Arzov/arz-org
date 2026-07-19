# Spec — Controlled GitHub Label Bootstrap

Slug: `org-github-label-bootstrap` · Status: approved · Date: 2026-07-19

Central work: `proposed—not created` (canonical labels do not yet exist)

## Problem

`Arzov/arz-org` is the canonical work repository, but its external label taxonomy is not initialized. Central Issues cannot be created safely because every Issue requires one canonical type, state, scope, and hierarchy label. GitHub user administration privileges are necessary for the external operation, but the current OpenCode policy intentionally denies label mutation even after user authorization.

Arzov needs a reusable, least-privilege procedure that lets only the CTO bootstrap the exact canonical taxonomy from `.github/issue-taxonomy.json`, one label at a time, without enabling arbitrary label management or bulk/API mutation.

## Decision Filter (≥2/3 required)

Entertain: ❌ · Connect: ✅ · Transcend: ✅

The feature establishes consistent shared work tracking and a reusable, auditable governance foundation.

## Approved Decisions

- The canonical set contains all 25 labels defined by `.github/issue-taxonomy.json`, including `work:final`.
- Only `tch-cto` may execute label bootstrap commands.
- Every label is a separate external operation requiring its own exact authorization, reviewed command preview, unchanged user confirmation, runtime `ask`, execution, and postcondition receipt.
- The allowlist must contain exact commands derived from canonical name, color, and description tuples; broad wildcard creation permission is forbidden.
- Existing exact tuples produce a verified no-op. Existing mismatched names, casing, colors, or descriptions are blockers and must not be edited or overwritten.
- The legacy `sync-labels.mjs --apply` mutation path remains outside the authorized agent surface and is not removed by this feature.
- Changing local policy does not create labels. OpenCode must be fully restarted before the new permission can be used.

## Requirements

- R1: Extend only the CTO runtime permissions with exactly the 25 canonical `gh label create` command shapes for `Arzov/arz-org`, each behind `ask`.
- R2: Permit the fixed read-only receipt `gh label list --repo Arzov/arz-org --limit 100 --json name,color,description` behind `ask`.
- R3: Keep all other `gh label` commands denied, including wildcard creation, `--force`, edit, delete, clone, alternate repositories, reordered or additional arguments, scripts, loops, aliases, API, and GraphQL.
- R4: Extend `github-operations` with a CTO-only canonical-label bootstrap trigger, preflight, one-command confirmation gate, no-op/blocker rules, execution shape, and secret-free receipt.
- R5: Treat `.github/issue-taxonomy.json` as the sole source of truth for label names, colors, and descriptions. The policy review must compare every allowed tuple against this file.
- R6: Keep the CEO, CGO, Technology Developer, and Growth Social Acquisition Specialist denied from label mutation.
- R7: Update only the canonical GitHub operations policy and the CTO runtime permission file; broader documentation and test-suite changes are outside this bounded policy update.
- R8: Validate the bounded policy change at V1 with targeted static inspection of all 25 positive tuples and representative near-miss/forbidden commands.
- R9: Require a complete OpenCode restart and resolved-runtime validation before any external label creation.
- R10: Require accepted external repository-identity migration evidence before label mutation; observable destination existence alone must not silently supersede the migration runbook.

## Acceptance Criteria

- [ ] AC1: Given the resolved CTO runtime, when each of the 25 exact canonical create commands is evaluated, then every command resolves to `ask`.
- [ ] AC2: Given any other Arzov agent, when a canonical or non-canonical label-create command is evaluated, then it resolves to `deny`.
- [ ] AC3: Given a changed name, color, description, repository, argument order, extra flag, `--force`, edit, delete, clone, API call, script, loop, or bulk operation, when permissions are evaluated, then it resolves to `deny`.
- [ ] AC4: Given an absent canonical label and exact current authorization, when the reviewed command is confirmed and runtime approval is granted, then the procedure creates only that label and verifies its exact tuple.
- [ ] AC5: Given an existing exact tuple, when bootstrap preflight runs, then the procedure records a no-op and performs no mutation.
- [ ] AC6: Given an existing mismatched tuple, when bootstrap preflight runs, then the procedure stops without editing, deleting, forcing, or automatically repairing it.
- [ ] AC7: Given `.github/issue-taxonomy.json`, when targeted static review runs, then all 25 exact runtime commands match the canonical tuples.
- [ ] AC8: Given the completed local change, when V1 validation runs, then the CTO permission file and GitHub operations skill contain the exact bounded allowlist and preserve unrelated GitHub restrictions.
- [ ] AC9: Given the local files changed successfully, when the current OpenCode process remains running, then no label operation is attempted and the user is instructed to quit and restart OpenCode.
- [ ] AC10: Given a restarted process but missing accepted repository-identity migration evidence, when label bootstrap is requested, then the procedure remains blocked.
- [ ] AC11: No GitHub label, Issue, Project, repository, branch, PR, release, deployment, publication, campaign, spend, or other external state is mutated as part of implementing this feature.

## Out of Scope

- Creating the 25 external labels before restart and separate command confirmations.
- Creating the planned Streeling Issues.
- Label edit, delete, clone, synchronization, repair, or bulk creation.
- Authorizing or invoking `.github/scripts/sync-labels.mjs --apply`.
- Generic GitHub API, GraphQL, MCP, aliases, wrappers, shell scripts, loops, pipelines, or command chaining.
- Project indexing, assignments, Target Date synchronization, repository creation, Git operations, PRs, releases, deployments, publication, paid activation, spend, or measurement.
- Changing the canonical taxonomy tuples in `.github/issue-taxonomy.json`.
- Declaring the repository-identity migration complete without accepted external evidence.
- Broad documentation rewrites, new test infrastructure, coverage work, or changes outside the two policy/runtime files.
