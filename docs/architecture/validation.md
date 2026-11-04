# First-Slice Execution Evidence

## Provenance and Scope

| Concern | Receipt |
|---|---|
| Route | User-selected existing `feat/org-280-port-paperclip` worktree; base commit `b9b9fee7997eabc73e080111c2bdc5194ec8bbd5` |
| Executors | CEO authored/froze acceptance and regression tests; bounded workers implemented configuration, backend and web in disjoint paths; fresh worker performed static security review and re-review; CEO owned fan-in |
| Delivery | Local authentication, source snapshot, catalog UI, collaborator invitations and Docker; not the complete planned orchestrator |
| Definitions | One Arzov company; Arzov and Streeling projects; CEO and three Workers; 17 existing skills with source-content hashes |
| External boundary | No real provider authentication, secret inspection, connector use, cloud mutation, GitHub mutation, branch creation, new worktree, commit or push |

## Test-First Receipts

1. CEO wrote `configuration.test.ts`, `access.test.ts`, and `web.test.tsx` before production modules.
2. `pnpm test` observed Red: all three suites failed because their production modules did not exist; no passing behavior was claimed.
3. Workers implemented frozen contracts; initial Green was 16 tests plus passing typecheck/build.
4. Fresh static review identified normalization-equivalent password rotation and overlapping old-password sign-in/rotation. CEO wrote regression/serialization tests first; targeted execution reproduced `200` instead of expected `400` and a missing lock module.
5. Backend worker normalized comparison and serialized verification/session issuance against rotation. Fresh static re-review found the two defects structurally resolved within the supported single-process topology; no further high/medium security defect established.
6. CEO expanded failure-path, invitation concurrency/expiry, configuration safety, persistence and browser-interaction tests. No live external services or accounts used.

## Final Native Validation — CEO

| Exact command | Observed result |
|---|---|
| `pnpm install --frozen-lockfile` | Executed in the container build using pinned pnpm; lockfile accepted |
| `pnpm test` | 48 passed, 8 files |
| `pnpm typecheck` | Passed with TypeScript 7.0.2 |
| `pnpm build` | Passed with Vite 8.3.5; 18 transformed modules, compiled web assets |
| `pnpm test:coverage` | Passed all configured aggregate thresholds, each 95% |
| `pnpm audit --prod` | No known vulnerabilities reported by registry audit; not a security guarantee |
| `docker compose config --quiet` | Passed |
| `git diff --check` | No diagnostics on tracked changes; new files remain untracked |
| `git diff --no-index --check .ai/skills apps` and equivalent `packages`, `tests`, `docs` comparisons | No whitespace diagnostics on new source/tests/docs; former skill root is empty; exit 1 means different trees, not failed whitespace validation |

| Configured aggregate coverage | Observed |
|---|---:|
| Statements | 98.06% — 557/568 |
| Branches | 95.28% — 303/318 |
| Functions | 97.52% — 118/121 |
| Lines | 98.95% — 473/478 |

Unit metrics include API, UI, configuration and persistence sources, including their schemas. Entrypoints `main.ts`/`main.tsx` are excluded from unit metrics; container smoke checks exercise startup/static serving separately. Aggregate success is not a per-file 95% claim. SQLite tests use synthetic local in-memory databases and isolated temporary files, not an external database service. Browser tests mock HTTP; they do not establish real browser/end-to-end integration.

## Docker Build and Smoke — CEO

| Command / observation | Receipt |
|---|---|
| `docker compose -p arz-org280-foundation config --quiet` | Passed |
| `docker compose -p arz-org280-foundation build` | Built `arz-org280-foundation-app`; Linux arm64 on local Docker Desktop |
| `ARZ_HTTP_PORT=3280 ARZ_BASE_URL=http://localhost:3280 docker compose -p arz-org280-foundation up -d --wait` | Healthy; published `127.0.0.1:3280` only |
| `curl --fail --silent http://localhost:3280/api/health` | `{"status":"ok"}` |
| `curl --silent --output /dev/null --write-out '%{http_code}\n' http://localhost:3280/` | 200 |
| Same HTTP-status command for `/api/catalog` | 401 without authentication |
| `docker compose -p arz-org280-foundation exec -T app id` | UID/GID 1000, `node` |
| `docker compose -p arz-org280-foundation exec -T app stat -c '%a %n' /data/auth-secret /data/initial-password /data/app.sqlite` | All mode 600; metadata only, credential contents not read |
| `docker compose -p arz-org280-foundation restart app`, then same `up -d --wait` and health read | Healthy after persistent-volume restart |
| `docker compose -p arz-org280-foundation down` | Test container/network removed; volume retained, never `--volumes` |

The retained local volume is `arz-org280-foundation_app-data`; image/build cache remain local. No bootstrap credential was copied into evidence or read during smoke tests. Local/compiler dependency installation used the native dependency toolchain, including node-gyp's Python build dependency; no custom Python/project validation script was created or run. Python compiler tooling is absent from the final application stage.

## Limitations and Next Slice

| Limitation | Next action |
|---|---|
| Single backend process | Identity locking does not coordinate replicas; no clustered deployment |
| Local-only access | Public TLS/proxy, MFA, recovery and complete audit required before Internet exposure |
| Fixed initialized revision | Approved source activation/reconciliation remains unimplemented; no automatic overwrite |
| Bootstrap interruption | Orphan private file can require exact operator recovery; no automatic destructive reset |
| UI validation | No manual visual/device check or real browser automation; mocked UI suite plus HTTP static-serving smoke only |
| CI | Workflow added but not executed remotely; local results are not CI receipts |
| Runtime and connector integrations | NOT PERFORMED; no native IA sessions, tool gateway, OAuth or subscription guarantees |
| Task execution | Kanban/tasks, chat, jobs/leases, archive/deletion and agent-driven change/release flow deferred |
| Legacy context | Existing Paperclip instruction bodies remain catalog source material, not enabled execution instructions; port before native agents |

Next bounded delivery: implement the application's Task domain, transition/authorization contracts and board persistence before chat/runtime execution. The application's own operational board does not yet exist, so this implementation records acceptance/evidence here without inventing a Task ID or changing external lifecycle state.

Production deployment, publication, spend, outreach, real credential processing, commit and push: NOT PERFORMED. Human acceptance and final task closure remain pending.
