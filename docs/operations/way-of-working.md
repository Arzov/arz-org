# Arzov Way of Working

Canonical contract: [work management](../../.ai/skills/work-management/references/work-management.md). Central Issues are authoritative; `Arzov Work` is an index.

## I. Planning

1. **Request** — user asks the CEO for an outcome or change.
2. **Investigation** — CEO reads current context directly or delegates bounded read-only investigation.
3. **Clarification** — if material information is missing, ask one grouped set of plain-English questions and state assumptions.
4. **Draft** — CEO prepares a simple-English Issue containing only a concise Objective and actionable Tasks; detailed contracts remain in an applicable spec or execution envelope.
5. **Human decision** — approve, request changes, reject, or capture incomplete work.
6. **Materialize** — an authorized agent creates the `Arzov/arz-org` Issue, indexes it in `Arzov Work`, sets metadata, and verifies receipts.

| Result | State |
|---|---|
| Approved complete plan | `Ready` |
| Incomplete captured plan | `Todo` |

- Planning creates no branch and performs no implementation.
- Every task has a standalone Issue. Parent/child relationships and sub-Issues are forbidden; multiple steps for one outcome remain a checklist inside that Issue, while distinct outcomes use separate Issues connected only by dependencies.
- Issues and operational comments use simple English.
- No manual Issue comment is posted before closure or cancellation. The one terminal Resolution comment summarizes completed work, validation, references, omissions, and residual risk.
- Every approved executable project task creates central `{scope-code}/{issue}-{shortname}` from `main` and opens a non-draft PR to `main` alongside required child/project routes. Gitlinks/specifications belong only there; never leave them on local `main`.

## II. Implementation
1. **Request** — user asks to execute a `Ready` Issue; new/materially changed work returns to Planning.
2. **Delegate** — CEO decides what to execute directly and what bounded nodes to send to `org-worker`.
3. **Execution mode** — every versioned Issue uses an isolated workspace. For multiple requested Issues, CEO evaluates dependencies, repository/path overlap, target branches, shared external state, and worker capacity. if safe parallel waves exist and the user did not already choose, CEO asks whether to execute them in parallel; it never defaults immediately to sequential execution.
4. **Pre-execution** — CEO verifies state/dependencies/evidence; creates worktrees or isolated provider clones, branches, and immediate open PRs only for versioned changes.
5. **Execute** — local versioned routes use worktrees under `.ai/.worktrees/`; Cloud routes use isolated provider clones. This layout is identical for single, sequential, and parallel work, with one writer per repository branch. No-branch Issues require no repository workspace.
6. **Review** — CEO performs serialized fan-in; no separate approving PR review is required.
7. **Revise** — changes return to execution; material contract changes return to Planning; blockers become `Blocked`.
8. **Close** — the closure request authorizes readying legacy drafts, admin merge attempts, Issue/Project reconciliation, receipts, and eligible branch/worktree cleanup.

Parallel execution is chosen independently from workspace allocation. A direct parallel request or affirmative response to the CEO's concrete parallel-wave offer is sufficient concurrent-dispatch authority; all versioned Issues already use the same isolated workspace structure.

## Tool Authority

- Any agent may use runtime-exposed file, shell, Git, GitHub, validation, infrastructure, publication, advertising, outreach, analytics, or service tools when the approved envelope names the exact action.
- Roles own decisions and fan-in, not exclusive tools. Runtime/provider permissions are authoritative.
- Clear bounded actions proceed without per-command confirmation.
- Irreversible, credential-exposing, ambiguous, or wide-blast actions require warning and exact human confirmation.
- Access sensitive data only when required; never expose or persist secrets unnecessarily.
- Python/custom scripts require prior explanation and explicit human approval.

## Technology TDD

1. CEO maps acceptance to executable behavior tests.
2. CEO writes tests before production code.
   - Purely declarative Terraform/HCL, YAML/JSON manifests, declarative SQL, policy, and configuration are excluded from separate executable tests; use applicable static/schema/lint/render/format/validate/dry-run/plan/provider evidence. Embedded imperative code remains test-first.
3. Tests mock/fake databases, networks, cloud APIs, payment gateways, devices, and external services.
4. CEO or worker runs Red when permitted.
5. CEO or worker implements the smallest Green change against frozen test paths.
6. CEO or worker runs applicable tests/builds/compiles by default unless the user says not to.
7. Refactor removes duplication, dead/superseded code, unused symbols/imports, and obsolete tests; rerun evidence.

Mocked tests prove code behavior only; they never prove real provider, transaction, locking, index, TTL, driver, device, or network guarantees.

## Review Outcomes

| Human decision | Route |
|---|---|
| Accept | Closure |
| Changes required | `In Progress` |
| Material plan change | `Todo` / Planning |
| Blocked | `Blocked` with owner and resume condition |
| Cancel | Cancellation procedure |

## Closure

| Outcome | Required gate |
|---|---|
| Non-code done | Human explicitly accepts mapped deliverable/evidence |
| Code done | Human requests completed-code closure after fan-in/check review |
| Cancelled | Human supplies rationale and exact open PR/branch dispositions |
| Reopened | Human supplies reason; full Planning reassessment follows |

- Exactly one completing PR carries `work:final` and the closing reference; project work uses central `{scope-code}/{issue}-{shortname}`, while child PRs remain non-closing. Attempt `gh pr merge --admin --match-head-commit` across every provider-bypassable review/check rule; only actual denial, conflict, stale/wrong SHA/route, or dependency blocks.
- Delete merged temporary branches only after verified Issue `Done`/closed and Project `Done` receipts.
- Never delete permanent `main` or `dev`.
- Publication, deployment, spend, outreach, and scaling require exact envelope authorization; Planning/review never implies them.
- At closure, update the Issue task checkboxes and add one Resolution comment after the terminal result is known. Reopen adds no comment; a later closure adds a new Resolution without rewriting history.

## Governance Changes

if the user asks to change policy, permissions, a skill, agent/runtime configuration, or canonical information:

1. identify canonical source and mirrors;
2. warn about concrete risks before editing;
3. continue without second confirmation for clear bounded non-destructive changes;
4. confirm destructive, ambiguous, credential-exposing, irreversible, or wide-blast changes;
5. update canonical and runtime mirrors together;
6. remove superseded instructions; validate; report restart requirements.
