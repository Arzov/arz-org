# PostgreSQL Migration — Recovery and Delivery Contract

Central work: Arzov/arz-org#280 · existing route `feat/org-280-port-paperclip` · PR #281 → `dev`.

The initial implementation boundary and receipts below are historical. The human subsequently approved and the CEO executed the local Docker cutover; current operator commands, native evidence, backups and recovery boundaries are in [Local PostgreSQL Cutover](postgres-cutover.md).

## Intent

| Concern | Contract |
|---|---|
| Authorization | Human requested continuation after read-only recovery review |
| Goal | Complete the interrupted PostgreSQL storage port without losing SQLite installation data |
| Assumption | Existing data must survive; no permission to initialize over an existing installation |
| Alignment | Connect: retain collaborative workspace continuity · Transcend: durable relational storage |
| Exclusions | Live cutover, volume deletion/recreation, production mutation, deployment, merge, automatic commit/push |
| Recovery baseline | Local HEAD `18ebaf1a249986856c6bc78343f33d5e393051d7`; preserve inherited dirty persistence files and staged legacy migration renames |

## Delivery Plan

1. CEO freezes PostgreSQL fixture and regression contracts before implementation.
2. Independent packages: persistence atomicity, API async integration, mechanical existing-test port, declarative Docker/documentation updates.
3. Fan in serially; run typecheck, focused tests, full suite, build and coverage where feasible.
4. Keep SQLite files and legacy migration history untouched; refuse implicit cutover where legacy data exists. Actual data transfer requires a separately rehearsed and authorized operator procedure.

## Frozen Interfaces and Acceptance

| Concern | Contract / evidence |
|---|---|
| Production connection | `connectPostgres(url): Promise<Connection>`; no test engine in production code |
| Persistence | `openPersistence(connection)`; caller owns closure; asynchronous stores |
| API | `createApp({ database: Connection, dataDirectory: string, ... })`; owns passed connection after invocation, closes on startup failure or shutdown |
| Tests | `tests/postgres-fixture.ts` isolated in-memory PGlite + citext; no network or installation credentials |
| Regression | `tests/acceptance/postgres.test.ts`: idempotent migrations, preserved identities, nested rollback, duplicate-key conflict, MFA backup consumption, lifecycle |
| Offline transfer | `transferSqlite(sourcePath, connection)` accepts a current compatible 0031 snapshot read-only; requires every target application table empty; validates schema/references; copies in one transaction with type conversion and sequence preservation |
| Transfer acceptance | `tests/acceptance/sqlite-transfer.test.ts`: source bytes unchanged, preserved identities/photos/JSON/counters, nonempty-target rejection, invalid-data rollback, incompatible-source rejection |
| Native boundary | `tests/acceptance/postgres-pool.test.ts`: mocked `pg.Pool` idle error handling and idempotent close; not network evidence |
| Startup safety | `tests/acceptance/database-startup.test.ts`: explicit PostgreSQL URL, legacy SQLite guard, preservation/private permissions of authentication secret |
| Existing behavior | Existing assertions remain acceptance contracts; mechanical async/fixture changes may not remove or weaken coverage |
| Validation | `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:coverage`; declarative Compose parser when available |
| Data safety | No reads of installation database contents or secrets; no volumes or running containers modified |

## Evidence

| Stage | Receipt |
|---|---|
| Pre-implementation | `pnpm typecheck` failed on inherited interrupted port (API and tests still synchronous); no successful baseline claimed |
| Current result | Local implementation verified; PGlite evidence is not network PostgreSQL integration evidence |
| Human gate | No live cutover until data-preservation scope, backup and transfer rehearsal are accepted |

### Commands and Provenance

Executor: CEO unless identified otherwise; working directory is the existing ORG-280 worktree. Results apply to the uncommitted working tree, not the remote PR head.

| Command / stage | Observed result |
|---|---|
| Initial `pnpm exec vitest run tests/acceptance/postgres.test.ts --maxWorkers=1` | Red: 3 failed, 3 passed; organization-key conflict and API lifecycle failures; 2 inherited unhandled rejections |
| Initial `pnpm exec vitest run tests/acceptance/sqlite-transfer.test.ts --maxWorkers=1` | Red: transfer module absent |
| Initial startup/operator focused run | Red: `database-startup.ts` and `operator-import.ts` absent |
| Security review | Fresh read-only org-worker identified MFA confirmation/restart race and unhandled idle pool errors; CEO wrote regressions, reproduced storage race and pool error, then repaired both |
| Metadata/plugin regressions | Red: missing baseline FK metadata and ignored pre-readiness embedding hook; repaired before fan-in |
| Binary transfer regression | Red: PGlite returned Uint8Array instead of the declared Buffer; bytea adapter now normalizes driver bytes |
| Archive/comment regression | Passed before implementation under embedded PGlite; static shared-lock omission repaired by placing comment read/write in the existing transaction boundary; no claimed reproduction of a native-server race |
| Earlier full `pnpm test -- --maxWorkers=2` | Invalid CLI forwarding did not bound concurrency: 611 passed, 5 chat polling failures; retained as failed evidence |
| `pnpm test --maxWorkers=2` | Earlier checkpoint: 616 passed across 93 files; bounded workers subsequently made the default in Vitest configuration |
| First `pnpm test:coverage` | Interrupted at 1200000 ms; incomplete output is not passing evidence |
| Coverage retry | 621 passed; branch coverage 94.87%, below 95%; added preservation/error-path tests rather than lowering thresholds |
| Final `pnpm test:coverage` | Passed: 627 tests, 94 files; statements 97.63% (7233/7408), branches 95.02% (5104/5371), functions 97.65% (2120/2171), lines 99.48% (5403/5431) |
| Final `pnpm test` | Passed with default configuration: 627 tests across 94 files |
| `pnpm typecheck` | Passed on the final production/test sources |
| `pnpm build` | Passed; existing bundle-size advisory remains (main JS approximately 705.67 kB, above 500 kB warning) |
| `git diff --check` | Passed |
| Security re-review | Same fresh org-worker context statically confirmed both reported findings structurally resolved; no additional test execution claimed by reviewer |
| `env -i PATH="$PATH" ARZ_DB_PASSWORD=synthetic-validation-only DATABASE_URL=postgresql://arzov:synthetic-validation-only@db:5432/arzov docker compose --env-file /dev/null -f compose.yaml config --quiet` | Passed; no actual `.env` loaded, no rendered secrets printed, no container mutation |

### Recovery and Remaining Work

| Concern | State / next step |
|---|---|
| Local route | `.ai/.worktrees/ORG-280-port-paperclip` · `feat/org-280-port-paperclip` · HEAD `18ebaf1a249986856c6bc78343f33d5e393051d7` |
| Remote continuity | Existing PR #281 remains at `01cb45351fd8c37fab21594cd1812c0da2f76d21`; inherited local branch is 14 commits ahead; this session created no commit/push |
| Dirty work | Inherited staged SQLite migration renames preserved; current changes/new files remain uncommitted and must all be included in an explicitly authorized checkpoint |
| Central receipt | Issue #280 checklist updated with completed local port/validation and pending native smoke/cutover; read back OPEN; no Issue comment or terminal transition |
| Validation boundary | In-memory PGlite, isolated synthetic SQLite, mocked native pool, HTTP injection and web tests; no real provider credentials, real browser acceptance or network PostgreSQL integration |
| Dependency install | Not rerun; existing installed dependencies used; no fresh frozen-lockfile installation or image-build claim |
| Native smoke | Subsequently executed successfully against isolated native PostgreSQL and restricted API/front containers; see cutover record |
| Operator transfer | Tested snapshot/transfer/verification CLI added; approved local transfer completed, verified before and after startup |
| Existing installation | Original SQLite volume preserved; migrated app-data uses a separate volume with the original auth-secret; homes/workspaces reused |
| Current validation | Expanded final suite: 638 passed across 96 files, all four aggregate coverage thresholds passed; see cutover record for metrics |
| External actions | Approved local Docker update performed; publication activation, cloud/provider changes, merge and destructive cleanup: NOT PERFORMED |
