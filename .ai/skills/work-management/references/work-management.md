# Canonical Work-Management Workflow

Arzov's single request-to-closure workflow, code and non-code.

| Owns | Detail |
|---|---|
| Records · hierarchy · Project indexing | Canonical Issue · initiative/child levels · artifact roots |
| Human gates | Planning approval · `Target Date` · completion · cancellation · reopen |
| Lifecycle · evidence · role routing | Seven `state:*` values and their gates · what leaves submit and leaders verify · who executes the control plane |

| Boundary | Rule |
|---|---|
| Role playbooks and specialist procedures | Link here · keep only role-specific responsibilities |
| This policy | Authorizes no Git, GitHub, publication, deployment, spend, outreach, or other external mutation |
| Branch grammar · bases · targets · PR linkage · control-plane commands · agent-artifact exception | Canonical in `.ai/skills/tch-cto-playbook/references/gitflow-guide.md` (→ *Agent-Artifact Branch Exception*) and `.ai/skills/github-operations/SKILL.md` · never restated here |

## 1. Records and Hierarchy

| Subject | Rule |
|---|---|
| Every operational work item | One canonical Issue in `Arzov/arz-org` |
| That Issue owns | Scope · owner · lifecycle · hierarchy · dependencies · acceptance · approvals · blockers · evidence · scheduling · closure history |
| `Arzov/arz-org` | Sole naming exception — company/ORG governance despite its `arz-` prefix, never `Scope=ARZ` |
| Artifact content and evidence | Issue body, comments, attachments, or an approved versioned project repository |
| Specs · plans · task lists · branches · commits · PRs · tests | Linked evidence or durable artifacts · never a second lifecycle record |
| Identity · labels · Project field definitions | `.ai/skills/core/references/work-tracking.md` |
| Initiative | At most one non-executable level, carrying direct executable children · never nested |
| Executable child | No children of its own · exactly one initiative and one registered scope |

### SDD Artifact Roots

```text
.ai/specs/org-{feature}/                              # company work
projects/{project}/.ai/specs/{scope-code}-{feature}/  # ordinary project work
.ai/specs/history/                                    # company history
projects/{project}/.ai/specs/history/                 # optional project history
```

- Use only the applicable root above; legacy `projects/{project}/specs/` must not exist.

### Project Indexing

| Subject | Rule |
|---|---|
| Index | Every central operational Issue, in exactly one private organization Project, `Arzov Work` |
| Order | Canonical Issue first, then add it to the Project |
| Meaning | Mandatory planning/portfolio metadata · never changes lifecycle |
| Native `Status` | Mirrors `state:*` for viewing · on conflict the Issue label stays canonical and wins |
| Fields · the single `Portfolio` view · its columns | `.ai/skills/core/references/work-tracking.md` |

## 2. Request Intake and Planning Gate

A request to create work starts planning; it never itself authorizes Issue or Project mutation. The accountable leader classifies first:

| Classification | Decide |
|---|---|
| Outcome | User-visible or operational result · mission/decision-filter fit |
| Shape | Default to grouping · resolved by the matrix below |
| Work kind | Code/versioned artifact, or non-code deliverable |
| Owning context | Registered scope · ordinary project when applicable · department · accountable human owner · participating leader |

| Shape condition | Required plan |
|---|---|
| An existing initiative fits | New items become its direct executable children |
| None fits | Create one as milestone/parent, new items as its direct executable children |
| Genuinely particular work that will not foreseeably accompany other children | A minimal initiative with exactly one direct executable child |
| Every case | Never a bare executable Issue without an initiative link |

Before a child may enter `state:ready`, its Issue must state:

| Planning field | Required decision |
|---|---|
| Outcome and scope | Bounded result · in-scope work · explicit exclusions |
| Owner | One accountable human · responsible department |
| Scope and hierarchy | Registered `ORG`, `ARZ`, or `STG` · initiative link · direct-child status |
| Acceptance | Observable criteria · the human who can accept them |
| Dependencies | Predecessors · supplied completion evidence · unresolved blockers |
| Validation and evidence | Required `V0`–`V3` or non-technical review · agent-static checks · executable repository README command references and required human/CI output for `V2`/`V3` · artifact locations · evidence format |
| Human gates | Planning, claim/brand/legal/privacy, merge, publication, spend, outreach, measurement, or other applicable approvals |
| Repository/branch decision | Exact versioned artifact and GitFlow route, or `no branch` with artifact location and rationale |
| `Target Date` | Exact completion-planning date · approving human · planner always proposes one · never `state:ready` without it |
| Priority | One proposed `priority:*` label (`P0`–`P3`) · matching Project `Priority` · planner proposes, human confirms |
| Mutation boundary | Allowed local writes · external actions still prohibited or separately authorized |

| Gate rule | Detail |
|---|---|
| Approval | A deliberate human decision recorded in the Issue · only the complete approved gate permits `state:ready` |
| if ownership, acceptance, dependencies, evidence requirements, branch decision, human gates, or scheduling is missing | Stays `state:todo` |
| Materialization | Exclusively GitHub Issues indexed in `Arzov Work`, carrying their proposed Priority and `Target Date` |
| Branches · commits · PRs | Never created by planning · they exist only once work on a specific Issue starts (§4a) |
| After approval | The accountable operator creates the planned Issues and Project items with no further per-command confirmation |

## 3. Target Date

One Project field of type `DATE`: the intended date by which that Issue's acceptance is verified and the Issue closed.

| `Target Date` is not | Consequence |
|---|---|
| A start date · an SLA | Never schedules or triggers work start · never creates a delivery obligation |
| A release, deployment, or publication date · an automatic lifecycle trigger | Reaching, missing, or changing it never releases, deploys, publishes, changes state, closes work, or escalates |

- Setting or changing one is a human-approved scheduling decision; record date and rationale in the Issue timeline.
- Update the Project field in the same step, no separate pre-comment ceremony; Project metadata never replaces that timeline record.

## 4. Repository and Branch Decision

| Condition | Route |
|---|---|
| The executable child changes an artifact in a versioned repository | Create a branch |
| Code · versioned configuration · versioned documentation · justified durable Growth artifacts | Canonical repository-role GitFlow contract |
| All other work | `no branch` |
| Qualifying agent-system change | The agent-artifact exception overrides Issue and branch creation: use the branch already checked out, create none — `gitflow-guide.md` → *Agent-Artifact Branch Exception* owns the definition |

| Repository role | Permanent branches | Temporary route |
|---|---|---|
| Central — `Arzov/arz-org` | `main` only | `{scope-code}/{central-issue-number}-{shortname}` from `main` to `main` |
| Child/project | `main` and `dev` | `feat`, `fix`, `chore`, `rel`, `hfx`, and `backport` routes |

- Planning artifacts and operator context for `Arzov Work` Issues/tasks use `main`.
- GitHub Issue/Project operations are not technically branch-bound and still require separately authorized mutations.
- Exact grammar, bases, targets, and PR linkage: `.ai/skills/tch-cto-playbook/references/gitflow-guide.md`.

### Paired Branches

| Subject | Rule |
|---|---|
| A child/project executable artifact | Paired branches for the same central child: the central route plus the applicable child GitFlow route |
| The central branch, cross-repository work | An Issue-scoped coordinator · retains only the kickoff when it has no central artifact |
| Every planned route | Immediate draft PR at work start |
| if a branch head would otherwise equal its PR base | The CTO may create the one empty kickoff that work-start decision authorizes, exact subject `chore(gitflow): initialize <SCOPE-NUMBER> <route> coordination`, no product change · every other empty commit is forbidden |
| The central PR | Ready and merged only after every recorded participating child and required reconciliation PR merged to its planned target |
| Central-only versioned work | Central branch only |
| Paired branches | Never authorize a submodule-pointer change · that needs a distinct approved scope |

### Environments

- Exactly LOC, DEV, and PRD: LOC is local execution only, never provisioned, deployed, or managed by CI/infrastructure; CI/infrastructure manages only DEV and PRD.

### No-Branch Work

- Still requires durable, reviewable evidence.
- Planning approval never creates a branch; reopening never creates or reuses one automatically and instead reassesses branch need and current base.

### 4a. Work Start

At the human decision to work on an Issue (transition to `state:in-progress`), materialize the approved branch decision before any implementation.

| Subject | Rule |
|---|---|
| Steps · commands · idempotency · receipts | `gitflow-guide.md` → *CTO Control-Plane Runbook* steps 1–4 and `github-operations`: preflight, ref/PR gate, branch creation from the verified source, kickoff, push, draft PRs, `work:final` placement, Issue-timeline linkage record |
| Draft PRs | Immediate visibility without risking accidental merge · ready only when evidence and dependencies are complete |
| Release/hotfix reconciliation | A planned conditional route, materialized only once its predecessor supplies the resulting merged-`main` SHA |
| Merge order | Child PRs · CTO-created reconciliation PRs · the central coordinator last |
| `no branch` work | Skips this step entirely |

## 5. Lifecycle States

- Each Issue has exactly one lifecycle state; changes are deliberate, human-approved where required, and recorded in the Issue timeline.
- There are no automatic state or date transitions.

| State | Meaning · exit gate |
|---|---|
| `state:todo` | Captured, planning incomplete or being reassessed · exit only after the complete planning gate is approved |
| `state:ready` | Planning complete, dependencies permit start · execution begins only through an approved owner/delegation path |
| `state:in-progress` | Approved execution underway · to review with mapped evidence, or to blocked with a named blocker |
| `state:blocked` | Progress cannot continue · record blocker, owner, impact, next review · resume deliberately to the appropriate active state |
| `state:review` | Evidence awaits leader fan-in and required human decisions · missing or failed evidence returns to active work or blocked |
| `state:done` | Terminal completed · acceptance and the applicable human closure gate passed, Issue closed as completed |
| `state:cancelled` | Terminal not-planned · Issue closed with a human-approved cancellation rationale |

| Transition rule | Detail |
|---|---|
| Normal flow | `todo → ready → in-progress → review → done` · `blocked` temporarily replaces an active state |
| if scope, dependency, acceptance, validation, branch, or scheduling changes materially | Return to `state:todo` for replanning |
| Cancellation | Proposable from any non-terminal state · requires the terminal procedure in §7 |
| Open · closed Issues | Non-terminal states only · exactly `state:done` or `state:cancelled` |
| Every transition receipt | Verifies GitHub open/closed status, the single expected state label, the timeline evidence |
| Portfolio `Status` | May mirror the Issue for views · never the lifecycle source |

## 6. Evidence and Review

| Subject | Rule |
|---|---|
| Leaves and contributors | Submit evidence · never infer acceptance · never mutate lifecycle state |
| Evidence | Truthful · linked to the exact child and task IDs · distinguishes observed results from proposals |

### Executable-Validation Boundary

| Subject | Rule |
|---|---|
| Agents | Never execute project coverage, linters/typechecks, applications or servers, Docker service startup, simulators/devices, or Terraform `validate`, `plan`, or `apply` · static `Read`/`Grep`/`Glob` and non-executable diff review only |
| Sole exception | The CTO running a build, compile, or test command directly, gated on the human's real-time approval of that exact invocation via the interactive Bash prompt — `.ai/skills/core/references/standards.md` → *Agent Executable-Validation Boundary* · never extends to any other agent |
| Executable behavior | Agents still author tests first where feasible and state expected Red/Green intent |
| Project commands | A human runs the exact commands owned by the executable repository README and supplies the outputs |

### Fan-In

At `state:review`, the accountable leader performs fan-in:

1. confirm scope, dependencies, allowed paths, and frozen contracts;
2. map each acceptance criterion to current evidence;
3. verify the required validation or review level and truthful skipped-check reasons;
4. identify unresolved blockers, external gates, and artifact/PR status;
5. request an explicit human decision from the declared approver; and
6. keep the Issue open when evidence is missing, conflicting, stale, or from different work.

| Subject | Rule |
|---|---|
| `V0`/`V1` | Agent-static |
| `V2`/`V3` | Pass only with fresh human- or CI-supplied output for the reported code · if absent → the level remains unverified |
| Closure waiver | The declared approver may waive missing executable evidence only by naming the omitted checks and accepting the recorded residual risk · a closure decision, never a passing test, build, lint, coverage, device, Docker, or Terraform result |
| Validation success · coverage · a commit · a PR · a draft · a calendar · a publication plan · a supplied approval record | Evidence only · none independently means accepted, closed, published, deployed, or measured |

## 7. Human Terminal Gates

### Non-Code Completion

| Subject | Rule |
|---|---|
| Non-code work | Closes only on the declared approver's explicit acceptance of the mapped deliverable and evidence |
| An initiative | Closes only after its direct children reach their required terminal outcomes and its own outcome is accepted |
| The authorized operator | Records that decision · reconciles `state:done` · closes as completed · verifies the terminal receipt |
| Not acceptance | Silence · elapsed time · planning approval · a submitted draft · a leader recommendation |

### Code Completion

Two paths only.

**Path 1 — Final merge.** Every precondition holds before any merge:

| Precondition | Requirement |
|---|---|
| Fan-in | Verifies all participating work |
| Final PR | Exactly one, referencing the same child with `work:final` and the approved closing reference |
| Checks | Fresh human/CI passing evidence, or the closing human explicitly waives named missing checks and records residual risk |
| Human review | Available human-review evidence assessed |
| Closure request | A human explicitly requests completed-code closure |

| Authorization rule | Detail |
|---|---|
| A waiver | Never a passing result |
| That closure request | Exact authorization for every participating merge with `gh` · one approval covering the whole sequence, never a series |
| The sequence | Child merges · reconciliation capture, draft creation, merge · central `work:final` last · terminal receipts · cleanup — `gitflow-guide.md` steps 6–8 |
| `gh pr merge --admin` | Default path for a protected target · needs no extra confirmation, PR/Issue comment, or approving review — `.ai/skills/github-operations/SKILL.md` → *Completed-code closure* |
| Agents | Never fabricate or self-submit an approving review |

**Path 2 — Repair after merge.** Only when the qualifying human-approved final merge occurred but closure did not.

- A human explicitly authorizes one repair, only after the merge, child reference, `work:final`, checks, and acceptance are verified.
- The repair records why it was needed and confirms `state:done` plus closed status.

#### Cross-Repository PR Contract

| PR role | Reference | `work:final` | Target |
|---|---|---|---|
| Child feature/fix/chore | Non-closing child reference | Never | Child `dev` |
| Child release/hotfix | Non-closing child reference | Never | Child `main` |
| Reconciliation | Non-closing child reference | Never | Child `dev` |
| Central coordinator | The approved closing reference | Always, and only here | Central `main` |

| Subject | Rule |
|---|---|
| The central coordinator PR | Links participating child PR/SHA receipts without duplicating canonical Issue lifecycle or evidence · its human-approved merge to central `main` is the final merge above |
| Post-release/hotfix reconciliation to child `dev` | A CTO-created draft participating PR unless a human-recorded exception applies |
| A central PR | Not required for central-only non-code or planning work without a versioned central artifact |
| These branch and PR rules | Never deploy, release, or promote code |

#### Denial and Cleanup

| Subject | Rule |
|---|---|
| Denial handling | `github-operations` → *Completed-code closure* and `gitflow-guide.md` step 6: no retry, no workaround, no completion report · tell the human plainly they lack the GitHub permission and must route it through the ordinary gitflow · name the blocker and its human owner · independent ready children may continue, central stays last |
| Its lifecycle effect | Dependent PRs stay unmerged · the Issue stays open · partial receipts route to the accountable leader for fan-in |
| Branch cleanup | `gitflow-guide.md` step 8: retention through participating merges · never `gh pr merge --delete-branch` · deletion only after the central final merge plus verified Issue closed/`state:done` and Project `Done` receipts · exclusions · denial-as-blocker |
| Its lifecycle effect | Part of the same closure action, never a separate request |

#### Initiative Cascade

| Trigger | Rule |
|---|---|
| An approved child closure leaves an initiative with zero open direct children | The same approval closes the initiative, reconciling `state:done`, syncing its Project item, recording both closures in one receipt · no second closure request for the parent |
| Every direct child ended cancelled | The initiative reconciles to `state:cancelled` instead |
| Its acceptance criterion is exactly "all direct children reach a terminal state" | The last child's approval satisfies it |
| It has a distinct outcome beyond that, such as an aggregate deliverable only it produces | Its own Non-Code or Code Completion gate still applies · the cascade never substitutes for it · the leader reports that distinction rather than closing silently |

### Cancellation

Cancellation, including "no longer needed," requires a human decision and a rationale covering: why the work is no longer planned; partial artifacts; dependencies and follow-up; every abandoned open PR; and an explicit `preserve` or `delete` disposition for each unmerged temporary branch.

| Subject | Rule |
|---|---|
| Disposition procedure | `gitflow-guide.md` step 9: close every abandoned PR unmerged and verify · record `preserve` SHAs · delete an enumerated unmerged branch only after grammar, unchanged-SHA, closed-unmerged, and repository-identity verification |
| Terminal operation | After all dispositions, apply only `state:cancelled`, close the Issue as not planned, sync Project `Cancelled`, verify every receipt |
| Permanent or unlisted branches | Forbidden |
| Cancellation | Not completion · never uses readiness, ordinary merge, or `--admin` |

### Reopen

- Reopening `done` or `cancelled` work requires explicit human approval and a stated reason.
- The authorized operation reopens the Issue, removes the terminal state, returns it to `state:todo`, and verifies the receipt.
- Before it can become ready again, reassess and record: scope and acceptance; owner and dependencies; validation and evidence requirements; repository and branch need, including the current base; human approval gates; and `Target Date`, with an approved timeline record before any Project update.
- Prior acceptance and evidence stay historical, never silently reused as proof for changed work.

## 8. Growth Path

| Subject | Rule |
|---|---|
| A social acquisition initiative | A small set of direct executable children — typically brief/metric contract, audience evidence, calendar/drafts/UTMs, human review, optional publication/measurement |
| Posts | Rows in the approved calendar by default, not separate Issues |
| Routine Growth plan | One artifact or table in the Issue body, comments, or attachments, all calendar post rows kept together · `no branch` |
| if durability beyond the Issue is required | One versioned Markdown or CSV file in an approved project repository · justified only for durable, reusable, reviewable, or machine-validated artifacts |
| A versioned Growth plan in a child/project repository | Normally paired central `{scope-code}/{central-issue-number}-{shortname}` from `main` to `main` and child `chore/{scope-code}-{central-issue-number}-{shortname}` from `dev` to `dev` |
| A Growth-plan PR | Evidence · never closes a non-code Issue |

**Per-piece exception.** One Issue per content piece only when every condition holds:

- each piece is an individually dated deliverable with its own production work;
- the human owner needs date-driven execution tracking rather than a review artifact; and
- the total stays small enough that lifecycle overhead remains below production cost.

| Subject | Rule |
|---|---|
| Each piece under the exception | A direct executable child, never a child of another child · its own `Target Date` · its own specification, still `no branch` |
| if the set grows past roughly a dozen pieces, or pieces are variations scheduled in bulk | Revert to calendar rows — beyond that point tracking cost exceeds its value |
| Research · plans · calendars · drafts · UTM proposals · measurement designs | Planning artifacts |
| Planning-only Growth work | May close as non-code once the human accepts the reviewed plan · that closure implies no publication, spend, outreach, scaling, or observed results |
| Publication or measurement children | Not required when outside scope |
| Publication · scheduling · paid activation · spend · contact/outreach · scaling | Each requires separate exact human approval and an authorized operator |
| Publication or measurement work | Stays open until that operator supplies evidence mapped to its acceptance criteria |
| Growth leaves | Research and draft only · never perform those actions |

## 9. Roles and Mutation Routing

| Role | Owns |
|---|---|
| Human requester/approver | Approves planning, `Target Date`, terminal decisions, and exact external actions within their authority |
| CEO | Applies the decision filter · approves or routes organizational outcomes · routes Technology/Growth work to the appropriate leader |
| CTO/CGO | Plan children in their department · own fan-in · verify evidence · request human decisions · never convert planning approval into execution approval |
| Technology and Growth leaves | Execute only bounded envelopes · submit evidence · report blockers · never mutate Git, GitHub, lifecycle, publication, deployment, spend, outreach, or external state |
| Technology leaves | Author executable tests and static findings but run no project commands; humans or CI supply `V2`/`V3` output |
| CGO | Routes any authorized GitHub need through the CEO/CTO path |
| CTO Git/GitHub operator | Every Git and `gh` control-plane operation an approved decision implies · alone owns that execution · follows the GitFlow and `github-operations` runbooks · verifies every mutation with a read-only receipt |

| Approved decision | Grants, with no per-command confirmation ceremony |
|---|---|
| Plan · work start · closure · cancellation | The corresponding Git and `gh` control-plane operations |
| Work start | Its narrow deterministic kickoff commit, without a second commit prompt |
| Completed-code closure | Its corresponding dependency-ordered `gh pr merge --admin` attempts |
| Cancellation | Only the enumerated unmerged-branch dispositions |
| Nothing | Unrelated irreversible or wide-blast operations — repository delete/rename/transfer, force, ruleset replacement, bulk closures — still require explicit user confirmation |

- No automation owns any step: `Arzov/arz-org` runs no release-process automation, and any future automation may validate only, never approving, merging, accepting, or independently closing work.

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
