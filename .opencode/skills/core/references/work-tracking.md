# Central Work Tracking Contract

This reference defines central Issue identity, taxonomy, and portfolio-index metadata. The complete request-to-closure lifecycle is canonical at `.opencode/skills/work-management/references/work-management.md`. Neither reference authorizes or proves the existence of Issues, labels, forms, milestones, rulesets, Actions, a Project, or other GitHub state.

## System of Record

All new operational work is tracked in `Arzov/arz-workspace` Issues. Those Issues are canonical and own the body, lifecycle state, assignment and ownership, hierarchy, dependencies, acceptance criteria, approvals, blockers, and evidence. Artifact content belongs in Issue bodies, comments, or attachments, or in approved versioned project repositories. Specs preserve approved decisions; commits, PRs, tests, ADRs, and project folders remain supporting durable memory.

Exactly one private organization Project is approved only as a non-canonical portfolio index:

- Owner: `Arzov`.
- Title: `Arzov Work`.
- Visibility: private.
- Item source: only Issues from `Arzov/arz-workspace`; draft items and items from other repositories are forbidden.
- Fields: native `Status` in intended UI order `Todo`, `Ready`, `In Progress`, `Blocked`, `Review`, `Done`, and `Cancelled`; single-select `Project` with `ARZ` and `STG`; single-select `Department` with `ORG`, `TCH`, and `GRW`; single-select `Priority` with `P0`, `P1`, `P2`, and `P3`; one DATE `Target Date`.
- View: exactly one table view named `Portfolio`, with visible columns exactly `Title`, `Assignees`, `Status`, `Project`, `Department`, `Priority`, and `Target Date`. It has no required saved grouping, sort, or filter.
- Optional temporary use: operators may group or filter by `Project` or `Department`, or filter with `assignee:@me`, then reset or discard the change without creating another saved view. The former `By Project`, `By Department`, and `My Work` saved-view proposal is superseded and is not an active requirement.

The Project never replaces the central Issue system. Do not copy Issue bodies, acceptance criteria, or lifecycle history into Project fields. If Project metadata conflicts with an Issue, the Issue wins and the index must be reconciled to it.

## Hierarchy and Identity

- An initiative is a parent planning outcome and may have one level of direct executable child Issues.
- Executable children cannot have children. Initiatives cannot be nested.
- Each child belongs to one initiative and one owning project.
- Visible work ID: uppercase `{PROJECT_CODE}-{central-issue-number}`, for example `STG-142`.
- Branch token: lowercase `{project-code}-{central-issue-number}`, for example `stg-142`.
- The central Issue number is assigned by GitHub and is never invented or renumbered by an agent.

## Intended Canonical Taxonomy

Future Issue/PR metadata uses these mutually consistent groups:

- **Type:** `type:initiative`, `type:feature`, `type:task`, `type:bug`, `type:chore`, `type:campaign`, `type:decision`, `type:skill-candidate`.
- **Hierarchy:** `work:parent` or `work:child` on Issues; `work:final` only on the one completing PR.
- **State:** `state:todo`, `state:ready`, `state:in-progress`, `state:review`, `state:blocked`, `state:done`, `state:cancelled`.
- **Project:** one registered `project:{project-code}` label.
- **Priority:** at most one approved `priority:*` label when prioritization is required.

Every Issue has exactly one type, one state, one project, and one hierarchy label. `state:todo` means captured work whose planning gate is incomplete; `state:ready` means that gate has passed. A blocked item records its blocker and replaces its active state with `state:blocked` until the owner deliberately resumes it. `state:done` means closed as completed; `state:cancelled` means closed as not planned with a recorded rationale. Open Issues use non-terminal states only. Project `Status` uses the corresponding display values but never replaces the Issue state.

## Intended Issue Forms

Future forms correspond to initiative, feature, task, bug, chore, campaign, decision, and skill candidate. Forms must collect the applicable outcome, project code, department, owner, dependencies, allowed/forbidden writes, frozen contracts, acceptance criteria, validation/evidence, human gates, branch/no-branch decision, Target Date synchronization, terminal approval, and spec/artifact links. Blank Issues are not part of the intended model, and execution must not depend on the portfolio index.

Forms and labels are future operational artifacts. Agents in an agent-layer-only slice may draft form metadata or policy text only in an explicitly allowed documentation path; they must not create `.github/**` files or mutate GitHub.

## Ownership and Lifecycle

Follow `.opencode/skills/work-management/references/work-management.md` for intake, the Ready planning gate, Target Date audit, state transitions, evidence review, human completion/cancellation gates, and reopen-to-Todo reassessment. Leaders delegate through `delegation-contract.md`; leaves submit evidence and never mutate the Issue. No state, date, closure, or reopen transition is automatic.

## Cross-Repository PR Linkage

Every executing-repository PR cites the exact child non-closing reference, for example:

```text
Arzov/arz-workspace#142
```

Intermediate PRs must not use a closing keyword. Only the final completing PR may carry the approved closing reference, and only when it carries `work:final`, targets the same child, has verified fan-in, and is human-approved for merge under the canonical work-management closure gate. Automation may validate this contract in a future slice but must never auto-approve or auto-merge.

## Mutation Boundary

Issue creation, comments, labels, forms, milestones, hierarchy links, assignments, state changes, close/reopen, Project creation/configuration/items, Target Date updates, and PR labels are external mutations. Only the CTO may execute the narrow `github-operations` surface. Every mutation requires exact current user authorization, a reviewed command-specific preview, user confirmation, runtime `ask`, one command at a time, and a postcondition receipt. The CEO and CGO may route an exact authorized operation to the CTO; both leaves remain denied. Planning, implementation, authentication, prior approval, or evidence requests do not imply mutation authorization.

Generic API/GraphQL, GitHub MCP, deletion or other destructive/project-wide commands, token exposure, bulk mutation, and unlisted GitHub commands remain forbidden. LOC is local-only; CI and infrastructure manage only DEV and PRD.
