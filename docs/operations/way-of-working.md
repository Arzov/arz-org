# Arzov Way of Working — Operator Guide

Status: policy-only · External operations: not executed

This guide explains how an operator takes work from request to closure. The complete contract lives in the canonical [work-management reference](../../.ai/skills/work-management/references/work-management.md); [central work tracking](work-tracking.md) defines the supporting Issue model. This guide does not create or prove the existence of any Issue, label, Project, branch, PR, Issue attachment, repository artifact, publication, or other external state.

> **No external mutation:** Planning or reading this guide authorizes nothing. Agents must not infer permission to run Git, GitHub, publication, spend, outreach, release, deployment, or infrastructure operations. Only the CTO may execute a separately authorized command from the narrow GitHub procedure. Leaves provide evidence only and never mutate Git, GitHub, or other external state.

## Operating Model

`Arzov/arz-org` Issues are canonical for scope, owner, acceptance, dependencies, approvals, blockers, evidence, Target Date decisions, and closure history. This repository is the sole naming exception and owns company/ORG governance despite its `arz-` prefix; it never means `Scope=ARZ`. Scope is exactly one of `ORG` (company), `ARZ` (ordinary Arzov project), or `STG` (Streeling); Department is exactly one of `ORG`, `TCH`, or `GRW`. The repeated `ORG` value is distinguished by field/context: `Scope=ORG` is company-wide, while `Department=ORG` is the Organization department. There is exactly one initiative level, and an initiative has direct executable children only; children never have children. Exactly one private organization Project, `Arzov Work`, may index only those central Issues for planning and portfolio metadata. It is not a second system of record. Its target view contract is exactly one table view named `Portfolio`, with visible columns exactly `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, and `Target Date`; optional Scope/Department grouping or filtering is temporary and must be reset or discarded rather than saved as another view.

### Request to execution

```text
Human request
    |
    v
Todo: captured; planning incomplete
    |
    +--> Initiative (planning parent; never executable)
             |
             +--> Direct executable child
             +--> Direct executable child
             +--> Direct executable child
                       |
                       v
              Initiative and child plans accepted
                       |
                       v
                     Ready
```

### Execution to terminal outcome

```text
Ready --> In progress --> Review --> human gate --> Done --> closed as completed
              |            ^
              v            |
           Blocked --------+

Any open non-terminal state --> human cancellation gate
                             --> Cancelled --> closed as not planned

Done or Cancelled (closed) --> human reopen gate --> open + Todo
                                                    --> full reassessment
```

`state:done` and `state:cancelled` are terminal. A state label never closes, reopens, retargets, approves, publishes, or deploys anything automatically. GitHub open/closed state and the terminal label must be verified together after an authorized terminal operation.

`state:todo` and Project `Status: Todo` mean the work is captured but its planning gate is incomplete or being reassessed. `state:ready` and `Status: Ready` are reserved for work whose complete planning gate has passed. The Issue label remains canonical if Project metadata differs.

## Roles and Human Gates

| Role | Responsibility | May not infer |
|---|---|---|
| Human requester/approver | Accept planning, Target Date and retargeting, non-code outcomes, final code merge, cancellation, reopening, and any publication/spend/outreach/scaling decision | That one approval grants a later or broader action |
| CEO | Own strategy/spec decisions and cross-department fan-in; route an exact external operation | Bash or GitHub execution authority |
| CTO | Own technical plans/tasks, dependency graph, fan-in, and every Git/GitHub control-plane operation | Mutating outside what an approved plan, work start, closure, or cancellation decision implies |
| CGO | Own Growth brief, audience/channel strategy, experiments, metrics, and Growth fan-in; route an exact external operation | Publication, spend, outreach, or GitHub execution authority |
| Technology Developer | Execute a bounded engineering package, author tests, perform static review, and return truthful evidence | Bash/project command execution; Git, GitHub, Issue closure/reopen, branch/PR, release, or deployment mutation |
| Social Acquisition Specialist | Produce bounded research, calendar/draft/UTM, funnel, and evidence outputs | GitHub mutation, publication, spend, outreach, or scaling |

## Planning Gate

The initiative and every direct child have their own accountable owner, acceptance/outcome, and Target Date. Before moving any Issue to `state:ready`, a human accepts a plan containing all applicable items:

- [ ] One accountable owner, registered scope code, and department.
- [ ] Clear outcome and acceptance criteria; the initiative remains non-executable.
- [ ] For a feature, an approved spec link under `.ai/specs/org-{feature}/` for company scope or `projects/{project}/.ai/specs/{scope-code}-{feature}/` for ordinary project scope; legacy project `specs/` roots are invalid.
- [ ] Direct parent initiative and no nested executable children.
- [ ] Dependencies, blockers, frozen contracts, allowed writes, and forbidden writes.
- [ ] Validation level and expected evidence, including agent-static checks, README-owned human commands for `V2`/`V3`, required human/CI output, and the human review gate.
- [ ] One `Target Date`: the intended date by which acceptance should be verified and the Issue closed.
- [ ] A branch/no-branch decision using the table below.
- [ ] Closure type: code, non-code, or cancellation, with the corresponding human gate.
- [ ] For Growth, whether the scope ends at planning or separately includes publication/measurement.
- [ ] Confirmation that planning acceptance grants no external-mutation authority.

`Target Date` is not a start date, SLA, deployment date, or automatic state/date transition. LOC is exclusively local and is never provisioned, deployed, or managed by CI/infrastructure; CI/infrastructure manage only DEV and PRD.

### Branch decision

| Deliverable | Durable location | Branch decision | Rule |
|---|---|---|---|
| Code or versioned configuration/documentation | Versioned repository | Branch | Use the canonical `feat`, `fix`, `chore`, `rel`, `hfx`, or `backport` flow. |
| Routine Growth brief, calendar, drafts, UTMs, or report | One central Issue artifact, table, or attachment | No branch | This is the default; one calendar contains all post rows. |
| Durable Growth artifact that is reusable, reviewable, or machine-validated | One versioned Markdown or CSV file in an approved project repository | Usually `chore/{scope-code}-{issue-number}-{shortname}` from `dev` to `dev` | Create a branch only when the file changes; its PR is evidence and does not close the non-code Issue. |
| Decision or evidence recorded only in the central Issue | Issue timeline | No branch | A repository is not created merely to track work. |

If no versioned repository artifact changes, do not create a branch. Planning approval never authorizes branch creation or any Git mutation.

### Approved work start

When the human starts versioned work, the CTO follows the canonical GitFlow runbook before implementation: verify auth/remote and exact local/remote/GitHub source/target SHAs; inspect existing refs and all PR states; create each planned central/child route from its verified SHA; add the exact empty kickoff only when head would otherwise equal PR base; push; open immediate draft PRs; link them; and read back receipts. The work-start decision authorizes the kickoff without a second commit prompt, but the commit contains no product change and must use `chore(gitflow): initialize <SCOPE-NUMBER> <route> coordination`.

The CTO marks child PRs ready only after evidence/dependencies pass. A release/hotfix merge to `main` is followed by a CTO-created deterministic draft reconciliation PR from the resulting merged-`main` SHA to `dev`; it is readied/merged before central final unless a human exception is recorded. Dormant `.github` release-process automation owns no step and must not be activated until separately tracked correction.

## Target Date Audit Order

Initial scheduling (unset to a date) and every retarget use the same strict order:

1. A human explicitly approves the exact `YYYY-MM-DD` value and rationale.
2. Prepare the Target Date decision comment from the template below. It states the previous value, approved value, rationale, dependency/scope impact, and approver.
3. Under the approved scheduling decision, the CTO posts that comment to the central Issue **before** editing the Project item. Verify the exact comment with the fixed Issue receipt and record its URL; if the comment or receipt fails, stop and do not change the date.
4. Under that same approved decision, edit only the `Target Date` DATE field for that Issue's confirmed Project item; do not request a second authorization or per-command confirmation.
5. Read the item back and verify the exact Issue URL, item ID, field ID, and `YYYY-MM-DD` value. Verify separately that the Issue retained its prior lifecycle/open state. Record a secret-free receipt.
6. If the date edit or verification fails, leave the audit comment intact, record the failed/partial result, and obtain a new human decision before any repair. Never silently retry, clear, or substitute a date.

No state transition follows from a Target Date edit. Do not automatically move overdue work, close an Issue, or change the date on cancellation/reopen.

## Working, Review, and Evidence

The owner moves work deliberately through the non-terminal states. A blocker replaces the active state with `state:blocked` and is recorded with impact and the condition for resuming. Leaves return evidence to their leader; they do not post it to GitHub or change state themselves. Fan-in verifies all packages and acceptance criteria before requesting a terminal gate. An initiative remains open until its direct children and initiative outcome are reconciled; as a non-code planning parent, it still needs exact human acceptance before closure.

Agents author acceptance/unit/regression/characterization tests and expected Red/Green intent, but never execute project tests, coverage, builds, compilers, linters/typechecks, apps/servers, Docker service startup, simulators/devices, or Terraform `validate`, `plan`, or `apply`. `V0`/`V1` are agent-static `Read`/`Grep`/`Glob`/diff review. For `V2`/`V3`, the executable repository README owns the exact human command recipe and fresh human/CI output is required for a pass. Missing output remains unverified; the closing human may explicitly waive it only by recording omitted checks and residual risk, and that waiver is not a pass.

### Evidence comment template

```markdown
## Review evidence

- Work ID: <SCOPE-NUMBER>
- Outcome reviewed: <acceptance criterion or deliverable>
- Evidence: <PR/link/artifact/receipt supplied for review>
- Validation: <V0/V1 agent-static findings, or V2/V3 README commands plus attributed human/CI results; coverage when supplied>
- Dependencies/blockers: <resolved, open, or none>
- External mutations performed by this package: none
- Reviewer decision requested: <accept / changes required>
```

### Target Date decision comment template

```markdown
## Target Date decision

- Previous Target Date: <unset or YYYY-MM-DD>
- Approved Target Date: <YYYY-MM-DD>
- Rationale: <human scheduling rationale>
- Dependency or scope impact: <impact or none>
- Approved by: <human approver>
- Decision recorded before Project item edit: yes
```

### Terminal decision comment template

```markdown
## Terminal decision

- Requested outcome: <done or cancelled>
- Acceptance/evidence reviewed: <summary and links>
- Code closure path: <final PR + approved close reference / repair after merge verification / not applicable>
- Cancellation rationale: <required for cancelled / not applicable>
- Human decision: <approved or rejected>
- Approved by: <human approver>
- Approved operation: <close as completed or close as not planned>
```

### Reopen decision comment template

```markdown
## Reopen decision

- Terminal state being reopened: <done or cancelled>
- Reason and new information: <rationale>
- Human decision: approved
- Approved by: <human approver>
- Required next state: todo
- Reassessment required: scope, acceptance, dependencies, validation/evidence, branch decision, and Target Date
```

Comments are technical records and remain English-only. Posting any template is an external mutation and must follow the narrow CTO-only GitHub procedure.

## Closure Decision Table

| Outcome | Required evidence and human gate | Ordered terminal result |
|---|---|---|
| Non-code done | Human explicitly accepts the reviewed outcome | Record acceptance; set `state:done`; close as completed; verify closed + done. |
| Code done | Human requests completed-code closure; the central final PR carries `work:final` and the approved close reference to the same child | Attempt ordinary child/reconciliation merges before corresponding authorized `--admin`, central last; verify Issue/Project terminal receipts; only then clean merged branches. If the close reference failed, use only an explicitly authorized repair after merge verification. |
| Cancelled | Human records why work will not proceed plus every abandoned PR and each branch's preserve/delete disposition | Close PRs without merge; apply exact branch dispositions; set `state:cancelled`; close as not planned; sync/verify Project `Cancelled`. |
| Reopened | Human explicitly approves reopen and the reviewed reassessment comment | Reopen with that comment; set `state:todo`; verify open + Todo; complete the full planning reassessment before Ready. |

Evidence, validation, a passing check, planning acceptance, or an agent recommendation never closes or reopens an Issue. Intermediate PRs use a non-closing `Arzov/arz-org#<number>` reference. Only the human-approved final code PR may carry the approved closing reference.

## Examples

### Code change

1. A human requests a Streeling authentication repair. The initiative captures the outcome; direct child `STG-143` owns the executable change.
2. Planning records owner `TCH`, acceptance, dependency and validation evidence, an approved Target Date, and branch decision `fix/stg-143-refresh-token-race` because a versioned artifact changes.
3. The Developer works only inside the delegated paths, authors tests first where feasible, and returns static findings plus any human/CI-supplied validation and clean coverage evidence; the Developer runs no project commands and performs no external mutation.
4. The child PR references `Arzov/arz-org#143` without closing. Its paired central PR alone carries `work:final` and the approved close reference. A human requests completed-code closure after review.
5. The CTO attempts the ordinary child merge before any corresponding authorized `--admin`, verifies it, then readies/merges the central PR last. The receipt verifies the central merge, `state:done`, closed-as-completed, and Project `Done`; only then are merged temporary branches cleaned. A repair close is allowed only after merge verification and separate exact human authorization.

### Routine Growth plan — planning only

1. One campaign initiative has a small set of direct children: brief/metrics, audience evidence, calendar/drafts/UTMs, and human plan review.
2. The calendar is one table in the central Issue body or comments, or one Issue attachment, with one row per planned post—not one Issue per post. No versioned artifact changes, so every child records **no branch**. If the calendar later becomes a durable artifact, use one versioned Markdown or CSV file in an approved project repository and reassess the branch decision.
3. The Social Acquisition Specialist supplies research and draft evidence to the CGO. Nothing is published and no outreach or spend occurs.
4. A human accepts the reviewed plan. The non-code children and then the initiative may close as completed after their acceptance evidence is recorded. This acceptance does not authorize publication, measurement, spend, outreach, or scaling.

### Optional publication and measurement

If the approved outcome includes execution beyond planning, add only the necessary direct publication and/or measurement children. Keep them open until a human separately authorizes the exact publication/spend/outreach action and later supplies the applicable publication or measurement evidence. Planning acceptance cannot satisfy either gate. Agents do not publish, spend, contact people, scale a campaign, or claim external results.

## Cancellation and Reopening

Cancellation means the work will not proceed; it is not a substitute for “done.” The human record enumerates every abandoned open PR and gives each unmerged temporary branch a `preserve` or `delete` disposition. The CTO closes each PR without merge, verifies closed/unmerged state and branch SHAs, and applies only the exact recorded branch deletions; preserved branches remain. Then transition to `state:cancelled`, close as **not planned**, sync Project `Cancelled`, and verify receipts. Do not automatically clear or retarget the Target Date.

Reopening is never automatic. After a human approves the reviewed reassessment comment, use that comment in the separately authorized reopen operation, then replace the terminal state with `state:todo` under another separately authorized operation. Verify that the Issue is open with exactly the Todo state. Before returning to Ready, complete the reassessment of outcome and acceptance criteria, owner, direct-child structure, dependencies/blockers, frozen contracts, validation/evidence, branch/no-branch decision, human gates, and Target Date. Any retarget then follows the Target Date audit order above.

## Operator Planning Record

Use this compact record to request human planning acceptance; it is not an execution command:

```markdown
## Planning record

- Initiative outcome: <outcome>
- Direct child: <type and bounded deliverable>
- Owner / scope / department: <owner> / <ORG|ARZ|STG> / <ORG|TCH|GRW>
- Acceptance: <verifiable criteria>
- Dependencies and blockers: <list or none>
- Validation and evidence: <level, checks, artifacts>
- Target Date: <YYYY-MM-DD, rationale, impact, and approver>
- Branch decision: <branch + reason / no branch + reason>
- Human gates: <planning, closure, and any publication/spend/outreach gates>
- External-mutation authorization: none
```

For exact command gates and receipts, use the [GitHub CLI overview](github-cli.md) and the [`Arzov Work` operator guide with its historical non-executed creation preview](github-project-preview.md). Neither document grants authority.
