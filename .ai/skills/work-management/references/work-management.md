# Canonical Work Management

Arzov uses Kickoff, Planning, and Implementation. Issues own work/history; `Arzov Work` owns portfolio metadata.

## Tracking Mode — Before Kickoff

| Request | Mode / action |
|---|---|
| Question, conversation, exploratory definition or planning without execution | Conversation · no Issue, Project item, branch, PR, worktree, or automatic Drive task folder |
| Concrete start/create/execute directive | Tracked by default · reuse the applicable open Issue/route; otherwise create central Issue then add it to `Arzov Work` |
| Explicit request not to create an Issue | Untracked · takes precedence over automatic kickoff; create no Issue, replacement Project/draft item, numbered spec, or fabricated work ID; reference an existing Issue only when explicitly in scope |

- Issue, Project, numbered-route, and terminal lifecycle requirements below apply to tracked work. Untracked work retains planning, acceptance/evidence, safety, permission, and external-action gates; no hidden tracking mutation.
- For untracked work, CEO records the bounded objective, allowed paths/actions, dependencies, validation, and approvals in the conversation or authorized non-secret deliverable. Durable external artifacts use `ad-hoc` naming under [Google Drive](../../core/references/google-drive.md); no folder for conversation alone.
- Untracked repository edits use the [detached workspace contract](../../technology/references/gitflow-guide.md#untracked-local-work); no automatic commit, push, PR, or merge. Later route-dependent requests require a separate compatible plan; report Issue-dependent automation limits without creating an Issue against the request.
- The opt-out persists for the stated task across clients; do not reopen tracking merely because the work becomes durable or a different app resumes it. A later explicit tracking request may create/link the record without renumbering prior artifacts silently.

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
| Issue body | Exactly `Objective` plus a Markdown `Tasks` checklist |
| Manual comments | None before closure; one `Resolution` comment when closing or cancelling |
| Project metadata | Add every Issue; owns `Status`, `Scope`, `Department`, `Priority`, `Target Date` |
| Issue model | Every Issue is standalone; parent, child, sub-Issue, and initiative hierarchy are forbidden |
| Internal decomposition | Keep multiple steps or deliverables for one outcome as a Markdown task checklist in that Issue |
| Separate outcomes | Create separate standalone Issues and express ordering through dependencies, never hierarchy |
| Spec/artifact/PR/test | Supporting contract or evidence; never a second lifecycle record |

## I. Planning
1. **Request** — Explicit `start`/`create`/`execute` task wording, including localized equivalents, is task-start intent. `planificar`, `plan`, or `planificación` without one of those explicit directives is conversation-only planning: create no Issue, Project item, branch, PR, or worktree.
2. **Parallelism** — before questions, assess dependencies, repository/path overlap, targets, external state, and safe waves from supplied/current context; unresolved facts become assumptions, not pre-route questions.
3. **Kickoff** — create each minimal Issue and Project item, allocate its isolated central workspace, create/push the central route and known child routes, open PRs, link, and read receipts.
4. **Clarification** — only after kickoff receipts, ask one grouped question set; capture answers in the Issue, README, and branch-owned spec/artifact by concern.
5. **Plan** — investigate, apply the decision filter, finalize acceptance/evidence/packages, and add newly identified child routes inside the task.
6. **Decision** — approve, revise, reject/cancel, or retain incomplete work; task-start already authorizes later implementation once the Planning Gate passes.

- Kickoff defaults: current-project scope, or `ORG` for governance, agent, and skill work · `type:task` · `Medium` · `In Progress` · stable outcome shortname · no Target Date · central-only until a child repository is known. Task-start intent means work has begun; `Backlog` is reserved for captured, not-started work or material replanning.
- Missing detail never blocks kickoff. Provider/auth denial, route collision, credential exposure, or destructive/wide-blast ambiguity still blocks the affected path.

| Planning result | Initial state |
|---|---|
| Complete and human-approved | Project `Todo` |
| Capture requested but planning incomplete | Project `Backlog` |
| Rejected after kickoff | Cancel through the terminal procedure |

### Planning Gate
| Field | Requirement |
|---|---|
| Goal and scope | Bounded outcome · inclusions · exclusions |
| Ownership | Accountable CEO · human approver |
| Identity | `ORG`, `ARZ`, or `STG` scope · department from [catalog](../../core/references/standards.md#departments-and-accountability) |
| Acceptance | Observable `Done when` criteria |
| Dependencies | IDs and evidence, or `none` |
| Work checklist | Required when the outcome contains multiple steps or deliverables; kept inside the Issue |
| Delivery | Central route · known/possible child routes · deliverables |
| Evidence | Criterion → required technical or non-technical proof |
| Human gates | Planning · review · closure · exact external actions when applicable |
| Priority | `Urgent`, `High`, `Medium`, or `Low`; default proposal `Medium` |
| Target Date | Optional; for `type:campaign`, human-approved proposed publication date; otherwise required only for time-bound work as acceptance/closure planning |

### Issue Body

```markdown
## Objective

One concise outcome and why it matters.

## Tasks

- [ ] Concrete deliverable or action
- [ ] Verify the observable outcome
```

- Issue title = concise outcome, no ID/type/scope/department prefix.
- Visible ID = `{SCOPE_CODE}-{GitHub issue number}` after creation.
- Every new Issue is standalone. Never create or recommend parent/child links or GitHub sub-Issues.
- Use the work checklist for several steps within one outcome. Create another standalone Issue only for a distinct outcome; link dependencies without creating hierarchy.
- Issues and operational comments use simple English.
- One `type:*` label owns type; `Arzov Work` owns lifecycle, scope, department, priority, and Target Date. Do not duplicate them in the body.
- Detailed requirements, scope boundaries, dependencies, risks, evidence contracts, and human gates remain in an approved `spec.md`, leader envelope, or provider record when needed. Translate only actionable deliverables and verification into `Tasks`.
- Do not add manual Issue comments during planning, implementation, review, blocking, or reopen. Automatic GitHub timeline events and linked PRs are not manual comments. Record a blocker by updating an applicable unchecked task and lifecycle metadata.

## II. Implementation
1. **Request** — a started task executes after reaching `Todo`; new or materially changed work returns to in-route Planning.
2. **Delegate** — the CEO decides what to execute directly and what bounded nodes to send to `org-worker`; unsupported functions remain with the CEO or a named human.
3. **Execution mode** — use the kickoff parallelism decision; dispatch safe path-disjoint waves automatically and serialize dependency-bound or shared-state packages.
4. **Pre-execution** — verify `Todo`, dependencies, evidence, envelopes, route receipts, and any child routes added during clarification.
5. **Execute** — each repository's ignored `.ai/.worktrees/{SCOPE}-{issue}-{slug}/` or isolated Cloud clone; one writer per route, no central bundle/gitlinks.
6. **Review** — CEO performs serialized fan-in and presents evidence; no separate approving PR review is required.
7. **Revise** — requested changes return to execution; a material scope/acceptance/dependency change returns to `Backlog`; a blocker is recorded in an unchecked Issue task without changing `Status`.
8. **Close** — the human closure request authorizes merges, Issue/Project reconciliation, receipts, and eligible branch/worktree cleanup.

## Route Decision
| Trigger | Route |
|---|---|
| Task-start intent | Central workspace, branch, kickoff, push, and open PR before clarification |
| Known versioned child artifact | Child workspace/branch/PR at kickoff |
| Child artifact discovered later | Add its route during in-task Planning |
| Explicit consultation/review only | No Issue or route |

- GitFlow guide owns routes/bases/targets/cleanup: permanent `main`/`dev` never deleted; unified grammar, independent children merge first, sole completing central PR; normal `dev` closure never implies release.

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
Backlog -> Todo -> In Progress -> Review -> Done
                       ^            |
                       +------------+
```

| Project `Status` | Meaning |
|---|---|
| `Backlog` | Captured; planning incomplete or materially reassessed |
| `Todo` | Planning approved; dependencies permit start |
| `In Progress` | Approved execution underway |
| `Review` | Evidence awaits fan-in or closure decision |
| `Done` | Human-accepted completion; Issue closed as completed |
| `Cancelled` | Human-approved cancellation; Issue closed as not planned |

### Request to Status

| Human request | Agent action | Resulting `Status` |
|---|---|---|
| Conversation-only planning | Discuss and draft a non-durable plan; create no GitHub or Git route | none |
| Start a task | Create worktrees, branches, and PRs | `In Progress` |
| Close a task | Dependency-ordered merges · verified Issue close · terminal receipts · eligible worktrees then branches | `Done`, Issue closed as completed |
| Close a task without admin merge permission | Stop at the denial, keep the routes, and report that an administrator must approve the merge | `Review` |
| Cancel a task | No merges · close PRs unmerged · terminal receipts · disposition worktrees then branches | `Cancelled`, Issue closed as not planned |

- Human owns `Status` transitions; `Todo` marks permitted start. Explicit start from `Backlog` proceeds to `In Progress`; missing `Todo` never blocks kickoff.
- No automatic state/date transition.
- Blocker: unchecked Issue task with owner, impact, resume condition; retain `Status`.
- Open Issues use non-terminal statuses; closed Issues use `Done` or `Cancelled`.
- Reopen requires explicit human approval, returns to `Backlog`, and reassesses the complete plan.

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
3. authorized agent updates task checkboxes, closes completed, adds the single `Resolution` comment, sets Project `Done`, and verifies.

### Code
1. fan-in, tests/checks, PR identity, current head, and dependencies are assessed;
2. human requests completed-code closure;
3. ready legacy drafts; attempt admin merges dependency-first, central last; verify final merge and explicitly close completed if still open (`dev` does not autoclose);
4. update the task checkboxes and add the single `Resolution` comment after the final merge/closure result is known;
5. reconcile Issue closed-completed and Project `Done`;
6. after accepted terminal receipts, owning repos non-force remove eligible worktrees then delete eligible merged branches; preserve dirty/unaccounted artifacts under GitFlow cleanup.

- Attempt `gh pr merge --admin --match-head-commit` across every provider-bypassable review/check rule; conflict, stale/wrong SHA/route, or provider denial blocks.
- Never fabricate or self-submit a human review.

### Cancellation and Reopen

- Cancellation: explicit human rationale · close abandoned PRs without merge · exact `preserve`/`delete` per unmerged temporary branch, workspace, and partial artifact · update tasks · close not planned · one `Resolution — Cancelled` comment · Project `Cancelled` · receipts · eligible workspace disposition before branch deletion.
- Reopen: explicit human reason · open Issue without a manual comment · Project `Backlog` · full Planning reassessment before `Todo`. A later terminal outcome adds a new resolution and preserves the earlier one.

### Resolution Comment

The human closure or cancellation request is the only authorization for a manual Issue comment. Use one concise terminal comment:

```markdown
## Resolution

Brief outcome summary.

### Completed
- Change or deliverable completed.

### Validation
- Command/evidence and result, including omitted checks and residual risk.

### References
- PR, release, artifact, or provider receipt.
```

Use `## Resolution — Cancelled` for cancellation. Never post planning, progress, handoff, review, blocker, evidence-only, or reopen comments before a terminal decision.

## Growth and External Execution

- Research, strategy, drafts, calendars, UTMs, budgets, and measurement plans are deliverables only.
- Publication, scheduling, paid activation, spend, contact/outreach, deployment, and scaling may be executed by any agent/operator only when the exact action, account, content, audience, timing, destination, and amount are authorized in the envelope and the provider permits it.
- Report externally observed results only with attributed evidence; otherwise emit `NOT PERFORMED`.

## User-Directed Governance Changes

Canonical rule: `.ai/skills/core/references/standards.md` → *User-Directed Governance Changes*. A clear request to change policy, permissions, skills, agents, runtime configuration, or canonical information authorizes the bounded edit after the agent warns about concrete risks; only destructive, ambiguous, credential-exposing, irreversible, or wide-blast changes need another confirmation.
