# Central Work Tracking — Operations Policy

The complete request-to-closure contract is the canonical [work-management reference](../../.ai/skills/work-management/references/work-management.md). The supporting agent record model is [central work tracking](../../.ai/skills/core/references/work-tracking.md), the operator flow is the [Arzov way of working](way-of-working.md), the GitHub CLI conventions are in the [GitHub CLI notes](github-cli.md), and the Project setup is in the [`Arzov Work` setup guide](github-project-preview.md).

## Intended Model

- All new operational work uses Issues in `Arzov/arz-org`; Issue content/history and Project metadata are authoritative by concern.
- Every Issue is standalone. Parent/child relationships, sub-Issues, nested Issues, and initiative hierarchy are forbidden.
- Multiple steps or deliverables for one outcome stay as a Markdown task checklist inside that Issue. Distinct outcomes use separate standalone Issues and dependency links only.
- Each Issue body contains Objective and Tasks. One `type:*` label classifies it; Project fields carry portfolio metadata.
- Every Issue has one registered scope: `ARZ` for the Arzov company/project context or `STG` for Streeling. Department options are `TCH` and `GRW`.
- Visible IDs are uppercase scope code plus central number (`ARZ-31`, `STG-142`); branch tokens use lowercase (`arz-31`, `stg-142`). Agents never invent the number.
- `state:*`, `scope:*`, `priority:*`, and `work:*` labels are forbidden; `type:*` remains because no Project Type field exists.

## Portfolio Metadata

Exactly one organization Project is approved with this fixed model:

- Owner `Arzov`; title `Arzov Work`; private visibility.
- Items only from `Arzov/arz-org` Issues; no draft items or items from other repositories.
- Native `Status`: `Backlog`, `Todo`, `In Progress`, `Review`, `Done`, `Cancelled`.
- Target single-select `Scope`: `ARZ`, `STG`.
- Single-select `Department`: `TCH`, `GRW`.
- Single-select `Priority`: `Urgent`, `High`, `Medium`, `Low`.
- DATE `Target Date`: the intended date by which acceptance should be verified and the Issue closed—not a start date, SLA, deployment date, or automatic transition.
- View: exactly one table view named `Portfolio`, with target visible columns exactly `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, and `Target Date`; it has no required saved grouping, sort, or filter.
- Optional temporary use: group or filter by `Scope` or `Department`, or filter with `assignee:@me`, then reset or discard the change without creating another saved view. Former multi-view proposals are superseded and are not active requirements.

Issues own Objective, Tasks, timeline, open/closed state, and Resolution. The Project owns `Status`, `Scope`, `Department`, `Priority`, and `Target Date`. No field transitions automatically.

## Taxonomy and Forms

One simple form covers standalone Issues. Each Issue carries exactly one `type:*`; Project Priority defaults to proposed `Medium`, and Target Date is optional unless time-bound.

`.github/issue-taxonomy.json` is the source of truth for label tuples. Any authorized agent may create them via `gh`; GitHub is the permission authority and conflicting tuples are surfaced rather than silently overwritten.

The template collects only a simple-English Objective and Markdown Tasks checklist. Leader envelopes and applicable specs own planning detail, dependencies, evidence, technical paths, commands, and frozen contracts.

## Planning and Terminal Gates

- `Todo` requires human-accepted owner, scope, department, acceptance, dependencies, evidence, gates, and branch decision; Target Date is required only for time-bound work.
- Task-start intent creates the central route before clarification. Add child routes only for known versioned artifacts; newly discovered child artifacts join during in-task Planning.
- Non-code closure requires exact human acceptance. Planning-only Growth work may close after plan acceptance, but that approval never authorizes publication, spend, outreach, scaling, or measurement claims.
- Code closes through a human-approved completing PR merge with the approved close reference, or an authorized repair close after verified merge.
- Cancellation records human-approved rationale, sets Project `Cancelled`, and closes as not planned.
- Reopen is human-approved, returns Project `Status` to `Backlog`, and requires reassessment before `Todo`.
- No manual Issue comments are added before closure or cancellation. A single terminal Resolution comment records the outcome, completed work, validation, references, omissions, and residual risk.

## PR Linkage
Intermediate PRs use non-closing references. Exactly one completing central PR carries the closing reference and merges last.

## Authorization Boundary

The CEO or a bounded worker may execute exact Git/GitHub mutations authorized by its envelope; runtime/GitHub permissions remain authoritative and the CEO owns receipts. Irreversible, credential-exposing, ambiguous, or wide-blast operations require warning and confirmation. Merged refs are cleaned only after terminal Issue/Project receipts; cancellation authorizes no merge and only recorded dispositions.
