# GitFlow Guide — Arzov

[Arzov Control Task policy](../../arz-str-work-management/references/task-policy.md) owns intent, plan approval, evidence, lifecycle, and human gates. GitHub owns repositories, branches, labels, commits, and PRs only; no Issue/Project task automation or required central coordination route.

## Repository Routes

| Trigger | Route / authorization |
|---|---|
| Read configuration or inspect code | Verified checkout; no worktree solely for reads |
| Edit repository files | Isolated worktree only in each repository actually edited; no mandatory `arz-org` worktree for code elsewhere |
| Skills / agents | Explicit human request/manual change only; never incidental edits, prospective promotion, or automatic syncing |
| Commit / push | Explicit user request or approved envelope naming operation; no default kickoff or empty coordination commit |
| PR / merge / release / cleanup | Exact applicable approved boundary; task start or validation alone grants none |
| Multiple repositories | Independent repository-owned routes; dependency order, no central/child prerequisite, submodules, or gitlinks |

## Tokens and Grammar

| Token | Contract |
|---|---|
| `{SCOPE}` | `ORG`, `ARZ`, `STG`; work scope independent of repository prefix |
| `{scope-code}` | Lowercase scope token: `org`, `arz`, `stg` |
| `{task-reference}` | Approved stable Arzov Control Task reference, path-safe kebab-case; not a required numeric GitHub Issue |
| `{slug}` | Lowercase kebab-case outcome |
| `{version}` | `v{major}.{minor}.{patch}` |
| `{sha7}` | Seven lowercase hexadecimal characters |

```text
.ai/.worktrees/{SCOPE}-{task-reference}-{slug}/
```

| Kind | Branch | Base | PR target |
|---|---|---|---|
| Production | `main` | — | — |
| Integration | `dev` | — | — |
| Feature | `feat/{scope-code}-{task-reference}-{slug}` | `dev` | `dev` |
| Fix | `fix/{scope-code}-{task-reference}-{slug}` | `dev` | `dev` |
| Chore | `chore/{scope-code}-{task-reference}-{slug}` | `dev` | `dev` |
| Release | `rel/{scope-code}-{task-reference}-{version}-{slug}` | `dev` | `main` |
| Hotfix | `hfx/{scope-code}-{task-reference}-{version}-{slug}` | `main` | `main` |
| Reconciliation | `backport/{scope-code}-{task-reference}-{version}-{slug}-{sha7}` | merged `main` SHA | `dev` |

- Reject wrong base/target, malformed versions, unknown prefixes, underscores, unsafe path tokens, and mismatched approved Task references; never invent an Issue number.
- Local-only edits may use approved detached HEAD; record exact source SHA and path. No automatic commit, push, branch, or PR.
- `dev` completion never implies release/deployment. Link each authorized PR to the Arzov Control Task without GitHub lifecycle closing keywords.

## Allocation and Integrity

1. Freeze repository identity, absolute path, Task reference, executor/session, allowed writes, branch or detached HEAD, source/target, base SHA, expected remote SHA or `ABSENT`, external-state keys, and handoff.
2. Verify repository/remote, source/target SHAs, worktree registration, dirty state, route ownership, branch/PR state, actual permissions; collision or unaccounted changes → stop/preserve.
3. Allocate a verified unused ignored path in the edited repository. Root ignore: `/.ai/.worktrees/`. One route, one writer, one worktree; no duplicate/suffixed recovery route.
4. Preserve primary checkouts on verified permanent branches; never stash, reset, force, or copy uncommitted work between sessions to allocate a route.
5. Execute only approved operations; normal push only when specifically authorized; no amend, force-push, hook bypass, or empty coordination commit.
6. Read back mutations and record Task/PR/provider receipts; serialize shared Git configuration, target merges, handoff, and cleanup under CEO ownership.

Cloud hosts use authorized provider-isolated clones with the same lease, identity, revision, and single-writer checks; no local worktree across filesystems. Wrong repository/remote, dirty unaccounted state, missing base/target, divergence, conflicting route/PR, or stale head blocks execution. A verified clean behind-only permanent branch may fast-forward only within authorization.

### Local Configuration

| Rule | Boundary |
|---|---|
| Copy | Only same-repository primary `.env`, if present, for LOC execution; verify destination ignored; never print contents |
| Excluded | Signing material, keystores, service-account files, `local.properties`, platform configuration |
| DEV / PRD | Human places required files; no automatic secret copying |
| Missing `.env` | Report and continue applicable checks |
| Disposition | Inventory with worktree; remove only under authorized terminal disposition |

## Fan-In and Authorized Merge

1. CEO records current PR head/base/target, dependencies, checks, acceptance evidence, and gaps in the Task.
2. Human authorizes the exact completed-code merge boundary; verify current heads and mergeability before each merge.
3. Merge dependency-first and serialize shared targets; no mandatory final central PR or zero-diff coordination artifact.
4. Use `gh pr merge --admin --match-head-commit` only inside an explicitly approved completed-code closure envelope; attempt provider-bypassable rules without fabricating a review. Conflicts, stale/wrong SHA, missing dependency, wrong route, or provider denial block.
5. Verify actual merge SHAs and record receipts in Arzov Control; human acceptance owns Task closure, never GitHub Issue/Project synchronization.

### Release/Hotfix Reconciliation

After an authorized release/hotfix merge to `main`, capture its exact merge SHA; verify current `main` matches; create deterministic `backport/*-{sha7}` from it to `dev` only within the approved release envelope. Verify reconciliation receipts before completion; explicit human exception required to omit it. Releases and deployment remain separate exact gates.

## Cleanup, Cancellation, Reopen

| Trigger | Required handling |
|---|---|
| Completed Task | No implicit destructive cleanup; exact human-approved disposition and accepted Arzov Control receipts first |
| Eligible temporary branch | Merged PR head equals current branch SHA; exact refs only; no merge-time deletion |
| Worktree removal | Verify owner, registration, path, branch/HEAD, tracked/untracked/ignored inventory and artifact disposition; non-forced `git worktree remove`; verify path/registration absence before branch deletion |
| Dirty / unaccounted artifacts | Preserve; block removal; report retained path, SHA, owner, and resume condition |
| Exclusions | Permanent `main`/`dev`, signing branches, unrelated/fork/changed/unmerged refs |
| Forbidden cleanup | `git clean -x`, `git clean -X`, broad recursive `.ai` deletion, filesystem deletion of worktrees, force-removal, moving active worktrees |
| Provider clone | Authorized provider cleanup plus receipt, or exact retained/unverified clone/session; never claim disposal without evidence |
| Cancellation | Explicit human rationale and per-artifact/PR/branch/worktree `preserve` or `delete`; never merge abandoned work; close only enumerated PRs; Task cancellation stays in Arzov Control |
| Reopen | Explicit human decision in Arzov Control, planning reassessment, current verified base; no automatic route recreation |
| Missing refs | Idempotent no-op; deletion denial remains a blocker |

## Fastlane Match Credentials Repository

`Arzov/arz-credentials` is separately credential-gated, not ordinary product code.

| Branch | Contract |
|---|---|
| `main` | Permanent administrative/default |
| `{project}-dev` | Permanent DEV signing state; current `streeling-dev` |
| `{project}-prd` | Permanent PRD signing state; current `streeling-prd` |

- LOC has no managed credentials branch; Match chooses `git_branch`; ordinary temporary routes/PR cleanup never apply.
- Rotation, regeneration, deletion, signing changes, or Match execution requires exact credential-sensitive envelope, warning, and human confirmation. Never expose certificates, private keys, profiles, signing passwords, or passphrases.

## Environments and Tags

| Environment | Boundary | Tag |
|---|---|---|
| LOC | Local execution only; never CI/infrastructure-managed | None |
| DEV | CI/infrastructure managed | `v{major}.{minor}.{patch}-dev.{N}` |
| PRD | CI/infrastructure managed | `v{major}.{minor}.{patch}-rc.{N}` or final `v{major}.{minor}.{patch}` |

Deployment requires its exact independent authorization; [installation](../../../../docs/installation/local.md) is clone-and-configure, never a package-import prerequisite.
