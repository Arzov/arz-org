# Central Work Tracking Contract

Central identity, labels, and Project metadata. Lifecycle: `.ai/skills/work-management/references/work-management.md`; CLI: `.ai/skills/github-operations/SKILL.md`. Confirm provider state with `gh`.

## System of Record
- Resolve [tracking mode](../../work-management/references/work-management.md#tracking-mode--before-kickoff) before automatic records/routes: concrete started work is tracked by default; conversation and explicit user opt-out create none. Issue/Project/numbered-route rules in this contract apply only to tracked work.
- Tracked operational work uses standalone `Arzov/arz-org` Issues. Each body contains only a concise `Objective` and actionable `Tasks`; labels, Project fields, specs, artifacts, PRs, and provider records carry the supporting metadata and detail.
- `Arzov/arz-org` is the central workspace for Arzov company/project governance and Issues. Its `arz-` prefix is consistent with `Scope=ARZ`. No manual Issue comment is added before closure. The single terminal `Resolution` comment summarizes completed work, validation, references, omissions, and residual risk. Specs preserve approved decisions; commits, PRs, tests, ADRs, attachments, and project folders remain supporting durable memory.
- Every central operational Issue must be indexed in exactly one private organization Project. Create the Issue first, then add it:
  - Owner: `Arzov`.
  - Title: `Arzov Work`.
  - Visibility: private.
  - Item source: only Issues from `Arzov/arz-org`; draft items and items from other repositories are forbidden.
  - Fields: native `Status` in UI order `Backlog`, `Todo`, `In Progress`, `Review`, `Done`, `Cancelled`; `Scope` = `ARZ`, `STG`, or `ORG`; `Department` = `TCH` or `GRW`; `Priority` = `Urgent`, `High`, `Medium`, or `Low`; one DATE `Target Date`. `Scope=ORG` covers governance, agents, and skills; `Scope=ARZ` covers the Arzov project.
  - View: exactly one table view named `Portfolio`, with visible columns exactly `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, and `Target Date`. It has no required saved grouping, sort, or filter.
  - Optional temporary use: operators may group or filter by `Scope` or `Department`, or filter with `assignee:@me`, then reset or discard the change without creating another saved view. Former extra saved-view proposals are superseded and are not active requirements.
- Authority is concern-specific: Issue = Objective, Tasks, timeline, open/closed state, Resolution; Project = `Status`, `Scope`, `Department`, `Priority`, `Target Date`. Do not duplicate Issue content in Project fields; reconcile each conflict to its owning record.
- Task start creates minimal records and an `In Progress` central route before questions; assumptions stay in-route. `Backlog` is reserved for captured, not-started work or material replanning.

## Flat Issue Model and Identity

- Every new Issue is standalone. Parent Issues, child Issues, sub-Issues, nested Issues, and initiative hierarchy are forbidden.
- When one outcome contains multiple steps or deliverables, keep them as a Markdown task checklist inside that Issue.
- Create separate standalone Issues only for distinct outcomes. Record ordering or blocking as dependencies, never as hierarchy.
- Every Issue has exactly one Project `Scope`: organization `ORG`, Arzov project `ARZ`, or Streeling `STG`.
- Central Issue titles are concise outcome descriptions. They MUST NOT prefix or duplicate `Scope` or `Department`; those values live only in `Arzov Work`.
- Visible work ID: uppercase `{SCOPE_CODE}-{central-issue-number}`, for example `ORG-230`, `ARZ-42`, or `STG-142`. It is derived from canonical Scope plus the GitHub-assigned Issue number and is not a title prefix.
- Central branch token: lowercase `{scope-code}/{central-issue-number}-{shortname}`, for example `org/230-structure-standard`, `arz/42-policy-docs`, or `stg/142-team-invite`. A child/project branch uses the applicable GitFlow grammar derived from the same central Issue number; see `.ai/skills/technology/references/gitflow-guide.md`.
- The central Issue number is assigned by GitHub and is never invented or renumbered by an agent.

## Label Taxonomy

- Every new Issue has exactly one of `type:feature`, `type:task`, `type:bug`, `type:chore`, `type:campaign`, `type:decision`, `type:skill-candidate`.
- `type:initiative` is legacy-only; never apply it to new Issues.
- `state:*`, `scope:*`, `priority:*`, and `work:*` labels are forbidden. Project fields and the standalone model own those concerns.
- `.github/issue-taxonomy.json` owns label tuples. Existing exact tuples are no-ops; conflicts surface without forced overwrite.

## Intended Issue Forms

The single work template collects only a simple-English objective and Markdown task checklist. Labels and `Arzov Work` carry classification and portfolio metadata. Detailed plans, dependencies, evidence contracts, technical paths, commands, and frozen contracts belong in leader-owned envelopes or an applicable `spec.md`, not the Issue body.

Local Issue Forms define intended intake; confirm deployed GitHub state with a read-only receipt. Any authorized agent may maintain forms or GitHub state inside its envelope.

## Ownership and Lifecycle

Follow `.ai/skills/work-management/references/work-management.md` for Planning, Implementation, evidence, human gates, and reopen-to-`Backlog`. Agents mutate lifecycle only when the envelope authorizes the exact action. No status, date, closure, or reopen transition is automatic.

## Cross-Repository PR Linkage

Canonical owner: `.ai/skills/technology/references/gitflow-guide.md`.

- Every task gets its central route before questions; known child routes start at kickoff, others during Planning.
- Intermediate PRs cite the Issue without a closing keyword. The central PR is sole completing PR; child PRs are non-closing. Issue-only work uses only the central route.

## Mutation Boundary
- Issue creation, comments, labels, forms, milestones, dependency links, assignments, state changes, close/reopen, Project creation/configuration/items, Target Date updates, branches, commits, pushes, PRs, and PR labels are mutations.
- The CEO or a bounded worker may execute Git/GitHub mutations when the approved envelope states the exact operation and the runtime/provider permits it. The CEO retains fan-in; every mutation receives a read-only receipt.
- Irreversible, credential-exposing, ambiguous, or wide-blast operations require warning and exact confirmation. Completed-code closure authorizes its corresponding dependency-ordered merge sequence; cancellation authorizes only its enumerated dispositions.

Canonical owner for all `gh` mutation authority: `.ai/skills/github-operations/SKILL.md`.

- Never expose tokens. Treat irreversible or wide-blast operations (delete/rename/transfer, `--force`, bulk mutation) as things to confirm intent on first. LOC is local-only; CI and infrastructure manage only DEV and PRD.
