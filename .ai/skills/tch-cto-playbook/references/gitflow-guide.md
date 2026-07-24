# GitFlow Guide — Arzov

This is the active agent-policy source for GitFlow. A future repository slice may derive tested machine-readable contracts and GitHub Actions from it, but this document neither creates those artifacts nor authorizes Git/GitHub mutations.

`Arzov/arz-org` is the company/ORG-governance and central-Issue repository despite its name; it is not the ordinary Arzov (`ARZ`) project repository. Central Issues are canonical and `Arzov Work` only indexes them. GitFlow therefore has two repository roles: the central repository route below and the retained GitFlow route for child/project repositories. Routine artifacts held in Issue bodies, comments, or attachments use `no branch`. The canonical planning, human closure, cancellation, and reopen gates are defined in `.ai/skills/work-management/references/work-management.md`.

## Branch Tokens

`{scope-code}` is one registered lowercase scope code: `org`, `arz`, or `stg`. `{central-issue-number}` is the GitHub-assigned number of the exact central child Issue: a positive decimal integer without leading zeroes. `{shortname}` is lowercase kebab-case with no empty segment. Semantic-version numbers have no leading zeroes. `{source-sha7}` is exactly seven lowercase hexadecimal characters. `org` is also the Organization department code, but in a branch identity token it unambiguously means company scope; `tch` and `grw` are not scope codes. The uppercase visible ID remains `{SCOPE_CODE}-{central-issue-number}`; only branch tokens are lowercase.

## Central Repository Route — `Arzov/arz-org`

`Arzov/arz-org` has exactly one permanent branch: `main`. Planning artifacts and operator context for Arzov Work Issues/tasks use `main`. GitHub Issue and Project operations are not technically branch-bound; they still require separately authorized mutations under the canonical GitHub boundary.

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

## Paired-Branch Contract

When an executable child changes an artifact in a child/project repository, it requires two branches for the same central child: the central `{scope-code}/{central-issue-number}-{shortname}` branch in `Arzov/arz-org` and the applicable child GitFlow branch in the executing repository. For cross-repository code work, the central branch is an Issue-scoped coordinator: it contains exactly one empty coordination commit only when it otherwise has no central versioned artifact; otherwise it contains only approved central versioned artifacts. Central-only versioned work has only its central branch. Issue-only work retains `no branch`.

Paired branches link the same child and do not authorize a submodule-pointer change. A submodule pointer requires a distinct approved scope.

## Central Issue and PR Contract

Every temporary branch derives its ID from an executable child Issue in `Arzov/arz-org` under `.ai/skills/core/references/work-tracking.md`. A future validator must confirm the matching `scope:org|arz|stg` label, one-level hierarchy, exact child reference, approved versioned-artifact branch decision, and the selected central-only or paired route.

Every executing-repository child PR contains a non-closing `Arzov/arz-org#{number}` reference and never carries `work:final`. When work on an Issue starts, create every planned branch (central and child) and open a **draft PR** for each toward its planned target — child PRs with the non-closing reference, the central coordinator PR with `work:final` and the approved closing reference (its empty coordination commit makes the draft PR possible when there is no central versioned artifact). The central PR body links child PR/SHA receipts but does not duplicate canonical Issue lifecycle or evidence. Merge order is unchanged: child PRs are marked ready and merge first; the central PR is marked ready only after every recorded participating child PR has merged to its planned target, and human approval plus merge of that central PR to `Arzov/arz-org` `main` are the code closure gate. Normal child feature/fix/chore PRs target `dev`; release/hotfix PRs target `main`; required post-release/hotfix reconciliation to `dev` is a participating PR unless a human-recorded exception applies. Retain the central branch through the verified closure receipt; after that receipt is recorded, delete it under Cleanup below. A central PR is not required for central-only non-code or planning work unless it has a versioned central artifact, and empty commits are not normal outside the narrow coordination exception. These rules do not deploy, release, or promote code. GitFlow automation validates policy but never approves, merges, accepts, or closes independently.

Versioned Growth plans, when a child/project repository is justified, normally use paired central `{scope-code}/{central-issue-number}-{shortname}` from `main` to `main` and child `chore/{scope-code}-{central-issue-number}-{shortname}` from `dev` to `dev`. Their PRs are evidence and do not close non-code Issues. Reopened work returns to planning and reassesses whether a branch is still needed and which current base applies; reopening never creates or reuses a branch automatically.

## Controlled Starts

- `start-release` is a child/project-repository operation that creates the validated `rel/*` ref from the current `dev` SHA.
- `start-hotfix` is a child/project-repository operation that creates the validated `hfx/*` ref from the current `main` SHA.
- A start checks the central child and intended base before writing. An already-correct ref is an idempotent no-op; an existing conflicting ref fails closed.
- A start creates one branch only. It does not open, approve, merge, tag, release, backport, or deploy.

Future GitHub Actions must expose starts as controlled dispatches with least privilege and concurrency protection. A user request to plan or validate a start is not authorization to dispatch it.

## Idempotent Main-to-Dev Reconciliation

After a child/project-repository release or hotfix PR merges into `main`, future automation may:

1. identify exactly one associated merged `rel/*` or `hfx/*` PR;
2. revalidate its complete branch, target, and central child;
3. use the full resulting `main` source SHA as the idempotency key;
4. derive the deterministic `backport/*-{source-sha7}` branch;
5. search branches and all PR states before creating anything;
6. create the ref from that exact source SHA only when absent; and
7. open at most one PR to `dev`, never merge it automatically.

Concurrent runs use a repository-plus-source-SHA concurrency key. Create-ref or create-PR races are followed by a read and accepted only if the deterministic ref or single PR now exists. Conflicting refs, ambiguous source PRs, and duplicate reconciliation PRs fail closed.

## Cleanup

When an Issue's work finishes, merged branches are deleted — this is part of closing the work, not an optional extra, and covers both GitHub and any local clone:

- **Child/project branches:** delete each temporary branch whose PR merged to its planned target (`gh pr merge --delete-branch`, or `gh api -X DELETE .../git/refs/heads/{branch}` after the fact) — and remove the local ref in any working tree that has it (`git branch -d {branch}`, or `git fetch --prune` to sweep stale remote-tracking refs at once).
- **Central branch:** delete it (GitHub and local) only after the verified closure receipt is recorded in the Issue; history survives in the merged PRs.
- Never delete permanent branches (`main`, `dev`), unmerged branches, or branches from another repository/fork. Missing refs are idempotent no-ops.
- This cleanup executes as part of the same approved closure action — it does not need a fresh confirmation per branch.

**Protected branches.** If GitHub refuses a merge or deletion because the ref is protected, do not bypass silently: ask the user first whether to attempt `gh pr merge --admin` (or the equivalent admin bypass). If the user agrees but GitHub denies the operation because their account lacks the permission, report the denial and tell the user to ask their GitHub org admin to approve the PR or lift the protection — do not retry or work around it.

## Canonical Environments and Tag Mapping

Arzov has exactly three environments: LOC, DEV, and PRD. LOC is exclusively for local execution and must never be provisioned, deployed, or managed by CI/infrastructure. Only DEV and PRD exist in CI/infrastructure. Release-process automation remains separate from repository-specific deployment, and future deployment workflows accept only exact version tags:

- `v{major}.{minor}.{patch}-dev.{N}` → DEV
- `v{major}.{minor}.{patch}-rc.{N}` → PRD
- `v{major}.{minor}.{patch}` → PRD

`N` starts at one. Malformed tags and unapproved prerelease aliases have no environment intent. LOC is excluded from deployment workflows and has no tag mapping.

## Future Actions and Rulesets

Future workflow implementation must include least event-specific permissions, untrusted-input handling, exact validation, fail-closed API behavior, source-SHA idempotency, repository/source concurrency, and tests for positive, negative, race, and retry paths. Release-process automation and deployment stay separate.

Actions are not the only protection layer. Rulesets for `Arzov/arz-org` must protect `main`; child/project repository rulesets must protect `main` and `dev`. All must protect against deletion and non-fast-forward changes, require reviewed PRs and applicable status checks, and grant no bypass merely to make automation succeed.

## Read-Only `stg-app` Reference Gaps

`projects/streeling/stg-app/.github` was inspected as a read-only structural reference and remains unmodified in this slice. Future repository-level work must address these observed gaps rather than copy them:

- validation checks only a prefix plus slash/hyphen and does not validate the full Issue ID, shortname, version, or exact branch grammar;
- cleanup can delete any unprotected same-repository merged source branch without an approved-prefix/full-grammar allowlist or a head-SHA recheck;
- synchronization adds a timestamp suffix when the deterministic branch exists, enabling duplicate branches/PRs instead of source-SHA idempotency;
- deployment selection uses non-anchored substring checks rather than exact full-tag validation, so tags can be misclassified instead of selecting DEV or PRD only from approved tag forms; and
- no controlled release/hotfix starts, central child validation, final-close enforcement, or cross-run concurrency contract is present.

These are roadmap findings only. Do not change `stg-app` or any other product repository until a separately approved repository slice exists.
