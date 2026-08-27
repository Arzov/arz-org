# Delegation Contract

Canonical contract for every CEO-to-worker package.

## Topology

- `org-ceo` is the sole accountable agent and the only fan-in owner.
- `org-worker` is the sole Arzov subagent definition; it is non-delegating.
- One worker definition may be invoked multiple times concurrently.
- Provider-owned internal helpers are not Arzov roles and receive no company work.

## Dependency Graph

- The CEO models work as a directed acyclic graph; a node is ready only when every declared dependency has completion evidence.
- Dispatch independent ready nodes concurrently only when allowed writes, external state, frozen decisions, and approvals are disjoint.
- Serialize overlapping work and reconcile every shared artifact once in CEO fan-in.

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
- Durable fan-in evidence lives on the central Issue, not only in conversation memory.
