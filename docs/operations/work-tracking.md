# Central Work Tracking — Operations Policy

The complete request-to-closure contract is the canonical [work-management reference](../../.ai/skills/work-management/references/work-management.md). The supporting agent record model is [central work tracking](../../.ai/skills/core/references/work-tracking.md), the operator flow is the [Arzov way of working](way-of-working.md), the GitHub CLI conventions are in the [GitHub CLI notes](github-cli.md), and the Project setup is in the [`Arzov Work` setup guide](github-project-preview.md).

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

## Taxonomy and Forms

Future forms cover initiative, feature, task, bug, chore, campaign, decision, and skill candidate. The corresponding `type:*` labels are combined with exactly one `state:*` (including terminal `state:done` or `state:cancelled`), one `scope:org|arz|stg`, one `work:parent|child`, and one `priority:p0|p1|p2|p3`; `work:final` belongs only on the completing PR. Planners always propose the priority and the Target Date; the human approver confirms or adjusts them.

`.github/issue-taxonomy.json` is the source of truth for label names, colors, and descriptions (including `work:final`). Only the CTO creates labels, via `gh`; an existing exact tuple is a no-op and a name that exists with a different color/description is a conflict to surface, not to overwrite. GitHub is the permission authority.

Forms collect the applicable owner, dependencies, allowed/forbidden writes, frozen contracts, acceptance criteria, validation/evidence, approvals, and spec/artifact links. Feature spec links use `.ai/specs/org-{feature}/` for company work or `projects/{project}/.opencode/specs/{scope-code}-{feature}/` for ordinary project work; legacy project `specs/` roots are invalid. Local form or taxonomy definitions do not prove that matching GitHub state exists; synchronization and every GitHub call require a separately authorized operation.

## Planning and Terminal Gates

- Ready requires human-accepted owner, scope, department, acceptance, dependencies, validation/evidence, human gates, Target Date, and branch/no-branch decision.
- Create a branch only when a versioned repository artifact changes. Routine Growth work defaults to one central Issue artifact, table, or attachment with no branch and one calendar containing all post rows rather than one Issue per post. When the artifact must be durable, reusable, reviewable, or machine-validated, use one versioned Markdown or CSV file in an approved project repository and create a branch only when that file changes.
- Non-code closure requires exact human acceptance. Planning-only Growth work may close after plan acceptance, but that approval never authorizes publication, spend, outreach, scaling, or measurement claims.
- Code closes through a human-approved final PR merge carrying `work:final` and the approved close reference, or through an explicitly authorized repair close after that merge is verified.
- Cancellation records a human-approved rationale, uses `state:cancelled`, and closes as not planned.
- Reopen is human-approved, returns the open Issue to `state:todo`, and requires reassessment of scope, dependencies, validation/evidence, branch need, and Target Date before Ready.

## PR Linkage

Every executing-repository child/reconciliation PR uses the exact non-closing child reference such as `Arzov/arz-org#142`. Intermediate PRs never close the child. Only the central final PR may use a closing keyword, only with `work:final`, and only for that same child. Work start creates immediate drafts through the CTO runbook; required release/hotfix reconciliation is a CTO-created draft from the resulting merged-`main` SHA to `dev`. Dormant `.github` release-process automation owns no validation, branch, PR, cleanup, or merge operation and cannot be activated until separately tracked correction.

## Authorization Boundary

Creating/editing/commenting on/closing/reopening Issues, changing labels/assignees or Project metadata, and creating/pushing/readying/merging/cleaning branches and PRs are mutations. Only the CTO executes the Git/GitHub control plane, following the GitFlow and `github-operations` runbooks. The CEO orchestrates and routes; the Developer implements and returns evidence; leaves never touch Git/GitHub. Approved work start includes the exact base/ref checks, narrow kickoff, push, immediate draft/linkage, and receipts without a second commit prompt. Completed-code closure always attempts ordinary merges first and itself authorizes corresponding dependency-ordered `gh pr merge --admin` attempts for proven protection blockers without another confirmation. Merged refs are cleaned only after verified final Issue/Project closure. Cancellation authorizes no merge and only the recorded preserve/delete disposition for each unmerged temporary branch. Unrelated irreversible/wide-blast operations remain separately confirmed.
