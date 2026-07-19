# `Arzov Work` Project — Operator Guide and Historical Creation Preview

Status: active manual operator guide · Last contract update: 2026-07-19 · External execution by this work package: none

This is the active, reproducible GitHub UI guide for organization Project #6, `Arzov Work`. The lifecycle and scheduling semantics remain canonical in the [work-management reference](../../.opencode/skills/work-management/references/work-management.md), and the authorization boundary remains canonical in the [GitHub operations skill](../../.opencode/skills/github-operations/SKILL.md). Reading or editing this guide authorizes no GitHub, Git, browser, API, workflow, authentication, or other external mutation.

## Active Contract

| Property | Required value |
|---|---|
| Owner | Organization `Arzov` |
| Project | `Arzov Work`, Project #6, open and private |
| Role | Non-canonical planning/portfolio index; Issues remain canonical |
| Item source | Issues from `Arzov/arz-workspace` only; no draft items or items from other repositories |
| Native `Status` | Intended UI order: `Todo`, `Ready`, `In Progress`, `Blocked`, `Review`, `Done`, `Cancelled` |
| `Project` | Single select: `ARZ`, `STG` |
| `Department` | Single select: `ORG`, `TCH`, `GRW` |
| `Priority` | Single select: `P0`, `P1`, `P2`, `P3` |
| `Target Date` | Exactly one field of type DATE |
| View | Exactly one table view named `Portfolio` |
| Visible columns | Exactly `Title`, `Assignees`, `Status`, `Project`, `Department`, `Priority`, `Target Date` |
| Saved view settings | No required grouping, sort, or filter |

`Project` and `Department` remain available for optional on-demand grouping or filtering. `assignee:@me` may be used as an optional temporary filter. The operator must reset or discard such changes so they do not create another saved view or alter the baseline `Portfolio` view. The former `By Project`, `By Department`, and `My Work` saved-view proposal is superseded and is not an active contract requirement.

Central Issues own bodies, lifecycle state, assignment and ownership, hierarchy, dependencies, acceptance criteria, approvals, blockers, scheduling decisions, evidence, and closure history. The Project must not duplicate those records. If Project metadata conflicts with an Issue, the Issue wins. No workflow may automatically change lifecycle, Target Date, or closure state.

## Evidence Boundaries as of 2026-07-19

### Machine-visible evidence supplied to this work package

- Read-only receipts identified organization `Arzov`, title `Arzov Work`, Project #6, private, open, with 0 items.
- Receipts identified native `Title`, `Assignees`, and `Status`, plus `Project`, `Department`, `Priority`, and `Target Date`; the expected single-select option names were present.
- `gh project field-list` returned Status options in this sequence: `Todo`, `In Progress`, `Done`, `Ready`, `Blocked`, `Review`, `Cancelled`.

That observed sequence differs from the intended UI order. The CLI output does not necessarily establish UI display order, and this work package does **not** claim that the discrepancy was externally corrected.

### User-supplied/manual-only evidence

The user reports that manual Status and view configuration was completed. This is attributed human evidence; no agent performed or independently observed the UI actions in this work package. It does not convert the manual changes into machine-visible proof or authorize a later mutation.

### Not established by the approved CLI

- GitHub CLI cannot inspect Project views, so it cannot prove the `Portfolio` name, table layout, seven visible columns, saved grouping/sort/filter state, or exactly-one-view count.
- `gh project field-list` emits generic `ProjectV2Field` for `Target Date`; that output does not itself prove the exact DATE subtype.
- The approved CLI cannot inspect Project workflows/automations.
- Status option names are machine-visible, but the CLI sequence is not proof of the exact UI display order.

These manual-only facts remain part of the final human evidence checklist below. Do not fill a CLI gap with `gh api`, GraphQL, browser automation, GitHub MCP, or another workaround.

## Reproducible Manual GitHub UI Setup

Every UI change is an external mutation. A human operator must have exact authority for the Project configuration being changed. Agents may document or review supplied evidence but must not perform these steps.

### 1. Verify the Project and private visibility

1. In the GitHub organization UI, open `Arzov` → **Projects** → `Arzov Work` and verify the URL identifies Project #6.
2. Verify the Project is open and owned by the `Arzov` organization.
3. Open Project **Settings** and verify visibility is **Private**. Stop if the owner, number, title, open state, or visibility differs; do not repurpose, copy, delete, or replace another Project.

### 2. Configure native Status labels and intended order

1. In Project **Settings**, open the native `Status` field; do not create a second Status field.
2. Use **Add option** for any missing label and the option menu to rename an incorrect label. Remove an extra option only as an explicitly authorized corrective UI mutation; do not delete or merge options implicitly.
3. Drag the option handles into exactly this UI order: `Todo`, `Ready`, `In Progress`, `Blocked`, `Review`, `Done`, `Cancelled`, then save the field settings if GitHub presents a save control.
4. Preserve the lifecycle meanings: Todo is captured with planning incomplete; Ready is reserved for work whose planning gate passed; Done and Cancelled are terminal and remain human-gated.
5. Reopen the Status field and record the displayed labels and order as manual evidence. Do not describe the previously observed CLI sequence as proof of this UI order.

### 3. Verify fields and the Target Date subtype

1. In Project **Settings** → fields, verify `Project` is single select with exactly `ARZ`, `STG`; `Department` is single select with exactly `ORG`, `TCH`, `GRW`; and `Priority` is single select with exactly `P0`, `P1`, `P2`, `P3`.
2. Verify there is exactly one field named `Target Date` and that the UI identifies its type as **Date**. A field name or generic CLI field type is insufficient evidence.
3. Do not add duplicate fields or options. `Target Date` means the intended date by which acceptance should be verified and the Issue closed; it is not a start date, SLA, deployment date, lifecycle trigger, or closure authority.

### 4. Configure the single Portfolio view

1. Return to the Project, open the default view tab's menu, choose **Rename**, and enter exactly `Portfolio`.
2. Open the view menu, choose **Layout**, and select **Table**.
3. Open the **Fields** menu and show only `Title`, `Assignees`, `Status`, `Project`, `Department`, `Priority`, and `Target Date`. Hide every other field, then drag visible column headers into that exact order.
4. Clear grouping, sorting, and filtering so none is a required saved baseline setting.
5. Confirm the Project has exactly one saved view/tab, `Portfolio`. Do not create another saved view. If an unexpected extra saved view exists, stop and obtain exact human authorization for any corrective UI mutation rather than deleting or repurposing it implicitly.

### 5. Use optional temporary organization without saving another view

When a human needs a temporary perspective, use the existing `Portfolio` view only:

1. Optionally group or filter by `Project` or `Department`, or apply `assignee:@me` as a temporary filter.
2. Do not duplicate the view, save a new view, or rename the baseline.
3. When finished, use GitHub's **Discard changes** or equivalent reset control. Reopen `Portfolio` and verify it remains an ungrouped, unsorted, unfiltered table with the exact seven columns and that no new saved view/tab exists.

### 6. Inspect and disable unsafe workflows/automations

1. Open Project **Settings** → **Workflows** and inspect every enabled built-in or custom workflow.
2. Disable any workflow that automatically adds items, changes Status, archives items, reacts to Issue/PR close or reopen, or otherwise changes lifecycle-like Project metadata without the required human gate.
3. Verify no workflow changes `Target Date` or treats a date as a state, escalation, or closure trigger.
4. Record the workflow names and enabled/disabled states as manual evidence. The approved CLI cannot supply this proof.

Project workflows must not automatically approve, transition, close, reopen, retarget, publish, deploy, or override the canonical Issue. Human lifecycle, Target Date, cancellation, terminal, and reopen gates remain unchanged.

### 7. Verify item-source and canonical-record boundaries

The supplied machine receipt showed 0 items. Whenever items are later added under separate authorization, verify each is an Issue from `Arzov/arz-workspace`. Do not add drafts or content from another repository, and do not copy Issue bodies, acceptance criteria, lifecycle history, approvals, or evidence into Project fields.

## Final Human Evidence Checklist

- [ ] UI shows organization `Arzov`, `Arzov Work`, Project #6, open, private.
- [ ] Native Status labels appear in intended UI order: Todo, Ready, In Progress, Blocked, Review, Done, Cancelled.
- [ ] The observed CLI sequence mismatch is retained in the evidence record and is not presented as corrected by this work package.
- [ ] `Project`, `Department`, and `Priority` have exactly the approved options.
- [ ] UI proves exactly one `Target Date` field and identifies its type as Date.
- [ ] Exactly one saved view/tab exists and is named `Portfolio`.
- [ ] `Portfolio` uses table layout.
- [ ] Visible columns are exactly Title, Assignees, Status, Project, Department, Priority, Target Date.
- [ ] The baseline has no required saved grouping, sort, or filter.
- [ ] Any temporary grouping/filter was discarded or reset and created no saved view.
- [ ] Every workflow was inspected; unsafe automatic item/status/date/lifecycle behavior is disabled.
- [ ] Every current item, if any, comes only from `Arzov/arz-workspace`; supplied machine evidence recorded 0 items at inspection time.
- [ ] Evidence labels each fact as machine-visible, user-supplied/manual-only, or unresolved.
- [ ] No automatic lifecycle, date, closure, publication, deployment, or other external action is claimed or authorized.

Store only secret-free evidence approved by the human operator, such as the Project URL, inspection date, reviewer identity, and redacted screenshots or written observations. Do not include tokens, unrelated private item content, or account details.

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
