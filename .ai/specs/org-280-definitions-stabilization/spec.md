# ORG-280 — Definitions Stabilization

## 1. Intent

| Field | Contract |
|---|---|
| Approval | Human: resume the recommended stabilization, documentation and recovery commit/push; 2026-10-27 |
| Route | `Arzov/arz-org::feat/org-280-port-paperclip`, PR #281 into `dev`; existing HEAD `b2c73f1b47e6d35d00f89a00445c0444f99a729d` |
| Owner | CEO; human approver: Franco |
| Decision filter | Assumption-based: Connect through shared organization workflows; Transcend through portable, versioned definitions; Entertain not claimed |
| Outcome | Stabilize the staged database definitions and administration UI without losing the inherited work |
| Exclusions | Phases 4–7, merge/closure, deployed data changes, service rebuild/restart, live AI/provider calls, repository split, exposure and worktree deletion |

## 2. Delivery Plan

1. Reuse Issue #280, Project `In Progress`, existing worktree and PR; preserve the 68 inherited staged paths and two unpushed commits.
2. CEO writes regressions and records Red before production changes.
3. Run path-disjoint runtime, persistence/API, UI and documentation packages; CEO serializes fan-in and owns tests.
4. Run focused and full coverage, typecheck, build and diff checks; retain browser/provider gaps explicitly.
5. Review the complete inherited and new diff; create an authorized recovery commit and push the existing branch. Update PR continuity without closing the Issue.

| Acceptance | Frozen behavior |
|---|---|
| Skill isolation | Organization skills retain `skills/{name}`; personal skills use `skills/personal/{name}` and never shadow assigned organization content |
| File layout | Preflight all generated destinations before writes; reject duplicate/ancestor conflicts, including case-insensitive collisions; preserve nonconflicting skill names `personal` and `arzov` |
| Imported references | Organization skill compatibility paths under `skills/arzov/{name}` resolve; no private source tree is mounted |
| System rules | Immutable `org-*` instruction bodies are included in primary and subagent prompts |
| Runtime hierarchy | Primary agents plus direct nondelegating subagents only; deeper graphs rejected clearly, including imports/runtime preparation |
| Harness identities | OpenCode primary configuration selects an unused internal name and never overwrites an organization subagent |
| Concurrent editing | Agent/skill PUT requires positive integer `version`; stale edits return 409 without new versions or ORG tasks; editors use the loaded definition version and content together |
| Publication review | Task GET includes `publication` snapshot for admin or proposer; immutable submitted files, description, `sourceVersion`, `targetVersion`, name and status; normal tasks return null |
| Publication conflict | Approval cannot overwrite a target changed since submission; rejected approval rolls back task transition; cancellation remains possible |
| Pending records | Pending publication tasks cannot be permanently deleted; archived skill names return controlled 409 rather than SQL failures |
| Transport | Valid bounded skills and agent instructions pass route-specific HTTP limits; unrelated routes retain the 16 KiB limit; client byte limits equal server limits |
| Documentation | Database authority, manual import/repeated-version semantics, runtime limits and approval behavior accurate; historical evidence not relabeled as fresh |

## 3. Evidence

| Method | Source |
|---|---|
| API regressions | `tests/acceptance/definitions.test.ts` |
| Runtime/import regressions | `tests/acceptance/runtime-workspace.test.ts` |
| UI regressions | `tests/acceptance/agents-page.test.tsx`, `skills-page.test.tsx`, `publication-review.test.tsx` |
| Full validation | `pnpm test:coverage`, `pnpm typecheck`, `pnpm build`, `git diff --check`, `git diff --cached --check` |
| Baseline | Previous session: 345 tests; statements 97.92%, branches 95.70%, functions 97.27%, lines 99.01%; not a guarantee for this revision |
| External boundary | Synthetic local test fixtures only; no production database, credentials, browser or live provider validation |

## 4. Work Packages

| Package | Executor | Dependencies | Writes |
|---|---|---|---|
| Contract/tests | CEO | Route reconciliation | This spec and frozen regression tests |
| Runtime | Worker, CEO review fixes | Red tests | `apps/api/src/workspace.ts`, `packages/definitions/src/index.ts`, `packages/runner/src/adapters.ts`; import unchanged |
| Persistence/API | Worker | Red tests | Definition/task persistence and schema, additive migration, API definition/task/app wiring |
| UI | Worker | Frozen API/Red tests | Agents/Skills/TaskForms UI and skill file validation |
| Documentation | Worker | Contract; final fan-in | README, persistence ownership, installation and definitions policy mirrors |
| Fan-in | CEO | All packages | Shared tests, evidence, commit/push/PR receipts |

## Continuity

- Original Issue/PR still described Paperclip at resume; historical implementation evolved into standalone Arzov Org. This package does not revive Paperclip or repository synchronization.
- Seven-phase roadmap recovered from the human's handoff, not an independently found full plan. Later phases need bounded acceptance before execution.
- No worker may stage, commit, push, mutate lifecycle, deploy, delete worktrees or delegate. All test changes remain CEO-owned.
- Initial focused Red: 18 failed, 20 passed across five files. CEO corrected the graph test to use the loaded CEO version rather than a stale fixture default; no production conflict guard weakened.
- Fresh read-only reviewer found three additional cases: generated namespace collisions, file/ancestor conflicts and OpenCode internal-primary collisions. CEO added regressions first: six expected failures; smallest corrections then passed the focused suite.
- Synthetic migration evidence exercises legacy pending proposal preservation, approval rollback, cancellation, resubmission, snapshot privacy, cross-organization isolation and direct-store deletion protection. No deployed database was accessed.

## Final Validation — 2026-10-27

| Executor / command | Observed result |
|---|---|
| CEO: `pnpm test:coverage` | 48 files, 367 tests passed; statements 98.02%, branches 95.71%, functions 97.60%, lines 99.10%; all configured metrics exceed 95% and the inherited baseline |
| CEO: `pnpm typecheck` | Passed |
| CEO: `pnpm build` | Passed; existing large-chunk warning remains (629.52 kB minified main bundle) |
| CEO: `git diff --check`, `git diff --cached --check` | Passed |
| Fresh worker static review, then follow-up | Three additional findings verified fixed; no remaining high-confidence blocker within the bounded reviewed scope; V1, not independent execution evidence |
| Browser, live AI/provider integration, deployed migration, backup/restore | NOT PERFORMED |
| Merge, closure, deployment, public exposure, worktree cleanup | NOT PERFORMED |

The CEO authored regression tests before production fixes. Workers implemented bounded path-disjoint runtime/API/UI/documentation packages; the CEO performed fan-in and review fixes. Test databases and mocked CLI/network/DOM boundaries do not prove live harness compatibility or deployed data preservation. The running container still uses its previous image; these changes require a separately authorized deployment.
