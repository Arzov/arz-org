# GitFlow — Operator Overview

The canonical active policy and complete CTO command runbook is [`.ai/skills/tch-cto-playbook/references/gitflow-guide.md`](../../.ai/skills/tch-cto-playbook/references/gitflow-guide.md); GitHub receipts and administration conventions are in [`github-operations`](../../.ai/skills/github-operations/SKILL.md). This wrapper grants no authority and creates or changes no external state.

## Active Contract Summary

- Arzov organization `default_repository_branch` is `main` for future repositories; each new repository still verifies its initialized `defaultBranchRef` rather than assuming inheritance.
- Permanent branches are `main` and `dev`.
- The three-letter identity token is always the owning lowercase scope code: `org` for company work, `arz` for the ordinary Arzov project, or `stg` for Streeling. In branch context, `org` means company scope; `Department=ORG` remains a separate field value. `tch` and `grw` are not scope identities. Company work must not use `arz` by default.
- Feature, fix, and chore branches use `feat/{scope-code}-{central-issue-number}-{shortname}`, `fix/{scope-code}-{central-issue-number}-{shortname}`, and `chore/{scope-code}-{central-issue-number}-{shortname}`.
- Release branches use `rel/{scope-code}-{central-issue-number}-v{major}.{minor}.{patch}-{shortname}`; hotfix branches use `hfx/{scope-code}-{central-issue-number}-v{major}.{minor}.{patch}-{shortname}`. Generated reconciliation uses `backport/{scope-code}-{central-issue-number}-v{major}.{minor}.{patch}-{shortname}-{source-sha7}`.
- Every temporary branch therefore carries the complete lowercase central Issue token and preserves the exact version/source grammar in the canonical guide.
- The central child has exactly one matching `scope:org|arz|stg` label, and validation compares that label with the branch scope code before accepting the branch/PR linkage.
- Child feature/fix/chore and backport PRs target `dev`; release/hotfix and central PRs target `main`.
- At approved work start the CTO verifies auth/remote, exact local/remote/GitHub source and target SHAs, existing refs, and all PR states; creates each route from its verified SHA; adds the exact zero-diff kickoff only when needed; pushes; opens immediate draft PRs; links them; and reads receipts. The kickoff subject is `chore(gitflow): initialize <SCOPE-NUMBER> <route> coordination` and contains no product change.
- Release starts branch from `dev`; hotfix starts branch from `main`. Each planned start includes its immediate draft PR rather than a ref-only automation step.
- After a release/hotfix merges to `main`, the CTO captures the resulting full merged-`main` SHA, creates the deterministic `backport/*-<sha7>` route from it, and opens a draft non-closing PR to `dev`. It is readied and merged before central final unless a human-recorded exception applies.
- Completed-code closure attempts ordinary child/reconciliation merges in dependency order before any corresponding authorized `--admin` attempt, then central `work:final` last. All merged branches remain until verified final Issue/Project closure; only then does cleanup delete them.
- Cancellation merges nothing: every abandoned PR closes unmerged, and every temporary branch is preserved or deleted exactly according to the human record.
- All operations fail closed on missing, duplicate, unknown, stale, mismatched, or permission-denied state and return read-only receipts.
- Deployment remains separate from release-process automation.

## Dormant Automation Quarantine

`.github/gitflow/contract.json`, `.github/scripts/release-process.mjs`, its tests, and `.github/workflows/release-process.reusable.yml` are dormant reference artifacts, not the active control plane. Their current ref-only starts, automation-owned reconciliation/cleanup, non-draft backport creation, and per-PR cleanup timing contradict the canonical runbook. They must not be activated, dispatched, called, copied, or used as fallback until a separately tracked correction updates implementation, tests, workflow, and callers and receives authorization.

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
- controlled starts, central child/final-close validation, and cross-run concurrency are absent.

Correcting those gaps belongs to a separately approved product-repository slice.
