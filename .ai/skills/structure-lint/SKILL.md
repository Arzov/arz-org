---
name: structure-lint
description: "Workspace structure audit against the Arzov layout standard. Use when a request asks to review, verify, or repair repository structure, specification naming, skill placement, runtime mirrors, or documentation location."
---
# Structure Lint

Layout only; no content judgment, merge, historical deletion or provider authorization. Native checks only (`git ls-files`, `git grep`, Glob, Read); no scripts: `.ai/skills/core/references/standards.md` → *Runtime and Tool Authority*.

## Rules

| ID | Rule | Repair |
|---|---|---|
| S1 | Specification folder matches `{org\|arz\|stg}-{central-issue-number}-{slug}` | auto |
| S2 | Specification `Slug:` equals its folder name | auto |
| S3 | Specification declares its central Issue and the number matches the folder | auto |
| S4 | Organization specs flat at `.ai/specs/`; project specs at `.ai/projects/{project}/specs/{scope}-{issue}-{slug}/spec.md`; scope follows governed content | auto |
| S5 | Canonical skill at `.ai/skills/{name}/SKILL.md` with frontmatter `name` equal to its folder | auto |
| S6 | Every canonical skill has `.opencode/skills/`, `.claude/skills/`, and `.agents/skills/` stubs pointing at the canonical path | auto |
| S7 | Project skill at `.ai/projects/{project}/skills/{scope}-{capability}/SKILL.md`; matching frontmatter/root runtime stubs; explicit stable discovery, no recursive specs registration or empty automatic skills | auto |
| S8 | Markdown at the repository root is exactly `README.md`, `CLAUDE.md`, `AGENTS.md`, `SKILLS.md` | auto |
| S9 | Concrete backticked paths resolve from documented roots; portable `.ai/projects/registry.yaml`, no personal absolute paths | auto |
| S10 | No empty/orphan directories, submodules/gitlinks or `arzov.code-workspace`; independent clones, ignored per-repository `.ai/.worktrees/{SCOPE}-{issue}-{slug}/`, no central bundle; approved `arz-org` workbench source/prototype exception | auto |
| S11 | No two skills claim the same trigger | **report only** |

- S11: report pair/trigger/recommendation; human decides merge/rename/delete. Historical rewrite → stop/report. `auto` repairs remain envelope-bounded; preserve unrelated work.

## Known Exceptions

| Exception | Reason |
|---|---|
| `.ai/specs/org-000-*` | Organization records predating the Issue-per-specification model; never renumbered |
| Legacy `spec.md` + `plan.md` + `tasks.md` folders | Historical contracts; never mechanically converted |
| `.opencode/specs/` mentions inside historical specifications | Past locations, preserved as evidence |
| Repository prefix `arz` | Naming independent of ORG internal/corporate and ARZ public/external development scopes |
| Fastlane Match signing repository | Separate credential gate; permanent signing branches excluded from ordinary cleanup |
| Arzov collaboration workbench | Approved product source and prototypes live in `arz-org`; other product code remains in independent clones |

## Checks

| Rule | Check |
|---|---|
| S1, S4 | Glob `.ai/specs/*/spec.md`, `.ai/projects/*/specs/*/spec.md`; compare grammar |
| S2, S3 | `git grep -n '^Slug:'` and `git grep -n 'Central work:'`, compared with each folder name |
| S5 | `ls .ai/skills` against each `SKILL.md` frontmatter `name` |
| S6 | Compare `ls .ai/skills`, `ls .opencode/skills`, `ls .claude/skills`, and `ls .agents/skills` |
| S7 | Compare `.ai/projects/*/skills/*/SKILL.md` with root runtime stubs and explicit discovery configuration |
| S8 | `ls *.md` |
| S9 | Nonhistorical tracked Markdown/JSON: resolve concrete paths; registry `schema_version: 1`, relative `workspace.clone_root` default `..` from primary `arz-org`, repository directory/name/GitHub identifiers; expected remote/Git identity before reads/mutations |
| S10 | Native directory inventory, `git ls-files --stage`, per-repository worktree/ignore checks; no secret contents; wrong/dirty clone target preserved, never overwritten |
| S11 | Read every skill `description` and compare stated triggers |

## Report

| Section | Content |
|---|---|
| Summary | Rules checked · violations found · repaired · reported only |
| Violations | Rule ID · exact path · observed · expected |
| Repairs | Exact paths changed, or `none` |
| Judgment | S11 candidates with the recommendation, awaiting the human |
