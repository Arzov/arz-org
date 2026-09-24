# `Arzov Work` Project — Setup

The lifecycle and scheduling semantics are canonical in the [work-management reference](../../.ai/skills/work-management/references/work-management.md); the field/identity definitions are in [central work tracking](../../.ai/skills/core/references/work-tracking.md). Reading or editing this guide authorizes no external mutation.

## Target configuration

| Property | Value |
|---|---|
| Owner | Organization `Arzov` |
| Project | `Arzov Work`, private |
| Role | Canonical portfolio metadata; Issues own content/history |
| Item source | Issues from `Arzov/arz-org` only |
| Native `Status` | `Backlog`, `Todo`, `In Progress`, `Review`, `Done`, `Cancelled` |
| `Scope` | Single-select `ARZ`, `STG`, `ORG` |
| `Department` | Single-select `TCH`, `GRW` |
| `Priority` | Single-select `Urgent`, `High`, `Medium`, `Low` |
| `Target Date` | One DATE field |
| View | One table view `Portfolio` with columns `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, `Target Date` |

`Scope=ARZ` includes company-wide and Arzov-project work. Project fields own portfolio metadata; Issues own content/history. No workflow may auto-change lifecycle, Target Date, or closure.

## Setup in the GitHub UI

`gh` can create the Project, set it private, add the `Scope`/`Department`/`Priority`/`Target Date` fields, add Issues, and set single-select and date values. What the CLI cannot do — create the `Portfolio` view, prove the `Target Date` DATE subtype, or set column order — a human does in the GitHub UI: set the fields and options to exactly the target values above, keep the single `Portfolio` view with the listed columns, and disable any workflow that would auto-transition items.
