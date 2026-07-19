# GitFlow — Future GitHub Actions Contract

The canonical active agent policy is [`.opencode/skills/tch-cto-playbook/references/gitflow-guide.md`](../../.opencode/skills/tch-cto-playbook/references/gitflow-guide.md). No workflow, Action, ruleset, release process, branch, tag, PR, or product repository is created or changed by this document.

## Required Future Behavior

- Permanent branches are `main` and `dev`.
- Temporary branches use only `feat`, `fix`, `chore`, `rel`, `hfx`, or generated `backport`, with a complete lowercase central Issue token and shortname.
- Work/backport PRs target `dev`; release/hotfix PRs target `main`.
- Controlled release starts branch from `dev`; controlled hotfix starts branch from `main`. A start creates one branch only and never opens or merges a PR.
- After a release/hotfix merge to `main`, source-SHA idempotent reconciliation opens at most one backport PR to `dev` and never merges it.
- Cleanup is allowlisted and explicitly protects `main`, `dev`, forks, unmerged/protected/changed refs, malformed branches, and invalid source/target pairs.
- Future jobs use least privilege, fail-closed API handling, and repository/source concurrency. GitHub Actions supplement rather than replace rulesets.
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
