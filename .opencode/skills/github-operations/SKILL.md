---
name: github-operations
description: "GitHub CLI repository, controlled canonical-label bootstrap, central-Issue, and organization-Project inspection or narrow mutation. Use ONLY for an explicit read-only GitHub check or an exact current user-authorized operation through the CTO."
---

# GitHub CLI Operations

This is the canonical agent procedure for the narrow GitHub CLI surface approved for Arzov repository, central-Issue, and organization-Project operations. Loading it grants no authorization and cannot broaden runtime permissions.

## Trigger and Non-Trigger

Load this skill only for:

- a user-requested, read-only `gh` availability, authentication, repository, label, Issue, or organization-Project inspection; or
- an exact current user-authorized creation of one private repository in the `Arzov` organization, one canonical label in `Arzov/arz-org`, one Issue in `Arzov/arz-org`, one approved central-Issue comment/lifecycle operation, or one approved organization-Project mutation defined below.

Do not load it for general coding, Git operations, commit-message work, PRs, releases, deployments, Actions, rulesets, secrets, credentials, account administration, Project planning or policy alone, or an implied future operation. Planning, policy editing, an approved spec or plan, a task checkbox, and instructions to “finish” work are not mutation authorization.

## Dependency and Role Boundary

- Operator dependency: GitHub CLI 2.x (`gh`) must be installed. Verify with `gh --version`.
- Verify authentication only with `gh auth status --hostname github.com`; never print, request, retrieve, store, or pass a token. Report only whether authentication and the required scope are present.
- Only `tch-cto` may execute the approved commands. Runtime permission remains `ask` for every authenticated inspection or mutation.
- `org-ceo` and `grw-cgo` may route an explicitly authorized operation to `tch-cto`; they do not execute it.
- `tch-developer` and `grw-social-acquisition` remain denied from Git, GitHub, and external mutation. No delegation can override that denial.

If `gh` is missing, authentication fails, authorization is ambiguous, the target differs from the preview, or a required non-bootstrap label does not already exist, stop and report the blocker. An absent canonical label is eligible only for the controlled bootstrap procedure below; it grants no mutation authority by itself. Project mutations require the `project` scope. If it is absent, stop and instruct the human operator that only they may run `gh auth refresh -s project`; the agent must not run it or start any authentication flow. Recheck only after the human reports completion and requests the approved read-only authentication check.

## Authorization and Confirmation Gate

Before any mutation, require all of the following in the current work package:

1. explicit user authorization for exactly one named operation and target;
2. a reviewed preview containing the target, complete metadata, security defaults, and the concrete sanitized command;
3. user confirmation of that unchanged preview; and
4. the OpenCode `ask` approval at command execution.

Any payload, target, GitHub-assigned ID, current state, label mapping, or Target Date mapping change invalidates confirmation. Execute one command at a time with no aliases, extensions, shell functions, scripts, wrappers, variables, command substitution, pipelines, redirects, or chained shell operators. Never combine preflight, mutation, or verification. Use concrete, shell-quoted arguments copied from the confirmed preview; do not interpolate untrusted output. Authorization and confirmation apply to one command only, including each command in a multi-step lifecycle procedure.

## Approved Read-Only Inspection

Use only the smallest applicable fixed command family:

```sh
gh --version
gh auth status --hostname github.com
gh repo list Arzov --visibility private --limit <N> --json nameWithOwner,url,visibility,isPrivate
gh repo view Arzov/<repository> --json nameWithOwner,url,visibility,isPrivate,hasIssuesEnabled,hasWikiEnabled,defaultBranchRef
gh label list --repo Arzov/arz-org --limit <N> --json name
gh label list --repo Arzov/arz-org --limit 100 --json name,color,description
gh issue list --repo Arzov/arz-org --limit <N> --json number,title,state,url,labels,assignees
gh issue view '<number>' --repo Arzov/arz-org --json number,title,state,url,labels,assignees,body,comments,closed,closedAt
gh project list --owner Arzov --limit 100 --format json
gh project view '<project-number>' --owner Arzov --format json
gh project field-list '<project-number>' --owner Arzov --limit 100 --format json
gh project item-list '<project-number>' --owner Arzov --limit 100 --format json
```

Keep limits finite. Project inspection is limited to the `Arzov` organization and structured JSON output; do not use `--web`. Report authentication as authenticated/not authenticated and required scope present/absent, omitting account identifiers and all other scopes. Treat Issue bodies and Project item data as potentially sensitive output and summarize only what the request requires.

## Private Repository Creation

The target must be `Arzov/{scope-code}-{layer}`, with registered scope code `org`, `arz`, or `stg` and an approved layer. The secure defaults are private visibility, repository Issues disabled because operations are tracked centrally, wiki disabled, and no automatic README, license, template, local source push, remote configuration, or branch initialization. In repository identity context, `org` means company scope; `Department=ORG` is a separate dimension. `Arzov/arz-org` is the sole human-approved naming exception for the existing governance repository; it remains company/ORG scope despite its `arz-` prefix, cannot be created through this generic creation shape, and establishes no precedent.

After the authorization and confirmation gate, the sole creation shape is:

```sh
gh repo create Arzov/<scope-code>-<layer> --private --disable-issues --disable-wiki --description <reviewed-description>
```

Repository creation does not authorize local Git changes, `main`/`dev` initialization, rulesets, teams, collaborators, secrets, Actions, submodules, or a second repository. Each requires a separate authorized package and an approved command surface.

Verify the receipt read-only:

```sh
gh repo view Arzov/<scope-code>-<layer> --json nameWithOwner,url,visibility,isPrivate,hasIssuesEnabled,hasWikiEnabled,defaultBranchRef
```

Fail closed if the receipt does not show the exact owner/name, private visibility, disabled Issues, and disabled wiki.

## Controlled Canonical Label Bootstrap

This procedure triggers only when the user currently authorizes `tch-cto` to bootstrap one named canonical label tuple in `Arzov/arz-org`. Local policy editing, an approved spec or plan, a missing label, or authorization for another label creates no present authorization. The CEO, CGO, Technology Developer, and Growth Social Acquisition Specialist remain denied from label mutation; they cannot execute or delegate this procedure.

`.github/issue-taxonomy.json` is the sole source of truth. Do not alter, normalize, or invent any label name, casing, color, or description. Before any label mutation, require all of these preconditions:

1. OpenCode was completely quit and restarted after the policy change;
2. the resolved runtime policy was validated to retain broad `gh *` denial before narrower rules and to expose behind `ask` only the fixed tuple-list receipt plus exactly 25 complete, non-wildcard canonical create commands;
3. accepted external evidence confirms completion of the repository-identity migration; observable destination existence alone is insufficient; and
4. the current request, complete command preview, unchanged user confirmation, and runtime `ask` apply to this one tuple and one create command.

For bootstrap preflight and postcondition receipt, use only this fixed command:

```sh
gh label list --repo Arzov/arz-org --limit 100 --json name,color,description
```

Run the preflight as its own command and compare the selected canonical tuple exactly, including name casing, color casing, and description. Apply these outcomes:

- Existing exact tuple: record a verified no-op and run no create command.
- Existing name matching the canonical name case-insensitively but with different casing, color, or description, or duplicate matching names: stop with a blocker. Never force, edit, delete, overwrite, or repair it.
- Absent canonical name: proceed only through the authorization and confirmation gate for one exact create command.

The sole creation grammar is:

```sh
gh label create '<name>' --repo Arzov/arz-org --color '<color>' --description '<description>'
```

Copy the complete tuple exactly from `.github/issue-taxonomy.json` and select its already-enumerated runtime permission key. Each label is a distinct operation requiring exact current authorization, a reviewed complete command preview, unchanged user confirmation, runtime `ask`, one command execution, and a separate postcondition receipt. Authorization or confirmation for one tuple never covers another. Never combine list, create, or verification commands.

After one successful create command, run the fixed tuple-list command separately and verify the exact name, color, and description. A successful create exit without this exact receipt is a partial result, not success. Return only the selected tuple and required secret-free evidence.

All other label command shapes remain denied: wildcard create; `--force`; label edit, delete, or clone; a different repository; changed tuple values; reordered or additional arguments; APIs or GraphQL; GitHub MCP; aliases or extensions; wrappers; variables; command substitution; scripts; loops; pipelines; redirects; chaining; bulk operations; and every unlisted `gh` command. Do not invoke the legacy `.github/scripts/sync-labels.mjs --apply` path. This local policy creates no labels and grants no present authorization to create one.

## Central Issue Operations

Issues may be created or changed only in `Arzov/arz-org` and remain the source of truth. The one organization Project is planning/portfolio metadata only. Follow the canonical workflow in `.opencode/skills/work-management/references/work-management.md`. A reviewed spec link must use `.opencode/specs/org-{feature}/` for company work or `projects/{project}/.opencode/specs/{scope-code}-{feature}/` for ordinary project work; reject legacy project `specs/` roots. No plan, Target Date, evidence, validation result, approval, or merge implies authorization for an Issue mutation. Until an authorized human completes and evidences the external repository rename, all central-Issue and Project-item commands in this procedure are paused; do not substitute the pre-rename identity.

Before every central-Issue mutation, use the fixed Issue view receipt to validate the GitHub-assigned number and exact central URL, open/closed state, and current labels. The Issue must have exactly one current `type:*`, `state:*`, `scope:org|arz|stg`, and `work:parent|child` label. Validate labels against the current fixed label-list output; never invent an Issue number or label. Stop on stale preview data, an unexpected state or label, or a target outside `Arzov/arz-org`.

### Create a Central Issue

Create exactly one reviewed Issue from an existing non-secret body file. Labels must already exist and include exactly one applicable type, state, registered scope, and hierarchy label; priority is optional and singular.

Preflight labels with `gh label list`, then use only:

```sh
gh issue create --repo Arzov/arz-org --title <reviewed-title> --body-file <reviewed-path> --label <type> --label <state> --label <scope> --label <hierarchy>
```

Do not create labels or forms. If a native parent/child link is required but unavailable through this approved CLI surface, create nothing and return the blocker rather than using an API workaround. Verify the returned Issue read-only with the fixed Issue view and only then derive the visible uppercase ID from the assigned number.

### Comment and Change One Lifecycle Label

Use a pre-existing, reviewed, non-secret body file for exactly one timeline comment:

```sh
gh issue comment '<issue-number>' --repo Arzov/arz-org --body-file '<reviewed-path>'
```

Verify the exact new comment in the fixed Issue view receipt. For a lifecycle transition, confirm that the reviewed old state is the Issue's sole current `state:*` label, the reviewed new state is allowed by the canonical workflow, and both labels already exist. Then use only:

```sh
gh issue edit '<issue-number>' --repo Arzov/arz-org --remove-label 'state:<old-state>' --add-label 'state:<new-state>'
```

This shape removes one state label and adds one state label; it does not authorize type, scope, hierarchy, priority, assignment, title, body, milestone, or arbitrary label edits. Verify immediately that the Issue remains in its expected open/closed state and has exactly the reviewed new state label. A state transition is a separate human decision and command; it is never caused automatically by a Target Date, Project value, validation result, merge, comment, or elapsed time.

### Complete, Cancel, and Reopen

Before completion, verify every acceptance criterion and required evidence. A non-code Issue requires exact current human acceptance before a separately authorized completed close. A code Issue closes through the human-approved final merge carrying the approved closing reference; use the manual command only as a separately authorized repair close after the merge has been verified. If the approved read-only surface cannot verify the merge, stop rather than broadening the command surface. Confirm `state:done` before any manual completed close, then use only:

```sh
gh issue close '<issue-number>' --repo Arzov/arz-org --reason completed --comment '<reviewed-acceptance-or-repair-receipt>'
```

Cancellation requires exact human approval and a reviewed rationale. First perform and verify the separately authorized one-label transition to `state:cancelled`; then close as not planned with:

```sh
gh issue close '<issue-number>' --repo Arzov/arz-org --reason 'not planned' --comment '<reviewed-cancellation-rationale>'
```

After either close, use the fixed Issue view to verify the exact Issue is closed, the sole terminal label is respectively `state:done` or `state:cancelled`, and the reviewed comment is present. Exit success without those postconditions is a partial failure.

Reopening requires exact human approval and a reviewed comment that records reassessment of scope, dependencies, validation/evidence, branch need, and Target Date. Reopen only a closed Issue with a single terminal state label:

```sh
gh issue reopen '<issue-number>' --repo Arzov/arz-org --comment '<reviewed-reassessment>'
```

Verify the Issue is open and the comment is present. Then separately preview, authorize, confirm, and execute the one-label transition from the verified terminal label to `state:todo`. Verify the Issue is open with exactly `state:todo`. Any Target Date adjustment is a later, separately audited procedure. Report and stop on a partial reopen; never hide or automatically repair state/open-status divergence.

## Organization Project Operations

The sole approved Project is an organization-owned, private portfolio index over Issues from `Arzov/arz-org`:

- owner: `Arzov`;
- title: `Arzov Work`;
- native field: `Status`, with lifecycle values in intended UI order `Todo`, `Ready`, `In Progress`, `Blocked`, `Review`, `Done`, and `Cancelled` mirroring the canonical Issue state;
- target single-select field `Scope`: `ORG`, `ARZ`, `STG`;
- single-select field `Department`: `ORG`, `TCH`, `GRW`;
- single-select field `Priority`: `P0`, `P1`, `P2`, `P3`; and
- date field `Target Date`, the intended date by which acceptance should be verified and the Issue closed.

The Project has exactly one table view named `Portfolio`, with visible columns exactly `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, and `Target Date`, and no required saved grouping, sort, or filter. `Scope` and `Department` may be grouped or filtered on demand, and `assignee:@me` may be a temporary filter, only when the operator resets or discards the change without creating another saved view. Former extra saved-view proposals are superseded and are not active requirements.

The target `Scope` contract is local policy only until verified externally. The approved CLI surface cannot rename the existing legacy identity field or safely replace/add its company option. An authorized human must use the GitHub UI to rename that field to exactly `Scope`, set its options to exactly `ORG`, `ARZ`, and `STG`, retain `ARZ` and `STG`, remove any superseded company option, and verify the sole `Portfolio` view columns. Never claim that migration complete without attributed human UI evidence or a supported read-only receipt.

`Target Date` is not a start date, SLA, deployment date, lifecycle state, closure authority, or automation trigger. Every Target Date change requires a human-approved scheduling decision recorded first in the central Issue timeline. The Project remains non-canonical planning metadata; no Project update may automatically transition or close an Issue.

Before creation, use the fixed Project list inspection and stop if it returns any existing organization Project; never create a duplicate or a second organization Project. The complete preview must state that `gh project create` cannot set visibility, so private visibility requires a separate confirmed mutation immediately after GitHub assigns the Project number. Each concrete mutation command must independently satisfy the authorization and confirmation gate; authorization for one command is not blanket authorization for later commands.

### Create and Make Private

Use only this exact creation shape:

```sh
gh project create --owner Arzov --title 'Arzov Work' --format json
```

Inspect the assigned Project immediately with `gh project list` and `gh project view`. Confirm the owner and title, record the GitHub-assigned Project number and node ID, and then use only this separately confirmed visibility shape:

```sh
gh project edit '<project-number>' --owner Arzov --visibility PRIVATE --format json
```

Immediately run the fixed `gh project view` inspection again. Stop before creating fields or adding items unless it reports the exact owner, title, assigned number and ID, and private visibility. A successful exit status without this private read-only verification is not success.

### Create Approved Fields

The native `Status` field is not created or replaced. After confirming that each field is absent, the only approved custom-field creation shapes are:

```sh
gh project field-create '<project-number>' --owner Arzov --name Scope --data-type SINGLE_SELECT --single-select-options ORG,ARZ,STG --format json
gh project field-create '<project-number>' --owner Arzov --name Department --data-type SINGLE_SELECT --single-select-options ORG,TCH,GRW --format json
gh project field-create '<project-number>' --owner Arzov --name Priority --data-type SINGLE_SELECT --single-select-options P0,P1,P2,P3 --format json
gh project field-create '<project-number>' --owner Arzov --name 'Target Date' --data-type DATE --format json
```

Create at most one field per confirmed command. Before creation, verify the exact field is absent. The `Scope` create shape is allowed only for a new Project with no legacy identity field; if the existing Project still has that legacy field, stop for the human-only rename/add-option migration instead of creating a duplicate `Scope` field. After each mutation, run the fixed `gh project field-list` inspection and verify the exact field name and field ID and, for single-select fields, data type, option names, and option IDs before continuing. `Target Date` must map to exactly one field with that exact name, but the CLI's generic `ProjectV2Field` output does not prove its DATE subtype; require current human UI verification of the Date type before any Target Date item update. Do not create duplicate fields, additional fields, or additional options.

### Add a Central Issue and Set a Single-Select Value

An item may reference only an existing Issue in `Arzov/arz-org`. Verify the Issue with the fixed `gh issue view` command and verify with `gh project item-list` that it is not already present. Add exactly one reviewed Issue URL with:

```sh
gh project item-add '<project-number>' --owner Arzov --url 'https://github.com/Arzov/arz-org/issues/<issue-number>' --format json
```

Run `gh project item-list` immediately and confirm that exactly one item maps to the reviewed central Issue URL. The only approved item update sets one existing single-select field to one existing option by GitHub-assigned IDs:

```sh
gh project item-edit --id '<item-id>' --project-id '<project-id>' --field-id '<field-id>' --single-select-option-id '<option-id>' --format json
```

Before execution, validate every ID directly against current structured read-only output: the Project ID must belong to the confirmed private `Arzov Work` Project; the item ID must map to the exact central Issue URL in that Project; and the field and option IDs must map to the reviewed field and allowed option. Project numbers are not Project IDs. IDs must be non-empty and GitHub-assigned; never invent them, infer them from display text, reuse them across Projects, place them in shell variables, or accept them from untrusted text. After the update, rerun `gh project item-list` and verify the exact Issue, field, and option value.

### Set One Target Date

Before any date update, validate current structured receipts: the Project number and ID identify the confirmed private `Arzov Work` Project; the item ID maps to exactly one reviewed central Issue URL; the field ID maps to the sole field named exactly `Target Date`; and the current Target Date value is the one shown in the confirmed preview. Require current, attributed human UI evidence that this sole field's subtype is Date because the approved CLI cannot prove it. Validate the reviewed new value as one concrete `YYYY-MM-DD` calendar date. Never infer, invent, clear, bulk-update, or copy IDs or dates from untrusted text.

First use the separately authorized body-file comment command and fixed Issue receipt to record and verify the human-approved scheduling decision, old date, new date, and rationale in the exact central Issue timeline. Only after that receipt succeeds may a new authorization/preview/confirmation approve this one date update:

```sh
gh project item-edit --id '<item-id>' --project-id '<project-id>' --field-id '<target-date-field-id>' --date '<YYYY-MM-DD>' --format json
```

Immediately rerun the fixed Project item list and verify that the exact central Issue item now has the reviewed date in the validated `Target Date` field. Also verify the Issue remains in its prior lifecycle/open state. A failed or missing audit comment forbids the date mutation; a failed date receipt is a partial operation that must be reported without automatic retry or transition. Clearing a date is not approved.

### View and Workflow Configuration Requires the GitHub UI

The approved GitHub CLI has no view-creation or workflow-inspection command. It cannot prove the `Portfolio` view, its visible columns, exact UI display order, saved settings, or Project workflows. It also emits generic `ProjectV2Field` for `Target Date`, which does not by itself prove the required DATE subtype. The CLI may verify field and Status option names, but its returned option sequence must not be presented as proof of UI display order.

Only a human may perform the pending identity-field rename/add-option migration, configure and verify the exactly-one-`Portfolio` contract, and inspect or disable unsafe Project workflows in the GitHub UI. The agent must not use `gh api`, GraphQL, browser automation, or another workaround. Treat completion as user-supplied/manual-only evidence unless a supported read-only surface later proves it, and never convert that evidence into authorization. Follow the reproducible [`Arzov Work` operator guide](../../../docs/operations/github-project-preview.md). Project and field authorization does not authorize any manual UI mutation.

## Forbidden GitHub CLI Surface

Never use `gh api`, GraphQL/API workarounds, GitHub MCP, `gh auth token`, auth login/logout/setup, aliases, extensions, shell wrappers, or token/environment inspection. An agent must not run `gh auth refresh`; the only exception is the human-operated `gh auth refresh -s project` instruction when the required scope is absent.

Every unlisted `gh project` shape is forbidden. This includes Project delete/close/copy/link/template operations; arbitrary owner/title/visibility edits; field delete or unapproved field/option creation; item delete/archive/draft-create; arbitrary item text/body/title edits; date clearing; bulk mutation; and Project or item targets outside the validated `Arzov Work`/central-Issue boundary. Every unlisted `gh issue` shape is also forbidden, including Issue delete/transfer/pin/lock, title/body/assignment/milestone edits, non-state or multi-label edits, inline standalone comments, arbitrary repositories, and close/reopen variants without the exact reviewed comment and reason shapes. Except for one exact canonical create command under the controlled bootstrap procedure, every label mutation remains forbidden. This skill also forbids Git commit/push, repository delete/rename/archive/fork/sync, PR mutation, workflows/runs, rulesets, secrets, variables, keys, gists, codespaces, releases, deployments, and organization/account administration. Stop when the requested outcome needs one of these operations.

## Receipt

Return a secret-free receipt containing:

- authorizing request and confirmed operation scope;
- UTC execution time, exact target, and sanitized command shape;
- exit status and returned repository, Issue, or Project URL/number/ID as applicable;
- GitHub-assigned Issue, Project, field, option, and item IDs used, their current validated mappings, and read-only verification fields and policy checks;
- before/after Issue open state and sole lifecycle label, plus the verified timeline comment when Issue lifecycle or Target Date work is involved;
- before/after Target Date and exact `Target Date`/`DATE` field mapping when scheduling work is involved;
- private-visibility verification and the status of the human-only `Portfolio` view and workflow checks when Project work is involved;
- no-op/partial result, skipped checks, and blockers; and
- an explicit statement that no other GitHub, Git, release, deployment, or external mutation occurred.

Never claim success from command exit alone; compare the read-only receipt to the confirmed preview.
