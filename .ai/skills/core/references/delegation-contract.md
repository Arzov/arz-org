# Delegation Contract

Canonical contract for every CEO-to-worker package.

- Resolve tracking mode under `.ai/skills/work-management/references/work-management.md` → *Tracking Mode — Before Kickoff*. Untracked envelopes identify the explicit user request and authorized deliverable instead of inventing an Issue/spec; detached lease fields follow `.ai/skills/technology/references/gitflow-guide.md` → *Untracked Local Work*. Issue/branch/remote/PR fields are `not applicable`; all other envelope, safety, single-writer and evidence rules remain unchanged.

## Topology

- `org-ceo` is the sole accountable agent and the only fan-in owner.
- `org-worker` is the sole Arzov subagent definition; it is non-delegating.
- One worker definition may be invoked multiple times concurrently.
- Provider-owned internal helpers are not Arzov roles and receive no company work.

## Dependency Graph
- The CEO models work as a directed acyclic graph; a node is ready only when every declared dependency has completion evidence.
- Dispatch independent ready nodes concurrently only when allowed writes, external state, frozen decisions, and approvals are disjoint.
- Serialize overlapping work and reconcile every shared artifact once in CEO fan-in.
- Task start requires full-flow dependency/path/target/external-state analysis before routes. Create all central routes and dispatch safe kickoff/planning/test waves automatically; production waits for the Planning Gate and uncertain implementation serializes.
- Concurrent dispatch never relaxes disjoint-write, frozen-decision, approval, or shared-state constraints.

## Complete Envelope

Every delegated package states all fields; "same as above" is incomplete.

1. **Repository and working directory** — exact repository and base path.
2. **Task IDs and objective** — bounded outcome and source Issue/spec.
3. **Allowed writes** — exhaustive paths or precise globs.
4. **Forbidden writes** — unrelated work, shared fan-in files, sensitive data, generated artifacts, `.git`, GitHub state, infrastructure, publication, and submodule pointers unless field 10 authorizes them exactly.
5. **Dependencies** — predecessor IDs and completion evidence, or `none`.
6. **Frozen contracts** — interfaces, names, tests, policies, assumptions, and decisions the worker cannot change.
7. **Acceptance criteria** — observable conditions owned by the package.
8. **Validation level** — `V0`, `V1`, `V2`, or `V3`; required checks and README commands.
9. **Expected evidence** — changed paths, static findings, exact commands, executor/results, coverage when measured, skipped checks, risks, and blockers.
10. **Mutation boundary** — exact local and external mutations authorized; omission means no external mutation.

Every task workspace package also freezes:

- absolute local worktree or provider-clone path;
- repository identity as `{owner}/{repository}` and route lease as `{owner}/{repository}::{branch}`;
- base SHA and expected remote head SHA, or `ABSENT` when the route does not yet exist;
- assigned runtime/session;
- target-merge key as `{owner}/{repository}::{target-branch}`;
- external-state keys; and
- handoff state: `allocated`, `active`, `returned`, `blocked`, or `released`.

Only the CEO changes lease or handoff state after read-only reconciliation. An unproven, abandoned, or stale lease stays `blocked` until repository identity, local/remote head, worktree or clone path, dirty state, PR state, and prior runtime absence are reconciled. A worker never creates, moves, removes, repairs, prunes, or reassigns a worktree or provider clone unless the envelope authorizes that exact operation.

CEO-owned handoff transitions are `allocated` after workspace/route verification, `active` when the assigned CEO or worker starts writing, `returned` when that executor stops writing and records complete evidence, and `released` only after both accepted fan-in or explicit terminal disposition and verified local removal or provider disposal. Uncertainty, a failed invariant, or any retained or unverified local worktree/provider clone moves a non-released lease to `blocked`; read-only reconciliation may restore it to `active` for the proven owner or move it to `released` only after the complete release conditions hold.

## Lightweight Envelope

A single-concern `V0`/`V1` chore with no executable behavior, contract, dependency, or external-state change may use repository/path, objective/source, allowed writes, validation level, and mutation boundary. Safe defaults make everything else forbidden, dependencies `none`, surrounding behavior frozen, and evidence limited to changed paths plus static review.

## Worker Boundary

- The worker never delegates, asks the human, broadens scope, owns shared checklists, or performs lifecycle decisions.
- Planning, research, drafting, review, or implementation never implies merge, deployment, publication, spend, outreach, GitHub mutation, or destructive cleanup.
- Technology production packages freeze CEO-authored executable test paths. A test-contract defect stops implementation and returns to CEO replanning.
- The worker preserves unrelated changes and stops when the envelope is incomplete, paths overlap another writer, reality conflicts with frozen contracts, or execution would exceed field 10.
- Before an irreversible, credential-exposing, ambiguous, or wide-blast action, stop and return the required human decision to the CEO.

## Fan-In

- Workers report completed IDs but do not accept work or edit shared status unless explicitly allowed.
- Reports include exact created/modified/deleted paths, validation level, commands and executor/results, static findings, coverage when measured, missing/skipped checks, risks, and blockers.
- The CEO verifies paths, overlap, frozen contracts, acceptance, and evidence before reconciling shared state.
- Missing required output keeps `V2`/`V3` unverified unless a human records a closure waiver and residual risk.
- The central Issue anchors durable fan-in: linked spec/PR/provider evidence during work; Resolution after authorized closure. Never rely only on conversation memory.
