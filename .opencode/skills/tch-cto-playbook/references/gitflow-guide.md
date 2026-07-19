# GitFlow Guide — Arzov

This is the active agent-policy source for GitFlow. A future repository slice may derive tested machine-readable contracts and GitHub Actions from it, but this document neither creates those artifacts nor authorizes Git/GitHub mutations.

GitFlow applies only when an executable child changes an artifact in an approved versioned project repository. Routine artifacts held in Issue bodies, comments, or attachments use no branch. The canonical planning, human closure, cancellation, and reopen gates are defined in `.opencode/skills/work-management/references/work-management.md`.

## Complete Branch Grammar

`{scope-code}` is one registered lowercase scope code: `org`, `arz`, or `stg`. `{issue-number}` is a positive decimal integer without leading zeroes. `{shortname}` is lowercase kebab-case with no empty segment. Semantic-version numbers have no leading zeroes. `{source-sha7}` is exactly seven lowercase hexadecimal characters. `org` is also the Organization department code, but in a branch identity token it unambiguously means company scope; `tch` and `grw` are not scope codes.

| Kind | Exact branch | Required base | PR target |
|---|---|---|---|
| Permanent production | `main` | — | — |
| Permanent integration | `dev` | `main` at repository initialization | — |
| Feature | `feat/{scope-code}-{issue-number}-{shortname}` | `dev` | `dev` |
| Fix | `fix/{scope-code}-{issue-number}-{shortname}` | `dev` | `dev` |
| Chore | `chore/{scope-code}-{issue-number}-{shortname}` | `dev` | `dev` |
| Release | `rel/{scope-code}-{issue-number}-v{major}.{minor}.{patch}-{shortname}` | `dev` | `main` |
| Hotfix | `hfx/{scope-code}-{issue-number}-v{major}.{minor}.{patch}-{shortname}` | `main` | `main` |
| Reconciliation | `backport/{scope-code}-{issue-number}-v{major}.{minor}.{patch}-{shortname}-{source-sha7}` | resulting merged `main` SHA | `dev` |

Validation must anchor the complete branch string and reject unregistered scopes, aliases, uppercase tokens, underscores, extra path segments, malformed versions, unknown prefixes, and every source/target pair outside this matrix. The uppercase visible ID remains `{SCOPE_CODE}-{issue-number}`; only branch tokens are lowercase.

## Central Issue and PR Contract

Every temporary branch derives its ID from an executable child Issue in `Arzov/arz-workspace` under `.opencode/skills/core/references/work-tracking.md`. A future validator must confirm the matching `scope:org|arz|stg` label, one-level hierarchy, exact child reference, and approved versioned-artifact branch decision.

Every executing-repository PR contains a non-closing `Arzov/arz-workspace#{number}` reference. Intermediate PRs never close the child. Only the final completing PR may carry the approved closing reference, only with `work:final`, only for the same child, and only after verified fan-in. Human approval and merge of that final PR are the code closure gate; GitFlow automation validates policy but never approves, merges, accepts, or closes independently.

Versioned Growth plans, when a repository is justified, normally use `chore/{scope-code}-{issue-number}-{shortname}` from `dev` to `dev`. Their PRs are evidence and do not close non-code Issues. Reopened work returns to planning and reassesses whether a branch is still needed and which current base applies; reopening never creates or reuses a branch automatically.

## Controlled Starts

- `start-release` is an explicit operation that creates the validated `rel/*` ref from the current `dev` SHA.
- `start-hotfix` is an explicit operation that creates the validated `hfx/*` ref from the current `main` SHA.
- A start checks the central child and intended base before writing. An already-correct ref is an idempotent no-op; an existing conflicting ref fails closed.
- A start creates one branch only. It does not open, approve, merge, tag, release, backport, or deploy.

Future GitHub Actions must expose starts as controlled dispatches with least privilege and concurrency protection. A user request to plan or validate a start is not authorization to dispatch it.

## Idempotent Main-to-Dev Reconciliation

After a release or hotfix PR merges into `main`, future automation may:

1. identify exactly one associated merged `rel/*` or `hfx/*` PR;
2. revalidate its complete branch, target, and central child;
3. use the full resulting `main` source SHA as the idempotency key;
4. derive the deterministic `backport/*-{source-sha7}` branch;
5. search branches and all PR states before creating anything;
6. create the ref from that exact source SHA only when absent; and
7. open at most one PR to `dev`, never merge it automatically.

Concurrent runs use a repository-plus-source-SHA concurrency key. Create-ref or create-PR races are followed by a read and accepted only if the deterministic ref or single PR now exists. Conflicting refs, ambiguous source PRs, and duplicate reconciliation PRs fail closed.

## Cleanup

Cleanup is permitted only for a closed, merged PR from the same repository when all checks succeed:

- the source is neither `main` nor `dev`;
- the prefix and complete branch match this contract;
- the source/target pair is approved;
- GitHub reports the branch as unprotected;
- the current ref still equals the merged PR head SHA; and
- the central child still satisfies its contract.

Missing refs are idempotent no-ops. Forks, permanent branches, unknown prefixes, malformed names, invalid pairs, unmerged PRs, protected refs, changed refs, and API uncertainty are refusals. Cleanup never broad-matches arbitrary merged branches.

## Canonical Environments and Tag Mapping

Arzov has exactly three environments: LOC, DEV, and PRD. LOC is exclusively for local execution and must never be provisioned, deployed, or managed by CI/infrastructure. Only DEV and PRD exist in CI/infrastructure. Release-process automation remains separate from repository-specific deployment, and future deployment workflows accept only exact version tags:

- `v{major}.{minor}.{patch}-dev.{N}` → DEV
- `v{major}.{minor}.{patch}-rc.{N}` → PRD
- `v{major}.{minor}.{patch}` → PRD

`N` starts at one. Malformed tags and unapproved prerelease aliases have no environment intent. LOC is excluded from deployment workflows and has no tag mapping.

## Future Actions and Rulesets

Future workflow implementation must include least event-specific permissions, untrusted-input handling, exact validation, fail-closed API behavior, source-SHA idempotency, repository/source concurrency, and tests for positive, negative, race, and retry paths. Release-process automation and deployment stay separate.

Actions are not the only protection layer. Organization/repository rulesets must continue to protect `main` and `dev` against deletion and non-fast-forward changes, require reviewed PRs and applicable status checks, and grant no bypass merely to make automation succeed.

## Read-Only `stg-app` Reference Gaps

`projects/streeling/stg-app/.github` was inspected as a read-only structural reference and remains unmodified in this slice. Future repository-level work must address these observed gaps rather than copy them:

- validation checks only a prefix plus slash/hyphen and does not validate the full Issue ID, shortname, version, or exact branch grammar;
- cleanup can delete any unprotected same-repository merged source branch without an approved-prefix/full-grammar allowlist or a head-SHA recheck;
- synchronization adds a timestamp suffix when the deterministic branch exists, enabling duplicate branches/PRs instead of source-SHA idempotency;
- deployment selection uses non-anchored substring checks rather than exact full-tag validation, so tags can be misclassified instead of selecting DEV or PRD only from approved tag forms; and
- no controlled release/hotfix starts, central child validation, final-close enforcement, or cross-run concurrency contract is present.

These are roadmap findings only. Do not change `stg-app` or any other product repository until a separately approved repository slice exists.
