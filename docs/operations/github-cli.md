# GitHub CLI — Operator Requirement

The canonical executable policy is [`.opencode/skills/github-operations/SKILL.md`](../../.opencode/skills/github-operations/SKILL.md). This overview grants no GitHub authorization.

## Requirement

Operators need GitHub CLI (`gh`) 2.x. Verify the binary with `gh --version` and authentication with `gh auth status --hostname github.com`. Authentication remains operator-managed: agents never request, retrieve, display, or persist a token.

## Role and Permission Resolution

- `tch-cto`: `gh` is deny-by-default. Version inspection is allowed; approved authenticated inspection and exact private-repository or central-Issue creation command shapes require runtime `ask` approval plus the skill's authorization and confirmation gates.
- `org-ceo` and `grw-cgo`: Bash is denied; they may route an exact user-authorized operation to the CTO.
- `tch-developer` and `grw-social-acquisition`: Git/GitHub and external mutation remain denied without exception.

Generic `gh api`, GitHub MCP, auth/token commands, aliases/extensions, and unlisted GitHub CLI commands are not an approved surface.

## Scope

The narrow mutation surface can create one private `Arzov/{project-code}-{layer}` repository with repository Issues and wiki disabled, or one policy-compliant Issue in `Arzov/arz-workspace`. It does not initialize branches, modify local Git, create labels/forms/Projects, or perform PR, release, deployment, ruleset, workflow, secret, or repository-administration operations.

Every mutation requires an exact current user authorization, reviewed concrete preview, user confirmation, runtime `ask`, and a secret-free read-only receipt. Installation, authentication, planning, or prior approval never implies mutation authority.
