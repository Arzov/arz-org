# GitHub Project Creation Preview — Not Executed

Date: 2026-07-18 · Status: documentation-only preview

No command in this document was executed by this work package. No Project, field, view, item, Issue, label, repository, authentication scope, credential, or other GitHub state is claimed to exist or to have changed. The lifecycle and scheduling semantics remain canonical in the [work-management reference](../../.opencode/skills/work-management/references/work-management.md); this document previews only the fixed Project metadata and exact non-executed operation shapes.

## Fixed Metadata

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

## Capability and Authentication Evidence

CTO-supplied, redacted evidence records GitHub CLI 2.87.2 with `issue comment`, structured `issue view`, and Project `create`, `edit`, `field-create`, `field-list`, `item-add`, `item-edit`, `item-list`, `list`, and `view`. `project create` has no visibility flag; `project edit` supports `--visibility PRIVATE`; and the CLI has no command for creating or naming views.

The supplied authentication already has the required `project` scope, so no refresh is needed. If a future human operator finds the scope absent, the single fallback is:

```sh
gh auth refresh -s project
```

That fallback is human-operated, is not allowlisted for agents, and is not permission to request, display, or persist a token.

## Mandatory Gate for Every Mutation

This preview grants no authorization. Before each mutation command, all of the following are required again in the current request:

1. exact user authorization for that one named command and target;
2. review of the concrete sanitized command and complete payload;
3. user confirmation with no target or payload change; and
4. runtime `ask` approval.

Execute one command at a time. Never chain commands, use command substitution, pipelines, redirects, aliases, extensions, wrappers, generic API/GraphQL, or GitHub MCP. A changed placeholder, ID, option, source Issue, or payload invalidates confirmation. Record a secret-free receipt and perform the listed read-only check before advancing.

## Ordered CLI Shapes

The commands below are a non-executed sequence. Angle-bracket values must be replaced only from the immediately preceding reviewed receipt; they are never shell-expanded.

### 1. Read-only preflight

```sh
gh --version
gh auth status --hostname github.com
gh project list --owner Arzov --limit 100 --format json
```

Confirm GitHub CLI capability, authenticated/not-authenticated status without exposing tokens, and that creation would not violate the exactly-one `Arzov Work` contract. If the organization list returns any existing Project or ownership is ambiguous, stop; do not create, copy, delete, close, or repurpose anything.

### 2. Create, immediately set private, and verify private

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

### 3. Verify native Status and create minimal fields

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

### 4. Add only central Issues and set planning metadata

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

#### Target Date audit ordering and exact item update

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

### 5. Final read-only receipts

```sh
gh project view '<returned-number>' --owner Arzov --format json
gh project field-list '<returned-number>' --owner Arzov --limit 100 --format json
gh project item-list '<returned-number>' --owner Arzov --limit 100 --format json
```

The secret-free receipt records the authorizing request, confirmed command, UTC time, target, exit status, returned number/URL/IDs, private-visibility result, field/type/option comparison, item-source comparison, Target Date decision-comment URL and verified value when applicable, skipped steps, blockers, and an explicit statement that no other GitHub or external mutation occurred.

## Exact Manual View Steps

GitHub CLI 2.87.2 cannot create or name Project views. Do not use API/GraphQL or another automation workaround. Only after private visibility and fields are verified, an authorized human performs these UI steps in the confirmed `Arzov Work` Project:

1. Open the Project URL from the verified read-only receipt and confirm owner `Arzov`, title `Arzov Work`, and private visibility again.
2. Rename the default table view to `Portfolio`. Show `Status`, `Project`, `Department`, `Priority`, and `Target Date`; leave it ungrouped so it is the complete portfolio index.
3. Create a new table view named `By Project`, show the same five fields, and set **Group by** to `Project`.
4. Create a new table view named `By Department`, show the same five fields, and set **Group by** to `Department`.
5. Create a new table view named `My Work`, show the same five fields, and set the filter to `assignee:@me`.
6. Reopen each view and verify its exact name, table layout, grouping/filter, and that every visible item is an `Arzov/arz-workspace` Issue. Do not copy Issue bodies, acceptance criteria, or lifecycle history into view or field content.

Manual UI actions are external mutations and require the same exact authorization and human confirmation. Their completion must be recorded as supplied human evidence; agents must not claim they performed them.

## Forbidden Surface

Project deletion, close, copy, linking, templates, field deletion, item archive/delete/clear, draft-item creation, arbitrary Issue-body or Project text changes, unreviewed/inline standalone comments, generic API/GraphQL, GitHub MCP, token exposure, aliases/extensions, bulk mutation, commit/push/PR/release/deploy, and all unlisted operations remain forbidden. This preview is not an execution request and authorizes none of them.
