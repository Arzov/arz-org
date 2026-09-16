# Central Work Tracking — Operations Policy

The complete request-to-closure contract is the canonical [work-management reference](../../.ai/skills/work-management/references/work-management.md). The supporting agent record model is [central work tracking](../../.ai/skills/core/references/work-tracking.md), the operator flow is the [Arzov way of working](way-of-working.md), the GitHub CLI conventions are in the [GitHub CLI notes](github-cli.md), and the Project setup is in the [`Arzov Work` setup guide](github-project-preview.md).

## Intended Model

- All new operational work uses Issues in `Arzov/arz-org` as the canonical record. This repository is the central Arzov company/project workspace and uses `Scope=ARZ`.
- Every Issue is standalone. Parent/child relationships, sub-Issues, nested Issues, and initiative hierarchy are forbidden.
- Multiple steps or deliverables for one outcome stay as a Markdown task checklist inside that Issue. Distinct outcomes use separate standalone Issues and dependency links only.
- Each Issue body contains only a concise Objective and actionable Tasks. Labels and Project fields carry metadata; specs, artifacts, PRs, provider records, and the terminal Resolution comment preserve supporting decisions and evidence.
- Every Issue has one registered scope: `ARZ` for the Arzov company/project context or `STG` for Streeling. Department options are `TCH` and `GRW`.
- Visible IDs are uppercase scope code plus central number (`ARZ-31`, `STG-142`); branch tokens use lowercase (`arz-31`, `stg-142`). Agents never invent the number.
- The common labels are `state:todo`, `state:ready`, `state:in-progress`, `state:blocked`, `state:review`, `state:done`, and `state:cancelled`. Todo means captured with planning incomplete; Ready means the planning gate passed. Done and cancelled are terminal; labels do not automatically close or reopen Issues.

## Non-Canonical Portfolio Index

Exactly one organization Project is approved with this fixed model:

- Owner `Arzov`; title `Arzov Work`; private visibility.
- Items only from `Arzov/arz-org` Issues; no draft items or items from other repositories.
- Native `Status`, in intended UI order: `Todo`, `Ready`, `In Progress`, `Blocked`, `Review`, `Done`, `Cancelled`, mirroring the canonical Issue state.
- Target single-select `Scope`: `ARZ`, `STG`.
- Single-select `Department`: `TCH`, `GRW`.
- Single-select `Priority`: `P0`, `P1`, `P2`, `P3`.
- DATE `Target Date`: the intended date by which acceptance should be verified and the Issue closed—not a start date, SLA, deployment date, or automatic transition.
- View: exactly one table view named `Portfolio`, with target visible columns exactly `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, and `Target Date`; it has no required saved grouping, sort, or filter.
- Optional temporary use: group or filter by `Scope` or `Department`, or filter with `assignee:@me`, then reset or discard the change without creating another saved view. Former multi-view proposals are superseded and are not active requirements.

The Project is only a planning/portfolio index. Do not duplicate Issue bodies, acceptance criteria, or lifecycle history in Project fields. When a Target Date is set or changed, it is human-approved and recorded before the Project value changes. No state/date changes automatically; Issue data wins conflicts.

## Taxonomy and Forms

One simple form covers department-agnostic standalone Issues. Issues carry exactly one `type:*`, `state:*`, `scope:*`, `work:standalone`, and priority label; `work:final` belongs only on the completing PR. Priority defaults to proposed `P2`; Target Date is optional unless work is time-bound.

`.github/issue-taxonomy.json` is the source of truth for label tuples. Any authorized agent may create them via `gh`; GitHub is the permission authority and conflicting tuples are surfaced rather than silently overwritten.

The template collects only a simple-English Objective and Markdown Tasks checklist. Leader envelopes and applicable specs own planning detail, dependencies, evidence, technical paths, commands, and frozen contracts.

## Planning and Terminal Gates

- Ready requires human-accepted owner, scope, department, acceptance, dependencies, validation/evidence, human gates, and branch/no-branch decision; Target Date is required only for time-bound work.
- Create a branch only when a versioned repository artifact changes. Routine Growth work defaults to one central Issue artifact, table, or attachment with no branch and one calendar containing all post rows rather than one Issue per post. When the artifact must be durable, reusable, reviewable, or machine-validated, use one versioned Markdown or CSV file in an approved project repository and create a branch only when that file changes.
- Non-code closure requires exact human acceptance. Planning-only Growth work may close after plan acceptance, but that approval never authorizes publication, spend, outreach, scaling, or measurement claims.
- Code closes through a human-approved final PR merge carrying `work:final` and the approved close reference, or through an explicitly authorized repair close after that merge is verified.
- Cancellation records a human-approved rationale, uses `state:cancelled`, and closes as not planned.
- Reopen is human-approved, returns the open Issue to `state:todo`, and requires reassessment of scope, dependencies, validation/evidence, branch need, and Target Date before Ready.
- No manual Issue comments are added before closure or cancellation. A single terminal Resolution comment records the outcome, completed work, validation, references, omissions, and residual risk.

## PR Linkage
Every intermediate PR uses the non-closing work-item reference. Exactly one completing PR carries `work:final` and the closing reference. Work start creates immediate non-draft PRs; closure readies legacy drafts and attempts required reconciliation before the final PR.

## Authorization Boundary

The CEO or a bounded worker may execute exact Git/GitHub mutations authorized by its envelope; runtime/GitHub permissions remain authoritative and the CEO owns receipts. Irreversible, credential-exposing, ambiguous, or wide-blast operations require warning and confirmation. Merged refs are cleaned only after terminal Issue/Project receipts; cancellation authorizes no merge and only recorded dispositions.
