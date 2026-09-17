# GitFlow Guide — Arzov

Canonical branch grammar and operator procedure. Roles own route correctness and fan-in; any agent may execute an authorized route when the runtime/GitHub permit it.

## Branch Decision

| Change | Route |
|---|---|
| No versioned repository artifact | `no branch` |
| Versioned artifact | One branch in each repository whose content changes |
| Central governance/artifact changes | Central repository route |
| Child/project code or artifact changes | Child/project route |

- Every approved executable project task creates a central coordinator branch in `Arzov/arz-org` before implementation, even when no central artifact changes.
- Planning creates no branch. Approved work start materializes every planned versioned route before implementation.
- Every route references the same central work item.

## Tokens

| Token | Contract |
|---|---|
| `{scope-code}` | `arz` or `stg` |
| `{issue}` | GitHub-assigned central Issue number |
| `{shortname}` | Lowercase kebab-case |
| `{version}` | `v{major}.{minor}.{patch}` |
| `{sha7}` | Seven lowercase hexadecimal characters |

Visible work ID = `{SCOPE_CODE}-{issue}`.

## Central Repository — `Arzov/arz-org`

| Kind | Branch | Base | PR target |
|---|---|---|---|
| Permanent | `main` | — | — |
| Temporary | `{scope-code}/{issue}-{shortname}` | `main` | `main` |

- Every project task uses this central route with its project scope code, even when its only central artifact is the deterministic zero-diff kickoff.
- `dev`, `feat/*`, `fix/*`, `chore/*`, `rel/*`, `hfx/*`, and `backport/*` are invalid here.
- A tracked project gitlink, project specification, or other versioned `arz-org` artifact belongs only on this central route. It starts from `main`, uses the project's scope code, targets `main`, and has an immediate open PR. Never stage, commit, or leave it on local `main`.
- The central PR is always the sole completing `work:final` PR for project work; child/project PRs reference the same Issue but are intermediate and non-closing.

## Child/Project Repositories

| Kind | Branch | Base | PR target |
|---|---|---|---|
| Permanent production | `main` | — | — |
| Permanent integration | `dev` | — | — |
| Feature | `feat/{scope-code}-{issue}-{shortname}` | `dev` | `dev` |
| Fix | `fix/{scope-code}-{issue}-{shortname}` | `dev` | `dev` |
| Chore | `chore/{scope-code}-{issue}-{shortname}` | `dev` | `dev` |
| Release | `rel/{scope-code}-{issue}-{version}-{shortname}` | `dev` | `main` |
| Hotfix | `hfx/{scope-code}-{issue}-{version}-{shortname}` | `main` | `main` |
| Reconciliation | `backport/{scope-code}-{issue}-{version}-{shortname}-{sha7}` | merged `main` SHA | `dev` |

- Reject uppercase tokens, underscores, aliases, unknown prefixes, malformed versions, local IDs, and wrong base/target pairs.
- A submodule pointer changes only when the approved plan names that versioned artifact; it is committed only on the mandatory central `{scope-code}/{issue}-{shortname}` route.

## Fastlane Match Credentials Repository

`Arzov/arz-credentials` is a private iOS signing repository managed by Fastlane Match, not a product-code repository.

| Kind | Branch | Lifecycle |
|---|---|---|
| Administrative/default | `main` | Permanent; not a Match environment branch |
| Match environment | `{project}-dev` | Permanent DEV signing state |
| Match environment | `{project}-prd` | Permanent PRD signing state |

- Current approved branches: `streeling-dev`, `streeling-prd`.
- Future examples: `arzov-dev`, `arzov-prd`.
- LOC has no managed credentials branch.
- Fastlane Match selects/creates branches through its declared `git_branch`; ordinary `feat`, `fix`, `chore`, `rel`, `hfx`, and `backport` routes do not apply.
- Match branches do not use ordinary task PRs and are never deleted by Issue closure/cancellation cleanup.
- Rotation, regeneration, branch deletion, signing changes, or Match execution requires an exact credential-sensitive envelope, warning, and human confirmation.
- Never print, copy, persist outside the provider, or expose certificates, private keys, provisioning profiles, signing passwords, or Match passphrases.

## PR Contract

| PR | Reference | `work:final` | Closing keyword |
|---|---|---|---|
| Intermediate/dependency | Non-closing `Arzov/arz-org#<issue>` | No | No |
| Final completing PR | Same central Issue | Yes | Approved closing reference |

- Exactly one participating PR is final. For project work, the mandatory central PR is final; child/project PRs are merged first.
- Non-code/no-branch work closes through Issue evidence, not a PR.
- PRs never deploy, publish, spend, or release unless the envelope separately authorizes that action.

## Work Start

The human work-start decision authorizes preflight, isolated-workspace allocation or recovery, branch creation/recovery, push, immediate open PR, linkage, state synchronization, and read-back receipts.

### Execution Mode Decision

- Every approved versioned Issue route uses an isolated workspace from work start through terminal or preserved disposition: a linked worktree under `.ai/.worktrees/` locally or an isolated provider clone in Cloud. Primary checkouts remain on their verified permanent branches and never host temporary Issue routes.
- A no-branch Issue creates no repository workspace, whether it runs alone, sequentially, or in parallel.
- A request naming multiple Issues without a sequencing decision never defaults immediately to sequential execution. The CEO first maps cross-Issue dependencies, repository/path overlap, target-branch interactions, shared external state, lifecycle readiness, and available independent workers.
- if all or part of the request is parallel-safe, the CEO proposes the safe parallel waves and asks whether the human wants parallel `org-worker` execution unless the request already made that decision explicitly.
- Explicit parallel intent means either a direct request to run named Issues in parallel or an affirmative response to the CEO's concrete parallel-wave offer. That decision authorizes concurrent Worker dispatch without another confirmation; it does not change workspace allocation. Dependency-bound, overlapping, or shared-state work stays serialized; user preference never overrides a safety dependency.
- Multiple repositories or packages inside one Issue use sibling worktrees but do not imply concurrent execution. The CEO still dispatches only dependency-ready, path-disjoint packages.
- A legacy active Issue route already hosted in a primary checkout migrates only at a clean committed checkpoint: return the primary checkout to its verified permanent branch, prove the Issue route is unattached, and then attach that existing route to its worktree. Never stash, force, or copy uncommitted files between workspaces.

### Issue Workspaces

Local linked worktrees live only under the ignored central-workspace root:

```text
.ai/.worktrees/{SCOPE_CODE}-{issue}-{shortname}/
  arz-org/
  {participating-child-repository}/
```

- The root ignore rule is exactly `/.ai/.worktrees/`; nothing below it is a versioned artifact.
- Each versioned Issue receives one central worktree and only the child-repository worktrees its approved routes require. A no-branch Issue receives no repository worktree. All repositories in one versioned Issue bundle are sibling directories; never nest child worktrees inside the linked `arz-org` worktree.
- The primary `arz-org` checkout remains on `main`; primary child checkouts remain on their verified permanent branch during Issue execution.
- One `{repository identity}::{branch}` route has one active writer and one worktree. Two runtimes never share a mutating worktree, and the same branch is never attached to a second local worktree.
- The CEO exclusively owns central coordinator worktrees and gitlink fan-in. Workers receive exact child worktree paths and run every command from that repository root after verifying `git rev-parse --show-toplevel`.
- Do not initialize or recursively update submodules inside a linked central worktree. Central commands that could inherit recursion use command-local `-c submodule.recurse=false`; never change shared Git configuration for a batch.
- Cloud or other hosts use provider-managed isolated clones because local worktrees cannot cross filesystems. The same route lease, expected remote SHA, single-writer, normal-push, and fan-in rules apply.
- Ignore rules are not deletion protection. `git clean -x`, `git clean -X`, broad recursive cleanup under `.ai`, filesystem deletion of `.ai/.worktrees`, force-removal, and moving an active worktree are prohibited.

Workspace allocation uses the complete versioned-Issue workspace contract and freezes, for every route: Issue, repository identity, local worktree or provider-clone path, route-lease key, branch, source/target, base SHA, expected remote head or `ABSENT`, PR role, assigned package/runtime, target-merge key, allowed writes, external-state keys, and handoff state. Shared target merges, fetch/prune, configuration, gitlink updates, and cleanup remain serialized CEO operations.

1. freeze repository, worktree, work ID, source, target, branch, and PR role;
2. verify authenticated provider identity without printing credentials;
3. verify repository/remote/worktree and exact local/remote/provider source/target SHAs;
4. inspect local/remote branch and every PR state;
5. create from the verified source SHA or recover one exact idempotent route;
6. push without force and open an immediate non-draft PR;
7. apply `work:final` and the closing reference only to the planned final PR;
8. link all routes to the central Issue and read every mutation back.

### Preflight Invariants

- Wrong repository/remote, dirty unaccounted worktree, missing source/target, divergent permanent branch, conflicting branch/PR, duplicate PR, or mismatched head/base → stop.
- A clean permanent branch that is only behind may fast-forward; never reset or create an unplanned merge.
- Existing exact open route is idempotent; never create a suffixed duplicate.
- Never amend, force-push, or hide product changes in an empty commit.
- For any Issue workspace, an occupied path, unexpected worktree registration, route already owned by another runtime, worktree/repository mismatch, or unaccounted dirty state blocks allocation or handoff.

### Open Visibility

- Every versioned route opens as non-draft before implementation.
- Branches with actual artifact changes do not need an empty kickoff.
- if the provider requires head to differ from base before PR creation → approved work start may create one zero-diff kickoff:

```text
chore(gitflow): initialize <SCOPE-NUMBER> <route> coordination
```

- The kickoff has the verified source as sole parent, identical tree, empty body, and no product change.

## Fan-In

- Fan-in records current head, target, dependencies, checks, and evidence gaps; it never requires an approving review.
- Closure attempts bypassable review/check rules. Conflict, stale head, wrong route/SHA, unresolved dependency, duplicate closing reference, or missing closure decision blocks merge.
- Parallel implementation never implies parallel fan-in. Serialize merges into each shared target and require every central gitlink to stay equal to or advance from the commit already recorded; a pointer regression blocks the completing PR.

### Index-Only Gitlink Fan-In

Linked central worktrees keep submodules uninitialized. For each planned child pointer after its intermediate PR is merged:

1. verify the exact accepted child commit from the provider and fetch it through the owned child repository without prune;
2. read the current central gitlink SHA and prove it is equal to or an ancestor of the accepted child commit in that child repository;
3. from the central coordinator root, stage only the exact pointer with `git -c submodule.recurse=false update-index --cacheinfo 160000,<accepted-sha>,<gitlink-path>`;
4. inspect `git -c submodule.recurse=false diff --cached --submodule=short -- <gitlink-path>` and `git ls-files --stage -- <gitlink-path>`;
5. require the staged SHA to equal the verified accepted child commit and reject any unexpected path, missing ancestry, or pointer regression before commit or push.

`projects/arzov/arz-credentials` is excluded from this procedure unless a separate credential-sensitive envelope authorizes its exact gitlink change.

## Completed-Code Closure

An explicit human completed-code closure decision authorizes one dependency-ordered sequence:

1. verify fan-in, heads/bases, mergeability, checks, dependencies, and final closing reference; mark participating legacy drafts ready;
2. attempt intermediate PR merges in dependency order;
3. materialize and merge required release/hotfix reconciliation before the final PR;
4. merge the one `work:final` PR last;
5. verify the final merge closed the central Issue as completed;
6. reconcile exactly `state:done` and Project `Done`;
7. verify terminal receipts;
8. disposition eligible isolated workspaces under the inventory/receipt contract, then delete eligible merged temporary branches remotely and locally.

- Attempt `gh pr merge --admin --match-head-commit` for every covered PR and provider-bypassable review/check rule; it never fixes conflict, stale/wrong SHA, or invalid route.
- Never fabricate or self-submit an approving review.
- Provider denial → report the exact blocker; never predict missing review before the attempt.
- Never use merge-time branch deletion; retain temporary routes until terminal Issue/Project receipts.

## Release/Hotfix Reconciliation

After a release/hotfix merge to `main`:

1. capture its exact merge commit;
2. require current provider `main` to equal that commit;
3. create deterministic `backport/*-{sha7}` from that commit to `dev`;
4. open and merge it before the final completing PR;
5. omit only through an explicit human-recorded exception.

## Cleanup

- Delete only merged temporary branches whose current SHA equals the merged PR head.
- Delete remote and local refs only after final Issue `done`/closed and Project `Done` receipts.
- Exclude permanent `main`/`dev`, Fastlane Match `{project}-{dev|prd}`, unmerged/changed/fork/unrelated refs, and branches outside the closure.
- Missing refs are idempotent no-ops; deletion denial is a cleanup blocker.
- Final workspace: every uncommitted path attributed/dispositioned, no stale planned gitlink, no expired temporary branch, Issue/Project synchronized.
- Every isolated workspace receives an exact terminal `remove`, `retain`, or provider-managed disposition before its route lease is released. For local routes, remove child worktrees before the central worktree through each owning repository's `git worktree remove`; never use filesystem deletion or forced removal. Before each removal, verify the owning repository, registered path, branch, HEAD, tracked changes, untracked files, and ignored files, and disposition every non-generated local artifact. After non-forced removal, verify both registration and path are absent. Worktree removal does not authorize branch deletion; use non-recursive `rmdir` only for an exact verified-empty Issue bundle directory.
- For Cloud routes, use provider-supported clone cleanup only when the envelope and provider authorize it. Otherwise record the provider's observed automatic disposal or exact retained clone/session identity; never claim deletion without a provider receipt. A retained or unverified provider clone keeps its lease `blocked`, not `released`.

## Cancellation

Cancellation never merges abandoned work.

1. human records rationale, partial artifacts, dependencies, and each open PR/branch;
2. each unmerged temporary branch and active isolated workspace receives exact `preserve` or `delete` disposition, including every dirty, untracked, ignored, or partial artifact;
3. close abandoned PRs unmerged and verify;
4. set `state:cancelled`, close as not planned, sync Project `Cancelled`, and verify terminal receipts;
5. disposition eligible local worktrees and provider clones under the cleanup inventory/receipt contract;
6. preserve recorded SHAs or compare-and-delete only unchanged enumerated refs.

## Reopen

- Reopen returns to `state:todo` and full Planning.
- Reassess whether a versioned artifact still needs a branch and use the current verified base.
- Never automatically reuse or recreate an old route.

## Environments and Tags

| Environment | Boundary | Tag |
|---|---|---|
| LOC | Local execution only; never CI/infrastructure-managed | None |
| DEV | CI/infrastructure managed | `v{major}.{minor}.{patch}-dev.{N}` |
| PRD | CI/infrastructure managed | `v{major}.{minor}.{patch}-rc.{N}` or final `v{major}.{minor}.{patch}` |

- Deployment remains a separately authorized external action.
