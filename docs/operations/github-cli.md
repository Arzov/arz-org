# GitHub CLI — Operator Notes

The canonical conventions are in [`.opencode/skills/github-operations/SKILL.md`](../../.opencode/skills/github-operations/SKILL.md). This overview grants no authorization.

## Requirement

Operators need GitHub CLI (`gh`) 2.x. Verify with `gh --version` and `gh auth status --hostname github.com`. Organization Project operations need the `project` scope; if it is absent, a human runs `gh auth refresh -s project` — never an agent. Authentication is operator-managed: agents may check status but never request, print, or store a token.

## Authority model

The tool is the authority on permissions, not the agent. `gh` authenticates as the current user and GitHub enforces server-side what that user may do; the agent layer does not re-implement that with allowlists. Only `tch-cto` runs `gh`: read-only commands run freely, and every mutation surfaces a runtime `ask` so the human sees the command before it executes. The CEO and CGO route an authorized operation to the CTO; `tch-developer` and `grw-social-acquisition` never touch Git or GitHub.

For irreversible or wide-blast operations (delete/rename/transfer a repo, `--force`, bulk edits), confirm intent first. That is judgment to avoid a fat-fingered action, not a permission the agent enforces.

## Scope of common operations

- Create a private `Arzov/{scope-code}-{layer}` repository with Issues and wiki disabled.
- Create and manage central Issues in `Arzov/arz-org` — the sole naming exception: company/ORG governance despite its `arz-` prefix, never `Scope=ARZ`.
- Create canonical labels from [`.github/issue-taxonomy.json`](../../.github/issue-taxonomy.json).
- Manage the single private `Arzov Work` portfolio Project (Issues from `Arzov/arz-org` only). See the [`Arzov Work` setup guide](github-project-preview.md).

State transitions, completion, cancellation, reopen, and Target Date changes are human-recorded decisions in the Issue timeline; they never happen automatically from a merge, date, or Project value. Verify each mutation with a read-only receipt. Planning or acceptance is not itself an instruction to mutate GitHub.
