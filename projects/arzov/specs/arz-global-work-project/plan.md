# Plan — Global Work Project

Status: done · Owner: CTO · Date: 2026-07-18

## TL;DR

Remove the local Canvas and its dedicated root hooks, replace active no-Project policy with one private organization Project used only as a portfolio index, and extend the CTO-only `github-operations` surface with fixed `gh project` command shapes. This package prepares but does not execute any external mutation.

## Alignment with Mission/Vision

The change connects Organization, Technology, and Growth through one low-maintenance portfolio view and removes duplicated local infrastructure, supporting durable operations without weakening GitHub Issues as the source of truth.

## Findings

- `apps/canvas/` is a tracked Astro application with local generated/runtime content; the whole directory is dedicated to Canvas and must be removed.
- Root Canvas hooks are limited to the Canvas job in `.github/workflows/quality.yml`, one Canvas-only contract test in `.github/scripts/artifact-contracts.test.mjs`, Canvas state entries in `.gitignore`, and two watcher entries in `opencode.json`.
- Active policy currently says that GitHub Projects are not used in global references, leader/leaf playbooks, agent prompts, operator docs, the root README, and the active `arz-operations` project skill.
- `.opencode/skills/github-operations/SKILL.md` and `.opencode/agents/tch-cto.md` currently deny every Project command.
- GitHub CLI `2.87.2` provides `project create`, `edit`, `field-create`, `field-list`, `item-add`, `item-edit`, `item-list`, `list`, and `view`. Creation has no visibility flag; `project edit --visibility PRIVATE` supplies the required second step. There is no CLI command for creating or naming views.
- Redacted authentication inspection succeeded and the required `project` scope is already present; no auth refresh or scope mutation is needed.
- OpenCode `1.18.3` is installed, satisfying the published `subagent_depth` schema requirement.
- The starting worktree contains only the approved spec folder as untracked work. Protected submodule pointers are `arz-credentials` `75940cea397c16c60f02de84201616a1fa98d5c9`, `stg-api` `00b1105b445eb5db6b186fc544d8d326895a13ef`, `stg-app` `6afa90b0495a6845417944ac1f05bd76d5345b21`, and `stg-infra` `d5a1028ebfc9c9f43d2b7178057bcf49f63ac091`.

## Approach

1. Remove `apps/canvas/` in full, including generated local content, and remove only the proven Canvas-dedicated portions of mixed root files.
2. Keep `Arzov/arz-workspace` Issues canonical for bodies, ownership, lifecycle, dependencies, approvals, blockers, and evidence. Define exactly one future private organization Project as a non-canonical portfolio index.
3. Keep the Project model minimal: native `Status`; single-select `Project` (`ARZ`, `STG`), `Department` (`ORG`, `TCH`, `GRW`), and `Priority` (`P0`–`P3`); intended views `Portfolio`, `By Project`, `By Department`, and `My Work`.
4. Extend only the CTO runtime with fixed read-only Project inspection and narrowly parameterized create/private-visibility/field/item command shapes. Keep broad `gh *` denied before the later exact `ask` rules.
5. Permit item field updates only through the single-select-ID form of `gh project item-edit`; forbid draft-item creation, arbitrary text/body edits, clear/delete/archive, field deletion, Project close/delete/copy/link/template operations, generic API/GraphQL, and bulk mutation.
6. Require exact current authorization, reviewed preview, confirmation, one command at a time, runtime `ask`, read-only verification, and a secret-free receipt for every Project mutation.
7. Preserve the former Canvas decision as historical truth by adding a supersession notice to the completed `arz-agentic-ops` spec rather than rewriting its original requirements or evidence.
8. Record the exact external creation preview in `docs/operations/github-project-preview.md`. Because the CLI cannot configure views, list the exact manual GitHub UI post-steps; do not use `gh api` as a workaround.

## Dependency Graph and Owners

```text
N0 CTO plan/tasks
├── N1 Developer: Canvas directory and dedicated root hooks
├── N2 Developer: runtime permissions and github-operations procedure
└── N3 Developer: active policy/docs and historical supersession
    └── N4 CTO fan-in: reconcile tasks, validate V2/static gates, protected paths, and preview
```

`N1`, `N2`, and `N3` are path-disjoint and may run concurrently after this plan and `tasks.md` exist. The CTO alone owns `plan.md`, `tasks.md`, cross-package fan-in, final permission resolution, and external-mutation gating.

## Affected Repository

| Repository | Branch | Changes |
|---|---|---|
| `Arzov/arz-workspace` | current worktree only; no branch mutation | Remove Canvas, update agent/runtime policy and docs, prepare Project preview |

Product repositories and credential repositories remain read-only. No submodule pointer changes are permitted.

## Frozen Contracts

- Issues remain in `Arzov/arz-workspace` and remain the source of truth.
- Exactly one future private organization Project; no local replacement application.
- Exactly CEO/CTO/CGO leaders and the two existing leaves; leaves cannot mutate Git or GitHub.
- LOC remains local-only; only DEV and PRD are managed by CI/infrastructure.
- Generic `gh api`, GitHub MCP, Project deletion/close/copy, auth/token exposure, bulk mutation, commit/push/PR/release/deploy, and all unlisted GitHub commands remain forbidden.
- Project mutation requires exact user authorization, reviewed preview, confirmation, and runtime `ask`; this package has no external-mutation authorization.

## Validation

Validation level: V2 for runtime permission/config changes and complete deletion; targeted static checks for policy/docs.

- Parse and schema-check `opencode.json`; run OpenCode config/agent/skill diagnostics with OpenCode 1.18.3+.
- Resolve command permissions by role and prove exact CTO Project shapes are `ask`, version is `allow`, and destructive/generic/auth/bulk shapes plus every leaf GitHub command are denied.
- Run non-mutating `gh --version`, redacted `gh auth status --hostname github.com`, and `gh project ... --help` capability checks.
- Assert `apps/canvas/` is absent and scan active runtime/policy/docs for Canvas behavior.
- Parse modified YAML and run the targeted operations artifact-contract test without product builds.
- Run `git diff --check`, inspect changed paths, verify protected-path status/diffs and submodule pointers, and confirm no external mutation occurred.

## Risks and Assumptions

- **HIGH — wildcard IDs in `item-edit` could target the wrong Project.** Mitigation: permit only single-select updates, require IDs from the confirmed Project's read-only receipt, compare every target before execution, and execute one command per approval.
- **HIGH — `project create` cannot atomically request private visibility.** Mitigation: verify the creation receipt immediately and require the exact `project edit ... --visibility PRIVATE` step before fields/items; stop if private visibility cannot be confirmed.
- **MEDIUM — CLI cannot create views.** Mitigation: use exact manual UI post-steps after creation; generic API/GraphQL is not an acceptable workaround.
- **MEDIUM — historical Canvas text can look active.** Mitigation: retain it only inside completed historical SDD artifacts with an explicit supersession notice; active scans distinguish historical records from current policy.
- **LOW — mixed root workflow/test files contain Canvas-only sections.** Mitigation: delete only the proven Canvas job/test and preserve all unrelated workflow behavior.

Assessment: ⚠️ Risky but controlled. Proceed locally; do not execute the Project preview without a new exact authorization and confirmation.

## Success Metrics

- AC1–AC9 have verified evidence.
- Zero active Canvas behavior/references and no `apps/canvas/` directory.
- One documented canonical Issue system plus one non-canonical future portfolio Project model.
- Only fixed CTO Project command shapes resolve to `ask`; destructive and leaf surfaces resolve to deny.
- Protected repositories, credentials, `.git`, and submodule pointers remain unchanged.
- Exact creation/field/view preview exists and GitHub state remains unchanged.
