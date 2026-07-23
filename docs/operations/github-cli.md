# GitHub CLI — Operator Notes

The canonical conventions are in [`.ai/skills/github-operations/SKILL.md`](../../.ai/skills/github-operations/SKILL.md). This overview grants no authorization.

## Requirement

Operators need GitHub CLI (`gh`) 2.x. Verify with `gh --version` and `gh auth status --hostname github.com`. Organization Project operations need the `project` scope; if it is absent, a human runs `gh auth refresh -s project` — never an agent. Authentication is operator-managed: agents may check status but never request, print, or store a token.

## Authority model

The tool is the authority on permissions, not the agent. `gh` authenticates as the current user and GitHub enforces server-side what that user may do; the agent layer does not re-implement that with allowlists. Only `tch-cto` runs `gh`: once the user approves the plan, work start, or closure decision, the implied reads and mutations run freely without per-command confirmation, each mutation verified with a read-only receipt. The CEO and CGO route an authorized operation to the CTO; `tch-developer` and `grw-social-acquisition` never touch Git or GitHub.

For irreversible or wide-blast operations (delete/rename/transfer a repo, `--force`, `--admin` bypass of a protected branch, bulk edits), confirm intent first. That is judgment to avoid a fat-fingered action, not a permission the agent enforces. If a protected branch blocks a merge and the user approves the `--admin` attempt but GitHub denies it for lack of permission, report it and direct the user to their GitHub org admin.

## Scope of common operations

- Create a private `Arzov/{scope-code}-{layer}` repository with Issues and wiki disabled.
- Create and manage central Issues in `Arzov/arz-org` — the sole naming exception: company/ORG governance despite its `arz-` prefix, never `Scope=ARZ`.
- Create canonical labels from [`.github/issue-taxonomy.json`](../../.github/issue-taxonomy.json).
- Manage the single private `Arzov Work` portfolio Project (Issues from `Arzov/arz-org` only). See the [`Arzov Work` setup guide](github-project-preview.md).

State transitions, completion, cancellation, reopen, and Target Date changes are human-recorded decisions in the Issue timeline; they never happen automatically from a merge, date, or Project value. Verify each mutation with a read-only receipt. The user's approval of a plan, work start, or closure decision authorizes the GitHub operations that decision implies.
