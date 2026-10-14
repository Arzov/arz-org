---
name: structure-lint
description: "Workspace structure audit against the Arzov layout standard. Use when a request asks to review, verify, or repair repository structure, specification naming, skill placement, runtime mirrors, or documentation location."
---
# Structure Lint

Audits layout only. It never judges content quality, and it authorizes no merge, deletion of historical records, or provider mutation.

Run every check with native tools — `git ls-files`, `git grep`, `find`, `ls`. Never write or run a script: `.ai/skills/core/references/standards.md` → *Runtime and Tool Authority*.

## Rules

| ID | Rule | Repair |
|---|---|---|
| S1 | Specification folder matches `{org\|arz\|stg}-{central-issue-number}-{slug}` | auto |
| S2 | Specification `Slug:` equals its folder name | auto |
| S3 | Specification declares its central Issue and the number matches the folder | auto |
| S4 | `org-*` is flat at `.ai/specs/`; project prefixes live under `projects/{project}/.ai/specs/` | auto |
| S5 | Canonical skill at `.ai/skills/{name}/SKILL.md` with frontmatter `name` equal to its folder | auto |
| S6 | Every canonical skill has `.opencode/skills/`, `.claude/skills/`, and `.agents/skills/` stubs pointing at the canonical path | auto |
| S7 | Project skill carries its scope-code prefix, is canonical under `projects/{project}/.ai/skills/`, and its stub folder is registered in `opencode.json` | auto |
| S8 | Markdown at the repository root is exactly `README.md`, `CLAUDE.md`, `AGENTS.md`, `SKILLS.md` | auto |
| S9 | Every backticked path reference resolves from the workspace root | auto |
| S10 | No empty or orphan directory outside submodule mount points | auto |
| S11 | No two skills claim the same trigger | **report only** |

- S11 is judgment, not pattern matching. Report the overlapping pair, the shared trigger, and a recommendation; never merge, rename, or delete a skill without the human deciding.
- A repair that would rewrite a historical record stops and reports instead.

## Known Exceptions

| Exception | Reason |
|---|---|
| `.ai/specs/org-000-*` | Organization records predating the Issue-per-specification model; never renumbered |
| Legacy `spec.md` + `plan.md` + `tasks.md` folders | Historical contracts; never mechanically converted |
| `.opencode/specs/` mentions inside historical specifications | Past locations, preserved as evidence |
| `Arzov/arz-org` repository name | Documented one-off; `org` names no repository |
| `projects/{project}/.opencode/skills/` stub path | OpenCode discovers only literal runtime skill directory names |

## Checks

| Rule | Check |
|---|---|
| S1, S4 | `ls .ai/specs` and `ls projects/*/.ai/specs` against the grammar |
| S2, S3 | `git grep -n '^Slug:'` and `git grep -n 'Central work:'`, compared with each folder name |
| S5 | `ls .ai/skills` against each `SKILL.md` frontmatter `name` |
| S6 | Compare `ls .ai/skills`, `ls .opencode/skills`, `ls .claude/skills`, and `ls .agents/skills` |
| S7 | Compare `projects/*/.ai/skills` with the `skills.paths` array in `opencode.json` |
| S8 | `ls *.md` |
| S9 | For each backticked path in tracked Markdown and JSON outside historical specifications, test existence from the workspace root |
| S10 | `find . -type d -empty -not -path './.git/*'` |
| S11 | Read every skill `description` and compare stated triggers |

## Report

| Section | Content |
|---|---|
| Summary | Rules checked · violations found · repaired · reported only |
| Violations | Rule ID · exact path · observed · expected |
| Repairs | Exact paths changed, or `none` |
| Judgment | S11 candidates with the recommendation, awaiting the human |
