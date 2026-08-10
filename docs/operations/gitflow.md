# GitFlow — Operator Overview

The canonical branch/operator runbook is [`.ai/skills/tch-cto-playbook/references/gitflow-guide.md`](../../.ai/skills/tch-cto-playbook/references/gitflow-guide.md); GitHub conventions are in [`github-operations`](../../.ai/skills/github-operations/SKILL.md). Any agent may execute an exact approved route when its envelope and provider permit it.

## Active Contract Summary

- Arzov organization `default_repository_branch` is `main` for future repositories; each new repository still verifies its initialized `defaultBranchRef` rather than assuming inheritance.
- Permanent branches are `main` and `dev`.
- The three-letter identity token is always the owning lowercase scope code: `org` for company work, `arz` for the ordinary Arzov project, or `stg` for Streeling. In branch context, `org` means company scope; `Department=ORG` remains a separate field value. `tch` and `grw` are not scope identities. Company work must not use `arz` by default.
- Feature, fix, and chore branches use `feat/{scope-code}-{central-issue-number}-{shortname}`, `fix/{scope-code}-{central-issue-number}-{shortname}`, and `chore/{scope-code}-{central-issue-number}-{shortname}`.
- Release branches use `rel/{scope-code}-{central-issue-number}-v{major}.{minor}.{patch}-{shortname}`; hotfix branches use `hfx/{scope-code}-{central-issue-number}-v{major}.{minor}.{patch}-{shortname}`. Generated reconciliation uses `backport/{scope-code}-{central-issue-number}-v{major}.{minor}.{patch}-{shortname}-{source-sha7}`.
- Every temporary branch therefore carries the complete lowercase central Issue token and preserves the exact version/source grammar in the canonical guide.
- The central work item has exactly one matching `scope:org|arz|stg` label, and validation compares that label with the branch scope code before accepting the branch/PR linkage.
- Child feature/fix/chore and backport PRs target `dev`; release/hotfix and central PRs target `main`.
- `Arzov/arz-credentials` is the Fastlane Match exception: permanent administrative `main` plus persistent `{project}-{dev|prd}` signing branches, currently `streeling-dev`/`streeling-prd`. Match branches are not task routes and never enter ordinary cleanup; LOC has no credentials branch.
- At approved work start the accountable leader or delegated operator verifies repository/ref state, creates only routes whose repositories change, pushes, opens immediate draft PRs, links them, and reads receipts. A provider-required kickoff contains no product change.
- Release starts branch from `dev`; hotfix starts branch from `main`. Each planned start includes its immediate draft PR.
- After a release/hotfix merges to `main`, an authorized operator creates deterministic reconciliation from that exact SHA to `dev`; it merges before the completing PR unless a human exception applies.
- Completed-code closure merges intermediate/reconciliation PRs in dependency order, then the one `work:final` PR last. A central final PR exists only when a central artifact changes. Cleanup follows terminal Issue/Project receipts.
- Cancellation merges nothing: every abandoned PR closes unmerged, and every temporary branch is preserved or deleted exactly according to the human record.
- All operations fail closed on missing, duplicate, unknown, stale, mismatched, or permission-denied state and return read-only receipts.
- Deployment remains separate from this control plane.

## No Automation

`Arzov/arz-org` has no release-process automation. Any agent may execute an approved runbook; future automation must be separately planned, tested, and authorized before it owns a step.

## Canonical Environments and Tag Mapping

Arzov has exactly three environments: LOC, DEV, and PRD. LOC is exclusively for local execution and is excluded from future deployment workflows and infrastructure management. Only DEV and PRD exist in CI/infrastructure, and future deployment interpretation uses exact tags only:

| Tag | Environment |
|---|---|
| `vX.Y.Z-dev.N` | DEV |
| `vX.Y.Z-rc.N` | PRD |
| `vX.Y.Z` | PRD |

Malformed tags and aliases have no approved environment intent.

## Read-Only Product-Repository Findings

`projects/streeling/stg-app/.github` is a structural reference only and was not modified. Its current release-process implementation must not be copied because:

- branch validation checks prefixes rather than the complete ID/shortname/version grammar;
- cleanup lacks the full approved-prefix/matrix allowlist and head-SHA recheck;
- reconciliation adds timestamp branches, allowing duplicates instead of source-SHA idempotency;
- deployment uses non-anchored substring tag tests rather than exact full-tag validation for DEV/PRD selection; and
- controlled starts, central work-item/final-close validation, and cross-run concurrency are absent.

Correcting those gaps belongs to a separately approved product-repository slice.
