# Central Work Tracking Contract

This reference defines intended agent behavior for future GitHub Issue operations. It does not authorize or prove the existence of Issues, labels, forms, milestones, rulesets, Actions, or other GitHub state.

## System of Record

All new operational work is tracked in `Arzov/arz-workspace` Issues. GitHub Projects are not used. Specs preserve approved decisions; Issues own execution state, assignment, dependencies, approvals, blockers, and evidence links. Commits, PRs, tests, ADRs, project folders, and Google Shared Drive/Sheets remain supporting durable memory.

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
- **State:** `state:triage`, `state:ready`, `state:in-progress`, `state:review`, `state:blocked`, `state:done`.
- **Project:** one registered `project:{project-code}` label.
- **Priority:** at most one approved `priority:*` label when prioritization is required.

Every Issue has exactly one type, one state, one project, and one hierarchy label. A blocked item records its blocker and replaces its active state with `state:blocked` until the owner deliberately resumes it.

## Intended Issue Forms

Future forms correspond to initiative, feature, task, bug, chore, campaign, decision, and skill candidate. Forms must collect the applicable outcome, project code, owner, dependencies, allowed/forbidden writes, frozen contracts, acceptance criteria, validation level, evidence, approval gates, and spec/artifact links. Blank Issues and a GitHub Project dependency are not part of the intended model.

Forms and labels are future operational artifacts. Agents in an agent-layer-only slice may draft form metadata or policy text only in an explicitly allowed documentation path; they must not create `.github/**` files or mutate GitHub.

## Ownership and Lifecycle

1. A human or separately authorized leader creates the initiative and direct executable children.
2. The owner derives the visible ID after GitHub assigns the number and resolves dependencies/frozen contracts before `state:ready`.
3. A leader delegates a child through the complete envelope in `delegation-contract.md`; leaves never mutate the Issue.
4. The owner attaches supplied PR, validation, approval, blocker, and review evidence without duplicating execution state in the spec.
5. The child remains open until every participating repository/package and acceptance criterion is complete.
6. Only verified fan-in sets `state:done` and permits final closure.

## Cross-Repository PR Linkage

Every executing-repository PR cites the exact child non-closing reference, for example:

```text
Arzov/arz-workspace#142
```

Intermediate PRs must not use a closing keyword. Only the final completing PR may close the child, and only when that PR carries `work:final` and targets the same child. Automation may validate this contract in a future slice but must never auto-approve or auto-merge.

## Mutation Boundary

Issue creation, comments, labels, forms, milestones, hierarchy links, assignments, state changes, Projects, PR labels, and closure are external mutations. They require an explicit authorized work package and suitable GitHub permissions. Planning, implementation, or evidence requests do not imply that authorization.
