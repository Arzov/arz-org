# GitHub CLI — Operator Requirement

The canonical executable policy is [`.opencode/skills/github-operations/SKILL.md`](../../.opencode/skills/github-operations/SKILL.md). This overview grants no GitHub authorization.

## Requirement

Operators need GitHub CLI (`gh`) 2.x. Verify the binary with `gh --version` and authentication with `gh auth status --hostname github.com`. Project operations require the `project` authorization scope. Authentication remains operator-managed: agents never request, retrieve, display, or persist a token.

The verified capability baseline is GitHub CLI 2.87.2: it supports Project create/edit/field/item/list/view operations; creation has no visibility flag; edit supports private visibility; and the CLI has no view-creation command. It also cannot safely rename the existing custom identity field, establish the exact `Target Date` subtype from generic `ProjectV2Field` output, inspect workflows, or prove the Portfolio view and its UI display order. The redacted authentication check supplied for this policy already includes the GitHub OAuth `project` scope, so no refresh is needed. If a future human operator finds that authorization scope absent, the only documented fallback is `gh auth refresh -s project`; it is not allowlisted for agents and must not be run by them.

## Role and Permission Resolution

- `tch-cto`: `gh` is deny-by-default. Version inspection is allowed; approved authenticated inspection and exact private-repository, central-Issue lifecycle, narrow Project, or controlled canonical-label bootstrap command shapes require runtime `ask` approval plus the skill's authorization and confirmation gates.
- `org-ceo` and `grw-cgo`: Bash is denied; they may route an exact user-authorized operation to the CTO.
- `tch-developer` and `grw-social-acquisition`: Git/GitHub and external mutation remain denied without exception.

Generic API/GraphQL, GitHub MCP, auth/token commands, aliases/extensions/wrappers, Project deletion/close/copy/link/template operations, field deletion, item archive/delete/clear, draft-item creation, arbitrary Issue-body or Project text edits, scripts/loops/pipelines/chaining, bulk mutation, and unlisted GitHub CLI commands are not an approved surface.

## Scope

The narrow mutation surface can create one private `Arzov/{scope-code}-{layer}` repository with repository Issues and wiki disabled; create one policy-compliant Issue in `Arzov/arz-org`; post one reviewed timeline comment; replace one lifecycle label; close as completed or not planned; reopen; apply a fixed supported operation to the single private `Arzov Work` portfolio Project; or execute the separate controlled label-bootstrap procedure below. `Arzov/arz-org` is the sole naming exception and is company/ORG governance despite its `arz-` prefix; it never means `Scope=ARZ` and cannot be created through the generic repository shape. The target portfolio identity field is single-select `Scope` with exactly `ORG`, `ARZ`, and `STG`; Department remains exactly `ORG`, `TCH`, and `GRW`, with field context distinguishing the repeated `ORG`. The sole table view is `Portfolio` with visible columns exactly `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, and `Target Date`. Project operations include creating the one DATE field named `Target Date` and setting one confirmed item to one exact `YYYY-MM-DD` value. The Project may contain only `Arzov/arz-org` Issues and is not the canonical work system. Outside the separate bootstrap procedure, this surface does not initialize branches, modify local Git, create labels/forms, or perform PR, release, deployment, ruleset, workflow, secret, or repository-administration operations.

> **PENDING EXTERNAL EVIDENCE — HUMAN UI ONLY:** The existing single-select identity field must be renamed to exactly `Scope`; it must not be duplicated. Its company option must be replaced/added as `ORG` while `ARZ` and `STG` are retained, and the sole `Portfolio` view must be updated to the exact target columns. The approved CLI surface cannot safely perform or prove that migration. Follow the [manual operator checklist](github-project-preview.md), stop on mismatch, and retain attributed evidence. This local documentation work performed no Project mutation and does not claim the migration is complete.

Until the authorized human repository rename is evidenced, every central-Issue and Project-item command is paused because the fixed local shapes intentionally target the future identity. Follow the [repository identity migration runbook](repository-identity-migration.md); do not substitute the pre-rename identity or infer permission to rename a repository or change a remote.

## Controlled Label Bootstrap

The local policy permits only `tch-cto` to later bootstrap the exactly 25 canonical name/color/description tuples, including `work:final`. [`.github/issue-taxonomy.json`](../../.github/issue-taxonomy.json) is the sole tuple source; this guide does not duplicate or override it. GitHub user/admin privileges and successful authentication are necessary but never sufficient to grant or broaden agent authority.

Before any label operation, all of these prerequisites must pass:

1. Accepted external evidence confirms the repository-identity migration under the runbook; observing the destination alone is insufficient.
2. OpenCode has been completely quit and restarted after the local runtime/skill changes.
3. Resolved-runtime validation in that restarted process confirms the exact CTO-only surface.
4. The operator obtains the secret-free fixed receipt, exactly: `gh label list --repo Arzov/arz-org --limit 100 --json name,color,description`.

Compare the receipt with the canonical JSON tuple. An existing exact name, casing, color, and description is a verified no-op and no create command runs. Any mismatch in those fields is a blocker: stop without force, edit, delete, overwrite, or automated repair. For an absent tuple, the only create grammar is exactly `gh label create '<name>' --repo Arzov/arz-org --color '<color>' --description '<description>'`, populated from the canonical source.

Each absent label is one external operation and requires its own exact current authorization, reviewed concrete command preview, unchanged user confirmation, runtime `ask`, execution of that one command, and the fixed postcondition receipt. Authorization for one tuple never authorizes another. Wildcards, `--force`, edit/delete/clone, alternate repositories, changed/reordered/extra arguments, API/GraphQL/MCP, aliases/wrappers, scripts, loops, pipelines, chaining, bulk creation, and legacy `sync-labels.mjs --apply` remain forbidden. The CEO, CGO, Technology Developer, and Growth Social Acquisition Specialist cannot execute this procedure.

This locally implemented policy creates nothing by itself. No label, Issue, Project change, repository migration, branch, PR, release, deployment, or other external state is claimed complete by this document.

Every mutation requires an exact current user authorization, reviewed concrete command preview, user confirmation, runtime `ask`, one command at a time, and a secret-free postcondition receipt. Initial scheduling and retargeting require the approved Issue timeline comment to succeed before the separate DATE item edit; neither operation changes lifecycle state automatically. Non-code done requires human acceptance, code closure requires a human-approved final merge with the approved close reference (or an explicitly authorized repair after merge verification), cancellation closes as not planned with rationale, and reopen is human-approved to Todo for full reassessment. Leaves remain evidence-only.

Installation, authentication, user/admin privilege, planning, validation, an approved spec, or prior approval never implies mutation authority. Any reviewed spec link uses `.opencode/specs/org-{feature}/` for company scope or `projects/{project}/.opencode/specs/{scope-code}-{feature}/` for ordinary project scope; legacy project `specs/` roots are invalid. See the canonical [work-management reference](../../.opencode/skills/work-management/references/work-management.md), the [way-of-working operator guide](way-of-working.md), and the [`Arzov Work` operator guide with its preserved historical non-executed creation preview](github-project-preview.md).
