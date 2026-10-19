# GitFlow Guide — Arzov

Canonical branch grammar and operator procedure. Roles own route correctness and fan-in; any agent may execute an authorized route when the runtime/GitHub permit it.

## Untracked Local Work

- Resolve [tracking mode](../../work-management/references/work-management.md#tracking-mode--before-kickoff) first. Explicit user opt-out exempts untracked work from the Issue/Project/numbered-branch/PR requirements below; tracked grammar and provider automation stay unchanged.
- Bounded untracked repository edits: isolated detached-HEAD worktree from a verified source revision; primary checkout remains unchanged. Do not create an Issue, numbered spec, temporary branch, kickoff commit, push, or PR automatically.

```text
.ai/.worktrees/ad-hoc-{yyyy-mm-dd}-{slug}/
```

- Allocate a verified unused path in each owning repository; collision → stop, never overwrite. Freeze each participating repository/source/path separately; no central bundle or submodule initialization.
- Detached lease: repository identity + absolute path + assigned session; freeze source SHA, expected HEAD, allowed writes, external-state keys and handoff. Branch/remote-head/PR/Issue fields are `not applicable`, never invented. Single writer, inventory, safety and serialized fan-in remain mandatory.
- Acceptance records evidence without a GitHub lifecycle mutation. Retain the workspace and disclose uncommitted changes until the human explicitly disposes them; no automatic destructive cleanup. Later commit/branch/PR/merge requests require a separate compatible route plan; never bypass Issue-required checks or create an Issue against the opt-out.

## Tracked Route Contract

The remaining numbered-route, kickoff, closure, and cancellation rules apply to tracked work; shared integrity/authentication/secret protections also govern detached work.

## Branch Decision

| Trigger | Route |
|---|---|
| Task-start intent | Central branch/workspace/PR always |
| Known versioned child artifact | Child branch/workspace/PR at kickoff |
| Child artifact discovered later | Add during in-task Planning |
| Explicit consultation/review only | No task route |

- Task start materializes the central route before clarification, even without a central artifact change; known child routes start with it.
- Missing details use assumptions and `Backlog`; never delay kickoff for a planning question.
- Every route references the same central work item.

## Tokens

| Token | Contract |
|---|---|
| `{scope-code}` | `org`, `arz`, or `stg` |
| `{issue}` | GitHub-assigned central Issue number |
| `{shortname}` | Lowercase kebab-case |
| `{version}` | `v{major}.{minor}.{patch}` |
| `{sha7}` | Seven lowercase hexadecimal characters |

Visible ID = `{SCOPE_CODE}-{issue}`; `{scope-code}` = lowercase Project `Scope`; missing/mismatch blocks.

## Unified Repository Routes

`Arzov/arz-org` and independent project repositories share this grammar; repository prefixes never determine work scope.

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
- Every task retains a central route, including zero-diff coordination. Versioned central artifacts use that route, never a permanent checkout; independent children have no gitlinks.
- ORG-261 bootstrap only: retain legacy `org/261-independent-project-repositories` → `main`; under human closure merge children then central PR, capture accepted `main` SHA, create `chore/org-261-bootstrap-dev` from that SHA → `dev`, and verify migration parity before Project `Done`/cleanup or new task routes. This reconciliation is non-closing and exempt from normal base grammar/final-PR ordering; no invented release version.
- Subsequent tasks use the table; normal closure to `dev` never implies release to `main`.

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

| PR | Reference | Closing keyword |
|---|---|---|
| Intermediate/dependency | Non-closing `Arzov/arz-org#<issue>` | No |
| Final central PR | Same central Issue | Approved closing reference |

- Exactly one participating PR is final. For project work, the mandatory central PR is final; child/project PRs are merged first.
- Central-only work completes through Issue evidence and its central PR. GitHub closing keywords do not autoclose a PR to non-default `dev`; verify and explicitly close the Issue only under human closure.
- PRs never deploy, publish, spend, or release unless the envelope separately authorizes that action.

## Task Start
`start`/`create` task(s), including localized equivalents, authorizes preflight, minimal Issue/Project records, workspace/route creation, kickoff commits, push, open PRs, linkage, Status sync, and receipts before clarification.

### Execution Mode Decision

- Every started task uses an isolated central workspace through terminal disposition: `.ai/.worktrees/` locally or an isolated provider clone in Cloud. Primary checkouts remain on permanent branches.
- Before route creation, map cross-task dependencies, path/target overlap, shared external state, and worker capacity from available context.
- Task start authorizes parallel routes and safe kickoff/planning/test waves without another question. Production waits for the Planning Gate; unsafe implementation serializes.
- Multiple repositories use repository-owned worktrees, not a central bundle; dispatch only dependency-ready, path-disjoint packages. Multiple packages never imply concurrency.
- A legacy active Issue route already hosted in a primary checkout migrates only at a clean committed checkpoint: return the primary checkout to its verified permanent branch, prove the Issue route is unattached, and then attach that existing route to its worktree. Never stash, force, or copy uncommitted files between workspaces.

### Issue Workspaces

Local linked worktrees live under each owning repository's ignored root:

```text
.ai/.worktrees/{SCOPE_CODE}-{issue}-{shortname}/
```

- The root ignore rule is exactly `/.ai/.worktrees/`; nothing below it is a versioned artifact.

#### Local configuration

A fresh worktree carries no ignored file, so a repository that needs local configuration cannot build or run in it.

| Rule | Detail |
|---|---|
| Copy | Only `.env`, from the primary checkout of that same repository, when the source exists |
| Scope | LOC execution only |
| Everything else | Not copied: signing material, keystores, provider service-account files, `local.properties`, platform configuration |
| DEV or PRD work | The human places the required files in that worktree |
| Removal | The copy is removed with its worktree at terminal disposition |

- Verify the destination path is ignored by that repository before copying, and never print the file's contents.
- A missing `.env` is not a blocker; report it and continue.

- Each task receives one central worktree and only required child worktrees, each in its owning repository; no sibling bundle or nested child worktree in `arz-org`.
- Every primary checkout remains on its verified permanent `main` or `dev` during Issue execution.
- One `{repository identity}::{branch}` route has one active writer and one worktree. Two runtimes never share a mutating worktree, and the same branch is never attached to a second local worktree.
- The CEO owns fan-in/shared Git state; workers receive exact leased central or child paths and verify `git rev-parse --show-toplevel` before commands.
- Do not initialize submodules or add gitlinks; never change shared Git configuration for a batch.
- Cloud or other hosts use provider-managed isolated clones because local worktrees cannot cross filesystems. The same route lease, expected remote SHA, single-writer, normal-push, and fan-in rules apply.
- Ignore rules are not deletion protection. `git clean -x`, `git clean -X`, broad recursive cleanup under `.ai`, filesystem deletion of `.ai/.worktrees`, force-removal, and moving an active worktree are prohibited.

Workspace allocation freezes per route: Issue, repository, path, lease, branch, source/target, base SHA, expected remote head or `ABSENT`, PR role, executor, merge key, writes, external-state keys, and handoff. Shared merges, fetch/prune, configuration, and cleanup remain serialized CEO operations.

1. freeze repository, worktree, work ID, source, target, branch, and PR role;
2. verify authenticated provider identity without printing credentials;
3. verify repository/remote/worktree and exact local/remote/provider source/target SHAs;
4. inspect local/remote branch and every PR state;
5. create from the verified source SHA or recover one exact idempotent route;
6. push without force and open an immediate non-draft PR;
7. apply the closing reference only to the planned final central PR;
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
- if the provider requires head to differ from base before PR creation → task start may create one zero-diff kickoff:

```text
chore(gitflow): initialize <SCOPE-NUMBER> <route> coordination
```

- The kickoff has the verified source as sole parent, identical tree, empty body, and no product change.

## Fan-In

- Fan-in records current head, target, dependencies, checks, and evidence gaps; it never requires an approving review.
- Closure attempts bypassable review/check rules. Conflict, stale head, wrong route/SHA, unresolved dependency, duplicate closing reference, or missing closure decision blocks merge.
- Parallel implementation never implies parallel fan-in. Serialize shared-target merges; verify accepted child merge SHAs and dependency receipts before the completing central PR. No central pointer update.

## Completed-Code Closure

An explicit human completed-code closure decision authorizes one dependency-ordered sequence:

1. verify fan-in, heads/bases, mergeability, checks, dependencies, and final closing reference; mark participating legacy drafts ready;
2. attempt intermediate PR merges in dependency order;
3. materialize and merge required release/hotfix reconciliation before the final PR;
4. merge the one completing central PR last;
5. verify the final merge; if the central Issue remains open (including a `dev` target), explicitly close as completed under this human decision and read back its state;
6. reconcile Issue closed-completed and Project `Done`;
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
- Delete remote and local refs only after Issue closed and Project `Done` receipts.
- Exclude permanent `main`/`dev`, Fastlane Match `{project}-{dev|prd}`, unmerged/changed/fork/unrelated refs, and branches outside the closure.
- Missing refs are idempotent no-ops; deletion denial is a cleanup blocker.
- Final workspace: every uncommitted path attributed/dispositioned, no expired temporary branch, Issue/Project synchronized.
- After accepted terminal receipts, assign every workspace exact `remove`, `retain`, or provider-managed disposition before lease release. Remove local child worktrees before central through each owning repository's non-forced `git worktree remove`, never filesystem deletion. Verify owner, registration, path, branch, HEAD, tracked/untracked/ignored files and non-generated artifact disposition first; dirty or unaccounted artifacts block removal and stay preserved. Verify registration/path absence afterward, then separately delete eligible branches; no central bundle cleanup.
- For Cloud routes, use provider-supported clone cleanup only when the envelope and provider authorize it. Otherwise record the provider's observed automatic disposal or exact retained clone/session identity; never claim deletion without a provider receipt. A retained or unverified provider clone keeps its lease `blocked`, not `released`.

## Cancellation

Cancellation never merges abandoned work.

1. human records rationale, partial artifacts, dependencies, and each open PR/branch;
2. each unmerged temporary branch and active isolated workspace receives exact `preserve` or `delete` disposition, including every dirty, untracked, ignored, or partial artifact;
3. close abandoned PRs unmerged and verify;
4. close as not planned, set Project `Cancelled`, and verify terminal receipts;
5. disposition eligible local worktrees and provider clones under the cleanup inventory/receipt contract;
6. preserve recorded SHAs or compare-and-delete only unchanged enumerated refs.

## Reopen

- Reopen returns Project `Status` to `Backlog` and full Planning.
- Reassess whether a versioned artifact still needs a branch and use the current verified base.
- Never automatically reuse or recreate an old route.

## Environments and Tags

| Environment | Boundary | Tag |
|---|---|---|
| LOC | Local execution only; never CI/infrastructure-managed | None |
| DEV | CI/infrastructure managed | `v{major}.{minor}.{patch}-dev.{N}` |
| PRD | CI/infrastructure managed | `v{major}.{minor}.{patch}-rc.{N}` or final `v{major}.{minor}.{patch}` |

- Deployment remains a separately authorized external action.
