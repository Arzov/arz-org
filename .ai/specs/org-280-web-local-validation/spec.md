# Web-Based Local Validation

## Current Approved Revision — Simple Conversational Review

| Concern | Superseding contract |
|---|---|
| User approval | User approved removing the added Testing UI and using conditional conversational visual review |
| Task | Normal task details plus Work in Chat only; no Testing summary/history/report form |
| Chat | Preserve unsent draft and persistent task identity; no automatic revision card or testing controls |
| Agent | After implementation, offer visual review only for changes requiring human visual inspection and a verified LOC preview; unknown environment must be verified, not inferred from localhost/Docker |
| Human gate | Ask first; prepare/update only the accepted bounded local preview; receive feedback in Chat; no automatic lifecycle transition or real-installation replacement |
| Data | Preserve existing records, APIs and migrations; remove unused UI components/helpers/tests, not user data |
| Evidence | Updated handoff regression tests observed Red before production removal; full post-simplification checks recorded at the end |

Earlier sections below are historical where they describe Testing panels, cards, forms or mandatory published revisions for visual review.

### Simplification Evidence

Human accepted the simplified interface after preview review and approved the proposed checkpoint/push and data-preserving local installation update. This does not authorize merge, Issue closure, public exposure, provider login changes or volume reset. Deployment receipts follow separately after actual execution.

The accepted code was committed/pushed as `00169dddba72ae44c666fc4e35923eac89f6c391` and deployed to the real local installation using retained migrated volumes. API/front healthy; five checked table counts/fingerprints and auth-secret bytes unchanged. Backups and the current three-file Compose command are recorded in [the local operator receipt](../../../docs/architecture/postgres-cutover.md#accepted-chat-update--00169dd). Earlier uncommitted/no-deployment statements below are historical checkpoints; live-model acceptance remains pending.

| Executor | Command / observed result |
|---|---|
| CEO | `pnpm exec vitest run tests/acceptance/task-chat-handoff.test.tsx --maxWorkers=1` · four expected failures before removal |
| org-worker | Removed UI wiring and unused modules/tests; preserved task association and backend records; handoff tests 10 passed and typecheck passed |
| CEO | Removed unused domain summary helper after confirming no consumers; no coverage exclusions or threshold changes |
| CEO | `pnpm test:coverage` · 684 tests passed in 104 files; statements 97.47% (7800/8002), branches 95.08% (5555/5842), functions 97.44% (2251/2310), lines 99.35% (5834/5872) |
| CEO | `pnpm typecheck && pnpm build && git diff --check` · passed; 2316 modules; existing large-chunk advisory remains |
| CEO | `docker compose --env-file /dev/null -f docker/compose.local-validation-preview.yaml up --build -d --wait --wait-timeout 180` · preview services healthy; synthetic volumes retained |
| CEO | Preview health returned ok; preview-info synthetic/simulated; main localhost:3000 health returned ok, no main installation update |
| Limits | Human visual review and live-model compliance with the updated LOC offer instructions: NOT PERFORMED; synthetic preview has no runtime |
| Git | Local changes uncommitted; no push, merge, closure or real installation update |

Central work: Arzov/arz-org#280 · route `feat/org-280-port-paperclip` · existing published PR #281 → `dev`.

## 1. Intent

| Concern | Contract |
|---|---|
| Authorization | Human started the agreed web/local validation plan; explicitly no Rust or desktop application |
| Goal | A published repository revision can be tested manually on the user's computer and receive revision-specific feedback through the web |
| Accountability | CEO implementation/fan-in; initiating human approves acceptance and deployment |
| Alignment | Connect: shared server/local feedback · Transcend: reproducible revision-linked evidence |
| Pilot assumption | Existing macOS computer; isolated clone of published `Arzov/arz-org` branch at a recorded SHA; installed Node/pnpm used, no global install |
| In scope | Task details web panel; immutable remote-confirmed revisions; append-only manual results; safe copyable Git instructions; local clone/build rehearsal |
| Excluded | Rust, desktop wrapper, local daemon, automatic local execution, SDK/emulator installation, code editing on client, background device control, automatic task closure, production deployment, Git writes/publication |

## 2. Delivery Plan

1. Reuse verified open ORG-280 Issue/Project/isolated route/PR; append task checklist, no duplicate task route.
2. CEO authors/fixes tests and freezes contracts before production packages.
3. Planned disjoint backend and web packages; worker dispatch was unavailable, so CEO implemented both serially after freezing tests and preserved shared app wiring ownership.
4. Rehearse a fresh local checkout of the already published branch under ignored `.runtime/local-validation-pilot/`; do not edit existing clones or active containers.
5. Run focused/full tests, typecheck, build and coverage; report what is manual versus observed; deployment is not implied.

## 3. Frozen Contracts and Evidence

| Concern | Acceptance / evidence |
|---|---|
| Revision | Immutable task/repository/branch/full 40-hex commit SHA/instructions/author/time; server resolves exact published branch, never trusts a submitted SHA |
| Outcome | `passed`, `changes_requested`, `blocked`; feedback and environment are human-reported, not an agent verification claim |
| Reports | Append to an explicit revision; newer branch commits never retarget previous reports; do not mutate task status/version/events |
| Scope | Membership + existing task/project repository eligibility; archived task rejects mutations; cross-task/org revision IDs return 404 |
| Provider | Per-user GitHub identity, fresh access checks for stored history and writes; one history response is rejected if identity generation changes across repository checks; disconnected/denied/unavailable never becomes empty successful history |
| Eligibility | Registered task attachments when present, otherwise project's registered repositories; ORG union deduplicated; historical records do not authorize new unregistered writes |
| Schema | Forward migrations `0001_local_validation.sql` and `0002_chat_task.sql`; deployed baseline and legacy SQLite migration files unchanged |
| Idempotency | Required UUID `requestId` for revision/report POST; same key+same payload replays original result; changed payload with same key returns409 |
| History | GET returns up to20 newest revisions, each with up to20 newest reports; reads share the application write lock; explicit truncation flags; latest result follows persisted report order and is withheld when revision/report history or repository access is incomplete |
| UI | Task summary loads independently; full history expands on demand; manual results/instructions only; no nested task forms or automatic task-state transitions |
| Safe checkout | Fresh directory per revision; validated GitHub identity and SHA only in shell text; detached pinned checkout, no reset/clean/forced overwrite, no instructions interpolated into commands |
| Local boundary | Browser does not install/run anything; user manually runs reviewed instructions; native local pilot is an explicitly executed isolated clone/build |
| Validation | CEO regression contracts + mocked GitHub + isolated PGlite; `pnpm typecheck`, `pnpm build`, `pnpm test:coverage`; local Git/Node build receipts separately attributed |

### Transport

```text
GET /api/tasks/:id/local-validation
  -> { revisions: LocalValidationRevision[], truncated: boolean, restricted: boolean, lastResult?: LocalValidationLastResult, resultHistoryIncomplete?: true }
POST /api/tasks/:id/local-validation/revisions
  <- { requestId, repository, branch, instructions }
  -> { revision: LocalValidationRevision }
POST /api/tasks/:id/local-validation/revisions/:revisionId/reports
  <- { requestId, outcome, feedback, environment }
  -> { report: LocalValidationReport }
```

| Failure | Contract |
|---|---|
| Missing connection | 503 + `reason: github_disconnected` |
| Provider failure | 503 + `reason: github_unavailable` |
| Repository denial | 403 + `reason: repository_denied`; inaccessible history rows omitted with `restricted: true` |
| Missing branch | 404 + `reason: branch_unavailable` |
| Task/revision absent or wrong organization | 404, no provider read |
| Invalid request | 400; no client-owned actor/SHA/time/URL fields |
| Archive/idempotency conflict | 409; preserve current data |

### Shared Types

`packages/domain/src/local-validation.ts` owns DTOs and transport input types. Backend exports `LocalValidationError` with HTTP status and optional reason. Provider methods: `createGitHub().validationAccess(repository)` and `.validationBranch(repository, branch)`; both fresh and identity-aware.

## 4. Packages

| ID | Executor | Dependencies | Allowed writes |
|---|---|---|---|
| T1 | CEO | none | Frozen tests and shared type declarations |
| B1 | org-worker | T1 Red receipts | New domain/store/API route; schema/index/migration/journal; GitHub methods; Connections capability type only |
| W1 | org-worker | T1 Red receipts | New web panel/helper/CSS; TaskForms disclosure integration |
| F1 | CEO | B1 + W1 | app route wiring, existing fixture reconciliation, serialized fan-in |
| L1 | CEO | F1 | Isolated ignored local clone/build; no existing repo/container/global changes |

## Evidence and Handoff

| Stage | Receipt |
|---|---|
| Kickoff | Published branch/PR verified at `c854e9ed4440561d5dcc56dbb5bafa7f87cf1b29`; Issue280 OPEN, Project In Progress; web-validation checklist added/read back |
| Initial investigation | Independent read-only backend/web worker investigations; no production changes |
| Test-first | CEO wrote API/provider/UI/Chat contracts before production; initial endpoint/tool/UI Red observed; assertions kept frozen |
| Implementation | CEO completed the backend, MCP, web handoff and task-skill packages directly after delegated implementation hit the provider usage limit |
| Review | Fresh static worker found reopening-during-POST history overwrite; CEO reproduced Red, fixed load serialization and received bounded static re-review |
| Authentication regression | CEO reproduced service-present-but-disconnected connector acceptance, then checked actual connection status before reading or recording history |
| Forward migration | Baseline-only synthetic PostgreSQL upgrade and idempotent opening retain tasks/events; legacy transfer continues to validate30 source tables against32-table PostgreSQL schema |
| Final validation | `pnpm test:coverage`: 681 passed, 104 files; statements97.41% (7912/8122), branches95.00% (5703/6003), functions97.48% (2286/2345), lines99.39% (5918/5954); `pnpm typecheck`, `pnpm build`, `git diff --check` passed |
| Local pilot | Published `Arzov/arz-org` clone at `c854e9ed4440561d5dcc56dbb5bafa7f87cf1b29`; detached HEAD and clean source verified; existing Node24.22.0/pnpm10.14.0; isolated dependency store, lifecycle scripts disabled; native web build passed |
| Pilot boundary | Published baseline clone/build, not deployment or end-to-end live provider validation of this uncommitted new feature; emulator/visual acceptance remains human work |
| Human gates | No real app deployment, Git publication, merge/closure, model execution or emulator installation authorized |

### Command Provenance

| Executor | Command / observed result |
|---|---|
| CEO | `pnpm exec vitest run tests/acceptance/local-validation.test.ts tests/acceptance/local-validation-github.test.ts tests/acceptance/local-validation-ui.test.tsx --maxWorkers=1` · initial Red; endpoint/tool routes absent |
| CEO | `pnpm exec vitest run tests/acceptance/chat-local-validation.test.ts tests/acceptance/task-chat-handoff.test.tsx --maxWorkers=1` · first exposed the missing MCP tools and verified draft-matcher regressions |
| CEO | `pnpm exec vitest run tests/acceptance/chat-local-validation.test.ts tests/acceptance/task-chat-handoff.test.tsx tests/acceptance/chat-screen.test.tsx tests/acceptance/workspace.test.tsx tests/acceptance/task-forms.test.tsx tests/acceptance/mcp-tasks.test.ts --maxWorkers=1` · 74 passed |
| CEO | `pnpm typecheck`, `pnpm build`, `pnpm test:coverage` · passed at the final recorded counts |
| CEO · pilot parent | `gh repo clone Arzov/arz-org "$PWD/.runtime/local-validation-pilot/arz-org" -- --no-checkout --single-branch --branch feat/org-280-port-paperclip` · success; detached checkout/remote/HEAD verified |
| CEO · pilot clone | `pnpm install --frozen-lockfile --ignore-scripts --store-dir ../pnpm-store` and `pnpm build` · passed; `git status --short` empty |
| CEO | Existing live app health remained `{"status":"ok"}`; no production containers, real data or provider logins modified |

Earlier full runs passed tests but failed branch coverage at94.27%,94.95%,94.99%; these remain failed evidence. Thresholds and excluded entrypoints were not weakened for this slice. The build retains its >500kB bundle advisory.

### Handoff

| Concern | State |
|---|---|
| Source | Uncommitted changes on the existing ORG-280 route; HEAD and remote remain the published PostgreSQL checkpoint |
| Discovery | Task details → Local validation; records an already published branch, does not push Git or start a local process |
| Current app | Previous Docker checkpoint remains active; new feature and forward migration not deployed |
| Next human step | Accept source implementation, authorize checkpoint/publication and bounded local app update if desired, then validate through the real web UI |
| Deferred work | Local helper/device pairing, managed Docker environments, graphical emulator automation, server capability enforcement and Rust/native packaging |

### Authorized Synthetic Preview

| Concern | Receipt |
|---|---|
| New human gate | Approved a separate browser preview at localhost:3001 with synthetic data, without touching localhost:3000 |
| Delivery | `docker/compose.local-validation-preview.yaml`; dedicated project, networks and application/database volumes; no original data or provider credentials copied |
| Source | Dedicated gated preview entrypoint with known synthetic fixtures, namespaced cookies, simulated GitHub and no agent/publisher/workspace execution implementations |
| Evidence | New focused tests authored before implementation; two passed plus typecheck; native preview build, login, revision-history and health smoke passed |
| Human instructions | [Synthetic preview access and test steps](../../../docs/architecture/local-validation-preview.md) |
| Limits | Real installation deployment, human graphical acceptance and live AI/provider calls remain separate |

## Next Slice — Chat Continuity

| Concern | Frozen contract |
|---|---|
| Human request | Continue implementation; a task may be worked on from the application Chat |
| Goal | Task → explicit Chat draft → server-agent feedback lookup → new published revision; no task-owned chat or new local AI runtime |
| Shared actions | Extract web authorization/eligibility/provider behavior into `createLocalValidationActions`; HTTP and MCP call the same actions |
| Agent read | `list_task_validations({ identifier })` returns the same permission-filtered immutable history as the web |
| Agent publish | `publish_task_validation({ identifier, requestId, repository, branch, expectedCommit, instructions })`; exact full40hex expected commit must match remotely resolved branch, or409 without insertion |
| Expected commit | Guard only, never client authority: use the provider-resolved SHA; idempotent replay compares the original pinned SHA with the expectation |
| Human reports | No MCP tool to create local human-result reports; the human records them through the web |
| Token scope | Existing loopback per-run MCP bearer; initiating person's organization/role/GitHub connection; token revocation unchanged |
| Task state | Reading/publishing validation records never changes task version/status/events, creates tasks or closes work |
| Web handoff | **Work in Chat** opens a new unsent composer draft referencing the current task identifier; no automatic session creation, message sending or model invocation |
| Unsaved state | Task unsaved edits block handoff; existing Chat draft is not silently replaced; handoff does not survive user/organization change |
| Persistent model | Separate optional `chat_task_link` associates one existing task with a Chat session; no task prose is copied into messages or treated as evidence |
| Agent instructions | Built-in task capability explains feedback reads, published-commit guard and human-only visual acceptance; no automatic git push or local emulator execution |
| Preview / live boundary | Implement/test source first; real localhost:3000 remains untouched; only synthetic preview may be refreshed for bounded tests, preserving its data |

### Parallel Packages

| Package | Executor | Allowed writes |
|---|---|---|
| C-T | CEO | New MCP/UI acceptance tests and shared contracts |
| C-B | CEO direct | API local-validation actions and MCP tools after worker implementation was unavailable |
| C-W | CEO direct | Web TaskForms/TaskBoard/Workspace/Chat handoff and task prompt after worker implementation was unavailable |
| C-F | CEO | App wiring, built-in task instructions, serialized fan-in and evidence |

The earlier synthetic preview checkpoint covered the draft handoff before the Chat-first revision card and task summary were implemented. The updated preview receipt is recorded below after this implementation's refresh.

## Chat-First Validation — Implementation Complete, Human Review Pending

| Concern | Contract / evidence |
|---|---|
| Authorization | Human approved the combined Chat-first flow and task summary/history after UX discussion |
| Chat association | Separate `0002_chat_task.sql` relation; session/task link validates organization, task state and project before creation; linked identity survives list/reopen; `ORG` tasks retain the task link without a selectable project; task deletion unlinks but preserves its Chat |
| Chat card | Linked Chat loads task and accessible revision history independently; displays pinned commit, manual instructions, explicit human outcomes, feedback/environment and existing reports; selected revision remains authoritative across newer commits |
| Task summary | Compact latest accessible commit and persisted-order latest accessible human report load independently of task details; report saves reload authoritative history before updating the summary; if revision/report history is truncated or repository access restricted, report incompleteness instead of presenting a possibly stale result; full history expands on demand |
| Human report | Idempotent report write binds outcome, environment and feedback to the selected revision; archived tasks are read-only; report never mutates task status, version or resolution |
| Agent boundary | Existing MCP tools list feedback and publish a new remotely resolved, expected-SHA-checked revision; no MCP or model action can submit a human report |
| Handoff | Task opens an unsent natural-language prompt; existing drafts require confirmation; task association and message are created only on explicit Send; model text never creates authoritative validation data |
| Red / Green | Expected pre-implementation failures for durable task association and UX; final focused Chat/card/task-summary/persistence/preview tests pass within the full suite |
| Acceptance | CEO test/build evidence is complete; human graphical review of the refreshed synthetic preview remains pending; live provider/model execution and localhost:3000 update remain out of scope |

### Durable Association — Red Evidence

The initial association Red checkpoint in `tests/acceptance/chat-local-validation.test.ts` produced expected API failures before `0002_chat_task.sql` and the server association implementation. Additional regression coverage now includes wrong-project, archived-task, missing/cross-organization and deletion behavior.

The CEO completed the Chat-first interaction, separate task summary/history, validation card, persistent association, forward migration and synthetic preview fixture. The refreshed preview uses simulated GitHub and has no model runtime; actual local testing and browser screenshot/visual acceptance remain human actions.

### Final Evidence — Chat-First Validation

| Executor / command | Observed result |
|---|---|
| org-worker · static review | V1 read-only; identified preview bootstrap, cross-repository identity-generation and truncated-result gaps; CEO implemented bounded fixes and regressions; human browser review remains separate |
| CEO · focused risk regressions | `pnpm exec vitest run tests/acceptance/local-validation-preview.test.ts tests/acceptance/local-validation-identity.test.ts tests/acceptance/local-validation-github.test.ts tests/acceptance/local-validation-helpers.test.ts tests/acceptance/task-testing-summary.test.tsx --maxWorkers=1` · 25 passed |
| CEO · typecheck | `pnpm typecheck` · passed |
| CEO · full acceptance/coverage suite | `pnpm test:coverage` · 730 tests passed in 108 files; statements 97.40% (8261/8481), branches 95.03% (6081/6399), functions 97.43% (2359/2421), lines 99.37% (6155/6194) |
| CEO · web build | `pnpm build` · passed; 2323 modules; >500 kB minified-chunk advisory retained |
| CEO · whitespace validation | `git diff --check` · passed |
| CEO · synthetic preview | `docker compose --env-file /dev/null -f docker/compose.local-validation-preview.yaml up --build -d --wait --wait-timeout 180` · API/app healthy; `/api/health` `{"status":"ok"}`; `/api/preview-info` `synthetic:true`, `github:"simulated"`; root HTTP 200; PostgreSQL container/volume retained; `localhost:3000/api/health` `{"status":"ok"}` |
| Human review | Synthetic preview's Chat feedback, task summary/history, and draft handoff · pending; no browser-driver evidence available |
| Git/lifecycle | PR #281 remains open at the existing published SHA; Issue #280 remains open; source changes are uncommitted; no push, merge, closure or real application deployment |
