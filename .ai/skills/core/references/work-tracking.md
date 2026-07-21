# Central Work Tracking Contract

This reference defines central Issue identity, taxonomy, and portfolio-index metadata. The complete request-to-closure lifecycle is canonical at `.ai/skills/work-management/references/work-management.md`; GitHub CLI conventions live in `.ai/skills/github-operations/SKILL.md`. This reference describes intent and does not by itself prove that any Issue, label, form, milestone, Project, or other GitHub state exists — confirm with a read-only `gh` receipt when it matters.

## System of Record

All new operational work is tracked in `Arzov/arz-org` Issues. Those Issues are canonical and own the body, lifecycle state, assignment and ownership, hierarchy, dependencies, acceptance criteria, approvals, blockers, and evidence. `Arzov/arz-org` is the sole repository-naming exception: it is company/ORG governance despite its `arz-` prefix and never means `Scope=ARZ`. Artifact content belongs in Issue bodies, comments, or attachments, or in approved versioned project repositories. Specs preserve approved decisions; commits, PRs, tests, ADRs, and project folders remain supporting durable memory.

The agent-artifact exception in `.ai/skills/work-management/references/work-management.md` is not central operational work and therefore requires no Issue or Project item. It covers changes whose objective is an agent, skill, command, plugin, agent runtime/discovery/permission configuration, agent instruction, or agent-system documentation. Such changes may use the currently checked-out branch, including `main` or an active scope/project branch. If an Issue already exists, it remains canonical for its own lifecycle, but the exception does not require creating or linking one solely for the agent-artifact change.

Every central operational Issue must be indexed in exactly one private organization Project, which is approved only as a non-canonical portfolio index. Create the canonical Issue first, then add it to the Project; indexing is mandatory but never changes lifecycle:

- Owner: `Arzov`.
- Title: `Arzov Work`.
- Visibility: private.
- Item source: only Issues from `Arzov/arz-org`; draft items and items from other repositories are forbidden.
- Fields: native `Status` in intended UI order `Todo`, `Ready`, `In Progress`, `Blocked`, `Review`, `Done`, and `Cancelled`; single-select `Scope` with `ORG`, `ARZ`, and `STG`; single-select `Department` with `ORG`, `TCH`, and `GRW`; single-select `Priority` with `P0`, `P1`, `P2`, and `P3`; one DATE `Target Date`. `Scope=ORG` means company-wide ownership; `Department=ORG` means the Organization department.
- View: exactly one table view named `Portfolio`, with visible columns exactly `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, and `Target Date`. It has no required saved grouping, sort, or filter.
- Optional temporary use: operators may group or filter by `Scope` or `Department`, or filter with `assignee:@me`, then reset or discard the change without creating another saved view. Former extra saved-view proposals are superseded and are not active requirements.

The Project never replaces the central Issue system. Do not copy Issue bodies, acceptance criteria, or lifecycle history into Project fields. If Project metadata conflicts with an Issue, the Issue wins and the index must be reconciled to it.

## Hierarchy and Identity

- An initiative is a parent planning outcome and may have one level of direct executable child Issues.
- Executable children cannot have children. Initiatives cannot be nested.
- Each child belongs to one initiative and exactly one registered scope: company `ORG`, ordinary Arzov `ARZ`, or ordinary Streeling `STG`.
- Visible work ID: uppercase `{SCOPE_CODE}-{central-issue-number}`, for example `ORG-42` or `STG-142`.
- Central branch token: lowercase `{scope-code}/{central-issue-number}-{shortname}`, for example `org/42-policy-docs` or `stg/142-team-invite`. A child/project branch uses the applicable GitFlow grammar derived from the same central Issue number; see `.ai/skills/tch-cto-playbook/references/gitflow-guide.md`.
- The central Issue number is assigned by GitHub and is never invented or renumbered by an agent.

## Intended Canonical Taxonomy

Future external Issue/PR metadata uses these mutually consistent groups:

- **Type:** `type:initiative`, `type:feature`, `type:task`, `type:bug`, `type:chore`, `type:campaign`, `type:decision`, `type:skill-candidate`.
- **Hierarchy:** `work:parent` or `work:child` on Issues; `work:final` only on the one completing PR.
- **State:** `state:todo`, `state:ready`, `state:in-progress`, `state:review`, `state:blocked`, `state:done`, `state:cancelled`.
- **Scope:** one registered `scope:org`, `scope:arz`, or `scope:stg` label.
- **Priority:** at most one approved `priority:*` label when prioritization is required.

Every Issue has exactly one type, one state, one scope, and one hierarchy label. `state:todo` means captured work whose planning gate is incomplete; `state:ready` means that gate has passed. A blocked item records its blocker and replaces its active state with `state:blocked` until the owner deliberately resumes it. `state:done` means closed as completed; `state:cancelled` means closed as not planned with a recorded rationale. Open Issues use non-terminal states only. Project `Status` uses the corresponding display values but never replaces the Issue state.

`.github/issue-taxonomy.json` is the source of truth for label names, colors, and descriptions (including `work:final`); this reference does not duplicate those tuples. Only the CTO creates labels, via `gh` behind the runtime `ask`; existing exact tuples are no-ops and a name that exists with a different color/description is a conflict to surface, not to overwrite with `--force`. GitHub is the permission authority — the agent does not maintain a per-command allowlist.

Local policy and taxonomy files describe intent; they do not by themselves prove that a given label, Issue, or Project field exists externally. Confirm with a read-only `gh` receipt when it matters.

## Intended Issue Forms

Future forms correspond to initiative, feature, task, bug, chore, campaign, decision, and skill candidate. Forms must collect the applicable outcome, registered scope code, department, owner, dependencies, allowed/forbidden writes, frozen contracts, acceptance criteria, validation/evidence, human gates, branch/no-branch decision, Target Date synchronization, terminal approval, and spec/artifact links. Specification links use `.ai/specs/org-{feature}/` for company scope or `projects/{project}/.opencode/specs/{scope-code}-{feature}/` for ordinary project scope; legacy project `specs/` roots are invalid. Blank Issues are not part of the intended model, and execution must not depend on the portfolio index.

Issue Forms remain a future operational artifact; labels are created via `gh` under `github-operations`. Confirm what actually exists externally with a read-only `gh` receipt rather than assuming from local files. Leaves never create `.github/**` files or mutate GitHub.

## Ownership and Lifecycle

Follow `.ai/skills/work-management/references/work-management.md` for intake, the Ready planning gate, Target Date audit, state transitions, evidence review, human completion/cancellation gates, and reopen-to-Todo reassessment. Leaders delegate through `delegation-contract.md`; leaves submit evidence and never mutate the Issue. No state, date, closure, or reopen transition is automatic.

## Cross-Repository PR Linkage

When a child/project executable artifact changes, its branch decision records the paired central `{scope-code}/{central-issue-number}-{shortname}` branch and the applicable child GitFlow branch for the same child. For cross-repository code work, the central branch is the Issue-scoped coordinator and has exactly one empty coordination commit only when it otherwise has no central versioned artifact. Central-only versioned work records only the central branch; Issue-only work records `no branch`. Neither route authorizes a submodule-pointer change.

Every executing-repository PR cites the exact child non-closing reference, for example:

```text
Arzov/arz-org#142
```

For cross-repository code work, child PRs use the non-closing reference and never carry `work:final`. After all recorded participating child PRs merge to their planned targets, the central coordinator PR alone may open; it links child PR/SHA receipts without duplicating canonical Issue lifecycle or evidence, carries `work:final` and the approved closing reference, and closes through its human-approved merge to central `main`. Normal child feature/fix/chore PRs target `dev`; release/hotfix PRs target `main`; required post-release/hotfix reconciliation to `dev` participates unless a human-recorded exception applies. Retain the central branch through the verified closure receipt; do not delete it automatically. A central PR is not required for central-only non-code or planning work unless it has a versioned central artifact; empty commits are not normal outside the narrow coordination exception. None of this deploys, releases, or promotes code. Automation may validate this contract in a future slice but must never auto-approve or auto-merge.

## Mutation Boundary

Issue creation, comments, labels, forms, milestones, hierarchy links, assignments, state changes, close/reopen, Project creation/configuration/items, Target Date updates, and PR labels are external mutations. Only the CTO executes them, via `gh` behind the runtime `ask`; GitHub enforces the actual permissions. The CEO and CGO route an authorized operation to the CTO; both leaves remain denied from Git and GitHub regardless. Planning or acceptance is not by itself an instruction to mutate — but once the user asks for a GitHub change, the CTO carries it out under `ask` without a separate multi-step approval ceremony.

Never expose tokens. Treat irreversible or wide-blast operations (delete/rename/transfer, `--force`, bulk mutation) as things to confirm intent on first. LOC is local-only; CI and infrastructure manage only DEV and PRD.
