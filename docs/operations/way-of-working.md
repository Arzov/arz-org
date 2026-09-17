# Arzov Way of Working

Canonical contract: [work management](../../.ai/skills/work-management/references/work-management.md). Issues own content/history; `Arzov Work` owns metadata.

## I. Planning

1. **Request** — `start`/`create` task(s), including localized equivalents, authorizes kickoff; consultation-only wording does not.
2. **Parallelism** — assess full-flow dependencies, paths, targets, external state, and safe waves without asking first.
3. **Kickoff** — create minimal Issue/Project records, central worktrees/routes and known child routes, push/open PRs, link, and verify.
4. **Clarification** — after receipts, ask grouped questions and capture answers in the Issue, README, and branch-owned spec/artifact.
5. **Plan** — investigate, finalize acceptance/evidence/packages, and add child routes discovered inside the task.
6. **Decision** — approve, revise, cancel, or retain incomplete work; production waits for this Planning Gate.

| Result | State |
|---|---|
| Approved complete plan | `Todo` |
| Incomplete captured plan | `Backlog` |

- Kickoff creates routes, not production implementation; incomplete work stays `Backlog`.
- Every task has a standalone Issue. Parent/child relationships and sub-Issues are forbidden; multiple steps for one outcome remain a checklist inside that Issue, while distinct outcomes use separate Issues connected only by dependencies.
- Issues and operational comments use simple English.
- No manual Issue comment is posted before closure or cancellation. The one terminal Resolution comment summarizes completed work, validation, references, omissions, and residual risk.
- Every approved executable project task creates central `{scope-code}/{issue}-{shortname}` from `main` and opens a non-draft PR to `main` alongside required child/project routes. Gitlinks/specifications belong only there; never leave them on local `main`.

## II. Implementation
1. **Request** — a started task executes after `Todo`; changed work returns to in-route Planning.
2. **Delegate** — CEO decides what to execute directly and what bounded nodes to send to `org-worker`.
3. **Execution mode** — use the kickoff DAG; run safe path-disjoint waves and serialize overlapping/shared-state packages.
4. **Pre-execution** — verify `Todo`, dependencies, evidence, envelopes, existing routes, and child routes added during Planning.
5. **Execute** — use `.ai/.worktrees/` locally or isolated Cloud clones, with one writer per route.
6. **Review** — CEO performs serialized fan-in; no separate approving PR review is required.
7. **Revise** — changes return to execution; material contract changes return to `Backlog`; blockers stay at the current status and update an Issue task.
8. **Close** — the closure request authorizes readying legacy drafts, admin merge attempts, Issue/Project reconciliation, receipts, and eligible branch/worktree cleanup.

Task-start intent authorizes safe parallel dispatch; workspace creation never authorizes unsafe concurrency.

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
| Material plan change | `Backlog` / Planning |
| Blocked | Keep status; record owner and resume condition in a task |
| Cancel | Cancellation procedure |

## Closure

| Outcome | Required gate |
|---|---|
| Non-code done | Human explicitly accepts mapped deliverable/evidence |
| Code done | Human requests completed-code closure after fan-in/check review |
| Cancelled | Human supplies rationale and exact open PR/branch dispositions |
| Reopened | Human supplies reason; full Planning reassessment follows |

- Exactly one completing central PR carries the closing reference; child PRs remain non-closing. Attempt `gh pr merge --admin --match-head-commit` across every provider-bypassable rule; actual denial, conflict, stale/wrong SHA/route, or dependency blocks.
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
