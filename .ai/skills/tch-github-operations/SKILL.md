---
name: tch-github-operations
description: "Conventions for GitHub operations on Arzov repositories, pull requests, labels, organization defaults, and rulesets. Use for the Paperclip GitHub connector or the gh fallback. GitHub is the permission authority; this skill supplies conventions, not an allowlist."
---

# GitHub Operations

| Canonical ownership | Detail |
|---|---|
| Connector-first operations | Authority model, secret hygiene, batching, receipts; `gh` fallback procedures |
| `gh pr merge --admin` authorization | What authorizes it, what it may do, what it may never do, denial handling |
| GitHub-side procedures | Labels, central Issues, repositories, organization defaults, rulesets, the `Arzov Work` Project |

- Prefer the configured Paperclip GitHub connector. Use `gh` only when the connector is unavailable or insufficient, and record the fallback/provider limitation.
- The complete Git-side route, preflight, PR, merge, and cleanup procedure is canonical in `.ai/skills/tch-technology/references/gitflow-guide.md`.
- The lifecycle, planning gate, and human terminal gates are canonical in `.ai/skills/str-work-management/references/work-management.md`.
- Format contract (conciseness): `.ai/skills/core/references/writing-style.md` — not restated here.

## Authority model
- Resolve `.ai/skills/work-management/references/work-management.md` → *Tracking Mode — Before Kickoff* before automatic mutations: conversation and explicit user opt-out create no Issue, replacement Project item, numbered branch, or PR. All task-start/record/numbered-route requirements below are tracked-only; no Issue-dependent automation bypass.
- Explicit task-start intent authorizes minimal Issue/Project records, routes/PRs, linkage, and receipts before clarification; an approved delivery plan gates production. Conversation-only `planificar`/`plan`/`planificación` authorizes no `gh` operation. Task-start, approved delivery-plan, or closure approval executes implied bounded `gh` operations without per-command confirmation.
- `gh` authenticates the current user; GitHub enforces server-side exactly what that user may do (repository access, branch protections, organization role, every other right).
- The agent layer keeps no per-command allowlist; it only adds what GitHub does not — secret hygiene, batching, and receipts.

**Secret hygiene.**

- Never print, request, retrieve, store, or pass a token.
- Report only whether authentication succeeded; `gh auth status --hostname github.com` is the check.
- Never run `gh auth login`, `gh auth logout`, or `gh auth refresh`.
- if a missing scope such as `project` blocks the operation → tell the human to run `gh auth refresh -s project` themselves.

**Batch repetitive mutations.**

- if one mutation repeats across targets (set one Project option, label several Issues) → one shell invocation or multi-target `gh` command; report once.
- Never issue N single-target `gh` calls for one logical batch operation.

**Mutation receipts.**

- After a mutation, verify with a read-only receipt instead of trusting the exit code, and report what was done.
- Only an operation the approved plan does *not* imply needs its own confirmation.

| Subject | GitHub authority |
|---|---|
| Any agent | Exact Git/`gh` operations authorized by its envelope when the runtime and GitHub permit them |
| Accountable leader | Operation design · dependency order · fan-in · receipts |
| Specialist | Exact delegated mutation only · never widens lifecycle or external scope |
| Automation | Separately approved deterministic contract only · never infers acceptance |
- if `gh` is missing (`gh --version`), authentication fails, or the target genuinely differs from what was requested → stop and report it.

## Destructive operations

- Warn and confirm intent explicitly first for irreversible, credential-exposing, or wide-blast operations: delete/rename/transfer a repository · `--force` · `--admin` bypass outside completed-code closure · bulk edits · closing many Issues · editing rulesets or secrets.
- This is judgment, not a hard denial — avoid a fat-fingered irreversible action, not relitigate GitHub's permission model.
- Deleting an already-merged temporary branch is routine cleanup, not a destructive operation.

**Completed-code closure exception.**
- The human's explicit completed-code closure request authorizes every corresponding `gh pr ready`, `gh pr merge --admin --match-head-commit`, verified repair-close, and merged-branch cleanup operation.
- No second confirmation, PR/Issue comment, approving review, or accepted check is required before attempting a provider-bypassable rule.
- Fan-in/acceptance evidence remain required; never approve your own PR.
- The request never authorizes publication, deployment, unrelated mutations, or an admin bypass for other work.
- Other irreversible or wide-blast operations still require explicit intent under the rule above.

## GitFlow Operations

Branch grammar, bases/targets, work start, PR roles, reconciliation, merge order, cancellation, and cleanup are canonical only in `.ai/skills/technology/references/gitflow-guide.md`.

GitHub-specific additions:

- Read mutations back, never trust exit code; human-authorized central `dev` closure: verify merge, explicitly close completed if open, verify Issue/Project state.
- `gh pr merge --admin` is permitted only under the explicit completed-code closure decision; GitHub remains the permission authority.
- Before merge, verify repository, head/base, current SHA, mergeability, checks, labels/body, dependencies, and closure; ready participating legacy drafts.
- `--admin` attempts every GitHub-bypassable review/check rule; it never fixes conflict, stale/wrong SHA, wrong route, or network failure.
- `--match-head-commit` is mandatory; never use merge-time branch deletion.
- Provider denial stops that dependency path. Report its exact response; never preemptively claim missing review or fabricate approval.
- Cancellation never merges abandoned work; use only the human-recorded `preserve`/`delete` dispositions.
- Fastlane Match `{project}-{dev|prd}` credential branches are permanent provider state and never ordinary cleanup targets.

## Labels

`.github/issue-taxonomy.json` is the source of truth. New Issues use exactly one `type:*` label; `state:*`, `scope:*`, `priority:*`, and `work:*` labels are forbidden.

```sh
gh label list --repo Arzov/arz-org --limit 100 --json name,color,description   # inspect first
gh label create '<name>' --repo Arzov/arz-org --color '<color>' --description '<description>'
```

- Check for an existing label first.
- if the tuple already exists exactly → it is a no-op.
- if the name exists with a different color or description → it is a conflict; surface it rather than silently overwriting with `--force`.
- Creating a new label the user asks for is fine; it does not have to pre-exist in the taxonomy.
- Prefer keeping the taxonomy file in sync.

## Central Issues

Operational work is tracked as Issues in `Arzov/arz-org`, the central Arzov company/project workspace.

- Every Issue has exactly one `type:*` label. `type:initiative` is legacy-only and forbidden on new Issues.
- Project fields own `Status`, `Scope`, `Department`, `Priority`, and `Target Date`; default proposed Priority is `Medium`.
- Every new Issue is standalone. Never create or recommend parent/child relationships or GitHub sub-Issues; use a Markdown task checklist inside one Issue for multiple steps or deliverables.
- Follow the lifecycle in `.ai/skills/work-management/references/work-management.md`.
- For every new central operational Issue, create the canonical Issue first and then add that Issue to the sole private `Arzov Work` Project.
- Project indexing is required because its metadata fields are canonical by concern.
- Use a concise, human-readable descriptive title when creating a central Issue.
- The title MUST NOT begin with `[SCOPE][DEPARTMENT]` — for example, `[STG][TCH]` — or otherwise duplicate Scope or Department merely for classification.
- Use Project `Scope` and `Department` for classification.
- The visible `{SCOPE}-{issue-number}` work ID is derived after creation and is not a title prefix.

Common shapes:

```sh
gh issue create --repo Arzov/arz-org --title <title> --body-file <path> --label <type>
gh project item-add <project-number> --owner Arzov --url <issue-url>   # mandatory for every new central Issue — do not skip this step
gh issue close '<n>' --repo Arzov/arz-org --reason completed
gh issue comment '<n>' --repo Arzov/arz-org --body-file <resolution-path>   # closure/cancellation only
gh issue close '<n>' --repo Arzov/arz-org --reason 'not planned'
gh issue reopen '<n>' --repo Arzov/arz-org
```

- `gh project list --owner Arzov` gives `<project-number>` (currently `6`, title `Arzov Work`) if not already cached.
- After `item-add`, set `Status`, `Scope`, `Department`, and `Priority` with `gh project item-edit`; use current field/option IDs from `gh project field-list`.
- Status transitions, completion, cancellation, and reopen are human decisions.
- They never happen automatically from a merge or Target Date.
- Manual Issue comments are forbidden before a human terminal decision. At closure or cancellation, update task checkboxes and add exactly one concise `Resolution` comment after the actual terminal result is known. A merge-closing PR may close first; add the resolution immediately afterward. Reopen adds no comment, and a later terminal cycle adds a new resolution without editing the old one.
- Verify Issue open/closed state and Project fields afterward.

## Repositories

Repository naming uses `Arzov/{repository-prefix}-{layer}`, prefix `arz` or `stg`, independent of work Scope; never `org-`. Defaults: private, Issues disabled (central work), wiki disabled.

```sh
gh repo create Arzov/<repository-prefix>-<layer> --private --disable-issues --disable-wiki --description <description>
gh repo view Arzov/<repository-prefix>-<layer> --json nameWithOwner,url,visibility,isPrivate,hasIssuesEnabled,hasWikiEnabled,defaultBranchRef
```

### Organization default branch

- Intended Arzov organization setting: `default_repository_branch=main`.

| `default_repository_branch` | Behavior |
|---|---|
| Is | A single organization-wide setting, not per-repository |
| Is | The initial default-branch name for repositories created after the setting is applied |
| Is not | A rename or retarget of existing repositories |
| Is not | A branch creator in an empty repository |
| Is not | A replacement for repository-level verification |

- Read-only via the supported public GitHub API: `GET /orgs/{org}` exposes the field, but `PATCH /orgs/{org}` does not accept it — verified directly, not assumed (the call returns HTTP 200 while the value silently stays unchanged); not a permission/scope gap (confirmed with an authenticated `admin:org`-scoped organization owner).
- No GraphQL mutation, `gh api` call, script, or agent action can set it; it does not belong in an "authorized external mutation" scope alongside ruleset changes.
- The organization owner must change it once through the GitHub web UI (Settings → Repository defaults → default branch name for new repositories); the agent's role is limited to the before/after read-only receipt:

```sh
gh api orgs/Arzov --jq '{login,default_repository_branch}'   # before, and again after the human confirms the UI change
```

- The final receipt must report exactly `main` before any Issue depending on it is treated as unblocked.
- After every repository creation and initialization, still run `gh repo view ... --json defaultBranchRef`.
- if that result is null or non-`main` → it is incomplete; repair it under the approved repository-creation scope, then read it back again.
- Never assume the organization default from local policy or from the creation command.

## Organization rulesets

- Organization-level rulesets may be inspected and, under a separately approved organization-administration operation, replaced through `gh api`.
- Organization ruleset administration is wide-blast: confirm the exact organization, old ruleset, replacement payload, affected repositories/refs, and rollback before mutation.

### Required protection

Permanent `main` and `dev` in every repository must be protected by:

- deletion and non-fast-forward denial;
- reviewed pull requests;
- applicable repository build, lint, test, and clean coverage checks;
- GitFlow validation comparing the complete branch scope code (`org`, `arz`, or `stg`) with the central Project `Scope`; and
- no automation bypass added merely to make cleanup or reconciliation succeed.

- Conditional start, cleanup, and reconciliation jobs are never required on ordinary pull requests.
- Select the exact check context emitted by a successful non-mutating validation run, never a guessed display name.
- Existing protections stay in place unless a separately approved change explicitly strengthens them.
- Missing, duplicate, unknown, or branch-mismatched scope identity fails closed.

### Reusable workflow and token policy

- A central reusable workflow restricts private access to the exact Arzov repositories that need it; callers pin an approved immutable revision.
- A dedicated fine-grained central token receives only the minimum Issues and Contents read permissions for `Arzov/arz-org`, is stored as a restricted Actions secret, and never appears in inputs, logs, variables, repository files, caches, artifacts, or tests.

### Capability and scope preflight

1. Run `gh auth status --hostname github.com` without printing a token, then obtain the authenticated login with `gh api user --jq .login`.
2. Read `gh api orgs/Arzov/memberships/<login>` and require active organization-owner/admin capability for the requested operation. For a classic OAuth token, missing `admin:org` is a mutation blocker; fine-grained credentials use GitHub's organization-rules permission instead. Scope text is advisory — the requested API response remains authoritative.
3. Inspect `gh api --paginate orgs/Arzov/rulesets` and each target with `gh api orgs/Arzov/rulesets/<id>`. For affected repositories, inspect effective sources with `gh api 'repos/Arzov/<repo>/rulesets?includes_parents=true'` and confirm the organization-sourced ruleset, target, enforcement, conditions, and rules.

- A `403`/`404` or missing organization administration is a blocker, not evidence that no ruleset exists.
- Stop without mutation and preserve the read-only receipts.
- Route the exact capability, plan, or permission blocker to the accountable human or organization owner.
- Never run `gh auth refresh`, `gh auth login`, or `gh auth logout`.
- Never ask for a token.
- Never substitute a weaker repository rule.
- Never claim success from local policy.

### No-unprotected-window replacement

For a true replacement, protections must overlap:

1. capture the old ruleset's full read-only receipt and the desired payload; validate target, active enforcement, repository/ref conditions, required checks, and absence of unintended bypass actors;
2. create the replacement as a new, uniquely named **active** organization ruleset while the old one remains active;
3. read the new ruleset back and query every affected repository with `includes_parents=true`; do not continue until the replacement is effective on every intended permanent ref;
4. only then delete the old ruleset; if deletion fails, leave both protections active and report the partial result rather than weakening either one;
5. verify the old ID is absent and the replacement remains active/effective; if the canonical name must be restored, rename the already-active replacement only after old-ID deletion, then read it back again.

| Step | Exact call |
|---|---|
| Overlapping create | `gh api --method POST orgs/Arzov/rulesets --input <validated-replacement.json>` |
| Delete, only after effective verification | `gh api --method DELETE orgs/Arzov/rulesets/<old-id>` |
| Final rename or update | `gh api --method PUT orgs/Arzov/rulesets/<new-id> --input <validated-full-update.json>` |

- Treat payload files as controlled, secret-free operational inputs and verify their exact content before use.
- Never disable or delete the old ruleset first.
- Every create, update, and delete receives an immediate read-only receipt, plus a final effective-repository receipt.
- A failed verification stops the sequence with protection preserved.
- Repair or rollback requires the same approved administration scope.

## Organization Project — `Arzov Work`

One private organization Project indexes central Issues and owns portfolio metadata. Issues retain work content and terminal history.

| Field | Type | Values |
|---|---|---|
| `Status` | Native | `Backlog`, `Todo`, `In Progress`, `Review`, `Done`, `Cancelled` |
| `Scope` | Single-select | `ARZ`, `STG`, `ORG` |
| `Department` | Single-select | `TCH`, `GRW`, `DSN`, `LGL`, `FIN`, `STR` |
| `Priority` | Single-select | `Urgent`, `High`, `Medium`, `Low` |
| `Target Date` | Date | For `type:campaign`, human-approved proposed publication date; otherwise intended acceptance/closure date — never a publication authorization, SLA, or trigger |

- It has one table view, `Portfolio`, with columns `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, `Target Date`.
- Scope domains: `.ai/skills/core/references/work-tracking.md#flat-issue-model-and-identity`.
- Inspect and mutate with the standard `gh project` commands: `list`, `view`, `field-list`, `item-list`, `item-add`, `item-edit`, `field-create`, `edit --visibility PRIVATE`.
- `gh project create` cannot set visibility, so make it private in a follow-up `gh project edit`.
- Add every central operational Issue, and only Issues from `Arzov/arz-org`, after its Issue creation.
- Authority is concern-specific: Issue content/history; Project portfolio fields.
- The CLI cannot create views, prove a field's DATE subtype, or prove the exact `Portfolio` column layout — do those in the GitHub UI and treat UI state as user-supplied evidence.

## Receipt

After a mutation, return a secret-free summary containing:

- the operation and target;
- the sanitized command;
- the returned URL, number, or ID;
- the read-only verification, as before/after state or label; and
- any no-op, partial result, or blocker.

- Never claim success from the exit code alone.
