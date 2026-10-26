# Delegation Contract

- Task source, planning approval, evidence, and lifecycle follow `skills/arzov/arz-str-work-management/references/task-policy.md`. Identify the Arzov Control Task/plan and authorized deliverable; no GitHub task records. Repository routing follows `skills/arzov/arz-tch-technology/references/gitflow-guide.md` only in repositories actually edited; configuration reads need no central worktree.

## Topology

- `ceo`: sole accountable agent/fan-in owner.
- One `Worker` (`worker`): inherits parent's selected harness, model, and account across Claude, Codex, or OpenCode; direct-client invocation only where exposed. [Runtime roles](../../../../AGENTS.md#runtime-mapping) own identity; [shared worker contract](../../arz-str-worker/SKILL.md) owns bounded non-delegating behavior.
- if no configured worker is available → CEO executes directly; no generic unconfigured helper or assumed enforcement. Concurrent invocations require independent packages.
- Provider internal helpers: not Arzov roles; no company work.

## Dependency Graph
- The CEO models work as a directed acyclic graph; a node is ready only when every declared dependency has completion evidence.
- Dispatch independent ready nodes concurrently only when allowed writes, external state, frozen decisions, and approvals are disjoint.
- Serialize overlapping work and reconcile every shared artifact once in CEO fan-in.
- Before repository routes, analyze dependencies, paths, targets, and external state. Dispatch only approved independent packages; production waits for the human-approved plan and uncertain implementation serializes.
- Concurrent dispatch never relaxes disjoint-write, frozen-decision, approval, or shared-state constraints.

## Complete Envelope

Every delegated package states all fields; "same as above" is incomplete.

1. **Repository and working directory** — exact registry-resolved repository/leased path; expected remote/Git identity before reads/mutations, `arz-tch-project-context` preflight.
2. **Task IDs and objective** — bounded outcome and source Arzov Control Task/plan.
3. **Allowed writes** — exhaustive paths or precise globs.
4. **Forbidden writes** — unrelated/shared fan-in files, sensitive data, generated artifacts, `.git`, GitHub state, infrastructure/publication unless field 10 authorizes exactly; no submodules/gitlinks.
5. **Dependencies** — predecessor IDs and completion evidence, or `none`.
6. **Frozen contracts** — interfaces, names, tests, policies, assumptions, and decisions the worker cannot change.
7. **Acceptance criteria** — observable conditions owned by the package.
8. **Validation level** — `V0`, `V1`, `V2`, or `V3`; required checks and README commands.
9. **Expected evidence** — changed paths, static findings, exact commands, executor/results, coverage when measured, skipped checks, risks, and blockers.
10. **Mutation boundary** — exact local and external mutations authorized; omission means no external mutation. No default commit/push; require explicit user request or envelope inclusion. Skills/agents require an explicit human request/manual operation, never incidental edits or synchronization.

Every task workspace package also freezes:

| Lease field | Frozen value |
|---|---|
| Path | Absolute workspace path: provider clone or edited repository's ignored `.ai/.worktrees/{SCOPE}-{task-reference}-{slug}/`; no central bundle or read-only configuration worktree |
| Identity | `{owner}/{repository}`; route `{owner}/{repository}::{branch}` |
| Revisions | Base SHA; expected remote head SHA or `ABSENT` |
| Executor | Assigned runtime/session |
| Merge | `{owner}/{repository}::{target-branch}` |
| External state | Exact keys |
| Handoff | `allocated`, `active`, `returned`, `blocked`, `released` |

CEO-only lease/handoff changes after read-only reconciliation. Unproven/abandoned/stale lease stays `blocked` until repository identity, local/remote head, workspace path, dirty/PR state and prior runtime absence reconcile. Worker creation/move/removal/repair/prune/reassignment of worktree/provider clone requires exact envelope authorization.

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
- The Arzov Control Task anchors durable fan-in: plan/PR/provider evidence and authorized human decisions under `skills/arzov/arz-str-work-management/references/task-policy.md`. Never rely only on conversation memory.
