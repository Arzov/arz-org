# Central Work Tracking — Future Operations Policy

The canonical agent contract is [`.opencode/skills/core/references/work-tracking.md`](../../.opencode/skills/core/references/work-tracking.md). This document is an operator-facing overview. Neither file creates or proves the existence of GitHub Issues, labels, forms, milestones, hierarchy links, or a Project.

## Intended Model

- All new operational work uses Issues in `Arzov/arz-workspace` as the canonical record.
- An initiative is a planning parent with one level of executable child Issues. Children cannot have children.
- Each Issue owns its body, lifecycle state, assignment and ownership, hierarchy, dependencies, acceptance criteria, approvals, blockers, and evidence. Specs preserve decisions without duplicating execution state.
- Visible IDs are uppercase project code plus central number (`STG-142`); branch tokens use lowercase (`stg-142`). Agents never invent the number.

## Non-Canonical Portfolio Index

Exactly one future organization Project is approved with this fixed model:

- Owner `Arzov`; title `Arzov Work`; private visibility.
- Items only from `Arzov/arz-workspace` Issues; no draft items or items from other repositories.
- Native `Status`.
- Single-select `Project`: `ARZ`, `STG`.
- Single-select `Department`: `ORG`, `TCH`, `GRW`.
- Single-select `Priority`: `P0`, `P1`, `P2`, `P3`.
- Views: `Portfolio`, `By Project`, `By Department`, `My Work`.

The Project is only an index. Do not duplicate Issue bodies, acceptance criteria, or lifecycle history in Project fields. If Project metadata and an Issue disagree, the Issue wins and the index must be corrected. Work execution remains valid when the index is unavailable.

## Intended Taxonomy and Forms

Future forms cover initiative, feature, task, bug, chore, campaign, decision, and skill candidate. The corresponding `type:*` labels are combined with exactly one `state:*`, one `project:{code}`, and one `work:parent|child`; `work:final` belongs only on the completing PR. Priority is optional and singular.

Forms collect the applicable owner, dependencies, allowed/forbidden writes, frozen contracts, acceptance criteria, validation/evidence, approvals, and spec/artifact links. This slice does not create `.github/**`, synchronize labels, or call GitHub.

## PR Linkage

Every executing-repository PR uses the exact non-closing child reference such as `Arzov/arz-workspace#142`. Intermediate PRs never close the child. Only the final completing PR may use a closing keyword, only with `work:final`, and only for that same child. Future validation may enforce this policy but never auto-approve or auto-merge.

## Authorization Boundary

Creating/editing/commenting on/closing Issues, changing hierarchy/labels/milestones/assignees, creating forms, changing Project fields/views/items, and applying PR labels are external mutations. Only the CTO may execute the narrow `github-operations` surface. Every Project mutation requires exact current authorization, a reviewed command-specific preview, confirmation, runtime `ask`, and a read-only receipt, one command at a time. The CEO and CGO route exact authorized operations; leaves cannot mutate GitHub. Generic API/GraphQL, GitHub MCP, destructive/project-wide commands, token exposure, bulk mutation, and unlisted commands remain forbidden. A planning, implementation, validation, authentication, or evidence request does not imply authorization.
