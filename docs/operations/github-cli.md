# GitHub CLI — Operator Notes

The canonical conventions are in [`.ai/skills/github-operations/SKILL.md`](../../.ai/skills/github-operations/SKILL.md). This overview grants no authorization.

## Requirement

Operators need GitHub CLI (`gh`) 2.x. Verify with `gh --version` and `gh auth status --hostname github.com`. Organization Project operations need the `project` scope. Organization ruleset/default administration also requires organization-owner capability and the credential permission GitHub requires (`admin:org` for classic OAuth credentials). If a permission is absent, a human updates authentication or an organization owner performs the operation — agents never run auth refresh/login/logout or request, print, or store a token.

## Authority model

The tool is the authority on permissions. Any agent may operate Git/GitHub when its envelope names the exact action; the accountable leader owns dependency order, fan-in, and read-only receipts. Approved bounded sequences run without per-command confirmation.

For unrelated irreversible or wide-blast operations (delete/rename/transfer a repo, `--force`, organization-ruleset replacement, bulk edits), confirm intent first. Completed-code closure is narrower: the human's explicit request to close is the exact authorization for every corresponding dependency-ordered `gh pr merge --admin` attempt, with no extra comment, review, or confirmation. `--admin` is the default protected-branch path because GitHub is the permission authority — it bypasses protection rules only, never a genuinely failed check, conflict, or stale state. If GitHub denies an attempt, accept it, tell the human they lack the GitHub permission and must get the PR approved through ordinary gitflow or ask their admin or a colleague, keep dependent work open, and return the specific permission/approval/ruleset blocker to the accountable leader; never fabricate or self-submit an approving review.

## Scope of common operations

- Create a private `Arzov/{scope-code}-{layer}` repository with Issues and wiki disabled.
- Create and manage central Issues in `Arzov/arz-org` — the sole naming exception: company/ORG governance despite its `arz-` prefix, never `Scope=ARZ`.
- Create canonical labels from [`.github/issue-taxonomy.json`](../../.github/issue-taxonomy.json).
- Manage the single private `Arzov Work` portfolio Project (Issues from `Arzov/arz-org` only). See the [`Arzov Work` setup guide](github-project-preview.md).
- Inspect and replace organization-level rulesets through `gh api`, only after capability/scope checks. Create and verify an active overlapping replacement before deleting the old ruleset, then verify effective organization-sourced protection on every affected repository/ref. Missing organization administration is a blocker, never a reason to weaken or substitute protection.
- Keep Arzov organization `default_repository_branch=main`: inspect and verify with `gh api orgs/Arzov`, and patch only in an approved administration operation. The setting affects future repositories; each repository creation still verifies `defaultBranchRef` is `main` after initialization.

State transitions, completion, cancellation, reopen, and Target Date changes are human-recorded decisions. At work start an authorized operator performs exact base/ref checks, creates only required repository routes, pushes immediate draft PRs, links them, and records receipts. Closure merges dependencies/reconciliation before the one `work:final` PR, verifies Issue/Project terminal state, then cleans eligible branches. Cancellation closes abandoned PRs unmerged and applies only recorded branch dispositions.
