# Central Work Tracking — Operations Policy

The complete request-to-closure contract is the canonical [work-management reference](../../.opencode/skills/work-management/references/work-management.md). The supporting agent record model is [central work tracking](../../.opencode/skills/core/references/work-tracking.md), the operator flow is the [Arzov way of working](way-of-working.md), the [controlled label-bootstrap boundary](github-cli.md#controlled-label-bootstrap) governs the narrow local policy, and the Project's reproducible UI procedure and evidence boundaries are in the [`Arzov Work` operator guide](github-project-preview.md). This overview does not itself create or prove the existence or configuration of GitHub Issues, labels, forms, milestones, hierarchy links, or a Project.

## Intended Model

- All new operational work uses Issues in `Arzov/arz-org` as the canonical record. This repository is the sole naming exception and owns company/ORG governance despite its `arz-` prefix; it never means `Scope=ARZ`.
- An initiative is a planning parent with one level of executable child Issues. Children cannot have children.
- Each Issue owns its body, lifecycle state, assignment and ownership, hierarchy, dependencies, acceptance criteria, approvals, blockers, and evidence. Specs preserve decisions without duplicating execution state.
- Every Issue has one registered scope: `ORG` for company-wide work, `ARZ` for the ordinary Arzov project, or `STG` for Streeling. Department options remain `ORG`, `TCH`, and `GRW`; `Scope=ORG` and `Department=ORG` are separate dimensions distinguished by field/context.
- Visible IDs are uppercase scope code plus central number (`ORG-17`, `ARZ-31`, `STG-142`); branch tokens use lowercase (`org-17`, `arz-31`, `stg-142`). Agents never invent the number, and company work never defaults to ARZ.
- The common labels are `state:todo`, `state:ready`, `state:in-progress`, `state:blocked`, `state:review`, `state:done`, and `state:cancelled`. Todo means captured with planning incomplete; Ready means the planning gate passed. Done and cancelled are terminal; labels do not automatically close or reopen Issues.

## Non-Canonical Portfolio Index

Exactly one organization Project is approved with this fixed model:

- Owner `Arzov`; title `Arzov Work`; private visibility.
- Items only from `Arzov/arz-org` Issues; no draft items or items from other repositories.
- Native `Status`, in intended UI order: `Todo`, `Ready`, `In Progress`, `Blocked`, `Review`, `Done`, `Cancelled`, mirroring the canonical Issue state.
- Target single-select `Scope`: `ORG`, `ARZ`, `STG`.
- Single-select `Department`: `ORG`, `TCH`, `GRW`.
- Single-select `Priority`: `P0`, `P1`, `P2`, `P3`.
- DATE `Target Date`: the intended date by which acceptance should be verified and the Issue closed—not a start date, SLA, deployment date, or automatic transition.
- View: exactly one table view named `Portfolio`, with target visible columns exactly `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, and `Target Date`; it has no required saved grouping, sort, or filter.
- Optional temporary use: group or filter by `Scope` or `Department`, or filter with `assignee:@me`, then reset or discard the change without creating another saved view. Former multi-view proposals are superseded and are not active requirements.

The Project is only a planning/portfolio index. Do not duplicate Issue bodies, acceptance criteria, or lifecycle history in Project fields. Every initial Target Date and retarget is human-approved and recorded in the Issue timeline before the Project DATE value changes. No state or date changes automatically. If Project metadata and an Issue disagree, the Issue wins and the index must be corrected. Work execution remains valid when the index is unavailable.

> **PENDING EXTERNAL EVIDENCE:** The local target contract does not prove that the existing identity field was renamed to `Scope` or that its company option was replaced/added as `ORG`. An authorized human must complete and evidence the exact UI migration in the [`Arzov Work` operator guide](github-project-preview.md). This documentation change performed no external step.

## Intended Taxonomy and Forms

Future forms cover initiative, feature, task, bug, chore, campaign, decision, and skill candidate. The corresponding `type:*` labels are combined with exactly one `state:*` (including terminal `state:done` or `state:cancelled`), one `scope:org|arz|stg`, and one `work:parent|child`; `work:final` belongs only on the completing PR. Priority is optional and singular.

The locally implemented bootstrap policy is limited to the exactly 25 name/color/description tuples in `.github/issue-taxonomy.json`, including `work:final`; that file remains the sole tuple source. Only the CTO may later request one exact label-create operation through the controlled boundary. A complete OpenCode restart, resolved-runtime validation, and accepted external repository-identity migration evidence are prerequisites. Existing exact tuples are no-ops and any mismatch is a blocker; there is no force, edit, delete, repair, bulk, API/GraphQL/MCP, wrapper, or legacy sync-apply authority. User/admin privileges are necessary but never sufficient, and the local policy does not prove that any external taxonomy exists.

Forms collect the applicable owner, dependencies, allowed/forbidden writes, frozen contracts, acceptance criteria, validation/evidence, approvals, and spec/artifact links. Feature spec links use `.opencode/specs/org-{feature}/` for company work or `projects/{project}/.opencode/specs/{scope-code}-{feature}/` for ordinary project work; legacy project `specs/` roots are invalid. Local form or taxonomy definitions do not prove that matching GitHub state exists; synchronization and every GitHub call require a separately authorized operation.

## Planning and Terminal Gates

- Ready requires human-accepted owner, scope, department, acceptance, dependencies, validation/evidence, human gates, Target Date, and branch/no-branch decision.
- Create a branch only when a versioned repository artifact changes. Routine Growth work defaults to one central Issue artifact, table, or attachment with no branch and one calendar containing all post rows rather than one Issue per post. When the artifact must be durable, reusable, reviewable, or machine-validated, use one versioned Markdown or CSV file in an approved project repository and create a branch only when that file changes.
- Non-code closure requires exact human acceptance. Planning-only Growth work may close after plan acceptance, but that approval never authorizes publication, spend, outreach, scaling, or measurement claims.
- Code closes through a human-approved final PR merge carrying `work:final` and the approved close reference, or through an explicitly authorized repair close after that merge is verified.
- Cancellation records a human-approved rationale, uses `state:cancelled`, and closes as not planned.
- Reopen is human-approved, returns the open Issue to `state:todo`, and requires reassessment of scope, dependencies, validation/evidence, branch need, and Target Date before Ready.

## PR Linkage

Every executing-repository PR uses the exact non-closing child reference such as `Arzov/arz-org#142`. Intermediate PRs never close the child. Only the final completing PR may use a closing keyword, only with `work:final`, and only for that same child. Future validation may enforce this policy but never auto-approve or auto-merge.

## Authorization Boundary

Creating/editing/commenting on/closing/reopening Issues, changing hierarchy/labels/milestones/assignees, creating forms, changing Project fields/views/items, and applying PR labels are external mutations. Only the CTO may execute the narrow `github-operations` surface. The only label-creation exception is the controlled 25-tuple bootstrap above; it grants no general label management. Every mutation requires exact current authorization, a reviewed command-specific preview, unchanged confirmation, runtime `ask`, one command at a time, and a postcondition receipt. The CEO and CGO route exact authorized operations; leaves submit evidence only and cannot mutate GitHub. Generic API/GraphQL, GitHub MCP, destructive/project-wide commands, token exposure, bulk mutation, and unlisted commands remain forbidden. A planning, implementation, validation, authentication, privilege, or evidence request does not imply authorization. This documentation performs and claims no external mutation or completed repository/Project migration.
