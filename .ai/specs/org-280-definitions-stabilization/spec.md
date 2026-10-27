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

## Phase 4 — Task Labels and Attachments

| Field | Contract |
|---|---|
| Start | Human confirmed phases 2–3 work in the browser and requested the next phase; 2026-10-27 |
| Route / owner | Existing ORG-280 worktree and PR #281; CEO accountable; human acceptance remains required |
| Goal | Free task labels and explicitly attached repositories/PRs without GitHub writes or loss of previous work |
| Delivery | Source, forward migration `0015_task_attachments.sql`, CEO-owned tests and updated documentation; no deployment/reset/merge/cleanup; no automatic commit/push in this phase |
| Assumptions | Keep governed `type` metadata for compatibility; free labels supplement it and never change type/status/permissions |

### Frozen Acceptance

| Concern | Behavior |
|---|---|
| Labels | `labels: string[]`; max 20 raw entries; each normalized with NFKC, trim, collapsed spaces and lowercase; 1–40 JavaScript characters after normalization; reject control/format characters; deduplicate preserving first order |
| Filtering | Exact normalized `label` filter in HTTP/MCP/list UI; no dynamic GitHub-label operations |
| PR references | `pullRequests: { repository: string, number: number }[]`; max 20; safe positive integer; full `owner/name`; case-insensitive identity deduplication |
| Repository identity | New supplied references stored using registered full identity; legacy short names accepted only when unambiguous within eligible organization registry. No global-owner rebinding |
| Eligibility | Ordinary scopes: own registered repositories; reserved ORG scope: union of active organization's registered repositories. Admins may register repositories directly under ORG; its prefix/project identity stays read-only |
| Consistency | Manual PR repository must be registered and attached to the effective task; reject detaching it unless dependent PR refs are removed in the same versioned write. Preserve stranded historical refs; unrelated edits stay possible |
| Offline writes | References can be saved without GitHub connectivity; recording a reference is not proof that a PR exists or that its author can access it |
| Provider reads | Extend `linkedPullRequests(repositories, identifiers, manualByIdentifier?)`; canonical full repository inputs, explicit GET outside the 100-recent automatic window, merge/deduplicate per repository+number |
| Lookup result | `linked`, `inaccessible`, optional `limited` repositories and `unavailable` PR references. Missing explicit PR is not proof of repository denial; rate-limit/auth/outage is not successful emptiness |
| Isolation | Every provider read uses the viewer's own connection; per-viewer caches; fixed validated GET paths, no persisted private metadata or raw credential-bearing errors |
| UI | Labels editor/filter/chips; full repository picker; add/remove PR URL controls; show saved references even offline; loading/error/retry/partial/recent-window states never masquerade as complete zero results; refresh after task-version changes |
| Migration | Add JSON-array columns with `[]` defaults; retain old tasks/refs/versions/events/counters. Synthetic upgrade fixtures must remove markers and columns newer than the schema they reconstruct |
| Compatibility | HTTP/MCP responses always include both arrays; domain/UI accepts omitted new fields from legacy fixtures/clients and treats them as empty; no weakened existing auth, terminal, archive or stale-version checks |

### Work DAG and Evidence

1. CEO writes HTTP/store/MCP, GitHub fake-runner and DOM regressions; records focused Red.
2. Independent production packages: persistence/domain/API/MCP; GitHub adapter; web UI. No worker writes tests, shared spec or another package's paths.
3. CEO repairs legacy fixture expectations, reviews integration/security and runs full coverage/typecheck/build.
4. Fresh worker static review; CEO fixes findings test-first and reports deployment/browser gaps truthfully.

| Evidence | Frozen source |
|---|---|
| Task behavior / offline / scoped refs | `tests/acceptance/phase4-tasks.test.ts` |
| Provider merge / full identity / limits / errors | `tests/acceptance/phase4-github.test.ts` |
| UI labels / attachment editing / failure states | `tests/acceptance/phase4-ui.test.tsx` |
| Agent tools / upgrade / old behavior | Existing MCP, migration and task acceptance files; CEO-owned |
| Required full validation | `pnpm test:coverage`, `pnpm typecheck`, `pnpm build`, diff checks; all configured coverage metrics >=95%, baseline comparison reported |

Phases 5–7 remain excluded. Manual browser acceptance of phase 2/3 is human-reported, not agent browser execution; the authorized local reset and its receipts are retained in PR #281.

## Phase 4 Fan-In — 2026-10-27

| Evidence | Result |
|---|---|
| Human acceptance | User reported the phases 2–3 browser flow works, then requested phase 4; not independent agent browser evidence |
| CEO-authored Red | `pnpm test tests/acceptance/phase4-tasks.test.ts tests/acceptance/phase4-github.test.ts tests/acceptance/phase4-ui.test.tsx tests/acceptance/mcp-tasks.test.ts` initially reproduced missing labels, full identities, manual refs, error states and ORG repository eligibility |
| Full tests and coverage | `pnpm test:coverage`: 51 files, 394 tests passed; statements 97.03%, branches 95.15%, functions 97.13%, lines 98.92%; every configured threshold >=95% |
| Typecheck | `pnpm typecheck`: passed |
| Build | `pnpm build`: passed; Vite large-chunk warning remains (640.10 kB minified main bundle) |
| Diff validation | `git diff --check`; `git diff --cached --check`: passed |
| Worker verification | Runtime/API/GitHub/UI/docs packages returned bounded evidence; their outputs are recorded in conversation. Provider usage limits prevented an additional fresh static-review worker after Phase 4 fan-in; CEO reviewed critical source paths directly |
| Browser / live GitHub | NOT PERFORMED; HTTP/CLI tests use synthetic data and command fakes |
| Migration / deployment at code fan-in | Migration 0015 applied in synthetic SQLite upgrade test only; deployed data migration and backup/restore NOT PERFORMED. The subsequent human-authorized clean reset is recorded below |
| Commit / push / merge | NOT PERFORMED; phase 4 specification intentionally excludes these mutations |

At code fan-in, Phase 4 source and evidence were local and uncommitted on the existing ORG-280 route; commit/push remain NOT PERFORMED. The later authorized local container rebuild/reset and startup evidence follow.

## Authorized Clean Container Reset — 2026-10-27

| Evidence | Result |
|---|---|
| Authorization | Human explicitly requested replacing the old container and deleting its data to start over; no backup requested |
| Route / image source | `feat/org-280-port-paperclip`, source HEAD `d13ede98d441a925d1936f3d2288bf5ef24da3a7` plus the uncommitted Phase 4 working-tree changes |
| Build | CEO: `docker compose build app`; success, Vite large-chunk warning remains (640.10 kB main JS) |
| Destructive scope | CEO: `docker compose down --volumes`; removed only `arzov-org-app-1`, `arzov-org_app-data`, `arzov-org_agent-home` and its Compose network; old SQLite/WAL data and container-local runtime connections intentionally deleted; repository/worktrees preserved |
| Fresh start | CEO: `docker compose up --no-build -d --wait --wait-timeout 90`; success; new container ID `4049eaf602dc`, healthy |
| Image | `sha256:4c442941dcafaaae5f6b53254b8c75515bbf178d1fa97f5af751c1c790551d5a` |
| First-run checks | `GET /api/health` → `{"status":"ok"}`; `GET /api/setup` → `{"required":true}`; `/` HTTP 200; setup-token file existence checked without reading its contents |
| Boundary | Read-only root filesystem retained; port only `127.0.0.1:3000`; no external exposure |
| Remaining proof | Human first-run setup, provider reconnection and Phase 4 browser acceptance are not claimed. No deployed-data migration/backup/restore test |

Phase 4 code remains uncommitted and unpushed; the fresh local Docker image includes the working-tree implementation. Phase 5–7 remain deferred.
