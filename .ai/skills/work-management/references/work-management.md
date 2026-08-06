# Canonical Work-Management Workflow

Arzov's single request-to-closure workflow for code and non-code work.

| Canonical ownership | Detail |
|---|---|
| Records and hierarchy | Canonical Issue, initiative/child levels, artifact roots, Project indexing |
| Human gates | Planning approval, `Target Date`, completion, cancellation, reopen |
| Lifecycle | The seven `state:*` values, their exit gates, and the legal transitions |
| Evidence and fan-in | What leaves submit, what leaders verify, what a waiver is not |
| Role routing | Who plans, who submits evidence, who executes the control plane |

- Role playbooks and specialist procedures link here and retain only their role-specific responsibilities.
- This policy does not authorize Git, GitHub, publication, deployment, spend, outreach, or other external mutation.
- The agent-artifact branch exception is canonical in `.ai/skills/tch-cto-playbook/references/gitflow-guide.md` → *Agent-Artifact Branch Exception*; this file links there and never restates it.
- Exact branch grammar, bases, targets, PR linkage, and control-plane commands are canonical in `.ai/skills/tch-cto-playbook/references/gitflow-guide.md` and `.ai/skills/github-operations/SKILL.md`.

## 1. Records and Hierarchy

- Every operational work item is a canonical Issue in `Arzov/arz-org`.
- The canonical Issue owns scope, accountable owner, lifecycle, hierarchy, dependencies, acceptance, approvals, blockers, evidence, scheduling decisions, and closure history.
- `Arzov/arz-org` is the sole naming exception: it is company/ORG governance despite its `arz-` prefix and never means `Scope=ARZ`.
- Artifact content and evidence live in the canonical Issue body, comments, or attachments, or in an approved versioned project repository.
- Specs, plans, task lists, branches, commits, PRs, and tests remain linked evidence or durable artifacts.
- Specs, plans, task lists, branches, commits, PRs, and tests never become a second lifecycle record.
- Identity, labels, and Project field definitions remain indexed in `.ai/skills/core/references/work-tracking.md`.

### Hierarchy

| Level | Rule |
|---|---|
| Initiative | At most one non-executable initiative level, carrying direct executable child Issues |
| Initiative | Never nested inside another initiative |
| Executable child | Never has children of its own |
| Executable child | Belongs to exactly one initiative and one registered scope |

### SDD Artifact Roots

```text
.ai/specs/org-{feature}/                              # company work
projects/{project}/.ai/specs/{scope-code}-{feature}/  # ordinary project work
.ai/specs/history/                                    # company history
projects/{project}/.ai/specs/history/                 # optional project history
```

- SDD artifacts use only the applicable `.ai/specs/` root above.
- Legacy `projects/{project}/specs/` directories must not exist.

### Project Indexing

- Every central operational Issue must be indexed in exactly one private organization Project, `Arzov Work`.
- Create the canonical Issue first, then add that Issue to the Project.
- Project indexing is mandatory planning/portfolio metadata only and never changes lifecycle.
- The Project's native `Status` mirrors the Issue `state:*` for viewing.
- if the Project `Status` and the Issue `state:*` label conflict → the Issue label stays canonical and wins.
- The Project's fields, its single `Portfolio` view, and that view's columns are defined once in `.ai/skills/core/references/work-tracking.md`.

## 2. Request Intake and Planning Gate

A request to create work starts planning; it does not itself authorize Issue or Project mutation.

The accountable leader first classifies the request:

1. **Outcome** — the user-visible or operational result and its mission/decision-filter fit.
2. **Shape** — default to grouping, resolved by the matrix below.
3. **Work kind** — code/versioned artifact, or non-code deliverable.
4. **Owning context** — registered scope, ordinary project when applicable, department, accountable human owner, and participating leader.

| Shape condition | Required plan |
|---|---|
| An existing initiative already fits the new work | Add the new items as its direct executable children |
| No existing initiative fits | Create one to act as the milestone/parent, with the new items as its direct executable children |
| The work is genuinely particular and does not foreseeably accompany other children | A minimal initiative with exactly one direct executable child |
| Every case | Never a bare executable Issue without an initiative link, since every child belongs to one initiative |

Before a child may enter `state:ready`, its canonical Issue must state:

| Planning field | Required decision |
|---|---|
| Outcome and scope | Bounded result, in-scope work, and explicit exclusions. |
| Owner | One accountable human owner and the responsible department. |
| Scope and hierarchy | Registered `ORG`, `ARZ`, or `STG` scope, initiative link, and direct-child status. |
| Acceptance | Observable criteria and the human who can accept them. |
| Dependencies | Predecessors, supplied completion evidence, and unresolved blockers. |
| Validation and evidence | Required `V0`–`V3` level or non-technical review, agent-static checks, executable repository README command references for `V2`/`V3`, required human/CI output, artifact locations, and evidence format. |
| Human gates | Planning, claim/brand/legal/privacy, merge, publication, spend, outreach, measurement, or other approvals that apply. |
| Repository/branch decision | Exact versioned artifact and GitFlow route, or `no branch` with artifact location and rationale. |
| Target Date | Exact completion-planning date and approving human. The planner always proposes one; the Issue never reaches `state:ready` without it. |
| Priority | One proposed `priority:*` label (`P0`–`P3`) plus the matching Project `Priority` field. The planner always proposes a priority; the human confirms or adjusts it. |
| Mutation boundary | Allowed local writes and explicit external actions that remain prohibited or separately authorized. |

- Planning approval is a deliberate human decision recorded in the Issue.
- if ownership, acceptance, dependencies, evidence requirements, branch decision, human gates, or scheduling is missing → the captured item stays in `state:todo`.
- Only the complete approved planning gate permits `state:ready`.
- Planning materializes exclusively as GitHub Issues indexed in `Arzov Work`, carrying their proposed Priority and Target Date.
- Planning never creates branches, commits, or PRs; those exist only once work on a specific Issue actually starts (§4a).
- Once the human approves the plan, the accountable operator creates the planned Issues and Project items without a further per-command confirmation.

## 3. Target Date

`Target Date` is one Project field of type `DATE`. It is the intended date by which the individual Issue's acceptance should be verified and the Issue closed.

| `Target Date` is not | Consequence |
|---|---|
| A start date | It never schedules or triggers the start of work |
| An SLA | It never creates a delivery obligation |
| A release/deployment date | Reaching, missing, or changing it never releases or deploys |
| A publication date | Reaching, missing, or changing it never publishes |
| An automatic lifecycle trigger | Reaching, missing, or changing it never changes state, closes work, or escalates automatically |

- Setting or changing a Target Date is a human-approved scheduling decision.
- Record the new date and its rationale in the Issue timeline.
- Update the Project field in the same step; no separate pre-comment ceremony is required.
- Project metadata never replaces that timeline record.

## 4. Repository and Branch Decision

- Create a branch only when the executable child changes an artifact in a versioned repository.
- Code, versioned configuration, versioned documentation, and justified durable Growth artifacts use the canonical repository-role GitFlow contract.
- All other work uses `no branch`.
- The agent-artifact exception overrides Issue and branch creation for qualifying agent-system changes: use the branch that is already checked out and do not create a branch solely for that change — `gitflow-guide.md` → *Agent-Artifact Branch Exception* owns the complete definition.

| Repository role | Permanent branches | Temporary route |
|---|---|---|
| Central — `Arzov/arz-org` | `main` only | `{scope-code}/{central-issue-number}-{shortname}` from `main` to `main` |
| Child/project | `main` and `dev` | `feat`, `fix`, `chore`, `rel`, `hfx`, and `backport` routes |

- Planning artifacts and operator context for `Arzov Work` Issues/tasks use `main`.
- GitHub Issue/Project operations are not technically branch-bound and still require separately authorized mutations.
- Exact grammar, bases, targets, and PR linkage: `.ai/skills/tch-cto-playbook/references/gitflow-guide.md`.

### Paired Branches

- A child/project executable artifact requires paired branches for the same central child: the central route and the applicable child GitFlow route.
- For cross-repository code work, the central branch is an Issue-scoped coordinator.
- Every planned route opens an immediate draft PR at work start.
- if a branch head would otherwise equal its PR base → the CTO may create the one empty kickoff authorized by that work-start decision, with exact subject `chore(gitflow): initialize <SCOPE-NUMBER> <route> coordination` and no product change.
- The central coordinator retains only that kickoff when it has no central artifact.
- The central PR is marked ready and merged only after every recorded participating child and required reconciliation PR has merged to its planned target.
- Central-only versioned work has only the central branch.
- Paired branches never authorize a submodule-pointer change.
- A submodule-pointer change requires a distinct approved scope.

### Environments

- Environments are exactly LOC, DEV, and PRD.
- LOC is local execution only and is never provisioned, deployed, or managed by CI/infrastructure.
- CI/infrastructure manages only DEV and PRD.

### Growth Artifacts

- Routine Growth plans default to one artifact or table in the central Issue body, comments, or attachments, with all calendar post rows kept together, and use `no branch`.
- if the per-piece exception in §8 applies → each piece Issue instead holds its own specification and still records `no branch`.
- if durability beyond the Issue is required → use one versioned Markdown or CSV file in an approved project repository.
- A Growth repository is justified only for durable, reusable, reviewable, or machine-validated artifacts.
- A versioned Growth plan in a child/project repository normally uses paired central `{scope-code}/{central-issue-number}-{shortname}` from `main` to `main` and child `chore/{scope-code}-{central-issue-number}-{shortname}` from `dev` to `dev`.
- A Growth-plan PR is evidence and does not close a non-code Issue.

### No-Branch Work

- No-branch work still requires durable, reviewable evidence.
- Planning approval never creates a branch.
- Reopening never creates or reuses a branch automatically.
- Reopening reassesses branch need and current base.

### 4a. Work Start

When the human decides to work on an Issue (the transition to `state:in-progress`), the first step is to materialize its approved branch decision before any implementation:

1. the CTO verifies auth, repository/remote identity, a clean worktree, and exact equality of each local permanent source/target SHA with its fetched remote and GitHub SHA;
2. the CTO checks every local/remote temporary ref and all matching PR states, failing closed on duplicates, drift, conflicting ancestry, or route/linkage mismatch;
3. create or idempotently recover the central branch `{scope-code}/{central-issue-number}-{shortname}` from verified `main` and every planned child/project branch from its verified GitFlow source;
4. only when a branch head would equal its PR base, create the deterministic empty kickoff defined above; the approved work start authorizes this narrow commit without a second commit prompt;
5. push without force, open a **draft PR** for each branch toward its planned target (child PRs with the non-closing central reference; the central coordinator PR with `work:final` and the approved closing reference), and verify ref/PR receipts; and
6. record branch/PR links and receipts in the Issue timeline.

- Draft PRs give immediate visibility without risking accidental merge.
- A draft PR is marked ready only when evidence and dependencies are complete.
- Release/hotfix reconciliation is a planned conditional route that materializes only after its predecessor supplies the resulting merged-`main` SHA.
- Merge order is child PRs first, CTO-created reconciliation PRs next, and the central coordinator last.
- Exact commands, idempotency rules, and receipts are canonical in the GitFlow guide and `github-operations`.
- `no branch` work skips this step entirely.

## 5. Lifecycle States

- Each Issue has exactly one lifecycle state.
- State changes are deliberate, human-approved where required, and recorded in the Issue timeline.
- There are no automatic state or date transitions.

| State | Meaning and exit gate |
|---|---|
| `state:todo` | Work is captured, but planning is incomplete or being reassessed. Exit only after the complete planning gate is approved. |
| `state:ready` | Planning is complete and dependencies permit work to start. Execution begins only through an approved owner/delegation path. |
| `state:in-progress` | Approved execution is underway. Move to review with mapped evidence, or to blocked with a named blocker. |
| `state:blocked` | Progress cannot continue. Record blocker, owner, impact, and next review; resume deliberately to the appropriate active state. |
| `state:review` | Acceptance and validation evidence await leader fan-in and required human decisions. Missing or failed evidence returns to active work or blocked. |
| `state:done` | Terminal completed state. Acceptance and the applicable human closure gate have passed, and the Issue is closed as completed. |
| `state:cancelled` | Terminal not-planned state. The Issue is closed with a human-approved cancellation rationale. |

- Normal flow is `todo → ready → in-progress → review → done`.
- `blocked` temporarily replaces an active state.
- if scope, dependency, acceptance, validation, branch, or scheduling changes materially → return the work to `state:todo` for replanning.
- Cancellation may be proposed from any non-terminal state but requires the terminal procedure in §7.
- Open Issues use only non-terminal states.
- Closed Issues use exactly `state:done` or `state:cancelled`.
- Every transition receipt verifies GitHub open/closed status, the single expected state label, and the timeline evidence.
- Portfolio `Status` may mirror the Issue for views but is not the lifecycle source.

## 6. Evidence and Review

- Leaves and contributors submit evidence.
- Leaves and contributors never infer acceptance.
- Leaves and contributors never mutate lifecycle state.
- Evidence must be truthful.
- Evidence must be linked to the exact child and task IDs.
- Evidence must distinguish observed results from proposals.

### Executable-Validation Boundary

- Agents never execute project coverage, linters/typechecks, applications or servers, Docker service startup, simulators/devices, or Terraform `validate`, `plan`, or `apply`.
- The sole exception is the CTO running a build, compile, or test command directly, gated on the human's real-time approval of that exact invocation via the interactive Bash prompt — `.ai/skills/core/references/standards.md` → *Agent Executable-Validation Boundary*.
- That exception never extends to any other agent.
- Agents perform static `Read`/`Grep`/`Glob` and available non-executable diff review only.
- For executable behavior, agents still author tests first where feasible and state expected Red/Green intent.
- A human runs the exact commands owned by the executable repository README and supplies the outputs.

### Fan-In

At `state:review`, the accountable leader performs fan-in:

1. confirm scope, dependencies, allowed paths, and frozen contracts;
2. map each acceptance criterion to current evidence;
3. verify the required validation or review level and truthful skipped-check reasons;
4. identify unresolved blockers, external gates, and artifact/PR status;
5. request an explicit human decision from the declared approver; and
6. keep the Issue open when evidence is missing, conflicting, stale, or from different work.

- `V0`/`V1` are agent-static.
- `V2`/`V3` pass only with fresh human- or CI-supplied output for the reported code.
- if the required `V2`/`V3` output is absent → the level remains unverified.
- At closure, the declared human approver may explicitly waive missing executable evidence only by naming the omitted checks and accepting the recorded residual risk.
- The waiver is a closure decision, not a passing test, build, lint, coverage, device, Docker, or Terraform result.
- Validation success, coverage, a commit, a PR, a draft, a calendar, a publication plan, or a supplied approval record is evidence only.
- None of those independently means accepted, closed, published, deployed, or measured.

## 7. Human Terminal Gates

### Non-Code Completion

- Non-code work closes only after the declared human approver explicitly accepts the mapped deliverable and evidence.
- An initiative may close only after its direct children have the required terminal outcomes and the initiative outcome itself is accepted.
- An authorized operator records that decision, reconciles `state:done`, closes the Issue as completed, and verifies the terminal receipt.
- Silence, elapsed time, planning approval, a submitted draft, or a leader recommendation is not acceptance.

### Code Completion

Code work closes only through one of these two paths.

**Path 1 — Final merge.** Every precondition must hold before any merge:

| Precondition | Requirement |
|---|---|
| Fan-in | Verifies all participating work |
| Final PR | Exactly one, referencing the same child with `work:final` and the approved closing reference |
| Checks | Fresh human/CI passing evidence, or the closing human explicitly waives named missing checks and records residual risk |
| Human review | Available human-review evidence is assessed |
| Closure request | A human explicitly requests completed-code closure |

- A waiver is not a passing result.
- That closure request is the exact authorization to attempt every participating merge with `gh`.
- `gh pr merge --admin` is the default path for a protected target — authorization and command semantics are canonical in `.ai/skills/github-operations/SKILL.md` → *Completed-code closure*.
- No additional confirmation, PR/Issue comment, or approving review is required merely to authorize the bypass.
- Agents must never fabricate or self-submit an approving review.

The one approval covers this whole sequence; these are not separate approvals:

1. merge child PRs in dependency order;
2. after each release/hotfix merge, capture its resulting merged-`main` SHA and have the CTO create a deterministic **draft** reconciliation PR from that SHA to `dev`;
3. ready and merge every required reconciliation PR;
4. merge the central `work:final` PR last;
5. verify every merge and terminal Issue/Project receipt; and
6. clean merged branches per *Post-closure cleanup*.

**Path 2 — Repair after merge.**

- This path applies only when the qualifying human-approved final merge occurred but closure did not.
- A human explicitly authorizes one repair, only after the merge, child reference, `work:final`, checks, and acceptance are verified.
- The repair records why it was needed and confirms `state:done` plus closed status.

#### Cross-Repository PR Contract

| PR role | Reference | `work:final` | Target |
|---|---|---|---|
| Child feature/fix/chore | Non-closing child reference | Never | Child `dev` |
| Child release/hotfix | Non-closing child reference | Never | Child `main` |
| Reconciliation | Non-closing child reference | Never | Child `dev` |
| Central coordinator | The approved closing reference | Always, and only here | Central `main` |

- The central coordinator PR links the participating child PR/SHA receipts without duplicating the canonical Issue lifecycle or evidence.
- The human-approved merge of the central coordinator PR to central `main` is the final merge above.
- Required post-release/hotfix reconciliation to child `dev` is a CTO-created draft participating PR unless a human-recorded exception applies.
- A central PR is not required for central-only non-code or planning work unless it has a versioned central artifact.
- Empty commits are forbidden except the exact zero-diff kickoff at approved work start.
- None of these branch or PR rules deploys, releases, or promotes code.
- Intermediate PRs use non-closing references.
- `Arzov/arz-org` runs no release-process automation; any future automation may validate only and must never approve, merge, accept, or independently close work.

#### Merge Denial

- if a merge is denied because the authenticated human lacks permission → do not retry, do not work around it, and do not report completion.
- Tell the human plainly that they lack the GitHub permission for that operation and must route it through the ordinary gitflow — get the PR approved, or ask their organization admin or a colleague to review and merge.
- Keep dependent PRs, especially the central final PR, unmerged and keep the Issue open.
- Route the partial receipts to the accountable leader for fan-in/review.
- Name the actual GitHub approval, ruleset/check, or organization-administration blocker and its human owner.
- Independent ready child merges may continue.
- The central PR remains last and blocked until every predecessor has a verified merge receipt.

#### Post-Closure Cleanup

- Retain every temporary branch throughout participating merges.
- Do not use `gh pr merge --delete-branch`.
- Only after the central final merge plus verified Issue closed/`state:done` and Project `Done` receipts may the CTO re-read each merged PR and expected head SHA, then delete all merged child, reconciliation, and central branches on GitHub and in local clones.
- This cleanup is part of the same closure action, not a separate request.
- Never delete permanent branches (`main`, `dev`), changed refs, forks, or unmerged branches outside the exact cancellation exception below.
- A cleanup denial is a specific unresolved cleanup blocker rather than a reason to bypass or hide it.

#### Initiative Cascade

- if a human-approved closure of a direct child leaves an initiative with zero open direct children → that same approval also closes the initiative, reconciling it to `state:done`, syncing its Project item, and recording both closures in one receipt.
- if every direct child ended cancelled → the initiative reconciles to `state:cancelled` instead.
- The cascade does not require a second, separate closure request for the parent.
- if the initiative's own acceptance criterion is exactly "all direct children reach a terminal state" → the last child's approval satisfies it.
- if the initiative has a distinct outcome beyond that, such as an aggregate deliverable only the initiative itself produces → its own Non-Code or Code Completion gate above still applies, the cascade does not substitute for it, and the leader reports that distinction rather than closing silently.

### Cancellation

Cancellation, including "no longer needed," requires a human decision and a rationale covering:

- why the work is no longer planned;
- partial artifacts;
- dependencies and follow-up;
- every abandoned open PR; and
- an explicit `preserve` or `delete` disposition for each unmerged temporary branch.

1. The CTO closes every abandoned PR without merge and verifies it is closed/unmerged.
2. Preserved branches remain, with their local/remote SHAs recorded.
3. An unmerged temporary branch may be deleted only when the cancellation decision enumerates it for deletion and the CTO verifies canonical grammar, unchanged SHA, closed-unmerged PR, and repository identity.
4. After all dispositions, the authorized terminal operation applies only `state:cancelled`, closes the Issue as not planned, syncs Project `Cancelled`, and verifies every receipt.

- Permanent or unlisted branches remain forbidden.
- Cancellation is not completion.
- Cancellation never uses readiness, ordinary merge, or `--admin`.

### Reopen

- Reopening `done` or `cancelled` work requires explicit human approval and a stated reason.
- The authorized operation reopens the Issue, removes the terminal state, returns it to `state:todo`, and verifies the receipt.

Before reopened work can become ready again, reassess and record:

- scope and acceptance;
- owner and dependencies;
- validation and evidence requirements;
- repository and branch need, including the current base;
- human approval gates; and
- `Target Date`, with an approved timeline record before any Project update.

- Prior acceptance and evidence remain historical.
- Prior acceptance and evidence are never silently reused as proof for changed work.

## 8. Growth Path

- A social acquisition initiative uses a small set of direct executable children, typically brief/metric contract, audience evidence, calendar/drafts/UTMs, human review, and optional publication/measurement.
- By default, posts remain rows in the approved calendar rather than separate Issues.

**Per-piece exception.** One Issue per content piece is permitted only when every condition holds:

- each piece is an individually dated deliverable with its own production work;
- the human owner needs date-driven execution tracking rather than a review artifact; and
- the total stays small enough that lifecycle overhead remains below production cost.

- Under this exception, each piece is a direct executable child of an initiative and never a child of another child.
- Under this exception, each piece carries its own `Target Date`.
- if the set grows past roughly a dozen pieces, or pieces are variations scheduled in bulk → revert to calendar rows, because beyond that point the tracking cost exceeds its value.

- Research, plans, calendars, drafts, UTM proposals, and measurement designs are planning artifacts.
- Planning-only Growth work may close as non-code after the human accepts the reviewed plan.
- Publication or measurement children are not required when they are outside scope.
- That closure does not imply publication, spend, outreach, scaling, or observed results.
- Publication, scheduling, paid activation, spend, contact/outreach, and scaling each require separate exact human approval and an authorized operator.
- Publication or measurement work remains open until that operator supplies evidence mapped to its acceptance criteria.
- Growth leaves research and draft only and never perform those actions.

## 9. Roles and Mutation Routing

| Role | Owns |
|---|---|
| Human requester/approver | Approves planning, `Target Date` decisions, terminal decisions, and exact external actions within their authority |
| CEO | Applies the decision filter, approves or routes organizational outcomes, and routes Technology/Growth work to the appropriate leader |
| CTO/CGO | Plan children in their department, own fan-in, verify evidence, and request human decisions |
| Technology and Growth leaves | Execute only bounded envelopes, submit evidence, and report blockers |
| CTO Git/GitHub operator | Every Git and `gh` control-plane operation implied by an approved decision |

- The CTO and CGO do not convert planning approval into execution approval.
- The CTO alone owns all Git/GitHub control-plane execution.
- The CGO routes any authorized GitHub need through the CEO/CTO path.
- Technology leaves author executable tests and static findings but run no project commands; humans or CI supply `V2`/`V3` output.
- Leaves never mutate Git, GitHub, lifecycle, publication, deployment, spend, outreach, or external state.
- Once the human approves the plan or the decision to work on, close, or cancel an Issue, the CTO executes the corresponding Git and `gh` control-plane operations without a per-command confirmation ceremony.
- The CTO follows the GitFlow and `github-operations` runbooks and verifies every mutation with read-only receipts.
- Approved work start includes its narrow deterministic kickoff commit without a second commit prompt.
- Explicit user confirmation remains required for unrelated irreversible or wide-blast operations: repository delete/rename/transfer, force, ruleset replacement, and bulk closures.
- Completed-code closure authorizes its corresponding dependency-ordered `gh pr merge --admin` attempts without that extra confirmation.
- Cancellation authorizes only the enumerated unmerged-branch dispositions without that extra confirmation.
- No automation owns any step.

## 10. Concise Templates

### Planning Record

```text
Work: <central child or proposed—not created>
Outcome / exclusions: <bounded result> / <out of scope>
Scope / department / owner: <ORG|ARZ|STG> / <ORG|TCH|GRW> / <human>
Acceptance / approver: <criteria> / <human>
Dependencies: <IDs and evidence, or none>
Validation and evidence: <V0/V1 agent-static checks, or V2/V3 README commands + required human/CI output; artifact paths>
Human gates: <required approvals>
Repository / branch: <artifact + central route and, for a child/project executable artifact, paired child GitFlow route; or no branch + rationale>
Target Date: <YYYY-MM-DD; approver>
Priority: <P0–P3 proposed; approver>
External mutation: <none or separately authorized exact operation>
```

### Evidence Submission

```text
Work / task IDs: <IDs>
Outcome and exact artifacts: <paths or links>
Acceptance mapping: <criterion → evidence>
Validation/review: <level; agent-static checks; README commands requested; attributed human/CI results or unverified>
Coverage: <human/CI-supplied metrics when required, otherwise not required or missing>
Skipped/missing checks: <check → reason; include residual risk if a closure waiver is requested>
Approvals supplied: <scope, approver, date; never inferred>
Blockers / residual risk: <facts>
External execution: NOT PERFORMED unless independently supplied and cited
```

### Human Decision Record

```text
Decision: <accept | reject | cancel | reopen | retarget>
Work and scope reviewed: <ID and bounded decision>
Evidence reviewed: <links>
Rationale / conditions: <reason and remaining work>
Target Date old → new: <when applicable>
Approver and date: <human; YYYY-MM-DD>
Authorized external operation: <exact operation, or none>
```

## 11. Examples

**Code.** A feature child changes API code, so planning selects central `stg/142-team-invite` from `main` to `main` plus paired child `feat/stg-142-team-invite` from `dev` to `dev`, SDD artifacts, and `V3`. At work start the CTO verifies bases/refs, creates both routes, adds each zero-diff kickoff only if needed, pushes, and opens both PRs as drafts. The child PR cites `Arzov/arz-org#142` without closing and never carries `work:final`; the central coordinator retains only its kickoff when it has no central artifact and alone carries `work:final` plus the approved closing reference. After all child and required reconciliation PRs merge to their planned targets, the central PR is marked ready, links their PR/SHA receipts, and its human-approved merge to central `main` is the closure gate. Only after verified Issue/Project closure are the merged temporary branches deleted.

**Growth.** A planning initiative has direct children for brief/metrics, audience evidence, and calendar/drafts/UTMs. One table in the central Issue contains all calendar post rows, so each child records `no branch`; by default individual posts are rows, not Issues. A production sprint where the owner must know what has to be finished on each date may instead use the §8 per-piece exception, making each dated piece a direct child of the initiative with its own `Target Date`. If the calendar instead requires a durable, reusable, reviewable, or machine-validated Markdown or CSV file in an approved project repository, planning records the versioned artifact and canonical branch route. After explicit human acceptance, the planning children may close as non-code. No publication child means nothing was authorized or published.
