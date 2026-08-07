# GitFlow Guide — Arzov

Active and only policy source for GitFlow and for the deterministic CTO control-plane runbook.

| Canonical ownership | Detail |
|---|---|
| GitFlow grammar | Branch tokens, both repository routes, base/target pairs, validation |
| Agent-artifact exception | Full definition; every other `.ai/` file links here and never restates it |
| Control-plane runbook | Steps 1–9, from authorization through cleanup or cancellation |

- This file authorizes no Git/GitHub mutation; only an approved work-start, completed-code closure, or cancellation decision does.
- Only the CTO executes it.
- `Arzov/arz-org` runs no release-process automation to dispatch or substitute; the CTO executing this runbook is the entire control plane.
- `Arzov/arz-org` is the company/ORG-governance and central-Issue repository despite its name; it is not the ordinary Arzov (`ARZ`) project repository.
- Central Issues are canonical and `Arzov Work` only indexes them.
- GitFlow has exactly two repository roles: the central repository route and the retained child/project route.
- Routine artifacts held in Issue bodies, comments, or attachments use `no branch`.
- The canonical planning, human closure, cancellation, and reopen gates are defined in `.ai/skills/work-management/references/work-management.md`.

## Branch Tokens

| Token | Rule |
|---|---|
| `{scope-code}` | Exactly one registered lowercase scope code: `org`, `arz`, or `stg` |
| `{central-issue-number}` | GitHub-assigned number of the exact central child Issue; positive decimal integer without leading zeroes |
| `{shortname}` | Lowercase kebab-case with no empty segment |
| `v{major}.{minor}.{patch}` | Semantic-version numbers have no leading zeroes |
| `{source-sha7}` | Exactly seven lowercase hexadecimal characters |

- `org` is also the Organization department code, but in a branch identity token it unambiguously means company scope.
- `tch` and `grw` are not scope codes.
- The uppercase visible ID remains `{SCOPE_CODE}-{central-issue-number}`; only branch tokens are lowercase.

## Central Repository Route — `Arzov/arz-org`

| Kind | Exact branch | Required base | PR target |
|---|---|---|---|
| Permanent | `main` | — | — |
| Temporary central work | `{scope-code}/{central-issue-number}-{shortname}` | `main` | `main` |

- `Arzov/arz-org` has exactly one permanent branch: `main`.
- Planning artifacts and operator context for `Arzov Work` Issues/tasks use `main`.
- Central temporary branches use the GitHub-assigned central Issue number only.
- `dev`, `feat/*`, `fix/*`, `chore/*`, `rel/*`, `hfx/*`, and `backport/*` are invalid in `Arzov/arz-org`.
- GitHub Issue and Project operations are not technically branch-bound; they still require separately authorized mutations under the canonical GitHub boundary.
- The Arzov organization setting `default_repository_branch` must be `main` for future repository creation.
- That organization default neither changes existing repositories nor proves a newly created repository's result; after initialization, verify that repository's `defaultBranchRef` is `main`.
- Organization-setting and organization-ruleset procedures are canonical in `.ai/skills/github-operations/SKILL.md`.

## Child/Project Repository Route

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

- Child/project repositories retain their current GitFlow with permanent `main` and `dev` branches.
- Validation must select the repository-role matrix and anchor the complete branch string.
- Validation must reject unregistered scopes, aliases, uppercase tokens, underscores, extra path segments, malformed versions, unknown prefixes, legacy branch names, local task IDs, and every source/target pair outside the selected matrix.

## Agent-Artifact Branch Exception

Canonical definition of the exception. `org-ceo-playbook`, `tch-cto-playbook`, `sdd`, and `work-management` link here.

In scope: a change whose objective is an agent, skill, command, plugin, agent runtime/discovery/permission configuration, agent instruction, or agent-system documentation.

| Not required | Still required |
|---|---|
| Central Issue | Validation selected from the change's actual risk |
| Project item | Every normal role permission and delegation boundary |
| Planning gate | Every normal review gate, including human review |
| SDD artifact | Every protected-path rule and external-mutation gate |
| Issue-derived branch | Preserving and reporting unrelated changes |
| — | Landing in every runtime the artifact exists in, in the same change |

- Canonical content lives in `.ai/`; `.claude/` and `.opencode/` carry thin stubs and their own agent definitions. A change that lands in one runtime only is a silent behavior fork between two setups meant to act identically.
- Agent definitions cannot be centralized — `.claude/agents/*.md` uses `tools:`, `.opencode/agents/*.md` uses `mode`/`permission` — so edit both, keeping bodies identical except for genuinely runtime-specific lines.
- When touching an agent artifact, audit the same file across both runtimes for pre-existing drift and reconcile it in the same change.
- The exception removes only the work-tracking and branch-creation requirements.
- Make the change on the currently checked-out branch, including central `main` or an active central or child/project branch.
- The branch keeps its existing base and target.
- Do not create, rename, or switch branches solely for the agent-artifact change.
- Disclose the change in the branch diff when it is combined with other work.
- if the current branch already represents an Issue → report the agent-artifact diff transparently as additional branch scope rather than silently attributing it to that Issue.
- The exception does not classify product code, product configuration, specifications, GitHub automation, or ordinary project/operational documentation as agent artifacts merely because an agent edits them.
- The exception grants no commit, push, PR, merge, cleanup, GitHub, credential access, publication, deployment, spend, outreach, role, or other mutation authority.

## Paired-Branch Contract

- When an executable child changes an artifact in a child/project repository, that central child requires two branches: the central `{scope-code}/{central-issue-number}-{shortname}` branch in `Arzov/arz-org` and the applicable child GitFlow branch in the executing repository.
- For cross-repository code work, the central branch is an Issue-scoped coordinator: with no central versioned artifact it contains only the deterministic empty kickoff required by the runbook; otherwise it contains that kickoff when needed plus approved central versioned artifacts.
- Central-only versioned work has only its central branch.
- Issue-only work retains `no branch`.
- Paired branches link the same child and do not authorize a submodule-pointer change.
- A submodule pointer requires a distinct approved scope.

## Central Issue and PR Contract

- Every temporary branch derives its ID from an executable child Issue in `Arzov/arz-org` under `.ai/skills/core/references/work-tracking.md`.
- A future validator must confirm the matching `scope:org|arz|stg` label, one-level hierarchy, exact child reference, approved versioned-artifact branch decision, and the selected central-only or paired route.
- Every executing-repository child PR contains a non-closing `Arzov/arz-org#{number}` reference and never carries `work:final`.
- Branch creation, kickoff, push, and draft opening follow runbook steps 2–4; merge order follows step 6.
- The central PR body links child PR/SHA receipts but does not duplicate canonical Issue lifecycle or evidence.
- A central PR is not required for central-only non-code or planning work unless it has a versioned central artifact.
- Versioned Growth plans, when a child/project repository is justified, normally use paired central `{scope-code}/{central-issue-number}-{shortname}` from `main` to `main` and child `chore/{scope-code}-{central-issue-number}-{shortname}` from `dev` to `dev`.
- Growth-plan PRs are evidence and do not close non-code Issues.
- Reopened work returns to planning and reassesses whether a branch is still needed and which current base applies; reopening never creates or reuses a branch automatically.
- These rules do not deploy, release, or promote code.
- No automation holds validation, creation, reconciliation, cleanup, readiness, merge, acceptance, or closure authority.

## CTO Control-Plane Runbook

- The CEO orchestrates and records the human decision.
- The CTO owns every Git and GitHub control-plane operation below.
- Developers implement and return evidence only.
- No automation owns any of these steps.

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

- Require the approved central child, scope label, branch decision, repository, source/target pair, shortname/version when applicable, and work-start decision.
- Work start authorizes as one operation: the checks, the branch, the deterministic kickoff commit when required, the push, the immediate draft PR, the `work:final` label on the central PR, and the linkage comment.
- Work start does not authorize implementation, readiness, merge, release, deployment, or cleanup.
- A release/hotfix reconciliation route is recorded at planning but cannot be materialized until its source merge receipt supplies the resulting `main` SHA.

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

- Fail closed on failed auth, wrong directory/repository/remote, a dirty worktree, a missing source/target, a wrong default branch for the repository role, an unapproved route, or `deleteBranchOnMerge=true`, which would violate post-closure cleanup timing.
- For each unique `REF` in `SOURCE` and `TARGET`, fetch and require the remote-tracking SHA to equal GitHub.
- Then require the local permanent ref to match; if it is only behind, a clean-worktree `--ff-only` update is permitted as part of the approved start.
- Divergence or a local-ahead ref fails closed.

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

- The verified `SOURCE` SHA is `START_SHA`; the verified `TARGET` SHA is `TARGET_SHA`.
- Do not pull, create a merge commit, reset, force-update, or silently repair divergent or ahead permanent refs; report the three SHAs as a blocker.
- For reconciliation, also require `START_SHA` to equal the full resulting merged-`main` SHA captured in step 7; an advanced or mismatched `main` fails closed.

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
2. One or both refs exist with no PR because a prior start stopped: recover only after proving every existing tip is identical and is either `START_SHA` or the one valid kickoff described in step 4. A remote-only ref is fetched and tracked; a local-only ref may be pushed after validation.
3. The remote ref and exactly one open matching PR exist: require the exact repository, head, target, central linkage, labels, and ancestry from `START_SHA`. If the local ref exists, require its tip to equal the PR/remote head; otherwise fetch and track that remote ref. Then report an idempotent already-started receipt and do not rewrite history or force draft state. A ready PR means execution progressed and is not reverted to draft.

- Any closed/merged matching PR, duplicate PR, mismatched local/remote tip, unrelated commit before the first PR, branch not descended from `START_SHA`, wrong target/body/label, or same branch in a different repository is a conflict.
- Never delete, reset, rename, force-push, or create a suffixed replacement.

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

- Only when `HEAD` would otherwise equal `TARGET_SHA`, create one empty, non-product kickoff commit with this exact subject (`<route>` is the complete `BRANCH` value):

```sh
KICKOFF="chore(gitflow): initialize ${WORK_ID} ${ROUTE} coordination"
test "$(git rev-parse HEAD)" = "$START_SHA"
git commit --allow-empty -m "$KICKOFF"
```

An existing kickoff is valid only when `START_SHA` equals `TARGET_SHA`, it is exactly one commit after `START_SHA`, its sole parent is `START_SHA`, its tree equals the `START_SHA` tree, its subject equals `KICKOFF`, and its body is empty. Otherwise stop.

- Never create a kickoff when the branch already diverges from `TARGET_SHA`.
- Never amend a kickoff.
- Never use a kickoff to hide product changes.
- The central coordinator retains only this kickoff when it has no approved central artifact; implementation branches may add product commits afterward.

Push without force and prove local/remote equality:

```sh
git push --set-upstream origin "refs/heads/${BRANCH}:refs/heads/${BRANCH}"
LOCAL_HEAD="$(git rev-parse "refs/heads/${BRANCH}^{commit}")"
REMOTE_HEAD="$(git ls-remote --heads origin "refs/heads/${BRANCH}" | cut -f1)"
test "$LOCAL_HEAD" = "$REMOTE_HEAD"
```

- Open child and reconciliation PRs first, central last; use a temporary body file and the exact role shape:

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

- The central closing reference is approved planning data; intermediate PRs never contain one or carry `work:final`.
- Record all branch/PR URLs in one central Issue timeline comment.
- Perform the approved `state:in-progress` and Project synchronization.
- After every mutation, read back the exact object; at minimum:

```sh
gh pr view "$PR" --repo "$REPO" \
  --json number,url,state,isDraft,baseRefName,headRefName,headRefOid,labels,body
gh api "repos/${REPO}/git/ref/heads/${BRANCH}" --jq '{ref,sha:.object.sha}'
gh issue comment "$ISSUE" --repo Arzov/arz-org --body-file "$LINKAGE_BODY_FILE"
gh issue view "$ISSUE" --repo Arzov/arz-org --json state,stateReason,labels,url,comments
```

Any missing draft, wrong head/base, missing linkage, duplicate PR, wrong `work:final` placement, ref/PR SHA mismatch, or failed Issue/Project receipt stops work before implementation.

### 5. Readiness

- Only the CTO marks a participating draft ready, after fan-in proves its required evidence, current head SHA, checks, target, and dependencies.
- The central PR remains draft until every child and required reconciliation PR has a verified merge receipt.

```sh
gh pr ready "$PR" --repo "$REPO"
gh pr view "$PR" --repo "$REPO" \
  --json number,url,state,isDraft,mergeStateStatus,reviewDecision,statusCheckRollup,baseRefName,headRefName,headRefOid
```

- Readiness is not acceptance or merge authorization.
- A failed/missing check, stale head, wrong target, unresolved dependency, duplicate/closing reference, or missing human decision fails closed.

### 6. Dependency-ordered completed-code closure

- An explicit human completed-code closure request authorizes one sequence: the merges, terminal reconciliation, receipts, and post-closure cleanup.
- It does not authorize self or fabricated approval, force, protection weakening, deployment, publication, or unrelated work.
- Merge each ready participating PR in dependency order: children first, central last.
- Do not use `--delete-branch`; all temporary refs remain until the verified final closure receipt of step 8.

Gitlink sync — after every child merge, before the central merge:

- For each submoduled child repository whose PR merged in this sequence, record its merge commit as the central gitlink on the central branch. A closure that merges children but leaves a stale gitlink is incomplete, and the drift surfaces later as a step-2 dirty-worktree failure that blocks unrelated approved work.
- This is the one gitlink change the closure decision itself authorizes, scoped to the repositories merged in this sequence; any other submodule-pointer change still needs its own approved scope.
- Stage only gitlink paths, in one commit, with no product change.

```sh
git -C "$WORKTREE" submodule update --remote --no-fetch -- "$SUBMODULE_PATH"
test "$(git -C "$WORKTREE/$SUBMODULE_PATH" rev-parse HEAD)" = "$CHILD_MERGE_SHA"
git -C "$WORKTREE" add -- "$SUBMODULE_PATH"
git -C "$WORKTREE" commit -m "chore(gitlinks): sync <repos> to ${WORK_ID} merge commits"
test -z "$(git -C "$WORKTREE" status --porcelain=v1)"
```

- Verify each recorded gitlink equals the child PR's `mergeCommit.oid` before marking the central PR ready; a mismatch fails closed.

```sh
gh pr merge "$PR" --repo "$REPO" --merge --admin --match-head-commit "$EXPECTED_HEAD_SHA"
gh pr view "$PR" --repo "$REPO" \
  --json number,url,state,mergedAt,mergeCommit,baseRefName,headRefName,headRefOid
```

`--admin` is the default path for a protected target, not an escalation: GitHub decides, so the merge proceeds if the authenticated user holds the permission and is rejected if not.

- Do not request an additional comment, review, or confirmation before an `--admin` merge in this sequence.
- `--admin` bypasses a protection rule only.
- `--admin` never forces a real failure through: an invalid route, a merge conflict, checks that failed and were not accepted by the closure decision, stale/ambiguous state, a mismatched head SHA, a network error, or absent human closure all still stop the merge.
- Verify mergeability, head SHA, and checks before merging.
- if GitHub denies the attempt because the authenticated human lacks the permission → accept the denial.
- Never retry a denied merge, weaken protection, or fabricate/self-submit an approving review.
- Tell the human they lack the GitHub permission for that operation and must route it through the ordinary gitflow instead: get the PR approved, or ask their organization admin or a colleague to review and merge.
- A denied attempt blocks its dependents; independent ready children may continue.
- Central never advances while a predecessor lacks a verified merge receipt.
- Keep dependent PRs and the Issue open, and return the exact approval, ruleset/check, or organization-admin blocker plus partial receipts to the accountable leader.
- Cancellation or no-longer-needed work does not use this merge path and never merges abandoned code as completion.

### 7. Release/hotfix reconciliation owned by the CTO

- After a `rel/*` or `hfx/*` PR merges to child `main`, define `SOURCE_SHA` as its `mergeCommit.oid` and require the current GitHub `main` SHA to equal it; ambiguity or concurrent advancement fails closed.

```sh
SOURCE_SHA="$(gh pr view "$PR" --repo "$REPO" --json mergeCommit --jq '.mergeCommit.oid')"
MAIN_SHA="$(gh api "repos/${REPO}/git/ref/heads/main" --jq '.object.sha')"
test -n "$SOURCE_SHA"
test "$SOURCE_SHA" = "$MAIN_SHA"
SOURCE_SHA7="$(printf '%s' "$SOURCE_SHA" | cut -c1-7)"
```

- Derive the one canonical `backport/*-${SOURCE_SHA7}` name from the merged release/hotfix route.
- The CTO, not automation, repeats steps 2–4 with `SOURCE=main`, `TARGET=dev`, and `START_SHA=SOURCE_SHA`, creates the branch from that exact SHA, pushes it, and opens a **draft** non-closing PR to `dev`.
- Search all branch and PR states first; an exact existing branch/PR is idempotent, while a conflicting ref, duplicate PR, source mismatch, non-draft newly created PR, or ambiguous source PR fails closed.
- After review, the CTO marks it ready and merges it through step 6 before the central final PR.
- A human-recorded exception may omit reconciliation; absence of automation is never an exception.

### 8. Terminal receipts and post-closure cleanup

- After every participating child/reconciliation merge receipt exists, mark the central `work:final` PR ready and merge it last.
- Verify its merge and its approved close reference.
- Then reconcile and read back the canonical Issue as exactly closed/completed with only `state:done`, and the `Arzov Work` item as `Done`.
- if the close reference failed → stop with the Issue open, unless the human has authorized the canonical repair-after-merge path.

```sh
gh issue view "$ISSUE" --repo Arzov/arz-org --json state,stateReason,labels,url # first require closed/completed
gh issue edit "$ISSUE" --repo Arzov/arz-org --remove-label "$OLD_STATE_LABEL" --add-label state:done
gh project item-edit --id "$ITEM_ID" --project-id "$PROJECT_ID" --field-id "$STATUS_FIELD_ID" --single-select-option-id "$DONE_OPTION_ID"
gh issue view "$ISSUE" --repo Arzov/arz-org --json state,stateReason,labels,url
gh project item-list "$PROJECT_NUMBER" --owner Arzov --format json --limit 100
```

- The receipt identifies the one Project item by exact Issue URL and shows `Status=Done`.
- An absent or duplicate item, or any other terminal state, is a blocker.
- Mutation uses field/item/option IDs read from `gh project field-list` and `gh project item-list`, followed by this read-only receipt.
- Never infer success from an edit exit code.

Branch deletion is part of closing the work, not an optional extra, and covers both GitHub and any local clone:

- Delete merged temporary branches only after the central final merge plus the verified Issue and Project closure receipts above.
- Child/project branches: retain every merged temporary branch through central closure, then delete it remotely and locally.
- Central branch: delete it remotely and locally in the same post-receipt cleanup; its history survives in the merged PR.
- Before each deletion, re-read the PR as merged, re-read the remote branch SHA, and require it to equal that PR's recorded head SHA.
- Exclude `main` and `dev` from every deletion.
- This cleanup executes as part of the same approved closure action and needs no fresh confirmation per branch.
- Missing refs are idempotent no-ops.

```sh
gh api -X DELETE "repos/${REPO}/git/refs/heads/${BRANCH}"
git switch "$TARGET"
git update-ref -d "refs/heads/${BRANCH}" "$EXPECTED_SHA"
git fetch --prune origin
gh api "repos/${REPO}/git/ref/heads/${BRANCH}" # must return 404
git show-ref --verify "refs/heads/${BRANCH}"            # must be absent
```

- Never delete a branch merely because its PR merged or closed.
- Never delete a permanent branch (`main`, `dev`), an unmerged branch outside an exact cancellation disposition, a changed ref, a fork ref, or a ref from another repository during completed-code cleanup.
- Never use `gh pr merge --delete-branch`, because it deletes a predecessor before final closure.
- A deletion denial is a reported cleanup blocker, not a reason to bypass protection.

Closure is not complete while any of these remains. The next work must never open onto a dirty tree left by the previous one:

| Residue | Required end state |
|---|---|
| Uncommitted or unaccounted-for working-tree state | `git status --porcelain=v1` empty, or every entry attributed and dispositioned |
| Stale submodule gitlinks | Recorded gitlink equals each merged child's `mergeCommit.oid` (step 6) |
| Temporary branches past their cleanup point | Deleted remotely and locally per the rules above |
| Closed Issue carrying a non-terminal `state:*` label | Exactly `state:done` or `state:cancelled` |
| Project item out of sync with its Issue | `Status` mirrors the canonical Issue state |

- Verify this table with read-only receipts before reporting the work closed.
- Leaving any row for the human to discover is a defect in the closure, not a follow-up.

### 9. Human-directed cancellation

- Cancellation is a separate terminal path and never invokes readiness or merge.
- The human cancellation record must enumerate every open participating PR and every unmerged temporary branch with one disposition: `preserve` or `delete`.
- The CTO first comments the rationale, then closes every abandoned open PR without merge and verifies `state=CLOSED` and `mergedAt=null`.

```sh
gh pr close "$PR" --repo "$REPO" --comment "$CANCELLATION_COMMENT"
gh pr view "$PR" --repo "$REPO" --json state,mergedAt,isDraft,url,baseRefName,headRefName,headRefOid
```

- For `preserve`, read and record local/remote SHAs and do not delete either ref.
- For `delete`, require the exact human disposition, the closed-unmerged PR receipt, the canonical temporary grammar, and the unchanged expected SHA; then delete the remote ref, switch to a permanent branch, and compare-and-delete the local ref without a force-push or history rewrite.

```sh
gh api -X DELETE "repos/${REPO}/git/refs/heads/${BRANCH}"
git switch "$TARGET"
git update-ref -d "refs/heads/${BRANCH}" "$EXPECTED_SHA"
git fetch --prune origin
```

- After every PR/ref disposition receipt, apply only `state:cancelled`, close the Issue as not planned, sync the Project item to `Cancelled`, and read all terminal receipts.
- Missing disposition, an already-merged PR, SHA drift, a wrong repository, a permanent branch, or a deletion denial fails closed.
- Cancellation cleanup authority never extends to an unlisted branch.

```sh
gh issue edit "$ISSUE" --repo Arzov/arz-org --remove-label "$OLD_STATE_LABEL" --add-label state:cancelled
gh issue close "$ISSUE" --repo Arzov/arz-org --reason "not planned" --comment "$CANCELLATION_COMMENT"
gh project item-edit --id "$ITEM_ID" --project-id "$PROJECT_ID" --field-id "$STATUS_FIELD_ID" --single-select-option-id "$CANCELLED_OPTION_ID"
gh issue view "$ISSUE" --repo Arzov/arz-org --json state,stateReason,labels,url
gh project item-list "$PROJECT_NUMBER" --owner Arzov --format json --limit 100
```

## Canonical Environments and Tag Mapping

| Environment | Execution and management boundary | Tag intent |
|---|---|---|
| LOC | Local execution only; never provisioned, deployed, or managed by CI/infrastructure | Excluded from deployment workflows; no tag mapping |
| DEV | Exists in CI/infrastructure | `v{major}.{minor}.{patch}-dev.{N}` |
| PRD | Exists in CI/infrastructure | `v{major}.{minor}.{patch}-rc.{N}` and `v{major}.{minor}.{patch}` |

- Arzov has exactly three environments: LOC, DEV, and PRD.
- Release-process automation remains separate from repository-specific deployment.
- Future deployment workflows accept only the exact version tags above.
- `N` starts at one.
- Malformed tags and unapproved prerelease aliases have no environment intent.

## Future Actions and Rulesets

- `Arzov/arz-org` intentionally has no workflow.
- Any future workflow implementation must include least event-specific permissions, untrusted-input handling, exact validation, fail-closed API behavior, source-SHA idempotency, repository/source concurrency, and tests for positive, negative, race, and retry paths.
- Release-process automation and deployment stay separate.
- A workflow that checks out this repository must set `submodules: false`: the default `GITHUB_TOKEN` cannot clone the private sibling repositories, and `submodules: recursive` fails the run at checkout before any step executes.
- Actions are not the only protection layer.
- Organization-sourced or repository rulesets for `Arzov/arz-org` must protect `main`; child/project repository rulesets must protect `main` and `dev`.
- All rulesets must protect against deletion and non-fast-forward changes, require applicable PR/check controls, and grant no automation bypass merely to make automation succeed.
- Inspect and replace organization-level rulesets only through the capability-checked, no-unprotected-window `gh api` procedure in `github-operations`, with read-only receipts proving the effective source on every affected repository/ref.
- No automation may own a runbook step until a separately tracked, authorized activation proves its exact equivalence to this runbook.

## Read-Only `stg-app` Reference Gaps

`projects/streeling/stg-app/.github` was inspected as a read-only structural reference and remains unmodified. Future repository-level work must address these observed gaps, not copy them:

- validation checks only a prefix plus slash/hyphen and does not validate the full Issue ID, shortname, version, or exact branch grammar;
- cleanup can delete any unprotected same-repository merged source branch without an approved-prefix/full-grammar allowlist or a head-SHA recheck;
- synchronization adds a timestamp suffix when the deterministic branch exists, enabling duplicate branches/PRs instead of source-SHA idempotency;
- deployment selection uses non-anchored substring checks rather than exact full-tag validation, so tags can be misclassified instead of selecting DEV or PRD only from approved tag forms; and
- no controlled release/hotfix starts, central child validation, final-close enforcement, or cross-run concurrency contract is present.

These are roadmap findings only. Do not change `stg-app` or any other product repository until a separately approved repository slice exists.
