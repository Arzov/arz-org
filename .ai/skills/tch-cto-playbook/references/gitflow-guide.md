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
| `{scope-code}` | `org`, `arz`, or `stg` |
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
- A tracked project gitlink, project specification, or other versioned `arz-org` artifact belongs only on this central route. It starts from `main`, uses the affected project's scope code (for example, `stg/{issue}-{shortname}`), targets `main`, and has an immediate draft PR. Never stage, commit, or leave such a gitlink change on local `main`.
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

The human work-start decision authorizes preflight, branch creation/recovery, push, immediate draft PR, linkage, state synchronization, and receipts.

1. freeze repository, worktree, work ID, source, target, branch, and PR role;
2. verify authenticated provider identity without printing credentials;
3. verify repository/remote/worktree and exact local/remote/provider source/target SHAs;
4. inspect local/remote branch and every PR state;
5. create from the verified source SHA or recover one exact idempotent route;
6. push without force and open an immediate draft PR;
7. apply `work:final` and the closing reference only to the planned final PR;
8. link all routes to the central Issue and read every mutation back.

### Preflight Invariants

- Wrong repository/remote, dirty unaccounted worktree, missing source/target, divergent permanent branch, conflicting branch/PR, duplicate PR, or mismatched head/base → stop.
- A clean permanent branch that is only behind may fast-forward; never reset or create an unplanned merge.
- Existing exact open route is idempotent; never create a suffixed duplicate.
- Never amend, force-push, or hide product changes in an empty commit.

### Draft Visibility

- Every versioned route opens as a draft before implementation.
- Branches with actual artifact changes do not need an empty kickoff.
- if the provider requires head to differ from base before draft creation → the approved work start may create one zero-diff kickoff:

```text
chore(gitflow): initialize <SCOPE-NUMBER> <route> coordination
```

- The kickoff has the verified source as sole parent, identical tree, empty body, and no product change.

## Readiness and Review

- Accountable leader marks a PR ready only after fan-in verifies current head, target, dependencies, required evidence, and human review state.
- Failed/missing checks, stale head, wrong route, unresolved dependency, duplicate closing reference, or missing human decision blocks readiness/merge.
- Readiness is evidence, not acceptance.

## Completed-Code Closure

An explicit human completed-code closure decision authorizes one dependency-ordered sequence:

1. verify fan-in, current PR heads/bases, mergeability, checks, available review evidence, and the final closing reference;
2. merge ready intermediate PRs in dependency order;
3. materialize and merge required release/hotfix reconciliation before the final PR;
4. merge the one `work:final` PR last;
5. verify the final merge closed the central Issue as completed;
6. reconcile exactly `state:done` and Project `Done`;
7. verify terminal receipts;
8. delete eligible merged temporary branches remotely and locally.

- `gh pr merge --admin` is permitted when GitHub grants it and the closure decision covers the merge; it never fixes a conflict, stale head, invalid route, or unaccepted failing check.
- Never fabricate or self-submit an approving review.
- Provider denial → report the exact blocker; do not weaken protection or fabricate success.
- Never use merge-time branch deletion; retain temporary routes until terminal Issue/Project receipts.

## Release/Hotfix Reconciliation

After a release/hotfix merge to `main`:

1. capture its exact merge commit;
2. require current provider `main` to equal that commit;
3. create deterministic `backport/*-{sha7}` from that commit to `dev`;
4. open draft, review, ready, and merge it before the final completing PR;
5. omit only through an explicit human-recorded exception.

## Cleanup

- Delete only merged temporary branches whose current SHA equals the merged PR head.
- Delete remote and local refs only after final Issue `done`/closed and Project `Done` receipts.
- Exclude permanent `main`/`dev`, Fastlane Match `{project}-{dev|prd}`, unmerged/changed/fork/unrelated refs, and branches outside the closure.
- Missing refs are idempotent no-ops; deletion denial is a cleanup blocker.
- Final workspace: every uncommitted path attributed/dispositioned, no stale planned gitlink, no expired temporary branch, Issue/Project synchronized.

## Cancellation

Cancellation never merges abandoned work.

1. human records rationale, partial artifacts, dependencies, and each open PR/branch;
2. each unmerged temporary branch receives exact `preserve` or `delete` disposition;
3. close abandoned PRs unmerged and verify;
4. preserve recorded SHAs or compare-and-delete only unchanged enumerated refs;
5. set `state:cancelled`, close as not planned, sync Project `Cancelled`, and verify.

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
