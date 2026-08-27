# Arzov Way of Working

Canonical contract: [work management](../../.ai/skills/work-management/references/work-management.md). Central Issues are authoritative; `Arzov Work` is an index.

## I. Planning

1. **Request** — user asks the CEO for an outcome or change.
2. **Investigation** — CEO reads current context directly or delegates bounded read-only investigation.
3. **Clarification** — if material information is missing, ask one grouped set of plain-English questions and state assumptions.
4. **Draft** — CEO prepares a simple-English Issue with goal, requirements, `Done when`, scope, plan, owner, dependencies, evidence, priority, optional Target Date, and human gates.
5. **Human decision** — approve, request changes, reject, or capture incomplete work.
6. **Materialize** — an authorized agent creates the `Arzov/arz-org` Issue, indexes it in `Arzov Work`, sets metadata, and verifies receipts.

| Result | State |
|---|---|
| Approved complete plan | `Ready` |
| Incomplete captured plan | `Todo` |

- Planning creates no branch and performs no implementation.
- Every task has a standalone Issue. Parent/child relationships and sub-Issues are forbidden; multiple steps for one outcome remain a checklist inside that Issue, while distinct outcomes use separate Issues connected only by dependencies.
- Issues and operational comments use simple English.
- Every approved executable project task creates its central branch from `main` as `{scope-code}/{issue}-{shortname}` — for example, `stg/134-visit-profiles` — and opens its draft PR to `main` alongside any required child/project routes. `arz-org` uses the project scope-code branch grammar; child repositories use their normal GitFlow grammar. Gitlinks/specifications belong only on the central route; never leave or commit a gitlink change on local `main`.

## II. Implementation

1. **Request** — user asks to execute a `Ready` Issue; new/materially changed work returns to Planning.
2. **Delegate** — CEO decides what to execute directly and what bounded nodes to send to `org-worker`.
3. **Pre-execution** — CEO verifies current state/dependencies/evidence; creates branches and immediate draft PRs only where versioned artifacts change.
4. **Execute** — CEO models a DAG and delegates independent path-disjoint ready packages concurrently.
5. **Review** — CEO performs fan-in and requests explicit human review.
6. **Revise** — changes return to execution; material contract changes return to Planning; blockers become `Blocked`.
7. **Close** — after human acceptance, an authorized agent reconciles Issue/Project, completes approved merges, verifies receipts, and removes eligible temporary branches locally/remotely.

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

- Exactly one completing PR carries `work:final` and the closing reference. For project work, it is always the central `{scope-code}/{issue}-{shortname}` PR; all child/project PRs remain non-closing references to the same Issue.
- Delete merged temporary branches only after verified Issue `Done`/closed and Project `Done` receipts.
- Never delete permanent `main` or `dev`.
- Publication, deployment, spend, outreach, and scaling require exact envelope authorization; Planning/review never implies them.

## Governance Changes

if the user asks to change policy, permissions, a skill, agent/runtime configuration, or canonical information:

1. identify canonical source and mirrors;
2. warn about concrete risks before editing;
3. continue without second confirmation for clear bounded non-destructive changes;
4. confirm destructive, ambiguous, credential-exposing, irreversible, or wide-blast changes;
5. update canonical and runtime mirrors together;
6. remove superseded instructions; validate; report restart requirements.
