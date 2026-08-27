# GitHub CLI — Operator Notes

The canonical conventions are in [`.ai/skills/github-operations/SKILL.md`](../../.ai/skills/github-operations/SKILL.md). This overview grants no authorization.

## Requirement

Operators need GitHub CLI (`gh`) 2.x. Verify with `gh --version` and `gh auth status --hostname github.com`. Organization Project operations need the `project` scope. Organization ruleset/default administration also requires organization-owner capability and the credential permission GitHub requires (`admin:org` for classic OAuth credentials). If a permission is absent, a human updates authentication or an organization owner performs the operation — agents never run auth refresh/login/logout or request, print, or store a token.

## Authority model
The tool is the authority on permissions. The CEO or a bounded worker may operate Git/GitHub when its envelope names the exact action; the CEO owns dependency order, fan-in, and read-only receipts. Approved bounded sequences run without per-command confirmation.

Unrelated irreversible/wide-blast operations require confirmed intent. A completed-code closure request authorizes readying legacy drafts, dependency-ordered `gh pr merge --admin --match-head-commit` attempts across every provider-bypassable review/check rule, verified repair-close, and merged-branch cleanup. Conflict, stale/wrong SHA/route, network failure, or GitHub denial blocks; report the exact response instead of preemptively requiring review or fabricating approval.

## Scope of common operations

- Create a private `Arzov/{scope-code}-{layer}` repository with Issues and wiki disabled.
- Create and manage central Issues in `Arzov/arz-org`, the central Arzov company/project workspace.
- Create canonical labels from [`.github/issue-taxonomy.json`](../../.github/issue-taxonomy.json).
- Manage the single private `Arzov Work` portfolio Project (Issues from `Arzov/arz-org` only). See the [`Arzov Work` setup guide](github-project-preview.md).
- Inspect and replace organization-level rulesets through `gh api`, only after capability/scope checks. Create and verify an active overlapping replacement before deleting the old ruleset, then verify effective organization-sourced protection on every affected repository/ref. Missing organization administration is a blocker, never a reason to weaken or substitute protection.
- Keep Arzov organization `default_repository_branch=main`: inspect and verify with `gh api orgs/Arzov`, and patch only in an approved administration operation. The setting affects future repositories; each repository creation still verifies `defaultBranchRef` is `main` after initialization.

State transitions, completion, cancellation, reopen, and Target Date changes are human decisions. Work start verifies refs, creates planned routes, pushes open PRs, links them, and records receipts. Closure attempts dependencies/reconciliation before `work:final`, repairs terminal state if needed, then cleans eligible branches. Cancellation closes abandoned PRs unmerged using recorded dispositions.
