# Canonical Work Management

[Paperclip Task policy](../../../../.ai/paperclip/task-policy.md) owns task creation, planning, execution, evidence, and lifecycle. GitHub owns repositories, branches, labels, commits, and PRs only; no Issue/Project task automation, including historical reconciliation manuals.

## Tracking Mode — Before Kickoff

| Request | Action |
|---|---|
| Question, conversation, exploratory planning | Ask mode; no Task, worktree, branch, commit, push, or PR |
| Concrete task execution | Use the assigned Paperclip Task; CEO resolves creation/planning under Task policy |
| Explicit local-only/untracked request | Preserve objective, paths, acceptance, evidence, approvals in authorized conversation/deliverable; no replacement GitHub tracking or fabricated identifier |

## Planning Gate

| Field | Required contract |
|---|---|
| Intent | Bounded goal, exclusions, scope, accountable CEO, human approver |
| Delivery | Steps, actual edited repositories, exact paths, artifacts, dependencies, risks |
| Acceptance | Observable outcome mapped to technical/nontechnical evidence |
| Packages | Dependency DAG, executor, exhaustive writes, forbidden writes, frozen contracts |
| Validation | Selected level, applicable README commands, required output, executor |
| Mutations | Exact local/external operations; no default commit/push or PR creation |
| Human gates | Plan approval, acceptance, closure, cancellation, reopen, exact external actions |

1. Inspect current context, dependencies, path overlap, target branches, and external state before execution.
2. CEO records intent, delivery, evidence, and packages in the Paperclip Task/versioned plan under [SDD](../../arz-str-sdd/SKILL.md).
3. Human approves before production; material scope/acceptance/dependency change returns to planning.
4. Allocate worktrees only in repositories actually edited; read the verified `arz-org` checkout as configuration without a worktree. No mandatory central/child routes, submodule initialization, or gitlinks.
5. Skills and agents change only on explicit human request/manual operation, never incidental fixes, discovery capture, prospective promotion, or automatic syncing.

## Implementation

1. Verify the approved plan, dependency evidence, repository identity, dirty-state attribution, and complete [envelope](../../arz-str-core/references/delegation-contract.md).
2. Dispatch ready path-disjoint packages; serialize overlapping writes, external state, and shared-target fan-in.
3. Use edited repositories' ignored `.ai/.worktrees/{SCOPE}-{task-reference}-{slug}/`; actual Task reference, not a required numeric GitHub Issue. [GitFlow](../../arz-tch-technology/references/gitflow-guide.md) owns branches and integrity.
4. Commit/push only on explicit user request or approved envelope naming them; task start and completion grant neither.
5. Record progress, blockers, acceptance evidence, exact revisions, commands, and provider receipts in the Task; never duplicate lifecycle into GitHub.
6. CEO performs fan-in; workers report evidence without accepting, closing, asking the human, or broadening scope.

## Technology Pre-Execution and TDD

1. CEO maps executable acceptance to tests and writes tests before production; freeze test paths before delegation.
2. Purely declarative artifacts use static/schema/lint/render/format/validate/dry-run/plan/provider evidence; embedded imperative code stays test-first.
3. Mock external databases, networks, cloud APIs, payments, devices, and services; never claim mocked evidence proves the real integration.
4. Execute focused Red, smallest Green, applicable README tests/build/compile, then refactor; defective frozen contracts return to CEO planning.
5. If the user skips execution, name omitted checks and risk; never report an unobserved pass or coverage.

## Evidence and Human Gates

| Gate | Requirement |
|---|---|
| Fan-in | CEO maps every acceptance criterion to current evidence and gaps |
| `V0` / `V1` | Static evidence only |
| `V2` / `V3` | Fresh attributed agent, human, or CI command output for reported revision |
| Missing required output | `V2 unverified` / `V3 unverified`; explicit waiver records omissions/risk, never a pass |
| Closure | Explicit human acceptance/closure decision; record outcome, validation, references, omissions, residual risk in Paperclip |
| Code merge | Separate exact approved merge boundary; verify PR/head/base/checks/dependencies before execution; a merge never closes Task automatically |
| Cancellation | Human rationale and exact partial-artifact/PR/branch/worktree disposition; never merge abandoned work |
| Reopen | Explicit human reason and full planning reassessment |
| Cleanup | Exact authorized disposition, repository inventory and receipts; preserve dirty/unaccounted artifacts and permanent/signing branches |

## Growth and External Execution

| Action | Boundary |
|---|---|
| Research, drafts, calendars, UTMs, budgets, measurement | Deliverables only; no external activation |
| Publication, scheduling, deployment, paid activation, spend, outreach, scaling | Exact authorized action, account, content, audience, timing, destination, amount where applicable; provider permission required |
| Unobserved or unauthorized external result | `NOT PERFORMED` |

## Tool and Mutation Authority

- Clear bounded approved operations proceed without per-command confirmation; read mutations back when supported.
- Irreversible, credential-exposing, ambiguous, or wide-blast actions require warning and exact human confirmation; provider denial remains a provider limitation.
- Preserve unrelated work and secrets; [Standards](../../arz-str-core/references/standards.md#user-directed-governance-changes) owns explicit governance changes; [bootstrap](../../../../.ai/paperclip/bootstrap.md) owns clone-and-configure setup, not package import.
