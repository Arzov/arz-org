# Central Work Tracking Contract

This reference defines central Issue identity, taxonomy, and portfolio-index metadata. The complete request-to-closure lifecycle is canonical at `.opencode/skills/work-management/references/work-management.md`; the controlled local label-bootstrap boundary is documented at `docs/operations/github-cli.md#controlled-label-bootstrap`. Neither reference authorizes or proves the existence of Issues, labels, forms, milestones, rulesets, Actions, a Project, or other GitHub state.

## System of Record

All new operational work is tracked in `Arzov/arz-org` Issues. Those Issues are canonical and own the body, lifecycle state, assignment and ownership, hierarchy, dependencies, acceptance criteria, approvals, blockers, and evidence. `Arzov/arz-org` is the sole repository-naming exception: it is company/ORG governance despite its `arz-` prefix and never means `Scope=ARZ`. Artifact content belongs in Issue bodies, comments, or attachments, or in approved versioned project repositories. Specs preserve approved decisions; commits, PRs, tests, ADRs, and project folders remain supporting durable memory.

Exactly one private organization Project is approved only as a non-canonical portfolio index:

- Owner: `Arzov`.
- Title: `Arzov Work`.
- Visibility: private.
- Item source: only Issues from `Arzov/arz-org`; draft items and items from other repositories are forbidden.
- Fields: native `Status` in intended UI order `Todo`, `Ready`, `In Progress`, `Blocked`, `Review`, `Done`, and `Cancelled`; single-select `Scope` with `ORG`, `ARZ`, and `STG`; single-select `Department` with `ORG`, `TCH`, and `GRW`; single-select `Priority` with `P0`, `P1`, `P2`, and `P3`; one DATE `Target Date`. `Scope=ORG` means company-wide ownership; `Department=ORG` means the Organization department.
- View: exactly one table view named `Portfolio`, with visible columns exactly `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, and `Target Date`. It has no required saved grouping, sort, or filter.
- Optional temporary use: operators may group or filter by `Scope` or `Department`, or filter with `assignee:@me`, then reset or discard the change without creating another saved view. Former extra saved-view proposals are superseded and are not active requirements.
- External migration status: renaming the legacy identity field to `Scope` and replacing/adding the company option so the exact target is `ORG`, `ARZ`, `STG` remain pending human GitHub UI evidence. This target contract neither performs nor proves that migration.

The Project never replaces the central Issue system. Do not copy Issue bodies, acceptance criteria, or lifecycle history into Project fields. If Project metadata conflicts with an Issue, the Issue wins and the index must be reconciled to it.

## Hierarchy and Identity

- An initiative is a parent planning outcome and may have one level of direct executable child Issues.
- Executable children cannot have children. Initiatives cannot be nested.
- Each child belongs to one initiative and exactly one registered scope: company `ORG`, ordinary Arzov `ARZ`, or ordinary Streeling `STG`.
- Visible work ID: uppercase `{SCOPE_CODE}-{central-issue-number}`, for example `ORG-42` or `STG-142`.
- Branch token: lowercase `{scope-code}-{central-issue-number}`, for example `org-42` or `stg-142`.
- The central Issue number is assigned by GitHub and is never invented or renumbered by an agent.

## Intended Canonical Taxonomy

Future external Issue/PR metadata uses these mutually consistent groups:

- **Type:** `type:initiative`, `type:feature`, `type:task`, `type:bug`, `type:chore`, `type:campaign`, `type:decision`, `type:skill-candidate`.
- **Hierarchy:** `work:parent` or `work:child` on Issues; `work:final` only on the one completing PR.
- **State:** `state:todo`, `state:ready`, `state:in-progress`, `state:review`, `state:blocked`, `state:done`, `state:cancelled`.
- **Scope:** one registered `scope:org`, `scope:arz`, or `scope:stg` label.
- **Priority:** at most one approved `priority:*` label when prioritization is required.

Every Issue has exactly one type, one state, one scope, and one hierarchy label. `state:todo` means captured work whose planning gate is incomplete; `state:ready` means that gate has passed. A blocked item records its blocker and replaces its active state with `state:blocked` until the owner deliberately resumes it. `state:done` means closed as completed; `state:cancelled` means closed as not planned with a recorded rationale. Open Issues use non-terminal states only. Project `Status` uses the corresponding display values but never replaces the Issue state.

The locally implemented bootstrap policy points to `.github/issue-taxonomy.json` as the sole source for exactly 25 name/color/description tuples, including `work:final`; this reference does not duplicate those tuples. Only the CTO may later request one exact create operation per absent label. Each operation requires exact current authorization, reviewed preview, unchanged confirmation, runtime `ask`, one command, and the fixed receipt defined by the operator boundary. Existing exact tuples are no-ops; name/casing/color/description mismatches block without force, edit, delete, overwrite, or repair. Wildcards, alternate or reordered command shapes, API/GraphQL/MCP, aliases/wrappers, scripts/loops/pipelines/chaining, bulk operations, and legacy sync apply remain forbidden. GitHub user/admin privileges are necessary but never sufficient.

A complete OpenCode restart, resolved-runtime validation, and accepted external repository-identity migration evidence are prerequisites before any later creation. Local policy and taxonomy files do not establish that labels, Issues, Project changes, or the repository/field migration exist externally.

## Intended Issue Forms

Future forms correspond to initiative, feature, task, bug, chore, campaign, decision, and skill candidate. Forms must collect the applicable outcome, registered scope code, department, owner, dependencies, allowed/forbidden writes, frozen contracts, acceptance criteria, validation/evidence, human gates, branch/no-branch decision, Target Date synchronization, terminal approval, and spec/artifact links. Specification links use `.opencode/specs/org-{feature}/` for company scope or `projects/{project}/.opencode/specs/{scope-code}-{feature}/` for ordinary project scope; legacy project `specs/` roots are invalid. Blank Issues are not part of the intended model, and execution must not depend on the portfolio index.

Forms and external labels remain future operational artifacts until accepted evidence proves otherwise. The controlled local bootstrap policy does not itself create them. Agents in an agent-layer-only slice may draft form metadata or policy text only in an explicitly allowed documentation path; they must not create `.github/**` files or mutate GitHub.

## Ownership and Lifecycle

Follow `.opencode/skills/work-management/references/work-management.md` for intake, the Ready planning gate, Target Date audit, state transitions, evidence review, human completion/cancellation gates, and reopen-to-Todo reassessment. Leaders delegate through `delegation-contract.md`; leaves submit evidence and never mutate the Issue. No state, date, closure, or reopen transition is automatic.

## Cross-Repository PR Linkage

Every executing-repository PR cites the exact child non-closing reference, for example:

```text
Arzov/arz-org#142
```

Intermediate PRs must not use a closing keyword. Only the final completing PR may carry the approved closing reference, and only when it carries `work:final`, targets the same child, has verified fan-in, and is human-approved for merge under the canonical work-management closure gate. Automation may validate this contract in a future slice but must never auto-approve or auto-merge.

## Mutation Boundary

Issue creation, comments, labels, forms, milestones, hierarchy links, assignments, state changes, close/reopen, Project creation/configuration/items, Target Date updates, and PR labels are external mutations. Only the CTO may execute the narrow `github-operations` surface; its only label-creation exception is the controlled 25-tuple bootstrap, not general label administration. Every mutation requires exact current user authorization, a reviewed command-specific preview, unchanged user confirmation, runtime `ask`, one command at a time, and a postcondition receipt. The CEO and CGO may route an exact authorized operation to the CTO; both leaves remain denied. Planning, implementation, authentication, user/admin privilege, prior approval, or evidence requests do not imply mutation authorization.

Generic API/GraphQL, GitHub MCP, deletion or other destructive/project-wide commands, token exposure, bulk mutation, and unlisted GitHub commands remain forbidden. LOC is local-only; CI and infrastructure manage only DEV and PRD.
