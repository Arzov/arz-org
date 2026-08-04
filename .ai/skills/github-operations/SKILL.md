---
name: github-operations
description: "Conventions for GitHub CLI work on Arzov repositories, Issues, labels, the organization Project, organization defaults, and rulesets. Use when a request touches the GitHub CLI. gh itself is the permission authority; this skill supplies conventions, not an allowlist."
---

# GitHub CLI Operations

## Authority model

The external tool is the authority on permissions, not the agent. `gh` authenticates as the current user, and GitHub enforces server-side exactly what that user may do — repository access, branch protections, org role, and everything else. This skill does **not** re-derive those permissions with command allowlists.

The agent layer only adds what GitHub does not:

1. **Secret hygiene** — never print, request, retrieve, store, or pass a token. Report only whether authentication succeeded. `gh auth status --hostname github.com` is the check; never run auth login/logout/refresh (if a missing scope like `project` blocks you, tell the human to run `gh auth refresh -s project` themselves).
2. **Approval lives in the plan, not in the command** — the human approves the plan, the decision to work on an Issue, or the closure decision *once*, up front. From then on, execute every `gh` operation that plan implies — reads and mutations alike — freely and without a per-command confirmation ceremony. Do not re-ask before each command; that makes the workflow slow and tedious. After a mutation, verify with a read-only receipt instead of trusting the exit code, and report what was done. Only an operation the approved plan does *not* imply needs its own confirmation.
3. **Batch repetitive mutations** — when the same mutation repeats across multiple targets (e.g., moving several Issues to the same `state:*`, adding a label to a list of Issues), run it as one shell invocation (a `for`/`xargs` loop, or a `gh` command that accepts multiple targets) and report the batch result once. Never issue N separate single-target `gh` calls for what is one logical batch operation.

Roles: only `tch-cto` executes Git or `gh` control-plane operations. `org-ceo` orchestrates and routes an authorized operation to the CTO. `grw-cgo` routes authorized Growth operations. `tch-developer` implements and submits evidence only; it and `grw-social-acquisition` never touch Git or GitHub. No automation holds an operator role.

If `gh` is missing (`gh --version`), authentication fails, or the target genuinely differs from what was requested, stop and report it.

## Destructive operations

GitHub will allow a destructive command if the user has the right — so for irreversible or wide-blast operations (deleting/renaming/transferring a repo, `--force`, `--admin` bypass outside completed-code closure, bulk edits, closing many Issues, editing rulesets/secrets), confirm intent explicitly first. This is judgment, not a hard denial: the point is to avoid a fat-fingered irreversible action, not to relitigate GitHub's permission model. Deleting an already-merged temporary branch is routine cleanup, not a destructive operation.

Completed-code closure has one narrow exception: the recorded human's explicit request to close the completed code is itself the exact per-operation authorization for every corresponding `gh pr merge --admin` attempt in that closure sequence. Do not require a second confirmation, PR/Issue comment, or approving review merely to prove that authorization. The request does not replace fan-in or acceptance evidence, authorize an agent to approve its own PR, or authorize publication, deployment, unrelated mutations, or an admin bypass for other work. Other irreversible or wide-blast operations still require explicit intent under the rule above.

## Branches and PRs — deterministic control plane

The complete Git-side base/ref/kickoff procedure and role-specific PR bodies are canonical in `.ai/skills/tch-cto-playbook/references/gitflow-guide.md` → *CTO Control-Plane Runbook*. Work start is one approved operation: the CTO verifies auth, repository/remote, clean worktree, and exact equality of local/remote/GitHub source and target SHAs; checks all local/remote refs and all PR states; creates or idempotently recovers each branch from the verified SHA; creates the exact empty kickoff only when head would otherwise equal PR base; pushes without force; opens an immediate draft PR; applies `work:final` only to the central PR; records linkage; and reads back every mutation. Any mismatch fails closed.

Common PR operations are:

```sh
gh pr list --repo "$REPO" --state all --head "$BRANCH" \
  --json number,url,state,isDraft,baseRefName,headRefName,headRefOid,labels
gh pr create --repo "$REPO" --base "$TARGET" --head "$BRANCH" --draft \
  --title "$TITLE" --body-file "$BODY_FILE"
gh pr edit "$CENTRAL_PR" --repo Arzov/arz-org --add-label work:final
gh pr view "$PR" --repo "$REPO" \
  --json number,url,state,isDraft,baseRefName,headRefName,headRefOid,labels,body
gh pr ready "$PR" --repo "$REPO"
```

Child and reconciliation bodies contain the exact non-closing `Arzov/arz-org#<number>` reference and no `work:final`; the central body contains the same child, participating PR/SHA links, `work:final`, and the approved closing reference. Newly created PRs must read back as drafts. A deterministic kickoff commit is the only exception to the ordinary explicit commit prompt: the approved work-start decision authorizes it with exact subject `chore(gitflow): initialize <SCOPE-NUMBER> <route> coordination`, only when required to make head differ from base and only when its parent/tree checks prove no product change.

### Completed-code closure

Before closure, verify fan-in, explicit human closure, PR identity/head/base/body/labels, readiness, checks, available human-review evidence, and the dependency graph. Merge participating child PRs in dependency order. After a release/hotfix PR merges to `main`, capture and require equality between its full `mergeCommit.oid` and the resulting GitHub `main` ref, derive the deterministic `backport/*-<sha7>` branch, and have the CTO create its non-closing PR to `dev` as a **draft** from that exact SHA. Mark that PR ready and merge it before central final unless a human-recorded exception exists. No workflow or script creates, owns, readies, or merges reconciliation.

`--admin` is the **default** path for merging into a protected branch, not an escalation. GitHub is the permission authority: if the authenticated user holds the permission the merge proceeds, and if not GitHub rejects it and nothing is bypassed. Do not stage a deliberate ordinary-merge failure to "earn" it, and do not ask for extra confirmation:

```sh
gh pr merge "$PR" --repo "$REPO" --merge --admin --match-head-commit "$EXPECTED_HEAD_SHA"
gh pr view "$PR" --repo "$REPO" \
  --json number,url,state,mergedAt,mergeCommit,baseRefName,headRefName,headRefOid
```

**What `--admin` may and may not do.** It bypasses a *protection rule* — a required review that no one can supply, an email pattern GitHub's own merge commit cannot satisfy, a required check that the closure decision accepted. It never converts a *real failure* into a forced merge: a genuinely failing check that closure did not accept, a merge conflict, an invalid route or base, stale/ambiguous state, a wrong head SHA, or a network error all stop the merge. Verify mergeability, head SHA, and check status **before** merging, because `--admin` will not distinguish them for you. `--match-head-commit` is mandatory.

Do not use `--delete-branch` during any merge. A structurally unavailable approving review may explain protection but is never replaced with an agent-authored approval.

**If GitHub denies the attempt,** accept it immediately — never retry, escalate, or look for a workaround. Report to the human, in plain terms: they lack the GitHub permission for this operation, and the work must route through the ordinary gitflow instead — get the PR approved, or ask their organization admin or a colleague to review and merge it. Name the exact ruleset, approval, or admin blocker plus partial receipts. Stop that dependency path and keep dependents and the Issue open; independent ready child PRs may continue, and central remains last.

After all child/reconciliation receipts, mark the central PR ready and merge it last. Verify the central merge and approved close reference; reconcile/read back the Issue as closed/completed with only `state:done` and its `Arzov Work` item as `Done`. If the close reference failed, use only the separately authorized canonical repair-after-merge path. Only after both terminal receipts may the CTO re-read expected branch SHAs and delete merged temporary refs remotely and locally. Permanent, unmerged, changed, fork, or unrelated refs are forbidden; an absent ref is an idempotent no-op. Cleanup is part of the same closure decision and needs no per-branch prompt.

**Authorization is per closure decision, not per artifact.** The human's one explicit closure decision — however it reaches the CTO, including relayed through the CEO/orchestrating main thread exactly as `delegation-contract.md`'s Mechanical Dispatch section describes for leader/leaf topology (a carrier relaying another leader's or the human's authorization has not bypassed anyone) — is itself complete, standing authorization for every dependency-ordered `--admin` attempt in that closure. Do not require, wait for, or ask the human to post a fresh first-party GitHub comment, review, or approval as additional proof before using `--admin`; that is a heavier bar than this skill sets, and re-litigates a decision the human already made. A prior closure's own extra caution (for example, asking for and verifying a GitHub artifact because of that closure's specific circumstances) is not itself a standing precedent that every future closure must repeat — each closure's authorization is the human's decision for that closure, not a procedural artifact to reprove.

This is categorically distinct from `gh pr review --approve` (or any command that posts content under the human's own GitHub identity): that remains refused unconditionally, because it fabricates or misattributes a personal action to the human — an impersonation/misattribution concern, not an authorization-strength one. `--admin` bypasses a protection rule under authority the agent already holds via `gh`'s own authentication as the current user; posting as the human is different in kind, not degree, and no closure decision — however explicit — ever authorizes it.

### Cancellation

Cancellation never enters the merge path. Require the recorded human rationale plus a `preserve` or `delete` disposition for every unmerged temporary branch. Close every abandoned open PR without merge and verify `state=CLOSED` plus `mergedAt=null`. Preserve means record local/remote SHAs and leave both refs. Delete is permitted only for an enumerated branch after closed-unmerged and unchanged-SHA receipts; use compare-and-delete locally, never force-push or history rewrite. Then reconcile/read back `state:cancelled`, closed-as-not-planned, and Project `Cancelled`. Missing disposition, SHA drift, a permanent branch, or a merged PR fails closed.

## Labels

`.github/issue-taxonomy.json` is the source of truth for label names, colors, and descriptions. To create a label, copy the tuple from that file:

```sh
gh label list --repo Arzov/arz-org --limit 100 --json name,color,description   # inspect first
gh label create '<name>' --repo Arzov/arz-org --color '<color>' --description '<description>'
```

Check for an existing label first: an exact tuple is a no-op; a name that exists with a different color/description is a conflict — surface it rather than silently overwriting with `--force`. Creating a new label the user asks for is fine; it does not have to pre-exist in the taxonomy, but prefer keeping the taxonomy file in sync.

## Central Issues

Operational work is tracked as Issues in `Arzov/arz-org` (the sole naming exception — company/ORG governance, never `Scope=ARZ`). Each Issue carries exactly one `type:*`, one `state:*`, one `scope:org|arz|stg`, one `work:parent|child`, and one `priority:p0|p1|p2|p3` label — planners always propose the priority and a Target Date; the human confirms or adjusts them. Follow the lifecycle in `.ai/skills/work-management/references/work-management.md`. For every new central operational Issue, create the canonical Issue first and then add that Issue to the sole private `Arzov Work` Project; Project indexing is required but remains non-canonical and never changes lifecycle.

Use a concise, human-readable descriptive title when creating a central Issue. The title MUST NOT begin with `[SCOPE][DEPARTMENT]` (for example, `[STG][TCH]`) or otherwise duplicate Scope or Department merely for classification; use the canonical `scope:*` label and the Project `Scope` and `Department` fields for that metadata. The visible `{SCOPE}-{issue-number}` work ID is derived after creation and is not a title prefix.

Common shapes:

```sh
gh issue create --repo Arzov/arz-org --title <title> --body-file <path> --label <type> --label <state> --label <scope> --label <hierarchy>
gh project item-add <project-number> --owner Arzov --url <issue-url>   # mandatory for every new central Issue — do not skip this step
gh issue comment '<n>' --repo Arzov/arz-org --body-file <path>
gh issue edit '<n>' --repo Arzov/arz-org --remove-label 'state:<old>' --add-label 'state:<new>'
gh issue close '<n>' --repo Arzov/arz-org --reason completed --comment '<receipt>'
gh issue close '<n>' --repo Arzov/arz-org --reason 'not planned' --comment '<rationale>'
gh issue reopen '<n>' --repo Arzov/arz-org --comment '<reassessment>'
```

`gh project list --owner Arzov` gives `<project-number>` (currently `6`, title `Arzov Work`) if not already cached. After `item-add`, set `Status`, `Scope`, `Department`, and (if applicable) `Priority` with `gh project item-edit` using the field/option IDs from `gh project field-list <project-number> --owner Arzov`, matching the Issue's labels — see the "Organization Project" section below for field details.

State transitions, completion, cancellation, and reopen are human decisions recorded in the Issue timeline — they never happen automatically from a merge, Target Date, or Project value. Verify open/closed status and the resulting `state:*` label with `gh issue view` afterward.

## Repositories

New repositories follow `Arzov/{scope-code}-{layer}` with scope code `org`, `arz`, or `stg`. Secure defaults: private, Issues disabled (work is tracked centrally), wiki disabled.

```sh
gh repo create Arzov/<scope-code>-<layer> --private --disable-issues --disable-wiki --description <description>
gh repo view Arzov/<scope-code>-<layer> --json nameWithOwner,url,visibility,isPrivate,hasIssuesEnabled,hasWikiEnabled,defaultBranchRef
```

### Organization default branch

The intended Arzov organization setting is `default_repository_branch=main`. It is a single organization-wide setting (not per-repository) that controls the initial default-branch name for repositories created after the setting is applied; it does not rename or retarget existing repositories, create a branch in an empty repository, or replace repository-level verification.

**`default_repository_branch` is read-only through the supported public GitHub API.** `GET /orgs/{org}` exposes the field, but `PATCH /orgs/{org}` does not accept it — verified directly (not assumed from documentation): the call returns HTTP 200 while the value silently stays unchanged, and this is not a permission/scope gap (confirmed with an authenticated `admin:org`-scoped organization owner). No GraphQL mutation exists for it either. No `gh api` call, script, or agent action can set this value; it does not belong in an "authorized external mutation" scope alongside ruleset changes. The org owner must change it once through the GitHub web UI (organization Settings → Repository defaults → default branch name for new repositories). The agent's role is limited to the before/after read-only receipt:

```sh
gh api orgs/Arzov --jq '{login,default_repository_branch}'   # before, and again after the human confirms the UI change
```

The final receipt must report exactly `main` before any Issue depending on it is treated as unblocked. After every repository creation and initialization, still run `gh repo view ... --json defaultBranchRef`; a null or non-`main` result is incomplete and must be repaired under the approved repository-creation scope, then read back again. Never assume the organization default from local policy or from the creation command.

## Organization rulesets

Organization-level rulesets may be inspected and, under a separately approved organization-administration operation, replaced through `gh api`. Organization ruleset administration is wide-blast: confirm the exact organization, old ruleset, replacement payload, affected repositories/refs, and rollback before mutation.

### Capability and scope preflight

1. Run `gh auth status --hostname github.com` without printing a token, then obtain the authenticated login with `gh api user --jq .login`.
2. Read `gh api orgs/Arzov/memberships/<login>` and require active organization-owner/admin capability for the requested operation. For a classic OAuth token, missing `admin:org` is a mutation blocker; fine-grained credentials use GitHub's organization-rules permission instead. Scope text is advisory — the requested API response remains authoritative.
3. Inspect `gh api --paginate orgs/Arzov/rulesets` and each target with `gh api orgs/Arzov/rulesets/<id>`. For affected repositories, inspect effective sources with `gh api 'repos/Arzov/<repo>/rulesets?includes_parents=true'` and confirm the organization-sourced ruleset, target, enforcement, conditions, and rules.

A `403`/`404` or missing organization administration is a blocker, not evidence that no ruleset exists. Stop without mutation, preserve the read-only receipts, and route the exact capability/plan/permission blocker to the accountable human or organization owner. Never run `gh auth refresh/login/logout`, ask for a token, substitute a weaker repository rule, or claim success from local policy.

### No-unprotected-window replacement

For a true replacement, protections must overlap:

1. capture the old ruleset's full read-only receipt and the desired payload; validate target, active enforcement, repository/ref conditions, required checks, and absence of unintended bypass actors;
2. create the replacement as a new, uniquely named **active** organization ruleset while the old one remains active;
3. read the new ruleset back and query every affected repository with `includes_parents=true`; do not continue until the replacement is effective on every intended permanent ref;
4. only then delete the old ruleset; if deletion fails, leave both protections active and report the partial result rather than weakening either one;
5. verify the old ID is absent and the replacement remains active/effective; if the canonical name must be restored, rename the already-active replacement only after old-ID deletion, then read it back again.

Use `gh api --method POST orgs/Arzov/rulesets --input <validated-replacement.json>` for the overlapping create, `gh api --method DELETE orgs/Arzov/rulesets/<old-id>` only after effective verification, and `gh api --method PUT orgs/Arzov/rulesets/<new-id> --input <validated-full-update.json>` for any final rename/update. Treat payload files as controlled, secret-free operational inputs and verify their exact content before use.

Never disable or delete the old ruleset first. Every create/update/delete receives an immediate read-only receipt, plus a final effective-repository receipt. A failed verification stops the sequence with protection preserved; repair or rollback requires the same approved administration scope.

## Organization Project — `Arzov Work`

One private organization Project indexes central Issues as a portfolio (non-canonical; the Issue always wins on conflict). It has:

- native `Status`: `Todo`, `Ready`, `In Progress`, `Blocked`, `Review`, `Done`, `Cancelled` (mirrors the Issue `state:*`);
- single-select `Scope`: `ORG`, `ARZ`, `STG`;
- single-select `Department`: `ORG`, `TCH`, `GRW`;
- single-select `Priority`: `P0`–`P3`;
- date `Target Date` (intended acceptance/closure date — not a start date, SLA, or trigger); and
- one table view `Portfolio` with columns `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, `Target Date`.

`Scope=ORG` means company-wide ownership; `Department=ORG` means the Organization department. Inspect and mutate with the standard `gh project` commands (`list`, `view`, `field-list`, `item-list`, `item-add`, `item-edit`, `field-create`, `edit --visibility PRIVATE`). `gh project create` cannot set visibility, so make it private in a follow-up `gh project edit`. Add every central operational Issue, and only Issues from `Arzov/arz-org`, after its Issue creation; the Issue remains canonical. The CLI cannot create views or prove a field's DATE subtype or the exact `Portfolio` column layout — do those in the GitHub UI and treat UI state as user-supplied evidence.

## Receipt

After a mutation, return a secret-free summary: the operation and target, the sanitized command, the returned URL/number/ID, the read-only verification (before/after state or label), and any no-op, partial result, or blocker. Never claim success from the exit code alone.
