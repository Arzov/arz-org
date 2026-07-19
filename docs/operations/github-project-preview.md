# `Arzov Work` Project — Pending Scope Migration and Historical Preview

Status: active target contract · Last contract update: 2026-07-19 · External execution by this work package: none

> **PENDING EXTERNAL EVIDENCE — HUMAN-ONLY MIGRATIONS:** The current local contract targets repository `Arzov/arz-org` and field `Scope`, but this local task did not rename the repository or perform any field, option, view, workflow, or other external change. Follow the separate [repository identity runbook](repository-identity-migration.md) before using the future Issue/item source. Do not claim either migration complete until an authorized human supplies attributed evidence or an approved read-only receipt establishes the relevant result.

This guide defines the target configuration and exact human-only UI migration for organization Project #6, `Arzov Work`. The lifecycle and scheduling semantics remain canonical in the [work-management reference](../../.opencode/skills/work-management/references/work-management.md), and the authorization boundary remains canonical in the [GitHub operations skill](../../.opencode/skills/github-operations/SKILL.md). Reading or editing this guide authorizes no GitHub, Git, browser, API, workflow, authentication, or other external mutation.

## Active Target Contract

| Property | Required target value |
|---|---|
| Owner | Organization `Arzov` |
| GitHub Project | `Arzov Work`, Project #6, open and private |
| Role | Non-canonical planning/portfolio index; Issues remain canonical |
| Item source | Issues from `Arzov/arz-org` only; no draft items or items from other repositories |
| Native `Status` | Intended UI order: `Todo`, `Ready`, `In Progress`, `Blocked`, `Review`, `Done`, `Cancelled` |
| `Scope` | Single select with exactly `ORG`, `ARZ`, `STG` |
| `Department` | Single select with exactly `ORG`, `TCH`, `GRW` |
| `Priority` | Single select with exactly `P0`, `P1`, `P2`, `P3` |
| `Target Date` | Exactly one field of type DATE |
| View | Exactly one table view named `Portfolio` |
| Visible columns | Exactly `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, `Target Date` |
| Saved view settings | No required grouping, sort, or filter |

`ORG`, `ARZ`, and `STG` are scopes; `ORG`, `TCH`, and `GRW` are departments. `Scope=ORG` means company-wide ownership, while `Department=ORG` means the Organization department; the field/context distinguishes these uses. `Scope` and `Department` may be used for optional on-demand grouping or filtering, and `assignee:@me` may be a temporary filter. Reset or discard temporary changes without creating another saved view or changing the baseline `Portfolio` view.

Central Issues own bodies, lifecycle state, assignment and ownership, hierarchy, dependencies, acceptance criteria, approvals, blockers, scheduling decisions, evidence, and closure history. The GitHub Project must not duplicate those records. If Project metadata conflicts with an Issue, the Issue wins. No workflow may automatically change lifecycle, Target Date, or closure state.

## Evidence Boundary

The following facts are **not established by this local task** and remain pending external evidence: the identity-field rename, exact Scope options, exact Status UI order, Target Date subtype, sole-view count, table layout and column order, baseline grouping/sort/filter state, and workflow configuration. GitHub CLI cannot safely rename the existing custom identity field or inspect the view/workflow details needed for complete proof. Do not fill those gaps with generic API/GraphQL, browser automation, GitHub MCP, or another workaround.

### Historical pre-migration evidence — 2026-07-19, non-active

Read-only receipts supplied before this target migration identified `Arzov Work` Project #6 as open and private with 0 items. They showed the former single-select identity field named `Project` with `ARZ` and `STG`, plus `Department`, `Priority`, and `Target Date`. They also returned Status options in the sequence `Todo`, `In Progress`, `Done`, `Ready`, `Blocked`, `Review`, `Cancelled`. These are dated pre-migration observations only: they do not satisfy the active target contract, prove UI order or DATE subtype, or show that any correction occurred.

## Exact Human-Only GitHub UI Migration

Every step below is an external operation for an authorized human. Agents must not perform it. Stop on every mismatch; do not create duplicates, silently repair unexpected state, delete or repurpose another field/view, or continue on assumptions.

### 1. Open and confirm `Arzov Work`

1. In the GitHub organization UI, open `Arzov` → **Projects** → `Arzov Work` and confirm the URL identifies Project #6.
2. Confirm the Project is open, organization-owned by `Arzov`, and **Private**.
3. Stop if owner, number, title, open state, or visibility differs. Do not copy, replace, delete, close, or repurpose another Project.

### 2. Rename the existing identity field; do not create a duplicate

1. In Project **Settings** → fields, locate the single existing identity field named `Project` or `Scope`. Stop if both or neither exists; do not create a duplicate identity field.
2. Before changing it, verify its type is single select and it contains `ARZ` and `STG`. Its company option may be absent or may still use the explicitly superseded legacy code `CMP`. Stop if the field is duplicated, has another type, or has any other unexpected option.
3. If the field is named `Project`, rename that existing field to exactly `Scope`. If it is already named `Scope`, retain it. **Do not create a second field.**
4. Set the company option to `ORG`: rename the superseded legacy `CMP` option to `ORG` when present, or add `ORG` when no company option exists. Retain `ARZ` and `STG`; do not rename or replace them. Do not leave the legacy company option or create duplicate `ORG` options.
5. Reopen the field and verify its name is exactly `Scope`, its type is single select, and its options are exactly `ORG`, `ARZ`, `STG`, with no missing, duplicate, or extra option. Stop and record the mismatch if the exact result is not present.

### 3. Verify the other fields

1. Verify native `Status` has exactly this intended UI order: `Todo`, `Ready`, `In Progress`, `Blocked`, `Review`, `Done`, `Cancelled`. Do not create a second Status field.
2. Verify `Department` is single select with exactly `ORG`, `TCH`, `GRW`, and `Priority` is single select with exactly `P0`, `P1`, `P2`, `P3`.
3. Verify exactly one field is named `Target Date` and the UI identifies its type as **Date**. A generic CLI field type or matching name alone is insufficient.
4. Stop on any missing, duplicated, extra, mistyped, or misconfigured field/option. Any corrective mutation beyond the approved migration needs separate exact human authorization.

### 4. Update and retain the sole `Portfolio` view

1. Return to the Project and confirm exactly one saved view/tab exists and is named `Portfolio`. Stop if another saved view exists; do not delete, rename, merge, or repurpose it without separate exact human authorization.
2. Open `Portfolio`, select **Table** layout, and use the **Fields** menu to show only `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, and `Target Date`.
3. Drag the visible columns into exactly that order. Hide every other field.
4. Clear saved grouping, sorting, and filtering. Confirm there is still exactly one saved view/tab named `Portfolio`; do not create another view.
5. Optional Scope/Department grouping or filtering and `assignee:@me` filtering are temporary only. Discard or reset them, reopen `Portfolio`, and verify the exact baseline and sole-view count remain unchanged.

### 5. Inspect workflows and canonical boundaries

1. Open Project **Settings** → **Workflows** and inspect every enabled built-in or custom workflow.
2. Verify no workflow automatically adds items, changes Status or Scope, archives items, reacts to Issue/PR close or reopen, changes Target Date, or treats a date as a state, escalation, or closure trigger.
3. Record every workflow name and enabled/disabled state. Stop and obtain separate exact authorization before disabling or otherwise changing any unexpected workflow.
4. Verify every current item, if any, is an Issue from `Arzov/arz-org`; no draft or other-repository item is permitted. Do not copy Issue bodies, acceptance, lifecycle history, approvals, or evidence into fields.

Project workflows must not automatically approve, transition, close, reopen, retarget, publish, deploy, or override the canonical Issue. Human lifecycle, Target Date, cancellation, terminal, and reopen gates remain unchanged.

## Required Attributed Evidence

The authorized human records secret-free evidence with the Project URL, inspection date, reviewer identity, and redacted screenshots or written observations. Attribute each fact as human-observed, machine-visible, or unresolved; never present this local edit or dated pre-migration receipts as proof of completion.

- [ ] Confirmed organization `Arzov`, `Arzov Work`, Project #6, open and private.
- [ ] Confirmed the existing single-select identity field is named exactly `Scope`; no duplicate identity field was created.
- [ ] Confirmed Scope options are exactly `ORG`, `ARZ`, `STG`, with no superseded company option remaining.
- [ ] Confirmed Status UI order is exactly Todo, Ready, In Progress, Blocked, Review, Done, Cancelled.
- [ ] Confirmed Department and Priority options match the active target contract.
- [ ] Confirmed exactly one `Target Date` field and UI type Date.
- [ ] Confirmed exactly one saved table view named `Portfolio`.
- [ ] Confirmed visible columns are exactly Title, Assignees, Status, Scope, Department, Priority, Target Date, in that order.
- [ ] Confirmed no required saved grouping, sort, or filter and no extra saved view.
- [ ] Confirmed every workflow was inspected and recorded; no unsafe automatic lifecycle/scope/date behavior remains enabled.
- [ ] Confirmed every current item, if any, comes only from `Arzov/arz-org`.
- [ ] Recorded any mismatch or unresolved fact and stopped rather than claiming completion.
- [ ] Recorded that this local documentation task performed no external step.

Do not include tokens, unrelated private item content, account details, or other secrets in the evidence.

## Historical Evidence — Original 2026-07-18 Non-Executed Creation Preview

> **Dated supersession note (2026-07-19):** The following material is preserved as historical evidence of the 2026-07-18 proposal. That prior work package executed no command and created or configured no GitHub state. Its four-view proposal is superseded by the active exactly-one-`Portfolio` contract above. References below to `By Project`, `By Department`, or `My Work` describe history only and are not current requirements or instructions.

### GitHub Project Creation Preview — Not Executed

Date: 2026-07-18 · Status: documentation-only preview

No command in this historical preview was executed by that prior work package. No Project, field, view, item, Issue, label, repository, authentication scope, credential, or other GitHub state was claimed to exist or to have changed. The preview recorded the then-fixed Project metadata and exact non-executed operation shapes.

### Fixed Metadata (historical preview)

| Property | Exact value |
|---|---|
| Owner | Organization `Arzov` |
| Title | `Arzov Work` |
| Visibility | `PRIVATE` |
| Role | Non-canonical planning/portfolio metadata only |
| Canonical source | Issues in `Arzov/arz-workspace` only |
| Fields | Native `Status`; single-select `Project`, `Department`, `Priority`; DATE `Target Date` |
| Native `Status` options | `Todo`, `Ready`, `In Progress`, `Review`, `Done`, `Blocked`, `Cancelled` |
| `Project` options | `ARZ`, `STG` |
| `Department` options | `ORG`, `TCH`, `GRW` |
| `Priority` options | `P0`, `P1`, `P2`, `P3` |
| `Target Date` meaning | Intended date by which acceptance should be verified and the Issue closed; not a start date, SLA, deployment date, or automatic transition |
| Views | `Portfolio`, `By Project`, `By Department`, `My Work` |

Central Issues own bodies, lifecycle state, assignment and ownership, hierarchy, dependencies, acceptance criteria, approvals, blockers, and evidence. The Project must not duplicate Issue bodies, acceptance criteria, or lifecycle history. If Project metadata conflicts with an Issue, the Issue wins.

### Capability and Authentication Evidence (historical preview)

CTO-supplied, redacted evidence records GitHub CLI 2.87.2 with `issue comment`, structured `issue view`, and Project `create`, `edit`, `field-create`, `field-list`, `item-add`, `item-edit`, `item-list`, `list`, and `view`. `project create` has no visibility flag; `project edit` supports `--visibility PRIVATE`; and the CLI has no command for creating or naming views.

The supplied authentication already has the required `project` scope, so no refresh is needed. If a future human operator finds the scope absent, the single fallback is:

```sh
gh auth refresh -s project
```

That fallback is human-operated, is not allowlisted for agents, and is not permission to request, display, or persist a token.

### Mandatory Gate for Every Mutation (historical preview)

This preview grants no authorization. Before each mutation command, all of the following are required again in the current request:

1. exact user authorization for that one named command and target;
2. review of the concrete sanitized command and complete payload;
3. user confirmation with no target or payload change; and
4. runtime `ask` approval.

Execute one command at a time. Never chain commands, use command substitution, pipelines, redirects, aliases, extensions, wrappers, generic API/GraphQL, or GitHub MCP. A changed placeholder, ID, option, source Issue, or payload invalidates confirmation. Record a secret-free receipt and perform the listed read-only check before advancing.

### Ordered CLI Shapes (historical preview)

The commands below are a non-executed sequence. Angle-bracket values must be replaced only from the immediately preceding reviewed receipt; they are never shell-expanded.

#### 1. Read-only preflight

```sh
gh --version
gh auth status --hostname github.com
gh project list --owner Arzov --limit 100 --format json
```

Confirm GitHub CLI capability, authenticated/not-authenticated status without exposing tokens, and that creation would not violate the exactly-one `Arzov Work` contract. If the organization list returns any existing Project or ownership is ambiguous, stop; do not create, copy, delete, close, or repurpose anything.

#### 2. Create, immediately set private, and verify private

Each line is a separate mutation requiring its own authorization, preview, confirmation, and runtime `ask`. The number returned by creation is reviewed manually and substituted as `<returned-number>` in the next command.

```sh
gh project create --owner Arzov --title 'Arzov Work' --format json
gh project edit '<returned-number>' --owner Arzov --visibility PRIVATE --format json
```

Creation has no visibility option, so the edit to `PRIVATE` must be the immediate next mutation, before fields or items. No manual visibility step is needed because the CLI edit command supports `PRIVATE`; only view configuration requires the GitHub UI. Inspect the returned number with the fixed Project list, then perform the mandatory read-only receipt:

```sh
gh project list --owner Arzov --limit 100 --format json
gh project view '<returned-number>' --owner Arzov --format json
```

The receipt must show the exact owner, title, number, URL, and private visibility. If private visibility cannot be confirmed, stop and perform no field, item, or view work.

#### 3. Verify native Status and create minimal fields

First verify the native field read-only:

```sh
gh project field-list '<returned-number>' --owner Arzov --limit 100 --format json
```

Do not create a second `Status` field. Verify its lifecycle options use `Todo` for captured work with planning incomplete and retain `Ready` only for work whose planning gate passed. The other canonical options are `In Progress`, `Review`, `Done`, `Blocked`, and `Cancelled`. Any option change is an external mutation outside this preview. Create only these four custom fields, one separately approved command at a time:

```sh
gh project field-create '<returned-number>' --owner Arzov --name Project --data-type SINGLE_SELECT --single-select-options ARZ,STG --format json
gh project field-create '<returned-number>' --owner Arzov --name Department --data-type SINGLE_SELECT --single-select-options ORG,TCH,GRW --format json
gh project field-create '<returned-number>' --owner Arzov --name Priority --data-type SINGLE_SELECT --single-select-options P0,P1,P2,P3 --format json
gh project field-create '<returned-number>' --owner Arzov --name 'Target Date' --data-type DATE --format json
```

After each field mutation, rerun this read-only receipt and compare names, data types, option labels, and IDs to the fixed metadata:

```sh
gh project field-list '<returned-number>' --owner Arzov --limit 100 --format json
```

Stop on any extra, missing, duplicated, or mismatched field or option. Do not delete or clear fields as a workaround.

#### 4. Add only central Issues and set planning metadata

An item is eligible only when its reviewed URL has this exact source shape:

```text
https://github.com/Arzov/arz-workspace/issues/<issue-number>
```

Draft items and Issues from every other repository are forbidden. Verify the exact Issue and confirm it is not already present before adding it:

```sh
gh issue view '<issue-number>' --repo Arzov/arz-workspace --json number,title,state,url,labels,assignees,body,comments,closed,closedAt
gh project item-list '<returned-number>' --owner Arzov --limit 100 --format json
```

Add one reviewed central Issue at a time:

```sh
gh project item-add '<returned-number>' --owner Arzov --url 'https://github.com/Arzov/arz-workspace/issues/<issue-number>' --format json
```

Verify the source and returned item ID read-only before setting metadata:

```sh
gh project item-list '<returned-number>' --owner Arzov --limit 100 --format json
```

Use IDs only from the confirmed Project's `view`, `field-list`, and `item-list` receipts. Set each applicable single-select value with a separately approved command:

```sh
gh project item-edit --id '<project-item-id>' --project-id '<project-node-id>' --field-id '<project-field-id>' --single-select-option-id '<project-option-id>' --format json
gh project item-edit --id '<project-item-id>' --project-id '<project-node-id>' --field-id '<department-field-id>' --single-select-option-id '<department-option-id>' --format json
gh project item-edit --id '<project-item-id>' --project-id '<project-node-id>' --field-id '<priority-field-id>' --single-select-option-id '<priority-option-id>' --format json
```

After every mutation, rerun `gh project item-list '<returned-number>' --owner Arzov --limit 100 --format json` and compare the exact item, source URL, and selected option.

##### Target Date audit ordering and exact item update

Setting the initial date and every retarget are human-approved scheduling decisions. `Target Date` means the intended date by which acceptance should be verified and the Issue closed. It is not a start date, SLA, deployment date, or automatic state/date change.

The Issue timeline is canonical, so the approved decision comment must precede the Project item edit:

1. Obtain exact human approval for the central Issue, previous date, new `YYYY-MM-DD` value, rationale, dependency/scope impact, and approver.
2. Preview and confirm the reviewed comment body file, then execute only this separately authorized comment shape:

   ```sh
   gh issue comment '<issue-number>' --repo Arzov/arz-workspace --body-file '<reviewed-path>'
   ```

3. Verify the exact new comment with the fixed Issue receipt and retain its URL:

   ```sh
   gh issue view '<issue-number>' --repo Arzov/arz-workspace --json number,title,state,url,labels,assignees,body,comments,closed,closedAt
   ```

   If commenting or verification fails, stop; the Project date must remain unchanged.
4. Revalidate the Project, item, and DATE field IDs from current `view`, `field-list`, and `item-list` output. Under a new authorization, preview, confirmation, and runtime `ask`, execute only:

   ```sh
   gh project item-edit --id '<project-item-id>' --project-id '<project-node-id>' --field-id '<target-date-field-id>' --date '<YYYY-MM-DD>' --format json
   ```

5. Rerun the fixed item-list receipt and fixed Issue receipt. Verify the exact central Issue URL, item ID, `Target Date` field ID, and date, and verify that the Issue retained its prior lifecycle/open state:

   ```sh
   gh project item-list '<returned-number>' --owner Arzov --limit 100 --format json
   gh issue view '<issue-number>' --repo Arzov/arz-workspace --json number,title,state,url,labels,assignees,body,comments,closed,closedAt
   ```

If the item edit or postcondition fails, preserve the earlier audit comment, report the partial result, and stop. A repair requires a new human decision and the complete ordered gate; never silently retry, clear, substitute, or automatically change state or date. Arbitrary Issue-body or Project text edits, field clearing, item archive/delete, and bulk mutation are forbidden.

#### 5. Final read-only receipts

```sh
gh project view '<returned-number>' --owner Arzov --format json
gh project field-list '<returned-number>' --owner Arzov --limit 100 --format json
gh project item-list '<returned-number>' --owner Arzov --limit 100 --format json
```

The secret-free receipt records the authorizing request, confirmed command, UTC time, target, exit status, returned number/URL/IDs, private-visibility result, field/type/option comparison, item-source comparison, Target Date decision-comment URL and verified value when applicable, skipped steps, blockers, and an explicit statement that no other GitHub or external mutation occurred.

### Exact Manual View Steps (historical and superseded)

GitHub CLI 2.87.2 cannot create or name Project views. Do not use API/GraphQL or another automation workaround. Only after private visibility and fields are verified, an authorized human performs these UI steps in the confirmed `Arzov Work` Project:

1. Open the Project URL from the verified read-only receipt and confirm owner `Arzov`, title `Arzov Work`, and private visibility again.
2. Rename the default table view to `Portfolio`. Show `Status`, `Project`, `Department`, `Priority`, and `Target Date`; leave it ungrouped so it is the complete portfolio index.
3. Create a new table view named `By Project`, show the same five fields, and set **Group by** to `Project`.
4. Create a new table view named `By Department`, show the same five fields, and set **Group by** to `Department`.
5. Create a new table view named `My Work`, show the same five fields, and set the filter to `assignee:@me`.
6. Reopen each view and verify its exact name, table layout, grouping/filter, and that every visible item is an `Arzov/arz-workspace` Issue. Do not copy Issue bodies, acceptance criteria, or lifecycle history into view or field content.

Manual UI actions are external mutations and require the same exact authorization and human confirmation. Their completion must be recorded as supplied human evidence; agents must not claim they performed them.

### Forbidden Surface (historical preview)

Project deletion, close, copy, linking, templates, field deletion, item archive/delete/clear, draft-item creation, arbitrary Issue-body or Project text changes, unreviewed/inline standalone comments, generic API/GraphQL, GitHub MCP, token exposure, aliases/extensions, bulk mutation, commit/push/PR/release/deploy, and all unlisted operations remain forbidden. This preview is not an execution request and authorizes none of them.
