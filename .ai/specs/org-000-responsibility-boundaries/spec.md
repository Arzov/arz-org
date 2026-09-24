# Spec — Company and Project Responsibility Boundaries

> **Partial supersession 2026-08-06.** The history-preservation and `arz-`-slug decisions in this spec (R, AC5, AC13, AC18 and tasks T19–T27) are superseded by user-approved option A: the `history/` subfolder is removed and the three completed company specs (`arz-agentic-ops`, `arz-global-work-project`, `arz-work-management`) were renamed to `org-*` and moved flat under `.ai/specs/`. The rest of this spec remains in force.

> **Canonical company specification.** Relocated from the temporary bootstrap project spec root on 2026-07-19. Under the approved `SPEC-ROOTS-4` amendment, the old artifact stub is removed and only `projects/arzov/specs/README.md` may point here.

Slug: `org-000-responsibility-boundaries` · Status: in-progress · Date: 2026-07-19 · Canonical location: root company scope

## Problem

Company-wide agent governance is partially coupled to the ordinary `ARZ` project. The root workspace already owns most agents and global skills, but `projects/arzov` still contains a global operations skill and company-wide historical specs. This makes `ARZ` appear to govern the agentic company instead of being a peer project alongside `STG`.

## Decision Filter (≥2/3 required)

Entertain: indirect · Connect: ✅ · Transcend: ✅

## Approved Decisions

- Root `.opencode/**` owns company-wide agent/runtime structure, global agents, global skills, canonical references, company-wide specifications, and agent-system history.
- `projects/arzov` and `projects/streeling` are peer ordinary projects.
- `ARZ` identifies only the Arzov product/project context, such as public-facing company product surfaces; it does not identify company governance.
- Use `ORG`/`org` for company-wide work that is not owned by an ordinary product project.
- Project-local skills may specialize only genuine project context and may never restate or own company policy.
- Existing completed company-wide `arz-*` specs are preserved as historical records but relocated to root `.opencode` history.
- External GitHub Project field/view changes remain human-confirmed operations and are not implied by the local migration.

## Requirements

### R1 — Root Governance Boundary

- Keep runtime, agents, global skills, work management, GitHub operations, quality, delegation, and company policy exclusively under root `opencode.json`, `.opencode/**`, `.github/**`, and root `docs/**` as applicable.
- Add a canonical root location for company-wide specs under `.opencode/specs/`.
- Allow the CEO to own company specs there while preserving project-spec ownership under `projects/{project}/.ai/specs/`.

### R2 — Peer Project Boundary

- Treat `projects/arzov` and `projects/streeling` symmetrically as ordinary projects.
- Delete `projects/arzov/.opencode/skills/arz-operations/` because it contains no genuine ARZ-only capability.
- Remove any privileged ARZ project-skill discovery path until an approved ARZ-specific skill exists.
- Rewrite `projects/arzov/README.md` so it describes only the ordinary ARZ project, not company governance.

### R3 — Company Spec Migration

- Relocate completed company-wide specs from `projects/arzov/specs/` to `.opencode/specs/history/` without rewriting their historical identifiers or bodies beyond relocation/supersession notices.
- Keep this approved bootstrap spec at `.opencode/specs/org-responsibility-boundaries/`.
- Preserve legacy navigation with at most one non-spec `README.md` pointer per old project spec root; remove redirect `spec.md`, `plan.md`, and `tasks.md` files.
- Route future company specs to `.opencode/specs/org-{feature}/`; route ordinary project specs to `projects/{project}/.ai/specs/{code}-{feature}/`.

### R6 — Applicable `.opencode/specs/` Roots (`SPEC-ROOTS-4` Amendment)

- Every active company and project `spec.md`, `plan.md`, and `tasks.md` must live below its applicable `.opencode/specs/` directory.
- Preserve completed company records at root `.opencode/specs/history/`; optional project history belongs under `projects/{project}/.ai/specs/history/`.
- Migrate genuine ARZ/STG specification artifacts to their project `.opencode/specs/{scope-code}-{feature}/` roots when present. Do not reclassify company history as project history.
- Keep project skills independently under `projects/{project}/.opencode/skills/`. Specification placement must not broaden project-skill discovery or promotion.
- Legacy `projects/{project}/specs/` directories may contain only a non-spec `README.md` pointer and must contain no `spec.md`, `plan.md`, or `tasks.md`.

### R4 — Scope Identity

- Use `ORG` for company scope, `ARZ` for the ordinary Arzov project, and `STG` for Streeling.
- Keep department options `TCH` and `GRW`; `ORG` remains company scope only.
- Update central Issue taxonomy/forms, IDs, branches, work management, GitFlow, GitHub operations, tests, and docs from mandatory project identity to mandatory scope identity.
- Company work must never default to `ARZ`.

### R5 — Portfolio Contract

- The target portfolio field is `Scope`, with options `ORG`, `ARZ`, and `STG`.
- Preserve exactly one `Portfolio` view and the existing Department, Priority, Status, and Target Date contracts.
- Because GitHub CLI cannot safely rename the existing custom field or migrate its company option within the approved command surface, document the exact manual UI migration from `Project` to `Scope` and replacement/addition of the `ORG` company option.
- Do not claim external migration is complete until human evidence or a read-only receipt proves it.

## Acceptance Criteria

- [x] AC1: No active company governance source remains under `projects/arzov` or `projects/streeling`.
- [x] AC2: All global agents, skills, references, and company specs are owned by root `.opencode/**` or other approved root governance paths.
- [x] AC3: `projects/arzov/README.md` and `projects/streeling/README.md` present peer ordinary projects.
- [x] AC4: `arz-operations` is removed and no ARZ-only skill path is privileged in runtime discovery.
- [x] AC5: Company-wide historical specs are available under `.opencode/specs/history/`, with legacy artifact stubs removed.
- [x] AC6: SDD and agent permissions support root `org-*` specs and ordinary `arz-*`/`stg-*` specs under each project `.opencode/specs/` root.
- [x] AC7: Active taxonomy, forms, work-management, GitFlow, GitHub operations, and tests consistently use `scope:org|arz|stg` and never classify company work as ARZ.
- [x] AC8: Active documentation defines `ORG`, `ARZ`, and `STG` as scopes and only `TCH` and `GRW` as departments.
- [x] AC9: Portfolio policy targets `Scope` (`ORG`, `ARZ`, `STG`) and exactly one `Portfolio` view; manual external steps are documented but not falsely claimed complete.
- [x] AC10: OpenCode config, permissions, discovery, contract tests, links, protected paths, and submodule pointers validate with no product-repository or external-state mutation.
- [x] AC11: Active CEO, SDD, CTO, commit, work-management, GitHub, README, documentation, form, and test contracts consistently use the applicable `.opencode/specs/` roots.
- [x] AC12: No `spec.md`, `plan.md`, or `tasks.md` remains below a legacy `projects/{project}/specs/` directory; at most a non-spec README pointer remains.
- [x] AC13: Existing company history remains at root, and every genuine project specification artifact found in scope is under the matching ARZ/STG project `.opencode/specs/` root.
- [x] AC14: Project skills remain independently located under project `.opencode/skills/`, with no broad project-skill discovery change.
- [x] AC15: FAST V1 evidence covers one OpenCode config debug, targeted path/legacy scans, link checks, touched JSON/YAML parsing, one targeted test command, `git diff --check`, and protected submodule status.

## `SCOPE-ORG-6` Amendment

The user explicitly approved replacing the company-wide scope code with `ORG`/`org` across active contracts. ARZ and STG remain ordinary-project scopes. The same uppercase value remains valid for the Organization department only when used in the Department dimension; every active contract must make the `Scope=ORG` versus `Department=ORG` context explicit. External GitHub field/option changes remain pending human UI evidence and are not performed by this amendment.

- [x] AC16: Active company spec folders/slugs, visible IDs, labels, branch tokens, forms, taxonomy, GitFlow, work management, GitHub procedures, agents, playbooks, docs, tests, and knowledge records use `ORG`/`org`.
- [x] AC17: The portfolio target is exactly `Scope=ORG|ARZ|STG`, Department remains exactly `ORG|TCH|GRW`, and the sole `Portfolio` view contract is unchanged.
- [x] AC18: Active paths and content contain no superseded company scope code except the operator guide's explicitly labeled legacy option needed for the exact manual UI migration; completed history remains preserved under `.opencode/specs/history/`.
- [x] AC19: FAST V1 evidence covers OpenCode config/skill discovery once, targeted scans, path/link checks, JSON/YAML parsing, one targeted contract-test command, `git diff --check`, and protected submodule status.

## `DEPARTMENT-ORG-REMOVAL` Amendment

The user superseded the Organization department on 2026-09-01. `ORG` remains a scope; active Department options are exactly `TCH` and `GRW`.

- [x] AC20: Active governance, intake, and derived boundary synthesis exclude `Department=ORG`.
- [x] AC21: Active Issue #158 and its Project item use `Department=TCH`.
- [x] AC22: `Arzov Work` exposes only `TCH` and `GRW`; all 117 indexed items retain a Department value.

## Out of Scope

- Modifying product repositories or credential contents.
- Creating an ARZ-specific skill without demonstrated project knowledge.
- Mutating the external `Arzov Work` Project or existing Issues in this local migration.
- Reclassifying existing Issues automatically.
- Creating additional leaders, projects, or repositories.
