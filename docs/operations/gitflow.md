# GitFlow — Future GitHub Actions Contract

The canonical active agent policy is [`.opencode/skills/tch-cto-playbook/references/gitflow-guide.md`](../../.opencode/skills/tch-cto-playbook/references/gitflow-guide.md). No workflow, Action, ruleset, release process, branch, tag, PR, or product repository is created or changed by this document.

## Required Future Behavior

- Permanent branches are `main` and `dev`.
- The three-letter identity token is always the owning lowercase scope code: `org` for company work, `arz` for the ordinary Arzov project, or `stg` for Streeling. In branch context, `org` means company scope; `Department=ORG` remains a separate field value. `tch` and `grw` are not scope identities. Company work must not use `arz` by default.
- Feature, fix, and chore branches use `feat/{scope-code}-{central-issue-number}-{shortname}`, `fix/{scope-code}-{central-issue-number}-{shortname}`, and `chore/{scope-code}-{central-issue-number}-{shortname}`.
- Release branches use `rel/{scope-code}-{central-issue-number}-v{major}.{minor}.{patch}-{shortname}`; hotfix branches use `hfx/{scope-code}-{central-issue-number}-v{major}.{minor}.{patch}-{shortname}`. Generated reconciliation uses `backport/{scope-code}-{central-issue-number}-v{major}.{minor}.{patch}-{shortname}-{source-sha7}`.
- Every temporary branch therefore carries the complete lowercase central Issue token and preserves the exact version/source grammar in the canonical guide.
- The central child has exactly one matching `scope:org|arz|stg` label, and validation compares that label with the branch scope code before accepting the branch/PR linkage.
- Work/backport PRs target `dev`; release/hotfix PRs target `main`.
- Controlled release starts branch from `dev`; controlled hotfix starts branch from `main`. A start creates one branch only and never opens or merges a PR.
- After a release/hotfix merge to `main`, source-SHA idempotent reconciliation opens at most one backport PR to `dev` and never merges it.
- Cleanup is allowlisted and explicitly protects `main`, `dev`, forks, unmerged/protected/changed refs, malformed branches, and invalid source/target pairs.
- Future jobs use least privilege, fail-closed API handling, and repository/source concurrency. A missing, duplicated, unknown, or mismatched scope label/code fails closed. GitHub Actions supplement rather than replace rulesets.
- Deployment remains separate from release-process automation.

## Canonical Environments and Tag Mapping

Arzov has exactly three environments: LOC, DEV, and PRD. LOC is exclusively for local execution and is excluded from future deployment workflows and infrastructure management. Only DEV and PRD exist in CI/infrastructure, and future deployment interpretation uses exact tags only:

| Tag | Environment |
|---|---|
| `vX.Y.Z-dev.N` | DEV |
| `vX.Y.Z-rc.N` | PRD |
| `vX.Y.Z` | PRD |

Malformed tags and aliases have no approved environment intent.

## Read-Only `stg-app` Findings

`projects/streeling/stg-app/.github` is a structural reference only and was not modified. Its current release-process implementation must not be copied because:

- branch validation checks prefixes rather than the complete ID/shortname/version grammar;
- cleanup lacks the full approved-prefix/matrix allowlist and head-SHA recheck;
- reconciliation adds timestamp branches, allowing duplicates instead of source-SHA idempotency;
- deployment uses non-anchored substring tag tests rather than exact full-tag validation for DEV/PRD selection; and
- controlled starts, central child/final-close validation, and cross-run concurrency are absent.

Correcting those gaps belongs to a separately approved product-repository slice.
