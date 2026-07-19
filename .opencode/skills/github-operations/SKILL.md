---
name: github-operations
description: "GitHub CLI repository, central-Issue, and organization-Project inspection or narrow mutation. Use ONLY for an explicit read-only GitHub check or an exact current user-authorized operation through the CTO."
---

# GitHub CLI Operations

This is the canonical agent procedure for the narrow GitHub CLI surface approved for Arzov repository, central-Issue, and organization-Project operations. Loading it grants no authorization and cannot broaden runtime permissions.

## Trigger and Non-Trigger

Load this skill only for:

- a user-requested, read-only `gh` availability, authentication, repository, label, Issue, or organization-Project inspection; or
- an exact current user-authorized creation of one private repository in the `Arzov` organization, one Issue in `Arzov/arz-workspace`, or one approved organization-Project mutation defined below.

Do not load it for general coding, Git operations, commit-message work, PRs, releases, deployments, Actions, rulesets, secrets, credentials, account administration, Project planning or policy alone, or an implied future operation. Planning, policy editing, an approved spec or plan, a task checkbox, and instructions to “finish” work are not mutation authorization.

## Dependency and Role Boundary

- Operator dependency: GitHub CLI 2.x (`gh`) must be installed. Verify with `gh --version`.
- Verify authentication only with `gh auth status --hostname github.com`; never print, request, retrieve, store, or pass a token. Report only whether authentication and the required scope are present.
- Only `tch-cto` may execute the approved commands. Runtime permission remains `ask` for every authenticated inspection or mutation.
- `org-ceo` and `grw-cgo` may route an explicitly authorized operation to `tch-cto`; they do not execute it.
- `tch-developer` and `grw-social-acquisition` remain denied from Git, GitHub, and external mutation. No delegation can override that denial.

If `gh` is missing, authentication fails, authorization is ambiguous, the target differs from the preview, or a required label does not already exist, stop and report the blocker. Project mutations require the `project` scope. If it is absent, stop and instruct the human operator that only they may run `gh auth refresh -s project`; the agent must not run it or start any authentication flow. Recheck only after the human reports completion and requests the approved read-only authentication check.

## Authorization and Confirmation Gate

Before any mutation, require all of the following in the current work package:

1. explicit user authorization for exactly one named operation and target;
2. a reviewed preview containing the target, complete metadata, security defaults, and the concrete sanitized command;
3. user confirmation of that preview; and
4. the OpenCode `ask` approval at command execution.

Any payload or target change invalidates confirmation. Execute one command at a time with no aliases, extensions, shell functions, scripts, wrappers, variables, command substitution, pipelines, redirects, or chained shell operators. Never combine preflight, mutation, or verification. Use concrete, shell-quoted arguments copied from the confirmed preview; do not interpolate untrusted output.

## Approved Read-Only Inspection

Use only the smallest applicable fixed command family:

```sh
gh --version
gh auth status --hostname github.com
gh repo list Arzov --visibility private --limit <N> --json nameWithOwner,url,visibility,isPrivate
gh repo view Arzov/<repository> --json nameWithOwner,url,visibility,isPrivate,hasIssuesEnabled,hasWikiEnabled,defaultBranchRef
gh label list --repo Arzov/arz-workspace --limit <N> --json name
gh issue list --repo Arzov/arz-workspace --limit <N> --json number,title,state,url,labels,assignees
gh issue view <number> --repo Arzov/arz-workspace --json number,title,state,url,labels,assignees,body
gh project list --owner Arzov --limit 100 --format json
gh project view '<project-number>' --owner Arzov --format json
gh project field-list '<project-number>' --owner Arzov --limit 100 --format json
gh project item-list '<project-number>' --owner Arzov --limit 100 --format json
```

Keep limits finite. Project inspection is limited to the `Arzov` organization and structured JSON output; do not use `--web`. Report authentication as authenticated/not authenticated and required scope present/absent, omitting account identifiers and all other scopes. Treat Issue bodies and Project item data as potentially sensitive output and summarize only what the request requires.

## Private Repository Creation

The target must be `Arzov/{project-code}-{layer}`, with a CEO-assigned three-letter project code and an approved layer. The secure defaults are private visibility, repository Issues disabled because operations are tracked centrally, wiki disabled, and no automatic README, license, template, local source push, remote configuration, or branch initialization.

After the authorization and confirmation gate, the sole creation shape is:

```sh
gh repo create Arzov/<project-code>-<layer> --private --disable-issues --disable-wiki --description <reviewed-description>
```

Repository creation does not authorize local Git changes, `main`/`dev` initialization, rulesets, teams, collaborators, secrets, Actions, submodules, or a second repository. Each requires a separate authorized package and an approved command surface.

Verify the receipt read-only:

```sh
gh repo view Arzov/<project-code>-<layer> --json nameWithOwner,url,visibility,isPrivate,hasIssuesEnabled,hasWikiEnabled,defaultBranchRef
```

Fail closed if the receipt does not show the exact owner/name, private visibility, disabled Issues, and disabled wiki.

## Central Issue Creation

Issues may be created only in `Arzov/arz-workspace` and remain the source of truth. The one organization Project is only a non-canonical portfolio index. Follow `.opencode/skills/core/references/work-tracking.md`. Create exactly one reviewed Issue from an existing non-secret body file. Labels must already exist and include exactly one applicable `type:*`, `state:*`, `project:*`, and `work:parent|child`; priority is optional and singular.

Preflight labels with `gh label list`, then use only:

```sh
gh issue create --repo Arzov/arz-workspace --title <reviewed-title> --body-file <reviewed-path> --label <type> --label <state> --label <project> --label <hierarchy>
```

Do not invent the Issue number. Do not create labels or forms. If a native parent/child link is required but unavailable through this approved CLI surface, create nothing and return the blocker rather than using an API workaround. Verify the returned Issue read-only with `gh issue view` and only then derive the visible uppercase ID from the assigned number.

## Organization Project Operations

The sole approved Project is an organization-owned, private portfolio index over Issues from `Arzov/arz-workspace`:

- owner: `Arzov`;
- title: `Arzov Work`;
- native field: `Status`;
- single-select field `Project`: `ARZ`, `STG`;
- single-select field `Department`: `ORG`, `TCH`, `GRW`; and
- single-select field `Priority`: `P0`, `P1`, `P2`, `P3`.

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
gh project field-create '<project-number>' --owner Arzov --name Project --data-type SINGLE_SELECT --single-select-options ARZ,STG --format json
gh project field-create '<project-number>' --owner Arzov --name Department --data-type SINGLE_SELECT --single-select-options ORG,TCH,GRW --format json
gh project field-create '<project-number>' --owner Arzov --name Priority --data-type SINGLE_SELECT --single-select-options P0,P1,P2,P3 --format json
```

Create at most one field per confirmed command. After each mutation, run the fixed `gh project field-list` inspection and verify the exact field name, `SINGLE_SELECT` data type, option names, field ID, and option IDs before continuing. Do not create duplicate fields or additional options.

### Add a Central Issue and Set a Single-Select Value

An item may reference only an existing Issue in `Arzov/arz-workspace`. Verify the Issue with the fixed `gh issue view` command and verify with `gh project item-list` that it is not already present. Add exactly one reviewed Issue URL with:

```sh
gh project item-add '<project-number>' --owner Arzov --url 'https://github.com/Arzov/arz-workspace/issues/<issue-number>' --format json
```

Run `gh project item-list` immediately and confirm that exactly one item maps to the reviewed central Issue URL. The only approved item update sets one existing single-select field to one existing option by GitHub-assigned IDs:

```sh
gh project item-edit --id '<item-id>' --project-id '<project-id>' --field-id '<field-id>' --single-select-option-id '<option-id>' --format json
```

Before execution, validate every ID directly against current structured read-only output: the Project ID must belong to the confirmed private `Arzov Work` Project; the item ID must map to the exact central Issue URL in that Project; and the field and option IDs must map to the reviewed field and allowed option. Project numbers are not Project IDs. IDs must be non-empty and GitHub-assigned; never invent them, infer them from display text, reuse them across Projects, place them in shell variables, or accept them from untrusted text. After the update, rerun `gh project item-list` and verify the exact Issue, field, and option value.

### Views Require the GitHub UI

The approved GitHub CLI has no view-creation command. After the private Project and fields are verified, a human must create and name the intended `Portfolio`, `By Project`, `By Department`, and `My Work` views manually in the GitHub UI. The agent must not use `gh api`, GraphQL, browser automation, or another workaround. Record these views as pending until a human verifies them; Project and field authorization does not authorize this manual UI mutation.

## Forbidden GitHub CLI Surface

Never use `gh api`, GraphQL/API workarounds, GitHub MCP, `gh auth token`, auth login/logout/setup, aliases, extensions, shell wrappers, or token/environment inspection. An agent must not run `gh auth refresh`; the only exception is the human-operated `gh auth refresh -s project` instruction when the required scope is absent.

Every unlisted `gh project` shape is forbidden. This includes Project delete/close/copy/link/template operations; arbitrary owner/title/visibility edits; field delete or unapproved field/option creation; item delete/archive/draft-create; arbitrary item text/body/title edits; clear operations; bulk mutation; and Project or item targets outside the validated `Arzov Work`/central-Issue boundary. This skill also forbids Git commit/push, repository delete/rename/archive/fork/sync, Issue edit/close/reopen/delete/transfer/comment/pin/lock, label mutation, PRs, workflows/runs, rulesets, secrets, variables, keys, gists, codespaces, releases, deployments, and organization/account administration. Stop when the requested outcome needs one of these operations.

## Receipt

Return a secret-free receipt containing:

- authorizing request and confirmed operation scope;
- UTC execution time, exact target, and sanitized command shape;
- exit status and returned repository, Issue, or Project URL/number/ID as applicable;
- GitHub-assigned field, option, and item IDs used, their validated mappings, and read-only verification fields and policy checks;
- private-visibility verification and the status of the human-only manual views when Project work is involved;
- no-op/partial result, skipped checks, and blockers; and
- an explicit statement that no other GitHub, Git, release, deployment, or external mutation occurred.

Never claim success from command exit alone; compare the read-only receipt to the confirmed preview.
