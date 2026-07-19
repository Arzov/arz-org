# GitHub CLI — Operator Requirement

The canonical executable policy is [`.opencode/skills/github-operations/SKILL.md`](../../.opencode/skills/github-operations/SKILL.md). This overview grants no GitHub authorization.

## Requirement

Operators need GitHub CLI (`gh`) 2.x. Verify the binary with `gh --version` and authentication with `gh auth status --hostname github.com`. Project operations require the `project` authorization scope. Authentication remains operator-managed: agents never request, retrieve, display, or persist a token.

The verified capability baseline is GitHub CLI 2.87.2: it supports Project create/edit/field/item/list/view operations; creation has no visibility flag; edit supports private visibility; and the CLI has no view-creation command. The redacted authentication check supplied for this policy already includes `project`, so no refresh is needed. If a future human operator finds that scope absent, the only documented fallback is `gh auth refresh -s project`; it is not allowlisted for agents and must not be run by them.

## Role and Permission Resolution

- `tch-cto`: `gh` is deny-by-default. Version inspection is allowed; approved authenticated inspection and exact private-repository, central-Issue, or narrow Project command shapes require runtime `ask` approval plus the skill's authorization and confirmation gates.
- `org-ceo` and `grw-cgo`: Bash is denied; they may route an exact user-authorized operation to the CTO.
- `tch-developer` and `grw-social-acquisition`: Git/GitHub and external mutation remain denied without exception.

Generic API/GraphQL, GitHub MCP, auth/token commands, aliases/extensions, Project deletion/close/copy/link/template operations, field deletion, item archive/delete/clear, draft-item creation, arbitrary text/body edits, bulk mutation, and unlisted GitHub CLI commands are not an approved surface.

## Scope

The narrow mutation surface can create one private `Arzov/{project-code}-{layer}` repository with repository Issues and wiki disabled, one policy-compliant Issue in `Arzov/arz-workspace`, or apply a fixed supported operation to the single future private `Arzov Work` portfolio Project. That Project may contain only `Arzov/arz-workspace` Issues and is not the canonical work system. It does not initialize branches, modify local Git, create labels/forms, or perform PR, release, deployment, ruleset, workflow, secret, or repository-administration operations.

Every mutation requires an exact current user authorization, reviewed concrete command preview, user confirmation, runtime `ask`, and a secret-free read-only receipt. Project mutations execute one command at a time and require a new approval if any target or payload changes. Installation, authentication, planning, an approved spec, or prior approval never implies mutation authority. See the explicitly non-executed [Project preview](github-project-preview.md).
