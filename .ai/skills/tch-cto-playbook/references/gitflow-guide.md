# GitFlow Guide — Arzov

This is the active agent-policy source for GitFlow and the deterministic CTO control-plane runbook. It does not authorize Git/GitHub mutations: only an approved work-start, completed-code closure, or cancellation decision does that, and only the CTO executes it. Files under `.github/gitflow/`, `.github/scripts/release-process*`, and `.github/workflows/release-process*` are dormant, non-authoritative, and non-activatable reference artifacts. They must not be dispatched, called, copied, adopted, or treated as an execution fallback until a separately tracked correction aligns and activates them.

`Arzov/arz-org` is the company/ORG-governance and central-Issue repository despite its name; it is not the ordinary Arzov (`ARZ`) project repository. Central Issues are canonical and `Arzov Work` only indexes them. GitFlow therefore has two repository roles: the central repository route below and the retained GitFlow route for child/project repositories. Routine artifacts held in Issue bodies, comments, or attachments use `no branch`. The canonical planning, human closure, cancellation, and reopen gates are defined in `.ai/skills/work-management/references/work-management.md`.

## Branch Tokens

`{scope-code}` is one registered lowercase scope code: `org`, `arz`, or `stg`. `{central-issue-number}` is the GitHub-assigned number of the exact central child Issue: a positive decimal integer without leading zeroes. `{shortname}` is lowercase kebab-case with no empty segment. Semantic-version numbers have no leading zeroes. `{source-sha7}` is exactly seven lowercase hexadecimal characters. `org` is also the Organization department code, but in a branch identity token it unambiguously means company scope; `tch` and `grw` are not scope codes. The uppercase visible ID remains `{SCOPE_CODE}-{central-issue-number}`; only branch tokens are lowercase.

## Central Repository Route — `Arzov/arz-org`

`Arzov/arz-org` has exactly one permanent branch: `main`. Planning artifacts and operator context for Arzov Work Issues/tasks use `main`. GitHub Issue and Project operations are not technically branch-bound; they still require separately authorized mutations under the canonical GitHub boundary.

The Arzov organization setting `default_repository_branch` must be `main` for future repository creation. That organization default neither changes existing repositories nor proves a newly created repository's result: after initialization, verify that repository's `defaultBranchRef` is `main`. Organization-setting and organization-ruleset procedures are canonical in `.ai/skills/github-operations/SKILL.md`.

| Kind | Exact branch | Required base | PR target |
|---|---|---|---|
| Permanent | `main` | — | — |
| Temporary central work | `{scope-code}/{central-issue-number}-{shortname}` | `main` | `main` |

Central temporary branches use the GitHub-assigned central Issue number only. `dev`, `feat/*`, `fix/*`, `chore/*`, `rel/*`, `hfx/*`, and `backport/*` are invalid in `Arzov/arz-org`.

### Agent-Artifact Branch Exception

A change whose objective is an agent, skill, command, plugin, agent runtime/discovery/permission configuration, agent instruction, or agent-system documentation requires neither a central Issue nor a new branch. Make it on the currently checked-out branch, including central `main` or an active central or child/project branch. The branch keeps its existing base and target; do not create, rename, or switch branches solely for the agent-artifact change.

This exception does not classify product code, product configuration, specifications, GitHub automation, or ordinary project documentation as agent artifacts. It also grants no commit, push, PR, merge, cleanup, GitHub, deployment, or other mutation authority. Validate the change according to its risk and disclose it in the branch diff when combined with other work.

## Child/Project Repository Route

Child/project repositories retain their current GitFlow. They have permanent `main` and `dev` branches and use the following temporary-branch grammar.

| Kind | Exact branch | Required base | PR target |
|---|---|---|---|
| Permanent production | `main` | — | — |
| Permanent integration | `dev` | `main` at repository initialization | — |
| Feature | `feat/{scope-code}-{central-issue-number}-{shortname}` | `dev` | `dev` |
| Fix | `fix/{scope-code}-{central-issue-number}-{shortname}` | `dev` | `dev` |
| Chore | `chore/{scope-code}-{central-issue-number}-{shortname}` | `dev` | `dev` |
| Release | `rel/{scope-code}-{central-issue-number}-v{major}.{minor}.{patch}-{shortname}` | `dev` | `main` |
| Hotfix | `hfx/{scope-code}-{central-issue-number}-v{major}.{minor}.{patch}-{shortname}` | `main` | `main` |
| Reconciliation | `backport/{scope-code}-{central-issue-number}-v{major}.{minor}.{patch}-{shortname}-{source-sha7}` | resulting merged `main` SHA | `dev` |

Validation must select the repository-role matrix, anchor the complete branch string, and reject unregistered scopes, aliases, uppercase tokens, underscores, extra path segments, malformed versions, unknown prefixes, and every source/target pair outside the selected matrix.

## CTO Control-Plane Runbook

The CEO orchestrates and records the human decision; the CTO owns every Git and GitHub control-plane operation below. Developers implement and return evidence only. Dormant automation owns none of these steps.

### 1. Inputs and authorization

Before mutation, freeze this record for every planned route:

```text
REPO=<Arzov/repository>
WORKTREE=<absolute local repository path>
WORK_ID=<ORG|ARZ|STG>-<central-issue-number>
SOURCE=<required branch source: main or dev>
TARGET=<required PR target: main or dev>
BRANCH=<complete canonical temporary branch>
ROUTE=<exact value of BRANCH>
PR_ROLE=<child|central-final|reconciliation>
```

Require the approved central child, scope label, branch decision, repository, source/target pair, shortname/version when applicable, and work-start decision. Work start authorizes the checks and the branch, deterministic kickoff commit when required, push, immediate draft PR, `work:final` label on the central PR, and linkage comment as one operation; it does not authorize implementation, readiness, merge, release, deployment, or cleanup. A release/hotfix reconciliation route is recorded at planning but cannot be materialized until its source merge receipt supplies the resulting `main` SHA.

### 2. Auth, remote, clean-worktree, and base-SHA preflight

Run in `WORKTREE`. Never request, print, refresh, or replace a token.

```sh
gh auth status --hostname github.com
test "$(pwd -P)" = "$WORKTREE"
test -z "$(git status --porcelain=v1)"
REMOTE_URL="$(git remote get-url origin)"
case "$REMOTE_URL" in
  "https://github.com/${REPO}.git"|"git@github.com:${REPO}.git"|"ssh://git@github.com/${REPO}.git") ;;
  *) exit 1 ;;
esac
gh repo view "$REPO" --json nameWithOwner,url,defaultBranchRef,deleteBranchOnMerge
```

Fail closed on failed auth, wrong directory/repository/remote, a dirty worktree, a missing source/target, a wrong default branch for the repository role, an unapproved route, or `deleteBranchOnMerge=true` (which would violate post-closure cleanup timing). For each unique `REF` in `SOURCE` and `TARGET`, fetch and require the remote-tracking SHA to equal GitHub. Then require the local permanent ref to match; if it is only behind, a clean-worktree `--ff-only` update is permitted as part of the approved start. Divergence or a local-ahead ref fails closed:

```sh
git fetch --prune origin "+refs/heads/${REF}:refs/remotes/origin/${REF}"
LOCAL_SHA="$(git rev-parse --verify "refs/heads/${REF}^{commit}")"
REMOTE_SHA="$(git rev-parse --verify "refs/remotes/origin/${REF}^{commit}")"
GITHUB_SHA="$(gh api "repos/${REPO}/git/ref/heads/${REF}" --jq '.object.sha')"
test "$REMOTE_SHA" = "$GITHUB_SHA"
if test "$LOCAL_SHA" != "$REMOTE_SHA"; then
  git merge-base --is-ancestor "$LOCAL_SHA" "$REMOTE_SHA"
  git switch "$REF"
  git merge --ff-only "origin/$REF"
  LOCAL_SHA="$(git rev-parse --verify "refs/heads/${REF}^{commit}")"
fi
test "$LOCAL_SHA" = "$REMOTE_SHA"
```

The verified `SOURCE` SHA is `START_SHA`; the verified `TARGET` SHA is `TARGET_SHA`. Do not pull, create a merge commit, reset, force-update, or silently repair divergent/ahead permanent refs; report the three SHAs as a blocker. For reconciliation, also require `START_SHA` to equal the full resulting merged-`main` SHA captured in step 7; an advanced or mismatched `main` fails closed.

### 3. Existing-ref and PR idempotency gate

Inspect local, remote, and all PR states before writing:

```sh
git show-ref --verify "refs/heads/${BRANCH}" || true
git ls-remote --exit-code --heads origin "refs/heads/${BRANCH}" || true
gh pr list --repo "$REPO" --state all --head "$BRANCH" \
  --json number,url,state,isDraft,baseRefName,headRefName,headRefOid,labels
```

Exactly these cases are allowed:

1. No local ref, remote ref, or PR: create from `START_SHA`.
2. One or both refs exist with no PR because a prior start stopped: recover only after proving every existing tip is identical and is either `START_SHA` or the one valid kickoff described below. A remote-only ref is fetched and tracked; a local-only ref may be pushed after validation.
3. The remote ref and exactly one open matching PR exist: require the exact repository, head, target, central linkage, labels, and ancestry from `START_SHA`. If the local ref exists, require its tip to equal the PR/remote head; otherwise fetch and track that remote ref. Then report an idempotent already-started receipt and do not rewrite history or force draft state. A ready PR means execution progressed and is not reverted to draft.

Any closed/merged matching PR, duplicate PR, mismatched local/remote tip, unrelated commit before the first PR, branch not descended from `START_SHA`, wrong target/body/label, or same branch in a different repository is a conflict. Never delete, reset, rename, force-push, or create a suffixed replacement.

Create or recover the local branch without moving a permanent branch:

```sh
git switch --create "$BRANCH" --no-track "$START_SHA"                 # neither ref exists
git fetch origin "+refs/heads/${BRANCH}:refs/remotes/origin/${BRANCH}" # remote-only recovery
git switch --create "$BRANCH" --track "origin/${BRANCH}"             # remote-only recovery
git switch "$BRANCH"                                                   # local ref exists
```

When no matching PR exists, validate any recovered tip before continuing:

```sh
HEAD_SHA="$(git rev-parse "refs/heads/${BRANCH}^{commit}")"
COUNT="$(git rev-list --count "${START_SHA}..${HEAD_SHA}")"
test "$HEAD_SHA" = "$START_SHA" || test "$COUNT" = 1
if test "$HEAD_SHA" != "$START_SHA"; then
  test "$START_SHA" = "$TARGET_SHA"
  test "$(git rev-parse "${HEAD_SHA}^")" = "$START_SHA"
  test "$(git rev-parse "${HEAD_SHA}^{tree}")" = "$(git rev-parse "${START_SHA}^{tree}")"
  test "$(git log -1 --format=%s "$HEAD_SHA")" = "chore(gitflow): initialize ${WORK_ID} ${ROUTE} coordination"
  test -z "$(git log -1 --format=%b "$HEAD_SHA")"
fi
```

### 4. Deterministic kickoff, push, and immediate draft PR

GitHub needs head/base divergence to open the immediate draft. Only when `HEAD` would otherwise equal `TARGET_SHA`, create one empty, non-product kickoff commit with this exact subject, where `<route>` is the complete `BRANCH` value:

```sh
KICKOFF="chore(gitflow): initialize ${WORK_ID} ${ROUTE} coordination"
test "$(git rev-parse HEAD)" = "$START_SHA"
git commit --allow-empty -m "$KICKOFF"
```

An existing kickoff is valid only when `START_SHA` equals `TARGET_SHA`, it is exactly one commit after `START_SHA`, its sole parent is `START_SHA`, its tree equals the `START_SHA` tree, its subject equals `KICKOFF`, and its body is empty. Otherwise stop. Never create a kickoff when the branch already diverges from `TARGET_SHA`, never amend it, and never use it to hide product changes. The central coordinator retains only this kickoff when it has no approved central artifact; implementation branches may add product commits afterward.

Push without force and prove local/remote equality:

```sh
git push --set-upstream origin "refs/heads/${BRANCH}:refs/heads/${BRANCH}"
LOCAL_HEAD="$(git rev-parse "refs/heads/${BRANCH}^{commit}")"
REMOTE_HEAD="$(git ls-remote --heads origin "refs/heads/${BRANCH}" | cut -f1)"
test "$LOCAL_HEAD" = "$REMOTE_HEAD"
```

Open child and reconciliation PRs first; open the central PR last so its body can link every participating PR URL and current head SHA. Use a temporary body file and the exact role shape:

```text
# Child or reconciliation PR
Central Issue: Arzov/arz-org#<number>
Visible ID: <WORK_ID>
Role: <child|reconciliation> (non-closing)
Route: <BRANCH> -> <TARGET>
Source SHA: <full START_SHA>
This PR contains no closing keyword and never carries work:final.

# Central final PR
Central Issue: Arzov/arz-org#<number>
Visible ID: <WORK_ID>
Role: central final coordinator
Route: <BRANCH> -> main
Participating PRs: <repo#number URL and current head SHA for each>
Closes Arzov/arz-org#<number>
```

```sh
gh pr create --repo "$REPO" --base "$TARGET" --head "$BRANCH" --draft \
  --title "$TITLE" --body-file "$BODY_FILE"
gh pr edit "$CENTRAL_PR" --repo Arzov/arz-org --add-label work:final # central only
```

The central closing reference is approved planning data; intermediate PRs never contain one or carry `work:final`. Record all branch/PR URLs in one central Issue timeline comment and perform the approved `state:in-progress`/Project synchronization. After every mutation, read back the exact object; at minimum:

```sh
gh pr view "$PR" --repo "$REPO" \
  --json number,url,state,isDraft,baseRefName,headRefName,headRefOid,labels,body
gh api "repos/${REPO}/git/ref/heads/${BRANCH}" --jq '{ref,sha:.object.sha}'
gh issue comment "$ISSUE" --repo Arzov/arz-org --body-file "$LINKAGE_BODY_FILE"
gh issue view "$ISSUE" --repo Arzov/arz-org --json state,stateReason,labels,url,comments
```

Any missing draft, wrong head/base, missing linkage, duplicate PR, wrong `work:final` placement, ref/PR SHA mismatch, or failed Issue/Project receipt stops work before implementation.

### 5. Readiness

Only the CTO marks a participating draft ready after fan-in proves its required evidence, current head SHA, checks, target, and dependencies. The central PR remains draft until every child and required reconciliation PR has a verified merge receipt.

```sh
gh pr ready "$PR" --repo "$REPO"
gh pr view "$PR" --repo "$REPO" \
  --json number,url,state,isDraft,mergeStateStatus,reviewDecision,statusCheckRollup,baseRefName,headRefName,headRefOid
```

Readiness is not acceptance or merge authorization. A failed/missing check, stale head, wrong target, unresolved dependency, duplicate/closing reference, or missing human decision fails closed.

### 6. Dependency-ordered completed-code closure

An explicit human completed-code closure request authorizes one sequence: ordinary merge attempts, corresponding `--admin` attempts when GitHub protection is the proven blocker, terminal reconciliation, receipts, and post-closure cleanup. It does not authorize self/fabricated approval, force, protection weakening, deployment, publication, or unrelated work.

For each ready participating PR, merge children in dependency order and central last. Do not use `--delete-branch`; all temporary refs remain until the verified final closure receipt.

```sh
gh pr merge "$PR" --repo "$REPO" --merge --match-head-commit "$EXPECTED_HEAD_SHA"
gh pr merge "$PR" --repo "$REPO" --merge --admin --match-head-commit "$EXPECTED_HEAD_SHA" # only after proven protection denial
gh pr view "$PR" --repo "$REPO" \
  --json number,url,state,mergedAt,mergeCommit,baseRefName,headRefName,headRefOid
```

Always attempt the ordinary merge first. Use `--admin` immediately without another comment or confirmation only when preflight or the ordinary response identifies branch protection as the blocker. Never use `--admin` for an invalid route, failed checks that were not accepted by the closure decision, stale/ambiguous state, network failure, missing permission, or absent human closure. A denied attempt blocks its dependents; independent ready children may continue, but central never advances while a predecessor lacks a verified merge receipt.

### 7. Release/hotfix reconciliation owned by the CTO

Immediately after a `rel/*` or `hfx/*` PR merges to child `main`, read its merge receipt and `main` ref. Define `SOURCE_SHA` as the PR's full `mergeCommit.oid` and require the current GitHub `main` SHA to equal it; ambiguity or concurrent advancement fails closed.

```sh
SOURCE_SHA="$(gh pr view "$PR" --repo "$REPO" --json mergeCommit --jq '.mergeCommit.oid')"
MAIN_SHA="$(gh api "repos/${REPO}/git/ref/heads/main" --jq '.object.sha')"
test -n "$SOURCE_SHA"
test "$SOURCE_SHA" = "$MAIN_SHA"
SOURCE_SHA7="$(printf '%s' "$SOURCE_SHA" | cut -c1-7)"
```

Derive the one canonical `backport/*-${SOURCE_SHA7}` name from the merged release/hotfix route. The CTO, not automation, repeats steps 2–4 with `SOURCE=main`, `TARGET=dev`, and `START_SHA=SOURCE_SHA`, creates the branch from that exact SHA, pushes it, and opens a **draft** non-closing PR to `dev`. Search all branch and PR states first; an exact existing branch/PR is idempotent, while a conflicting ref, duplicate PR, source mismatch, non-draft newly created PR, or ambiguous source PR fails closed. After review, the CTO marks it ready and merges it through step 6 before the central final PR. A human-recorded exception may omit reconciliation; absence of automation is never an exception.

### 8. Terminal receipts and post-closure cleanup

After every participating child/reconciliation merge receipt exists, mark the central `work:final` PR ready and merge it last. Verify its merge and approved close reference, then reconcile/read back the canonical Issue as exactly closed/completed with only `state:done`, and the `Arzov Work` item as `Done`. If the close reference failed, stop with the Issue open unless the human has authorized the canonical repair-after-merge path.

```sh
gh issue view "$ISSUE" --repo Arzov/arz-org --json state,stateReason,labels,url # first require closed/completed
gh issue edit "$ISSUE" --repo Arzov/arz-org --remove-label "$OLD_STATE_LABEL" --add-label state:done
gh project item-edit --id "$ITEM_ID" --project-id "$PROJECT_ID" --field-id "$STATUS_FIELD_ID" --single-select-option-id "$DONE_OPTION_ID"
gh issue view "$ISSUE" --repo Arzov/arz-org --json state,stateReason,labels,url
gh project item-list "$PROJECT_NUMBER" --owner Arzov --format json --limit 100
```

The receipt identifies the one Project item by exact Issue URL and shows `Status=Done`; an absent/duplicate item or any other terminal state is a blocker. Mutation uses field/item/option IDs read from `gh project field-list` and `gh project item-list`, followed by this read-only receipt; never infer success from an edit exit code.

Only after those final Issue and Project receipts may the CTO delete merged temporary branches. Re-read each PR as merged, re-read the remote branch SHA, require it to equal that PR's recorded head SHA, exclude `main`/`dev`, then delete remote and local refs with receipts. Missing refs are idempotent no-ops.

```sh
gh api -X DELETE "repos/${REPO}/git/refs/heads/${BRANCH}"
git switch "$TARGET"
git update-ref -d "refs/heads/${BRANCH}" "$EXPECTED_SHA"
git fetch --prune origin
gh api "repos/${REPO}/git/ref/heads/${BRANCH}" # must return 404
git show-ref --verify "refs/heads/${BRANCH}"            # must be absent
```

Never delete a branch merely because its PR merged or closed. Never delete a permanent, unmerged, changed, fork, or unrelated ref during completed-code cleanup. A denial is a reported cleanup blocker, not a reason to bypass protection.

### 9. Human-directed cancellation

Cancellation is a separate terminal path and never invokes readiness or merge. The human cancellation record must enumerate every open participating PR and every unmerged temporary branch with one disposition: `preserve` or `delete`. The CTO first comments the rationale, then closes every abandoned open PR without merge and verifies `state=CLOSED` and `mergedAt=null`.

```sh
gh pr close "$PR" --repo "$REPO" --comment "$CANCELLATION_COMMENT"
gh pr view "$PR" --repo "$REPO" --json state,mergedAt,isDraft,url,baseRefName,headRefName,headRefOid
```

For `preserve`, read and record local/remote SHAs and do not delete either ref. For `delete`, require the exact human disposition, closed-unmerged PR receipt, canonical temporary grammar, and unchanged expected SHA; delete the remote ref, switch to a permanent branch, and compare-and-delete the local ref without a force-push or history rewrite:

```sh
gh api -X DELETE "repos/${REPO}/git/refs/heads/${BRANCH}"
git switch "$TARGET"
git update-ref -d "refs/heads/${BRANCH}" "$EXPECTED_SHA"
git fetch --prune origin
```

After every PR/ref disposition receipt, apply only `state:cancelled`, close the Issue as not planned, sync the Project item to `Cancelled`, and read all terminal receipts. Missing disposition, an already-merged PR, SHA drift, wrong repository, permanent branch, or deletion denial fails closed. Cancellation cleanup authority never extends to an unlisted branch.

```sh
gh issue edit "$ISSUE" --repo Arzov/arz-org --remove-label "$OLD_STATE_LABEL" --add-label state:cancelled
gh issue close "$ISSUE" --repo Arzov/arz-org --reason "not planned" --comment "$CANCELLATION_COMMENT"
gh project item-edit --id "$ITEM_ID" --project-id "$PROJECT_ID" --field-id "$STATUS_FIELD_ID" --single-select-option-id "$CANCELLED_OPTION_ID"
gh issue view "$ISSUE" --repo Arzov/arz-org --json state,stateReason,labels,url
gh project item-list "$PROJECT_NUMBER" --owner Arzov --format json --limit 100
```

## Paired-Branch Contract

When an executable child changes an artifact in a child/project repository, it requires two branches for the same central child: the central `{scope-code}/{central-issue-number}-{shortname}` branch in `Arzov/arz-org` and the applicable child GitFlow branch in the executing repository. For cross-repository code work, the central branch is an Issue-scoped coordinator: when it otherwise has no central versioned artifact, it contains only the deterministic empty kickoff required by the runbook; otherwise it contains only that kickoff when needed plus approved central versioned artifacts. Central-only versioned work has only its central branch. Issue-only work retains `no branch`.

Paired branches link the same child and do not authorize a submodule-pointer change. A submodule pointer requires a distinct approved scope.

## Central Issue and PR Contract

Every temporary branch derives its ID from an executable child Issue in `Arzov/arz-org` under `.ai/skills/core/references/work-tracking.md`. A future validator must confirm the matching `scope:org|arz|stg` label, one-level hierarchy, exact child reference, approved versioned-artifact branch decision, and the selected central-only or paired route.

Every executing-repository child PR contains a non-closing `Arzov/arz-org#{number}` reference and never carries `work:final`. The CTO follows the runbook to create every planned branch from a three-way verified base, add the kickoff only when head would equal PR base, push, and open an immediate draft. The central PR body links child PR/SHA receipts but does not duplicate canonical Issue lifecycle or evidence. Child and CTO-created reconciliation PRs merge first in dependency order; the central PR is marked ready and attempted last. A central PR is not required for central-only non-code or planning work unless it has a versioned central artifact. These rules do not deploy, release, or promote code. Dormant `.github` release-process automation has no validation, creation, reconciliation, cleanup, readiness, merge, acceptance, or closure authority.

Versioned Growth plans, when a child/project repository is justified, normally use paired central `{scope-code}/{central-issue-number}-{shortname}` from `main` to `main` and child `chore/{scope-code}-{central-issue-number}-{shortname}` from `dev` to `dev`. Their PRs are evidence and do not close non-code Issues. Reopened work returns to planning and reassesses whether a branch is still needed and which current base applies; reopening never creates or reuses a branch automatically.

## Dormant Automation Quarantine

The checked-in release-process contract, script/tests, and reusable workflow under `.github` do not implement this control plane. In particular, the script can create a non-draft backport PR, the workflow assigns start/reconciliation/cleanup ownership to automation, and cleanup can run on an individual merged PR before the verified central closure receipt. They also do not provide the complete local/remote/GitHub base-equality, kickoff, immediate-draft/linkage, readiness, dependency-ordered terminal, cancellation-disposition, and receipt sequence above.

Accordingly, these artifacts are dormant reference material only. No caller may activate or dispatch them, and no operator may run their mutation commands, until a separate tracked correction updates code/tests/workflow/callers and receives its own authorization. Their presence is not evidence that any control exists. The CTO runbook remains the sole active control plane.

## Cleanup

When an Issue's work finishes, merged branches are deleted only after the central final merge plus verified Issue and Project closure receipts — this is part of closing the work, not an optional extra, and covers both GitHub and any local clone:

- **Child/project branches:** retain every merged temporary branch through central closure; then delete it remotely and locally only after rechecking its merged PR and expected head SHA.
- **Central branch:** delete it remotely and locally in the same post-receipt cleanup; history survives in the merged PR.
- Never use `gh pr merge --delete-branch`, because it deletes a predecessor before final closure. Never delete permanent branches (`main`, `dev`), unmerged branches outside an exact cancellation disposition, changed refs, or branches from another repository/fork. Missing refs are idempotent no-ops.
- This cleanup executes as part of the same approved closure action — it does not need a fresh confirmation per branch.

**Protected branches.** An explicit completed-code closure request is the exact authorization to attempt any corresponding `gh pr merge --admin` in the dependency-ordered closure sequence; do not request an additional comment, review, or confirmation. If GitHub denies the attempt because the authenticated human lacks permission, do not retry, weaken protection, or fabricate/self-submit an approving review. Keep dependent PRs and the Issue open, and return the exact approval, ruleset/check, or organization-admin blocker plus partial receipts to the accountable leader. Cancellation/no-longer-needed work does not use this merge path and never merges abandoned code as completion.

## Canonical Environments and Tag Mapping

Arzov has exactly three environments: LOC, DEV, and PRD. LOC is exclusively for local execution and must never be provisioned, deployed, or managed by CI/infrastructure. Only DEV and PRD exist in CI/infrastructure. Release-process automation remains separate from repository-specific deployment, and future deployment workflows accept only exact version tags:

- `v{major}.{minor}.{patch}-dev.{N}` → DEV
- `v{major}.{minor}.{patch}-rc.{N}` → PRD
- `v{major}.{minor}.{patch}` → PRD

`N` starts at one. Malformed tags and unapproved prerelease aliases have no environment intent. LOC is excluded from deployment workflows and has no tag mapping.

## Future Actions and Rulesets

Future workflow implementation must include least event-specific permissions, untrusted-input handling, exact validation, fail-closed API behavior, source-SHA idempotency, repository/source concurrency, and tests for positive, negative, race, and retry paths. Release-process automation and deployment stay separate.

Actions are not the only protection layer. Organization-sourced or repository rulesets for `Arzov/arz-org` must protect `main`; child/project repository rulesets must protect `main` and `dev`. All must protect against deletion and non-fast-forward changes, require applicable PR/check controls, and grant no automation bypass merely to make automation succeed. Inspect and replace organization-level rulesets only through the capability-checked, no-unprotected-window `gh api` procedure in `github-operations`, with read-only receipts proving the effective source on every affected repository/ref. Future automation remains quarantined until separately tracked activation proves exact equivalence to this runbook.

## Read-Only `stg-app` Reference Gaps

`projects/streeling/stg-app/.github` was inspected as a read-only structural reference and remains unmodified in this slice. Future repository-level work must address these observed gaps rather than copy them:

- validation checks only a prefix plus slash/hyphen and does not validate the full Issue ID, shortname, version, or exact branch grammar;
- cleanup can delete any unprotected same-repository merged source branch without an approved-prefix/full-grammar allowlist or a head-SHA recheck;
- synchronization adds a timestamp suffix when the deterministic branch exists, enabling duplicate branches/PRs instead of source-SHA idempotency;
- deployment selection uses non-anchored substring checks rather than exact full-tag validation, so tags can be misclassified instead of selecting DEV or PRD only from approved tag forms; and
- no controlled release/hotfix starts, central child validation, final-close enforcement, or cross-run concurrency contract is present.

These are roadmap findings only. Do not change `stg-app` or any other product repository until a separately approved repository slice exists.
