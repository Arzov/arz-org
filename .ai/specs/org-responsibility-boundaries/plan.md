# Plan — Company and Project Responsibility Boundaries

Status: approved · Owner: CTO · Date: 2026-07-19

Work item: `BOUNDARY-MIGRATION-2` (local approved bootstrap migration; no central Issue mutation)

Recovery execution: `BOUNDARY-MIGRATION-2-RECOVERY` completed directly by the CTO under the user's no-delegation, FAST V1 override. This override replaced the original V3 fan-out/verification route for recovery only; no external or Git-history mutation was authorized.

## Findings

- Root `opencode.json` explicitly discovers `projects/arzov/.opencode/skills`, privileging ARZ and surfacing the company-wide `arz-operations` skill.
- Root `.opencode/**`, `.github/**`, and `docs/**` already contain the active company runtime, agents, lifecycle, taxonomy, GitFlow, GitHub-operation policy, executable validators, and tests.
- The active contracts use project identity (`project:*`, project code, Project field) where the approved model requires scope identity (`scope:org|arz|stg`, scope code, Scope field).
- At the original baseline, the CEO could edit ordinary project specs but not root company specs; SDD used the then-legacy ordinary-project root and had no company-spec route.
- Three completed company-wide spec sets remain under `projects/arzov/specs/`: `arz-agentic-ops`, `arz-global-work-project`, and `arz-work-management`.
- `projects/arzov/README.md` describes ARZ as company-level, while Streeling is an ordinary product project.
- Issue forms and Growth guidance still name Shared Sheet/Shared Drive; the approved migration forbids active Google Drive/Sheets guidance.
- GitHub CLI cannot safely rename the existing custom Project field through the approved command surface. The local target contract can change, but external completion must remain pending human UI evidence.

## Source-of-Truth Boundary

- Company runtime, agents, global skills, references, company specifications, history, central contracts, and governance documentation: root `opencode.json`, `.opencode/**`, `.github/**`, `README.md`, and `docs/**`.
- Ordinary project context and specifications: `projects/{project}/README.md`, `projects/{project}/.opencode/specs/{scope-code}-{feature}/`, and approved project-local `.opencode` artifacts only when they contain genuine project knowledge.
- Company specifications: `.opencode/specs/org-{feature}/`; completed company history: `.opencode/specs/history/{historical-slug}/`.
- Central Issues remain canonical. `Arzov Work` remains a non-canonical index with exactly one `Portfolio` view. The target identity field is `Scope`, not a lifecycle source.

## Approach

1. Preserve the already-moved approved spec at the canonical root company path, then create this CTO plan and the executable task graph beside it.
2. Decouple runtime discovery and permissions from ARZ; update root agent/skill/SDD contracts for company and ordinary-project specs.
3. Relocate completed company records byte-faithfully except for explicit relocation banners, and leave at most one non-spec README pointer in the former project spec root.
4. Migrate central machine contracts, forms, GitFlow validation, workflows, and executable tests from project identity to scope identity with TDD and clean coverage.
5. Rewrite active governance and operator documentation consistently, including the exact pending manual UI migration from `Project` to `Scope` and the company option to `ORG`.
6. Fan in path-disjoint packages, reconcile shared acceptance/tasks only in the CTO-owned files, and run V3 runtime, discovery, parsing, test, scan, link, diff, and protected-path checks without product builds or external mutation.

## Dependency Graph

```text
N0 approved spec at .opencode/specs/org-responsibility-boundaries/spec.md
├── N1 runtime/agent/SDD boundary
├── N2 completed-spec history and redirects
├── N3 central taxonomy/forms/GitFlow executable contracts
└── N4 active docs and peer-project READMEs
N1 + N2 + N3 + N4 -> N5 CTO fan-in and V3 verification
```

`N1`–`N4` are ready after `N0`, path-disjoint, and execute concurrently. `N5` is CTO-owned and starts only after all package evidence is verified.

## Affected Areas

| Area | Changes |
|---|---|
| Root runtime | Remove privileged ARZ discovery; preserve OpenCode 1.18.3-compatible schema and protected paths. |
| Agents and SDD | Permit CEO company specs at `.opencode/specs/org-*/` and ordinary project specs; use Scope portfolio wording and scope identity. |
| Company history | Move three completed spec sets to `.opencode/specs/history/` with banners; keep only a non-spec legacy README pointer. |
| Central contracts | Define registered scopes `org`, `arz`, `stg`; replace `project:*` with `scope:*`; use `Scope` portfolio field. |
| GitFlow | Preserve branch grammar while interpreting the three-letter token as scope; validate the matching `scope:*` central label. |
| Forms | Collect `scope_code`; remove active Shared Sheet/Shared Drive guidance; preserve lifecycle and Target Date gates. |
| Documentation | Define ORG/ARZ/STG as scopes, ORG/TCH/GRW as departments, their dimensional distinction, peer projects, and pending external UI steps. |

## Frozen Contracts

- Root `.opencode` owns company agent/runtime/governance; ARZ and STG are peer ordinary projects.
- `ORG`/`org` is company scope. `ARZ`/`arz` and `STG`/`stg` are ordinary project scopes. Department options remain `ORG`, `TCH`, and `GRW`; field/context distinguishes the repeated `ORG`.
- Exactly three leaders and two leaves; no delegation graph expansion.
- Exactly one `Portfolio` table view, with visible columns exactly `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, `Target Date`.
- Issues are canonical; Project metadata is non-canonical. No date, evidence, plan, merge, or Project value mutates lifecycle automatically.
- Environments remain exactly LOC, DEV, PRD; LOC is local-only and only DEV/PRD are CI-managed.
- No active Google Drive/Sheets guidance.
- No external mutation, product build, Git history mutation, submodule-pointer change, or protected-path write.

## Adversarial Assessment

Assessment: ⚠️ Risky but bounded; proceed with path isolation and fail-closed validation.

- **HIGH — identity split-brain:** stale `project:*` or Project-field text could coexist with new scope contracts. Mitigation: active-governance scans plus executable artifact tests.
- **HIGH — runtime lockout:** invalid permission/discovery edits could break OpenCode startup. Mitigation: JSON/YAML parsing, OpenCode diagnostics for all five agents, and restart instruction.
- **HIGH — historical corruption:** rewriting completed records would destroy evidence. Mitigation: preserve historical identifiers/bodies and permit only relocation banners; old paths become redirects.
- **MEDIUM — false external completion:** local docs could imply GitHub Project migration. Mitigation: mark the `Scope` field/option migration pending external evidence in every active operator contract.
- **MEDIUM — protected submodule drift:** broad checks can touch product repositories. Mitigation: no product builds or writes; compare submodule hashes/status before and after.
- **LOW — terminology overreach:** repository names and GitHub's product noun “Project” must remain where semantically correct. Mitigation: migrate identity concepts, not every occurrence of the word “project”.

## Validation Strategy

Original validation level: V3. Recovery validation level: FAST V1, explicitly authorized on 2026-07-19.

- One OpenCode root config diagnostic and one targeted skill-discovery diagnostic.
- Skill discovery proves deleted `arz-operations`, project candidates, company history, and specs are not active skills.
- Parse all changed JSON and YAML.
- Run one targeted Node test command for the changed release/taxonomy scripts; skip coverage and full suites under the recovery override.
- Scan active governance for stale `project:arz|stg`, mandatory project-code identity, old Portfolio columns, privileged ARZ discovery, and active Shared Sheet/Shared Drive guidance.
- Verify redirects and internal links, peer-project README symmetry, `git diff --check`, and unchanged protected submodule hashes/status.
- Do not run Streeling product builds.

## `SPEC-ROOTS-4` Structural Amendment

Approved objective: every company and project specification artifact uses an applicable `.opencode/specs/` directory. Company paths remain `.opencode/specs/org-{feature}/` and `.opencode/specs/history/`; ordinary paths become `projects/arzov/.opencode/specs/arz-{feature}/` and `projects/streeling/.opencode/specs/stg-{feature}/`, with optional history below the corresponding project root.

Findings: the only artifacts under the legacy ARZ spec root were ten one-line redirect stubs for already-preserved company records; no genuine ARZ or STG project spec required migration. Active CEO permissions, SDD/playbook guidance, READMEs, and the feature Issue Form still named the legacy ordinary-project root. Project skills and root discovery are independent and require no discovery change.

Execution order:

```text
S0 approved amendment and current root company records
├── S1 canonical agent/skill/reference paths
├── S2 docs, READMEs, and project spec-root pointers
├── S3 feature form and artifact contract test
└── S4 remove legacy artifact stubs
S1 + S2 + S3 + S4 -> S5 CTO FAST V1 fan-in and AC11-AC15 reconciliation
```

Risk is bounded to stale links, invalid agent permission syntax, and accidental skill-discovery coupling. Mitigations are a single OpenCode config debug, explicit legacy-artifact and canonical-path scans, link/YAML checks, the targeted artifact-contract test, whitespace validation, and before/after protected submodule comparison. No product build, coverage run, full suite, Git history mutation, external GitHub operation, or runtime discovery broadening is authorized.

## External Follow-Up

Pending external evidence: an authorized human must use the GitHub UI to ensure the existing `Arzov Work` single-select identity field is named exactly `Scope`, set its options to exactly `ORG`, `ARZ`, and `STG`, and verify the sole `Portfolio` view shows exactly `Title`, `Assignees`, `Status`, `Scope`, `Department`, `Priority`, `Target Date`. This plan performs and claims no external change.

## `SCOPE-ORG-6` Coordinated Scope-Code Migration

The approved direct CTO execution updates the active company scope identity as one consistency surface: spec paths, canonical policy, machine contracts, tests, knowledge metadata, operator guidance, and project pointers. Dependency order is `active path moves → content/contracts/tests/knowledge → FAST V1 fan-in`. The migration preserves completed records under `.opencode/specs/history/`, does not touch product submodules, and does not mutate GitHub or Git history.

Risk is bounded but cross-cutting: stale identity text can create split-brain validation, reused `ORG` can conflate scope and department, and local target edits can be mistaken for external completion. Mitigations are exact active scans, explicit field/context wording, one targeted contract test command, parse/link checks, and a persistent pending-human-evidence statement.
