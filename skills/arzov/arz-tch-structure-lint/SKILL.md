---
name: arz-tch-structure-lint
key: arzov/arz-tch-structure-lint
description: "Audit repository layout, skill identity, references, and runtime entrypoints. Report only unless exact repairs are authorized; skills and agents require explicit human request/manual edits."
---
# Structure Lint

Layout only; no content acceptance, historical deletion, merge, or provider authorization. Native checks (`git ls-files`, Glob, Grep, Read), no scripts. [Standards](../arz-str-core/references/standards.md) and `skills/arzov/arz-str-work-management/references/task-policy.md` own authority.

## Rules and Checks

| ID | Rule | Check / repair boundary |
|---|---|---|
| S1 | Arzov Control Task/versioned plan owns active specifications | No new GitHub Issue/Project automation or duplicate active `spec.md` |
| S2 | Historical specs stay at their existing paths | `.ai/specs/`, `.ai/projects/{project}/specs/`; report discrepancies, never renumber/rewrite incidentally |
| S3 | Canonical skill: `skills/arzov/{name}/SKILL.md` | Inventory; `name` = folder, `key` = `arzov/{name}` |
| S4 | Naming: `{project}-{department}-{capability}` | General `arz-{str,tch,grw}-*`; Streeling `stg-tch-*` explicitly Streeling-only |
| S5 | Clone-and-configure bootstrap | `docs/installation/local.md`; no package import requirement or recursive specification discovery |
| S6 | Skills/agents only explicit human/manual changes | No incidental capture, prospective promotion, empty scaffolding, auto-sync; even apparent drift is report-only without request |
| S7 | Root Markdown entrypoints | `README.md`, `CLAUDE.md`, `AGENTS.md`, `SKILLS.md`; inspect within allowed paths |
| S8 | Concrete paths resolve from documented roots | Check absolute repo-relative and Markdown relative links; portable registry `schema_version: 1`, relative `workspace.clone_root`, default `..` |
| S9 | Independent clones; no submodules/gitlinks or `arzov.code-workspace` | Native directory inventory, `git ls-files --stage`; wrong/dirty targets preserved |
| S10 | Worktrees only in repositories actually edited | `.ai/.worktrees/{SCOPE}-{task-reference}-{slug}/`; actual Arzov Control reference, no numeric GitHub Issue requirement; read `arz-org` configuration checkout without one |
| S11 | No duplicate triggers | Compare skill descriptions; report pair/trigger, human decides any merge/rename/delete |
| S12 | No default commit/push | Require explicit user request or approved envelope naming operation |

## Exceptions

| Existing artifact | Handling |
|---|---|
| `.ai/specs/org-000-*`, old `spec.md`/`plan.md`/`tasks.md`, past paths in historical records | Preserve; no mechanical conversion |
| Repository prefix `arz` | Independent of `ORG`/`ARZ` work scope |
| Fastlane Match signing repository | Separate credential gate; permanent signing branches excluded from ordinary cleanup |

## Report

| Section | Content |
|---|---|
| Summary | Rules checked, violations, explicitly authorized repairs, report-only findings |
| Violations | Rule ID, exact path, observed/expected state |
| Repairs | Exact paths changed or `none`; preserve unrelated work |
| Evidence | Executor, commands/results, skipped checks, provider/runtime loading limits |

Canonical files do not prove runtime loading; after explicitly requested configuration changes, reload affected clients and verify actual behavior. Do not auto-repair adapters or settings outside the envelope.
