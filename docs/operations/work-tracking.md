# Central Work Tracking — Future Operations Policy

The canonical agent contract is [`.opencode/skills/core/references/work-tracking.md`](../../.opencode/skills/core/references/work-tracking.md). This document is an operator-facing overview. Neither file creates or proves the existence of GitHub Issues, labels, forms, milestones, hierarchy links, or Projects.

## Intended Model

- All new operational work is intended to use Issues in `Arzov/arz-workspace`; GitHub Projects are not used.
- An initiative is a planning parent with one level of executable child Issues. Children cannot have children.
- A child owns state, assignment, dependencies, approvals, blockers, and evidence links. Specs preserve decisions without duplicating execution state.
- Visible IDs are uppercase project code plus central number (`STG-142`); branch tokens use lowercase (`stg-142`). Agents never invent the number.

## Intended Taxonomy and Forms

Future forms cover initiative, feature, task, bug, chore, campaign, decision, and skill candidate. The corresponding `type:*` labels are combined with exactly one `state:*`, one `project:{code}`, and one `work:parent|child`; `work:final` belongs only on the completing PR. Priority is optional and singular.

Forms collect the applicable owner, dependencies, allowed/forbidden writes, frozen contracts, acceptance criteria, validation/evidence, approvals, and spec/artifact links. This slice does not create `.github/**`, synchronize labels, or call GitHub.

## PR Linkage

Every executing-repository PR uses the exact non-closing child reference such as `Arzov/arz-workspace#142`. Intermediate PRs never close the child. Only the final completing PR may use a closing keyword, only with `work:final`, and only for that same child. Future validation may enforce this policy but never auto-approve or auto-merge.

## Authorization Boundary

Creating/editing/commenting on/closing Issues, changing hierarchy/labels/milestones/assignees, creating forms or Projects, and applying PR labels are external mutations. They require a separately authorized work package and suitable permissions. A planning, implementation, validation, or evidence request does not imply authorization.
