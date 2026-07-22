---
name: github-operations
description: "Conventions for GitHub CLI work on Arzov repositories, Issues, labels, and the organization Project. Use when a request touches the GitHub CLI. gh itself is the permission authority; this skill supplies conventions, not an allowlist."
---

# GitHub CLI Operations

## Authority model

The external tool is the authority on permissions, not the agent. `gh` authenticates as the current user, and GitHub enforces server-side exactly what that user may do — repository access, branch protections, org role, and everything else. This skill does **not** re-derive those permissions with command allowlists.

The agent layer only adds what GitHub does not:

1. **Secret hygiene** — never print, request, retrieve, store, or pass a token. Report only whether authentication succeeded. `gh auth status --hostname github.com` is the check; never run auth login/logout/refresh (if a missing scope like `project` blocks you, tell the human to run `gh auth refresh -s project` themselves).
2. **Visibility before mutating** — read-only `gh` runs freely; before a mutation, show a concrete preview (target + command) so the human sees it, and the runtime `ask` confirms it. After it runs, verify with a read-only receipt instead of trusting the exit code.
3. **Batch the ask for repetitive mutations** — when the same mutation repeats across multiple targets (e.g., moving several Issues to the same `state:*`, adding a label to a list of Issues), preview the full target list and the single command/loop once, and run it as one shell invocation (a `for`/`xargs` loop, or a `gh` command that accepts multiple targets) so the runtime asks for permission once for the whole batch. Never issue N separate single-target `gh` calls for what is one logical batch operation — that forces the human to approve the same action N times. This is about consolidating the ask, not skipping it: a batch that mixes different operations, or that includes a target the human hasn't clearly authorized, still needs its own explicit confirmation.

Roles: only `tch-cto` executes `gh`. `org-ceo` and `grw-cgo` route an authorized operation to the CTO. `tch-developer` and `grw-social-acquisition` never touch Git or GitHub — that leaf boundary stands regardless of `gh`'s own permissions.

If `gh` is missing (`gh --version`), authentication fails, or the target genuinely differs from what was requested, stop and report it.

## Destructive operations

GitHub will allow a destructive command if the user has the right — so for irreversible or wide-blast operations (deleting/renaming/transferring a repo, `--force`, bulk edits, closing many Issues, editing rulesets/secrets), confirm intent explicitly first. This is judgment, not a hard denial: the point is to avoid a fat-fingered irreversible action, not to relitigate GitHub's permission model.

## Labels

`.github/issue-taxonomy.json` is the source of truth for label names, colors, and descriptions. To create a label, copy the tuple from that file:

```sh
gh label list --repo Arzov/arz-org --limit 100 --json name,color,description   # inspect first
gh label create '<name>' --repo Arzov/arz-org --color '<color>' --description '<description>'
```

Check for an existing label first: an exact tuple is a no-op; a name that exists with a different color/description is a conflict — surface it rather than silently overwriting with `--force`. Creating a new label the user asks for is fine; it does not have to pre-exist in the taxonomy, but prefer keeping the taxonomy file in sync.

## Central Issues

Operational work is tracked as Issues in `Arzov/arz-org` (the sole naming exception — company/ORG governance, never `Scope=ARZ`). Each Issue carries exactly one `type:*`, one `state:*`, one `scope:org|arz|stg`, and one `work:parent|child` label; `priority:*` is optional and singular. Follow the lifecycle in `.ai/skills/work-management/references/work-management.md`. For every new central operational Issue, create the canonical Issue first and then add that Issue to the sole private `Arzov Work` Project; Project indexing is required but remains non-canonical and never changes lifecycle.

Common shapes:

```sh
gh issue create --repo Arzov/arz-org --title <title> --body-file <path> --label <type> --label <state> --label <scope> --label <hierarchy>
gh project item-add <project-number> --owner Arzov --url <issue-url>   # mandatory for every new central Issue — do not skip this step
gh issue comment '<n>' --repo Arzov/arz-org --body-file <path>
gh issue edit '<n>' --repo Arzov/arz-org --remove-label 'state:<old>' --add-label 'state:<new>'
gh issue close '<n>' --repo Arzov/arz-org --reason completed --comment '<receipt>'
gh issue close '<n>' --repo Arzov/arz-org --reason 'not planned' --comment '<rationale>'
gh issue reopen '<n>' --repo Arzov/arz-org --comment '<reassessment>'
```

`gh project list --owner Arzov` gives `<project-number>` (currently `6`, title `Arzov Work`) if not already cached. After `item-add`, set `Status`, `Scope`, `Department`, and (if applicable) `Priority` with `gh project item-edit` using the field/option IDs from `gh project field-list <project-number> --owner Arzov`, matching the Issue's labels — see the "Organization Project" section below for field details.

State transitions, completion, cancellation, and reopen are human decisions recorded in the Issue timeline — they never happen automatically from a merge, Target Date, or Project value. Verify open/closed status and the resulting `state:*` label with `gh issue view` afterward.

## Repositories

New repositories follow `Arzov/{scope-code}-{layer}` with scope code `org`, `arz`, or `stg`. Secure defaults: private, Issues disabled (work is tracked centrally), wiki disabled.

```sh
gh repo create Arzov/<scope-code>-<layer> --private --disable-issues --disable-wiki --description <description>
gh repo view Arzov/<scope-code>-<layer> --json nameWithOwner,url,visibility,isPrivate,hasIssuesEnabled,hasWikiEnabled,defaultBranchRef
```

## Organization Project — `Arzov Work`

One private organization Project indexes central Issues as a portfolio (non-canonical; the Issue always wins on conflict). It has:

- native `Status`: `Todo`, `Ready`, `In Progress`, `Blocked`, `Review`, `Done`, `Cancelled` (mirrors the Issue `state:*`);
- single-select `Scope`: `ORG`, `ARZ`, `STG`;
- single-select `Department`: `ORG`, `TCH`, `GRW`;
- single-select `Priority`: `P0`–`P3`;
- date `Target Date` (intended acceptance/closure date — not a start date, SLA, or trigger); and
- one table view `Portfolio` with columns `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, `Target Date`.

`Scope=ORG` means company-wide ownership; `Department=ORG` means the Organization department. Inspect and mutate with the standard `gh project` commands (`list`, `view`, `field-list`, `item-list`, `item-add`, `item-edit`, `field-create`, `edit --visibility PRIVATE`). `gh project create` cannot set visibility, so make it private in a follow-up `gh project edit`. Add every central operational Issue, and only Issues from `Arzov/arz-org`, after its Issue creation; the Issue remains canonical. The CLI cannot create views or prove a field's DATE subtype or the exact `Portfolio` column layout — do those in the GitHub UI and treat UI state as user-supplied evidence.

## Receipt

After a mutation, return a secret-free summary: the operation and target, the sanitized command, the returned URL/number/ID, the read-only verification (before/after state or label), and any no-op, partial result, or blocker. Never claim success from the exit code alone.
