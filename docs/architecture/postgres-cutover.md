# Local PostgreSQL Cutover — ORG-280

## Authorization and Boundary

| Concern | Contract |
|---|---|
| Human authorization | Approved backup, candidate build, isolated rehearsal, brief interruption and data-preserving cutover of local Docker project `arzov-org`, conditional on successful rehearsal |
| Excluded | `stg-mongo`, publication activation, cloud/provider changes, volume deletion, push, merge and Issue closure; the human subsequently authorized a local commit and obsolete-container removal |
| Source | `arzov-org_app-data`; SQLite and original private files remain in this original volume |
| Target | New `arzov-org_db-data` and `arzov-org_app-data-postgres-20261029`; original homes/workspaces/tools/socket volumes retained |
| Credentials | Locally generated, private ignored files; no secret values in records, command arguments, build context or replies |
| Backup destination | Ignored `.runtime/postgres-cutover-20261029/backups/`; contains private installation data and must not be uploaded or committed |

## Frozen Images and Recovery

| Role | Retained image |
|---|---|
| Original API | `arzov-org-api:pre-postgres-20261029` · `sha256:95da717d725880b1bd930d89a029fc91e9ed2bf6b9cdb297a43e6eb7d7b42969` |
| Original front | `arzov-org-app:pre-postgres-20261029` · `sha256:c0b27daa59bb948d496d0c2de38b2afe40670b34d9f1e08776ac8cc0e3828778` |
| Original workspace | `arzov-org-workspace:pre-postgres-20261029` · `sha256:d64105a8e75e37cb538fad7f1d78723b5681fb1419700ac65a8e8fbc15552c48` |
| Candidate API | `arzov-org-api:postgres-candidate-20261029` · `sha256:d26db15470c86435dbfe9fe186d4dc35d2c2da7be625bcd12f8ee60f0851d07b` |
| Candidate front | `arzov-org-app:postgres-candidate-20261029` · `sha256:9e18181383f30ed7e0c50bd7626a492f090d8b37b2b2e591963bb0a0fd3c98d6` |
| PostgreSQL | `postgres:17.11-bookworm` · pulled digest `sha256:839fbb5a4942a7758dd93e18b42ea5649807491a0545b5eeeb8f0b8bb11857a5` |
| Recovery definition | Ignored `.runtime/postgres-cutover-20261029/rollback.compose.yaml`; pinned original API/front and external original volumes |
| Loss boundary | Returning to SQLite after new PostgreSQL writes requires reconciliation; never claim lossless rollback across diverging databases |

## Executed Rehearsal — CEO

| Check | Observed result |
|---|---|
| Candidate build | `docker compose` build with `build.override.yaml`, synthetic build-only environment and frozen lockfile; API/front built successfully; originals left running |
| Build boundary | `.dockerignore` excludes `.runtime`, `.env*`, local data, dependencies and Git metadata |
| Snapshot regression | Native rehearsal exposed inherited WAL flag on read-only snapshot; CEO reproduced Red, then changed only the generated snapshot to DELETE journal mode; source WAL stays unchanged |
| Native transfer | Built-image `database-cli.ts transfer /source/rehearsal-standalone.sqlite` passed against dedicated native PostgreSQL on internal network `org280-pg-rehearsal` |
| Verification | Built-image `database-cli.ts verify` compared every application row/column after normalization; all 30 table counts and contents matched, both before and after restricted API readiness |
| Restricted startup | `apps/api/src/smoke/main.ts` injects no publisher, connector, agent-runner or real workspace implementation; API health returned `{"status":"ok"}` |
| Frontend | Candidate nginx served the application and proxied API health successfully, checked from inside the isolated front container |
| Host probe | Host port 3281 was unreachable through the internal-only rehearsal network; not claimed as a host/browser success |
| Original secret | Byte comparison between original and cloned `auth-secret` passed; contents never printed |
| Publication | Transferred publication mode is `off`; no publication activation |
| Original resources | All three original app containers remained running during rehearsal; `stg-mongo` excluded |
| Test evidence | Focused operator/smoke tests passed; interim full runs passed tests but failed aggregate branch coverage (94.08%, 94.80%, 94.96%); added data-corruption/error-path contracts without lowering thresholds |

## Cutover Plan and Receipts

1. Stop only the original app/front/workspace writers after successful rehearsal.
2. Archive all five original volumes privately; validate archives; clone original app-data to the new application volume.
3. Generate a final standalone SQLite snapshot from that writable clone, not by mutating the preserved original volume.
4. Transfer and fully compare against the empty real PostgreSQL target.
5. Only after successful verification, archive the cloned SQLite files under `legacy-sqlite-pre-postgres/` in the new application volume. The original volume remains intact; this is not an unverified startup-guard bypass.
6. Start the pinned candidate images with the target volume override; restore original workspace image and shared homes/workspaces.
7. Verify health, HTTP access boundaries, data preservation and unchanged excluded service; retain originals and backups.

### Operational Commands

Run from the ORG-280 worktree; environment file is private and must never be displayed.

```sh
docker compose --env-file .env.postgres-cutover -f compose.yaml -f .runtime/postgres-cutover-20261029/cutover.override.yaml ps
docker compose --env-file .env.postgres-cutover -f compose.yaml -f .runtime/postgres-cutover-20261029/cutover.override.yaml up -d --no-build
```

Do not use an unqualified `docker compose up` from this working tree: the local cutover override selects the separate migrated application volume and pinned images.

| Final receipt | Status |
|---|---|
| Final backup | Five volume archives created after stopping writers; `gzip -t` passed; mode 0600 inside a private backup directory |
| Stop / readiness | `2026-10-29T22:57:36Z` → `2026-10-29T22:58:40Z`; approximately 64 seconds of interruption |
| Final native transfer | Built-image CLI transferred the final standalone snapshot to the empty `arzov-org-db-1` target and verified all application row contents |
| Post-start verification | Built-image CLI `verify /source/final-standalone.sqlite` passed again against the active target after readiness |
| Preserved counts | 2 users, 1 organization, 2 memberships, 3 projects, 6 repositories, 2 agents/9 versions, 18 skills/72 versions, 11 tasks/43 events/4 comments, 3 chat sessions/66 runs/125 messages/446 activity rows, 4 auth sessions, 1 MFA row, 1 organization logo and 1 worktree |
| Candidate service health | API/front/PostgreSQL healthy; workspace running; HTTP health 200 with `{"status":"ok"}`, web 200 and unauthenticated catalog 401 |
| Excluded service | `stg-mongo` remained running and healthy; never stopped or reconfigured |
| Retained originals | Original `arzov-org_app-data` still contains SQLite; cloned SQLite archived in the new application volume; original auth-secret matches current bytes; original homes/workspaces/tools/socket volumes reused |
| Rehearsal disposition | Human authorized obsolete-container cleanup after confirming the app works; the three stopped `org280-pg-rehearsal-{app,api,db}` containers were removed without force or volume deletion; network/volumes and rollback images remain |
| Final tests | `pnpm test:coverage` passed: 638 tests across 96 files; statements 97.61% (7375/7555), branches 95.02% (5210/5483), functions 97.67% (2146/2197), lines 99.47% (5508/5537) |
| Additional validation | `pnpm typecheck`, candidate API/front image builds with frozen lockfile, Compose parser, backup integrity and `git diff --check` passed |
| Entrypoint evidence | `database-cli.ts` excluded from unit coverage under the existing process-entrypoint contract, like `import-cli.ts`; native snapshot/transfer/verification execution supplies separate evidence; executable operator core remains covered |
| Human acceptance | Human reported the updated application works and requested a commit plus obsolete-container cleanup; no agent browser/login execution or credential retrieval claimed |
| Central tracking | Issue #280 cutover/native validation checklist updated and read back OPEN; browser verification remains unchecked; no Issue comment, closure or merge |
| Source continuity | Human authorized a local PostgreSQL checkpoint commit; no push, merge or Issue closure authorized |

### Final Backup Inventory

| Private archive | Bytes |
|---|---:|
| `final-app-data.tar.gz` | 19605775 |
| `final-agent-home.tar.gz` | 103529012 |
| `final-workspaces.tar.gz` | 3897632 |
| `final-workspace-tools.tar.gz` | 84841987 |
| `final-workspace-socket.tar.gz` | 193 |

The final standalone SQLite snapshot is retained alongside these archives. Archive integrity was verified, but restoring the entire live installation from every archive was not rehearsed; rollback currently relies on preserved original volumes and images. After new PostgreSQL writes, any return to SQLite requires explicit data reconciliation.

## Accepted Chat Update — 00169dd

Human accepted the simplified task-to-Chat interface and approved checkpoint/push plus a bounded update of the local installation. No merge, Issue closure, volume reset, provider login changes or external exposure.

| Concern | CEO-executed receipt |
|---|---|
| Code | `00169dddba72ae44c666fc4e35923eac89f6c391`; published branch `feat/org-280-port-paperclip`, PR #281 remains open to `dev` |
| Source verification | `pnpm test:coverage` · 684 tests / 104 files; statements97.47%, branches95.08%, functions97.44%, lines99.35%; `pnpm typecheck`, `pnpm build`, `git diff --check` passed |
| Candidate build | Existing private `.env.postgres-cutover`, base Compose, cutover override and ignored `update-chat-00169dd.override.yaml`; `build api app` passed before stopping writers |
| Images | `arzov-org-api:chat-00169dd`, `arzov-org-app:chat-00169dd`; prior PostgreSQL candidate images retained |
| Quiescence | No running Chat runs; stopped only `app api`, not database or workspace |
| Private backup | Ignored `backups/chat-00169dd-before.dump` (1196570 bytes) and `chat-00169dd-app-data.tar.gz` (19605465 bytes), both mode0600; `pg_restore --list` and `gzip -t` succeeded; no full restore rehearsal claimed |
| Update | `up -d --no-build --no-deps --wait --wait-timeout 180 api app` with all three Compose files; API/front healthy; forward migrations created evidence tables and `chat_task_link` |
| Data | Counts and sorted-row fingerprints unchanged for users2, organizations1, tasks11, chats3, messages129; not a full-database row comparison |
| Authentication | Backup/current auth-secret byte comparison passed without printing contents; same migrated app-data and agent-home mounts retained |
| HTTP | Health `{"status":"ok"}`, root200 with new `index-CmJDL4X8.js`, unauthenticated catalog401 |
| Excluded | Database/workspace unchanged; synthetic preview and `stg-mongo` stayed running; no volume deletion or public exposure |
| Remaining | Human authenticated browser/model validation after update: NOT PERFORMED by the agent; no provider account activation or live model call |

Current operations must include the update override; omitting it selects the older pinned candidate images:

```sh
docker compose --env-file .env.postgres-cutover -f compose.yaml -f .runtime/postgres-cutover-20261029/cutover.override.yaml -f .runtime/postgres-cutover-20261029/update-chat-00169dd.override.yaml ps
docker compose --env-file .env.postgres-cutover -f compose.yaml -f .runtime/postgres-cutover-20261029/cutover.override.yaml -f .runtime/postgres-cutover-20261029/update-chat-00169dd.override.yaml up -d --no-build
```
