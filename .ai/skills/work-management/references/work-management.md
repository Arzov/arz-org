# Canonical Work Management

Arzov uses two flows for every department: Planning and Implementation. Central `Arzov/arz-org` Issues are canonical; the private `Arzov Work` Project is a non-canonical portfolio index.

| Owner | Canonical file |
|---|---|
| Identity, labels, fields | `.ai/skills/core/references/work-tracking.md` |
| Delegation envelopes | `.ai/skills/core/references/delegation-contract.md` |
| Specification-Driven Delivery | `.ai/skills/sdd/SKILL.md` |
| GitFlow | `.ai/skills/technology/references/gitflow-guide.md` |
| GitHub operations | `.ai/skills/github-operations/SKILL.md` |

## Records

| Record | Rule |
|---|---|
| Operational work | One central Issue in `Arzov/arz-org`; English, concise, observable |
| Project index | Add every Issue to `Arzov Work`; Issue wins every conflict |
| Issue model | Every Issue is standalone; parent, child, sub-Issue, and initiative hierarchy are forbidden |
| Internal decomposition | Keep multiple steps or deliverables for one outcome as a Markdown task checklist in that Issue |
| Separate outcomes | Create separate standalone Issues and express ordering through dependencies, never hierarchy |
| Spec/artifact/PR/test | Supporting contract or evidence; never a second lifecycle record |

## I. Planning

1. **Request** — the user asks the CEO for an outcome, change, decision, campaign, fix, chore, or other work.
2. **Investigation** — the CEO reads current context directly or delegates bounded read-only investigation. Investigation creates no implementation.
3. **Clarification** — if scope, outcome, constraints, owner, or acceptance is unclear → ask one grouped set of plain-English questions; label unresolved assumptions.
4. **Draft** — the CEO prepares a simple-English Issue plan and applies the decision filter. No branch or implementation starts.
5. **Human decision** — approve, request changes, reject, or capture incomplete work.
6. **Materialize** — an authorized agent creates the Issue, adds it to `Arzov Work`, sets metadata, and reads it back.

| Planning result | Initial state |
|---|---|
| Complete and human-approved | `state:ready` / Project `Ready` |
| Capture requested but planning incomplete | `state:todo` / Project `Todo` |
| Rejected | No Issue unless the user requests a decision record |

### Ready Gate

| Field | Requirement |
|---|---|
| Goal and scope | Bounded outcome · inclusions · exclusions |
| Ownership | Accountable CEO · human approver |
| Identity | `ORG`, `ARZ`, or `STG` scope · `ORG`, `TCH`, or `GRW` department |
| Acceptance | Observable `Done when` criteria |
| Dependencies | IDs and evidence, or `none` |
| Work checklist | Required when the outcome contains multiple steps or deliverables; kept inside the Issue |
| Delivery | Main approach · deliverables · repository artifact or `no branch` |
| Evidence | Criterion → required technical or non-technical proof |
| Human gates | Planning · review · closure · exact external actions when applicable |
| Priority | `P0`–`P3`; default proposal `P2` when the user supplies no stronger signal |
| Target Date | Optional; required only for time-bound work; human-approved when set or changed |

### Simple Issue Body

```markdown
# Goal

What should change, who benefits, and why it matters.

# Requirements

- Requirement one

# Done when

- [ ] Observable result one

# Scope

Included:
- ...

Not included:
- ...

# Plan

- Main approach:
- Deliverables:
- Dependencies or blockers:
- Repository artifact: <path, or no branch>

# Work checklist

- [ ] Step or deliverable one

# Ownership

- Accountable agent: CEO (`org-ceo`)
- Human approver: <name>
- Scope: <ORG | ARZ | STG>
- Department: <ORG | TCH | GRW>
- Priority: <P0 | P1 | P2 | P3>
- Target Date: <YYYY-MM-DD, or none>

# Evidence

- <criterion> -> <required evidence>

# Links

- Specification or artifact: <link, or none>
```

- Issue title = concise outcome, no ID/type/scope/department prefix.
- Visible ID = `{SCOPE_CODE}-{GitHub issue number}` after creation.
- Every new Issue uses `work:standalone`. Never create or recommend parent/child links or GitHub sub-Issues.
- Use the work checklist for several steps within one outcome. Create another standalone Issue only for a distinct outcome; link dependencies without creating hierarchy.
- Issues and operational comments use simple English.

## II. Implementation

1. **Request** — the user asks to execute a `Ready` Issue. New or materially changed work returns to Planning.
2. **Delegate** — the CEO decides what to execute directly and what bounded nodes to send to `org-worker`; unsupported functions remain with the CEO or a named human.
3. **Pre-execution** — the CEO verifies current state, dependencies, branch decision, evidence contract, and envelopes. Versioned work materializes its GitFlow branch/draft PR before implementation.
4. **Execute** — the CEO models a DAG and dispatches independent path-disjoint ready packages concurrently. The CEO and workers use runtime-exposed tools inside approved boundaries.
5. **Review** — the CEO performs fan-in and requests explicit human review.
6. **Revise** — requested changes return to execution; a material scope/acceptance/dependency change returns to Planning; a blocker uses `state:blocked`.
7. **Close** — after human acceptance, an authorized agent reconciles the Issue and Project, completes approved merges, verifies receipts, and removes eligible temporary branches locally/remotely.

## Branch Decision

| Deliverable | Decision |
|---|---|
| Code, versioned configuration, versioned documentation, durable versioned artifact | Canonical branch and immediate draft PR at approved work start |
| Issue body, comment, attachment, meeting/review, non-versioned external result | `no branch` |

- Planning never creates a branch.
- `main` and `dev` are permanent and never cleanup targets.
- Exact routes, bases, targets, merge order, and cleanup: GitFlow guide.

## Technology Pre-Execution and TDD

1. CEO maps every executable acceptance criterion to a behavior test.
2. CEO writes executable acceptance/regression/characterization tests before production implementation.
   - Purely declarative Terraform/HCL, YAML/JSON manifests, declarative SQL, policy, and configuration are excluded from separate executable-test authoring; use applicable static/schema/lint/render/format/validate/dry-run/plan/provider evidence. Embedded imperative code remains test-first.
3. Tests replace databases, networks, cloud APIs, payment gateways, devices, and services with mocks or in-memory fakes.
4. CEO or a delegated worker runs the focused Red command when the runtime permits it.
5. Production packages freeze CEO-owned test paths; a test-contract defect returns to CEO replanning.
6. CEO or worker implements the smallest Green change, runs applicable tests/build/compile by default, and refactors only after Green evidence; if the user says not to run, report required evidence as missing.
7. Mocked evidence never claims the real integration guarantee it replaces.

## Lifecycle

```text
todo -> ready -> in-progress -> review -> done
                   |             |
                   v             v
                blocked <---- changes required
```

| State | Meaning |
|---|---|
| `state:todo` | Captured; planning incomplete or materially reassessed |
| `state:ready` | Planning approved; dependencies permit start |
| `state:in-progress` | Approved execution underway |
| `state:blocked` | Named blocker, owner, impact, and resume condition recorded |
| `state:review` | Evidence awaits CEO/human review |
| `state:done` | Human-accepted completion; Issue closed as completed |
| `state:cancelled` | Human-approved cancellation; Issue closed as not planned |

- No automatic state/date transition.
- Open Issues use non-terminal states; closed Issues use exactly `done` or `cancelled`.
- Reopen requires explicit human approval, returns to `todo`, and reassesses the complete plan.

## Evidence and Human Gates

| Gate | Requirement |
|---|---|
| Fan-in | CEO maps every criterion to current evidence and reports gaps truthfully |
| `V0`/`V1` | Static evidence |
| `V2`/`V3` | Fresh agent-, human-, or CI-executed output for the reported code |
| Missing evidence | Remains unverified; waiver records omitted checks and residual risk, never a pass |
| Non-code closure | Declared human explicitly accepts the deliverable |
| Code closure | Declared human explicitly requests completed-code closure after fan-in |
| Cancellation | Human supplies rationale, partial-artifact disposition, and each open PR/branch disposition |
| Publication/deployment/spend/outreach | Exact action authorized separately in the envelope; planning/review never implies it |

## Tool and Mutation Authority

- The CEO owns decisions and fan-in; this does not create a second tool-permission system.
- Any agent may execute file, shell, Git, GitHub, validation, infrastructure, publication, or service operations when its approved envelope states the exact mutation and the runtime/provider permits it.
- Clear bounded operations covered by the approved decision proceed without per-command confirmation.
- Irreversible, credential-exposing, ambiguous, or wide-blast operations require a warning and exact human confirmation.
- Every mutation receives a read-only receipt where the provider supports one.
- Never print or persist secrets unnecessarily; provider denial is a provider limitation, not an Arzov prohibition.

## Closure

### Non-Code

1. CEO maps evidence to `Done when`;
2. human accepts or requests changes;
3. authorized agent records acceptance, sets `state:done`, closes completed, syncs Project `Done`, and verifies.

### Code

1. fan-in, tests/checks, PR identity, current head, dependencies, and human review are assessed;
2. human requests completed-code closure;
3. authorized agent merges in dependency order, central final last where applicable;
4. reconcile Issue `state:done`, closed-completed, and Project `Done`;
5. only after terminal receipts, delete eligible merged temporary branches remotely and locally.

- `gh pr merge --admin` remains a permitted protected-branch path when GitHub grants it; it never overrides a real conflict, stale head, or unaccepted failing check.
- Never fabricate or self-submit a human review.

### Cancellation and Reopen

- Cancellation: explicit human rationale · close abandoned PRs without merge · exact `preserve`/`delete` per unmerged temporary branch · `state:cancelled` · close not planned · Project `Cancelled` · receipts.
- Reopen: explicit human reason · open Issue · `state:todo` · Project `Todo` · full planning reassessment before `Ready`.

## Growth and External Execution

- Research, strategy, drafts, calendars, UTMs, budgets, and measurement plans are deliverables only.
- Publication, scheduling, paid activation, spend, contact/outreach, deployment, and scaling may be executed by any agent/operator only when the exact action, account, content, audience, timing, destination, and amount are authorized in the envelope and the provider permits it.
- Report externally observed results only with attributed evidence; otherwise emit `NOT PERFORMED`.

## User-Directed Governance Changes

Canonical rule: `.ai/skills/core/references/standards.md` → *User-Directed Governance Changes*. A clear request to change policy, permissions, skills, agents, runtime configuration, or canonical information authorizes the bounded edit after the agent warns about concrete risks; only destructive, ambiguous, credential-exposing, irreversible, or wide-blast changes need another confirmation.
