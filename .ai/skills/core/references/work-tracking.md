# Central Work Tracking Contract

This reference defines central Issue identity, taxonomy, and portfolio-index metadata. The complete request-to-closure lifecycle is canonical at `.ai/skills/work-management/references/work-management.md`; GitHub CLI conventions live in `.ai/skills/github-operations/SKILL.md`. This reference describes intent and does not by itself prove that any Issue, label, form, milestone, Project, or other GitHub state exists — confirm with a read-only `gh` receipt when it matters.

## System of Record

- All new operational work is tracked in standalone `Arzov/arz-org` Issues. Those Issues are canonical and own the body, lifecycle state, assignment and ownership, dependencies, acceptance criteria, approvals, blockers, and evidence.
- `Arzov/arz-org` is the sole repository-naming exception: it is company/ORG governance despite its `arz-` prefix and never means `Scope=ARZ`. Artifact content belongs in Issue bodies, comments, or attachments, or in approved versioned project repositories. Specs preserve approved decisions; commits, PRs, tests, ADRs, and project folders remain supporting durable memory.
- Every central operational Issue must be indexed in exactly one private organization Project, approved only as a non-canonical portfolio index. Create the canonical Issue first, then add it to the Project; indexing is mandatory but never changes lifecycle:
  - Owner: `Arzov`.
  - Title: `Arzov Work`.
  - Visibility: private.
  - Item source: only Issues from `Arzov/arz-org`; draft items and items from other repositories are forbidden.
  - Fields: native `Status` in intended UI order `Todo`, `Ready`, `In Progress`, `Blocked`, `Review`, `Done`, and `Cancelled`; single-select `Scope` with `ORG`, `ARZ`, and `STG`; single-select `Department` with `ORG`, `TCH`, and `GRW`; single-select `Priority` with `P0`, `P1`, `P2`, and `P3`; one DATE `Target Date`. `Scope=ORG` means company-wide ownership; `Department=ORG` means the Organization department.
  - View: exactly one table view named `Portfolio`, with visible columns exactly `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, and `Target Date`. It has no required saved grouping, sort, or filter.
  - Optional temporary use: operators may group or filter by `Scope` or `Department`, or filter with `assignee:@me`, then reset or discard the change without creating another saved view. Former extra saved-view proposals are superseded and are not active requirements.
- The Project never replaces the central Issue system. Do not copy Issue bodies, acceptance criteria, or lifecycle history into Project fields. If Project metadata conflicts with an Issue, the Issue wins and the index must be reconciled to it.

## Flat Issue Model and Identity

- Every new Issue is standalone. Parent Issues, child Issues, sub-Issues, nested Issues, and initiative hierarchy are forbidden.
- When one outcome contains multiple steps or deliverables, keep them as a Markdown task checklist inside that Issue.
- Create separate standalone Issues only for distinct outcomes. Record ordering or blocking as dependencies, never as hierarchy.
- Every Issue has exactly one registered scope: company `ORG`, ordinary Arzov `ARZ`, or ordinary Streeling `STG`.
- Central Issue titles are concise, human-readable descriptions of the intended outcome. They MUST NOT be prefixed with `[SCOPE][DEPARTMENT]` (for example, `[STG][TCH]`) or otherwise duplicate Scope or Department merely for classification; classification remains in the canonical `scope:*` label and the Project `Scope` and `Department` fields.
- Visible work ID: uppercase `{SCOPE_CODE}-{central-issue-number}`, for example `ORG-42` or `STG-142`. It is derived from canonical Scope plus the GitHub-assigned Issue number and is not a title prefix.
- Central branch token: lowercase `{scope-code}/{central-issue-number}-{shortname}`, for example `org/42-policy-docs` or `stg/142-team-invite`. A child/project branch uses the applicable GitFlow grammar derived from the same central Issue number; see `.ai/skills/technology/references/gitflow-guide.md`.
- The central Issue number is assigned by GitHub and is never invented or renumbered by an agent.

## Intended Canonical Taxonomy

Future external Issue/PR metadata uses these mutually consistent groups:

- **Type:** `type:feature`, `type:task`, `type:bug`, `type:chore`, `type:campaign`, `type:decision`, `type:skill-candidate`.
- **Issue shape:** `work:standalone` on every new Issue; `work:final` only on the one completing PR.
- **State:** `state:todo`, `state:ready`, `state:in-progress`, `state:review`, `state:blocked`, `state:done`, `state:cancelled`.
- **Scope:** one registered `scope:org`, `scope:arz`, or `scope:stg` label.
- **Priority:** exactly one `priority:*` label (`P0`–`P3`); default proposed `P2` when no stronger signal exists. Target Date is proposed only for time-bound work and is human-approved when set or changed.

Every Issue has exactly one type, one state, one scope, the `work:standalone` label, and one priority label. Priority defaults to proposed `P2` when no stronger signal exists; `Target Date` is optional unless work is time-bound. `state:todo` means captured work whose planning gate is incomplete; `state:ready` means that gate has passed. A blocked item records its blocker and replaces its active state with `state:blocked` until the owner deliberately resumes it. `state:done` means closed as completed; `state:cancelled` means closed as not planned with a recorded rationale. Open Issues use non-terminal states only. Project `Status` uses the corresponding display values but never replaces the Issue state.

`.github/issue-taxonomy.json` is the source of truth for label names, colors, and descriptions (including `work:final`). Any authorized agent may create labels via `gh`; exact tuples are no-ops and conflicting tuples are surfaced rather than silently overwritten. GitHub is the permission authority. Local policy does not prove external state; confirm it with a read-only receipt.

## Intended Issue Forms

The single work form collects simple-English planning inputs: goal, requirements, `Done when`, scope, owner, dependencies, an internal work checklist when needed, artifact/branch decision, evidence, human gates, optional spec links, priority, and optional Target Date. Technical paths, commands, and frozen contracts belong in leader-owned envelopes, not requester-facing forms.

Local Issue Forms define intended intake; confirm deployed GitHub state with a read-only receipt. Any authorized agent may maintain forms or GitHub state inside its envelope.

## Ownership and Lifecycle

Follow `.ai/skills/work-management/references/work-management.md` for Planning, Implementation, evidence, human terminal gates, and reopen-to-Todo reassessment. Agents mutate lifecycle only when the envelope authorizes the exact action. No state, date, closure, or reopen transition is automatic.

## Cross-Repository PR Linkage

Canonical owner: `.ai/skills/technology/references/gitflow-guide.md`.

- Every approved executable project task creates its central `{scope-code}/{issue}-{shortname}` route in `Arzov/arz-org`, including child-only changes. Create child/project routes only where their approved versioned artifacts change.
- Intermediate PRs cite the non-closing central work item. For project work, the central PR always carries `work:final` and the approved closing reference; child/project PRs are non-closing. Issue-only work records `no branch`; submodule pointers change only when explicitly planned on the central route.

## Mutation Boundary

- Issue creation, comments, labels, forms, milestones, dependency links, assignments, state changes, close/reopen, Project creation/configuration/items, Target Date updates, branches, commits, pushes, PRs, and PR labels are mutations.
- The CEO or a bounded worker may execute Git/GitHub mutations when the approved envelope states the exact operation and the runtime/provider permits it. The CEO retains fan-in; every mutation receives a read-only receipt.
- Irreversible, credential-exposing, ambiguous, or wide-blast operations require warning and exact confirmation. Completed-code closure authorizes its corresponding dependency-ordered merge sequence; cancellation authorizes only its enumerated dispositions.

Canonical owner for all `gh` mutation authority: `.ai/skills/github-operations/SKILL.md`.

- Never expose tokens. Treat irreversible or wide-blast operations (delete/rename/transfer, `--force`, bulk mutation) as things to confirm intent on first. LOC is local-only; CI and infrastructure manage only DEV and PRD.
