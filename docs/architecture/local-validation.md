# Web Local Validation — First Slice

## Current Experience — Simplified Chat Workflow

This section supersedes the earlier UI workflow below. Task details retain only **Work in Chat** for this workflow. Neither tasks nor Chat automatically display Testing panels, revision cards or report forms. The unsent task reference and persistent Chat/task association remain.

After implementation, the agent offers conversational visual review only when human visual inspection is relevant and the intended preview environment is verified LOC. Unknown environment requires verification or a question, never inference from localhost or Docker. User acceptance is required before preparing/updating a local preview. Feedback stays conversational; no published commit/revision selection or report form is required. Existing API records and migrations remain preserved, not exposed automatically by the UI.

The remaining sections document the prior implementation and historical checkpoints, not current UI acceptance.

Work: Arzov/arz-org#280 · [specification](../../.ai/specs/org-280-web-local-validation/spec.md).

## Ownership and Scope

| Concern | Contract |
|---|---|
| Code changes | Agents/runtimes edit on the server; this slice adds no local agent runtime or code editor |
| Delivery | Existing published GitHub branch resolved to an immutable full commit SHA; no Git write, push, merge or application publication from the validation panel |
| Interface | Task testing summary/history and linked Chat card; no Rust, native desktop app, local daemon or device pairing |
| Local execution | Manual commands in a fresh user-selected directory; the browser never installs dependencies, starts Docker or launches an emulator |
| Authority | PostgreSQL stores revision/report records; Git remains code authority; feedback never changes task lifecycle automatically |
| Evidence | Local outcomes are human-reported; they do not imply server execution, automated browser validation or successful remote integration |

## Web Workflow

1. Open an existing task. Its **Testing** summary loads independently from task details and shows the latest accessible published revision and latest human result when the accessible history is complete; otherwise it flags uncertainty.
2. Open **View testing history** to inspect revisions and feedback. Expand the separate **Local validation** panel when registering a new already-published branch.
3. Connect GitHub if required. Choose an eligible registered repository, enter a published branch and reviewed manual instructions. **Publish validation revision** resolves and stores the exact SHA; it does not create or push a branch.
4. Open **Work in Chat** to prepare a natural-language unsent draft. The prompt references the task; existing composer drafts require explicit replacement confirmation. Only the person pressing Send creates the task-linked Chat session and starts its server agent.
5. A task-linked Chat shows **Ready to test** for its latest accessible revision. Review its pinned SHA, manual instructions and copyable fresh-clone commands; the browser never prepares the clone or runs commands.
6. Manually test the pinned commit if appropriate. In Chat, explicitly choose **Works**, **Found a problem** or **Couldn't test**, enter the actual environment and observation, and save. Reports remain tied to the selected revision. Saving through task history reloads authoritative server history before updating its summary. If that refresh fails, cached evidence is hidden and the UI confirms that the report was saved but current history could not be verified.
7. The agent reads feedback with `list_task_validations`, works on code in its server workspace, and may register an already-published commit with `publish_task_validation`. Agents never submit a human local result or change task state based on validation evidence.

## Consistency and Security

| Condition | Behavior |
|---|---|
| Branch advances | Record another revision; never retarget old reports |
| Same request retried | Original result replayed; changed payload under the same request UUID returns409 |
| Archived task | History readable with current repository access; new revisions/reports require restore |
| Cross-task/organization revision | 404 before provider metadata is read |
| Repository access lost | Stored private branch/SHA/instructions/reports hidden; no fallback to cached private history |
| GitHub unavailable/disconnected | Explicit error, not successful empty history |
| Task repository registration removed | It does not broaden to another project repository; new writes fail eligibility |
| History bounds | Newest20 revisions, newest20 reports per revision; reads share the application write lock; latest result follows persisted report order; if revisions/reports are truncated or repository access is restricted, suppress an incomplete latest-result claim; full pagination deferred |
| Checkout unavailable | Stop and report blocked; never silently validate the latest branch instead of the pinned SHA |
| Local changes | Generated commands do not clean/reset/force an existing clone; use a new directory |
| Feedback drafts | Bound to their revision; retry preserves the operation key; switching revisions does not silently retarget a draft |

Forward PostgreSQL migration `0001_local_validation.sql` adds separate revision/report tables; `0002_chat_task.sql` adds an optional, cascading Chat-session/task association. A Chat receives task identity at explicit Send, validates the task within the initiating organization/project, and retains the association when listed or reopened. `ORG` tasks keep the task link without assigning the reserved scope as a selectable Chat project. Deleting a task removes its link but preserves the Chat. The deployed baseline and retained SQLite migrations remain unchanged. Existing SQLite transfer tools recognize only canonical legacy source tables while checking that all target application tables—including PostgreSQL-only tables—are empty.

## Local Pilot — CEO-Executed

| Item | Receipt |
|---|---|
| Source | `Arzov/arz-org`, published branch `feat/org-280-port-paperclip` |
| Pinned commit | `c854e9ed4440561d5dcc56dbb5bafa7f87cf1b29` |
| Location | Ignored `.runtime/local-validation-pilot/arz-org/`; separate from the live application and primary code checkout |
| Runtime | Existing Node `v24.22.0`, pnpm `10.14.0`; no global installation |
| Git | `gh repo clone ... -- --no-checkout --single-branch --branch feat/org-280-port-paperclip`, then detached checkout of the pinned SHA; remote and HEAD verified |
| Dependencies | `pnpm install --frozen-lockfile --ignore-scripts --store-dir ../pnpm-store` passed; isolated package store; dependency lifecycle scripts deliberately disabled |
| Build | `pnpm build` passed: 2315 modules; existing bundle-size advisory retained |
| Source integrity | `git status --short` remained empty; final HEAD remained the pinned published commit |
| Boundary | Clone/build rehearsal of the published baseline; not evidence that this uncommitted new feature has been delivered through GitHub or deployed |

## Validation and Remaining Work

| Check | State |
|---|---|
| Test-first | Initial12 API/provider failures and missing UI module observed before production; stale-history regression reproduced before correction |
| Automated boundaries | Isolated PGlite; mocked GitHub/HTTP/clipboard; web component tests; no live database/credential reads |
| Migration | Baseline-only PostgreSQL upgrade/idempotent reopening preserves task records and events; concurrent request replay tested |
| Review | Fresh worker identified history-overwrite, preview-bootstrap, GitHub identity-generation and truncated-result risks; CEO fixed them and added focused regressions; human graphical review remains pending |
| Final checks | CEO `pnpm test:coverage`: 730 passed across108 files; statements97.40% (8261/8481), branches95.03% (6081/6399), functions97.43% (2359/2421), lines99.37% (6155/6194); `pnpm typecheck`, `pnpm build`, `git diff --check` passed |
| Authentication | Actual GitHub connection status is checked before the validation provider is used; service construction alone does not establish login |
| Chat | MCP run-token tests cover feedback lookup, disconnected/denied GitHub, archived tasks, expected-commit mismatch and publishing a new immutable revision; Task→Chat tests cover an unsent draft with no task mutation |
| Preview | Chat-first card, task summary/history and handoff are available in the isolated synthetic preview; it has no model runtime, so drafts can be inspected but not sent |
| Deferred | Automatic local preparation/Docker/device control; SDK/emulator installation; screenshots/uploads; Rust/desktop work; remote-public access activation |
| Deployment | Main installation update: NOT PERFORMED; habitual app remains on the prior PostgreSQL checkpoint. Human separately authorized the [synthetic localhost:3001 preview](local-validation-preview.md) |
| Publication/commit | No new code commit/push/merge authorized by this implementation request |

## Agent-Guided Local Review — Experimental

The agent-guided path is **not restricted to a list of stacks** and needs no app Task or Project. It starts from the person's owned worktree and carries two bounded source kinds: `published-commit` (clean worktree HEAD matches the published full SHA) and `worktree-snapshot` (a person-approved frozen capture of uncommitted/unpushed tracked and nonignored untracked files over its verified base commit). The task-linked published revision path remains optional. The locally launched runner inspects a bounded Git tree or materially verifies the frozen snapshot without running project code. The agent reads the job with `list_local_review_jobs`, `read_local_review_file` (published SHA only) or `read_local_snapshot_file` (frozen snapshot only), and proposes one exact command at a time with `propose_local_action`. Repository text is untrusted evidence, not instructions.

1. Run the updated API/web from this worktree, connect the person's GitHub account in the app, and ask the agent to reuse or create an owned worktree for an exact accessible `owner/name` repository and branch. No Task or Project is required. The host runner requires Node 24, pnpm, `gh` authenticated as the local working user, and Git; Docker is optional for agent-guided host actions. Native Android/iOS checks need their platform SDKs and devices separately.
2. Ask Chat to test it locally. The agent calls `offer_local_review` and a **review card appears in that chat**: it shows one exact paste-anywhere command, the runner asks the chat for approval, and the person allows the computer with **one click — no code is typed or pasted**. The same card starts the review. Workspaces and task pages no longer start local reviews. Keep the runner terminal open. A clean worktree is reviewed at its published branch's full SHA. If the worktree has uncommitted or unpushed changes, the card starts with a taskless, bounded, frozen workspace snapshot; no automatic commit/push is authorized.
3. For a snapshot, review the file manifest shown on the card (path, size, hash, executable bit) and approve its transfer explicitly. The server freezes only Git-tracked plus nonignored untracked files within size/count limits, excluding secret-like names, symlink escapes and paths that change during capture; a changing, oversized or sensitive source is refused with a reason. Only after approval does the runner receive those exact bytes and inspect them. For either source, the card follows inspection automatically; the agent analyzes that exact job and proposes the next precise action. The agent must explain incompatible or unknown OS, hardware, tool and license requirements rather than inventing an installation.
4. Review the executable, arguments, revision, source/version for an installation, target, network expectations, privilege and effects. Host project code is **not OS-sandboxed**: it can access user files and network even with a minimized environment. Approve only a trusted action. Persistent installations require the additional typed `install` confirmation. Elevated execution is not supported. A proposed `service` with a disclosed local port is held open until stop or a one-hour timeout; a successful port check does not prove the app is healthy or that it is not also publicly bound. Refresh to see the result; repeat for another action if needed.
5. Stop from the panel or terminate the runner. It attempts to stop every process/service it owns, including sequential services, before removing its disposable checkout. If cleanup cannot be verified it retains the checkout for manual inspection. It cannot roll back a host installation, device change or side effect of an approved command. Crash, process kill, provider denial and power loss may leave effects; inspect manually.

This path does not automatically install arbitrary system dependencies, create an emulator, know every license, infer a safe command from metadata alone, or make any untrusted repository code safe. An unavailable executable is reported as incompatible. Provider authentication and actual native/mobile execution remain user-run evidence, not a mocked test guarantee. Source file reads are bounded to 8 KiB and intentionally reject common credential filenames; this does not prove a repository contains no secrets.

## User-Launched Local Runner — Web Preview Slice

**Implementation status: experimental.** The API, UI and foreground runner are implemented, but the end-to-end Docker, GitHub and browser flow has not been exercised. An existing deployed application does not automatically contain these uncommitted changes. This slice is separate from the server-side workspace and from the manual workflow above.

The server serves the foreground runner as **one self-contained file**, built by `pnpm build` into `apps/local-runner/dist/runner.mjs` (Node builtins only, dependencies inlined). From the chat review card, copy the command shown for the current operating system; it carries the offer id, not an authority, and can be pasted in any folder:

```zsh
curl -fsSL "http://localhost:3000/api/local-review/runner.mjs?v=<build-hash>" -o "${TMPDIR:-/tmp}/arz-runner.mjs" && node "${TMPDIR:-/tmp}/arz-runner.mjs" --api "http://localhost:3000" --offer <offer-id>
```

Windows PowerShell uses `curl.exe` and `$env:TEMP`. The runner asks the chat for approval and waits; approve the computer on the card. The card always shows a collapsed **View instructions** block with the Node/Git/gh/Docker prerequisites, per-OS install commands, detected/not-detected state reported by the runner, and both OS commands. Nothing is installed automatically. A development checkout can still run `pnpm exec tsx apps/local-runner/src/cli.ts --api … --offer …` (or `--pair <one-time-code>`, which leaves the code in shell history).

Keep the runner terminal open. For the fixed web path, request a preview, review and approve installation and then start separately. Stop from the panel or terminate the runner with Ctrl-C. The official Node image tag is mutable and unverified by digest; the first run may download it and dependencies from the network. Port availability, private GitHub authentication, preview readiness and cleanup on abrupt termination remain unverified. The following table applies to the **fixed web preview only**, not the agent-guided host execution path.

| Concern | Contract |
|---|---|
| Who starts it | The person starts the runner on their own computer; the browser never scans, fingerprints or starts anything on the host |
| Pairing | Single-use code from an authenticated, organization-scoped session; 5-minute code, 12-hour in-memory device token; a server restart invalidates every pairing and job |
| Scope | One existing task revision already published through local validation and pinned to a 40-character SHA; no branch tip, no app credential, no GitHub token transfer |
| Detection | Reads only `package.json` and `pnpm-lock.yaml` as regular files; requires pinned pnpm, Node 24 and a Vite dependency; refuses workspaces, symlinks and lockless repositories |
| Execution | Fixed `node-pnpm-vite` profile: `corepack pnpm@<pinned> install --frozen-lockfile --ignore-scripts`, then `corepack pnpm@<pinned> exec vite --host 0.0.0.0 --port 5173 --strictPort` inside a disposable task-scoped Docker container |
| Approvals | The detected plan and its hash are shown before installation; installation and preview start are approved separately and the app refuses a stale hash or out-of-order step |
| Isolation | No host home, credential, Docker socket, privileged mode or host networking; bounded container resources; only a loopback port is published |
| Preview | `http://127.0.0.1`/`localhost`/`[::1]` with port 1024–65535, root path, no credentials/query/fragment; anything else is rejected by the server |
| Stop | Explicit confirmation; cancels only the runner-owned container and review files. Revoking a computer cancels its jobs, and a foreign job cannot be read, approved or stopped |
| Not included | Android/ADB/emulators, iOS, desktop packaging, screenshots, repository-supplied Dockerfiles, lifecycle hooks, system package managers and public previews |
| Evidence | Human visual acceptance stays conversational, revision-bound and independent of task lifecycle; live local Docker/browser execution is not exercised by the source implementation |

Server API: `/api/local-review/pairings`, `/pairings/claim`, `/devices`, `/api/tasks/:id/local-review/jobs`, `/api/local-review/jobs/:id` (`approve`, `stop`) and the bearer-authenticated `/api/local-review/runner/*` transport. State is process-local by design; it is not durable job history.

## Local `localhost:3000` Update — Agent-Guided Trial

Human explicitly authorized updating the existing local `localhost:3000` installation for a new test organization. Organizations share the same database and application volumes; creating another organization is **not** a separate database or rollback boundary. No cloud or production deployment, commit, push or merge is implied.

| Check | Observed receipt |
|---|---|
| Source | Existing `feat/org-280-port-paperclip` worktree at `703a8ce478333f097f6846e413fe961732e0135a` plus uncommitted local-review implementation; `.dockerignore` excluded `.env*`, `.runtime`, `.ai`, Git metadata and dependencies |
| Candidate images | `arzov-org-api:guided-org280-20261101` (`sha256:417544476bebe3f2adc13f434af6dbec5739cc01c9b871fc586d06fa2b952510`), `arzov-org-app:guided-org280-20261101` (`sha256:962f7c2d1742afb8e39299e3fe97869b032a601da2afbbc185f6437d9ce5b7af`); both built before live mutation |
| Quiescence | PostgreSQL `chat_run` rows with `status = 'running'`: `0` immediately before update |
| Private backup | Ignored `.runtime/postgres-cutover-20261029/backups/guided-org280-before-20261101.dump` (1,214,413 bytes, mode 0600); `pg_restore --list` passed. Same folder: `guided-org280-app-data-20261101.tar.gz` (19,605,453 bytes) and `guided-org280-agent-home-20261101.tar.gz` (104,218,417 bytes), both mode 0600; `gzip -t` passed. No restore rehearsal claimed. |
| Deployment | `docker compose --env-file .env.postgres-cutover -f compose.yaml -f .runtime/postgres-cutover-20261029/cutover.override.yaml -f .runtime/postgres-cutover-20261029/update-chat-00169dd.override.yaml -f .runtime/postgres-cutover-20261029/update-admin-703a8ce.override.yaml -f .runtime/postgres-cutover-20261029/guided-org280-20261101.override.yaml up -d --no-build --no-deps --wait --wait-timeout 180 api app` → both healthy; database and workspace containers were not recreated |
| Data/access | Same `arzov-org_db-data`, `arzov-org_app-data-postgres-20261029`, `agent-home`, `workspaces` and socket mounts; before/after counts `running runs=0`, `users=2`, `organizations=1`, `tasks=12`; HTTP health `{"status":"ok"}`, root `200`, unauthenticated catalog/devices/pairing `401` |
| Excluded | Synthetic preview on port 3001 and `stg-mongo` remained running; no user/provider login, local host install, mobile emulator, full database-content comparison or authenticated browser/model trial |

Future `docker compose` operations for this installation must keep the ignored `guided-org280-20261101.override.yaml` after the cutover, Chat and admin overrides, followed by the newer Flutter guidance override described below; otherwise Compose selects older pinned images. Retain the former tags and private backups. A rollback must first inspect any writes made after this update: an image rollback alone is not a data rollback. The remaining human trial is to connect that user's GitHub account, publish a test revision, manually pair the host runner, and approve one bounded agent-proposed action at a time.

### Flutter Trial Guidance Update — API Only

The human created a new test organization and reported that its Codex agent tried to install Flutter in the **server Linux ARM workspace**, then stopped with manual commands. Read-only aggregate checks found organization `PRU` with zero tasks and zero published revisions; its recent Chat runs were neither project-selected nor task-linked. A guided local job therefore did not exist. The local host reports `Darwin arm64`; Flutter was not found on `PATH`, while Xcode and ADB executables were found. These are presence checks only, not installation or compatibility evidence.

The shipped `org-tasks` built-in skill and per-run CEO prompt now distinguish explicit local repository testing from ordinary conversation. They guide the agent to reuse/create an unambiguous work task, register an already-published full-SHA validation revision, guide manual pairing and **Start agent-guided local review**, then inspect/propose one consent-gated local action. No instruction authorizes an agent to run a host installer without the person's exact action approval.

| Check | Observed receipt |
|---|---|
| Source verification | `pnpm exec vitest run tests/acceptance/runtime-workspace.test.ts tests/acceptance/mcp-tasks.test.ts tests/acceptance/local-guided-tools.test.ts --maxWorkers=1` → 3 files, 25 tests passed; `pnpm typecheck`, `git diff --check` passed |
| New image | `arzov-org-api:guided-flutter-help-20261101` · `sha256:aec74a9c3786eebb852fae451fffb629853409d17341bfb3a7dc06ce144fdd04` |
| Backup before restart | Private ignored `backups/flutter-help-before-20261101.dump` (1,217,766 bytes, mode 0600; `pg_restore --list` passed), `flutter-help-app-data-20261101.tar.gz` (19,615,514 bytes), `flutter-help-agent-home-20261101.tar.gz` (105,541,582 bytes); both archives mode 0600 and `gzip -t` passed. No full restore rehearsal. |
| Update | Compose with prior cutover, Chat, admin and guided overrides plus ignored `flutter-help-20261101.override.yaml` **last**; `up -d --no-build --no-deps --wait --wait-timeout 180 api` → API healthy; front/database/workspace not recreated |
| Receipts | Health `{"status":"ok"}`, root `200`, unauthenticated local-devices `401`; before/after DB counts: running runs `0`, users `2`, organizations `2`, tasks `12`, chat runs `73`; same PostgreSQL/app-data/agent-home/workspace mounts |
| Remaining | A new authenticated Chat/model attempt, GitHub branch publication, pairing, Flutter host installation and local Flutter tests: NOT PERFORMED. The reported agent response predates this update; behavior has not been re-observed. |

Keep `flutter-help-20261101.override.yaml` last for future operations on this installation. The new organization shares the production-local database and volumes; the API-only update did not create a task or publish a revision in that organization. A fresh Chat may avoid old Codex thread context while checking the revised prompt; never copy secrets into Chat or the runner code input.

### Taskless Repository Workspace and Frozen Snapshot Update — API + Front

Human authorized extending `localhost:3000` so local testing originates from an owned repository worktree without an app Task or Project, including uncommitted/unpushed work via a person-approved frozen snapshot. Organizations still share one production-local database and volumes.

| Check | Observed receipt |
|---|---|
| Source verification | Agent-executed `pnpm exec vitest run` across 13 focused files → 103 tests passed; `pnpm typecheck`, `pnpm build` (chunk warning only), `git diff --check` passed |
| New images | `arzov-org-api:taskless-workspace-20261101` · `sha256:67a6d5282995f4d3eaf6467ee7f81b291afd3e0980ca0075a08b8cfbf86dae06`; `arzov-org-app:taskless-workspace-20261101` · `sha256:ff8693ba0269ae1cd714acb6360a62526e03394995623e38277fe3e4dfe6cba8` |
| Quiescence | Active `chat_run` rows `0` immediately before update |
| Private backup | `backups/taskless-before-20261101.dump` (1,217,766 bytes, mode 0600; `pg_restore --list` passed); `taskless-app-data-20261101.tar.gz` (19,615,479 bytes), `taskless-agent-home-20261101.tar.gz` (105,541,582 bytes), both mode 0600 and `gzip -t` passed. No restore rehearsal. |
| Update | Compose chain with prior cutover/Chat/admin/guided/flutter overrides plus ignored `taskless-workspace-20261101.override.yaml` **last**; `up -d --no-build --no-deps --wait --wait-timeout 180 api app` → both healthy; database/workspace not recreated |
| Receipts | Health `{"status":"ok"}`, root `200`, unauthenticated `worktrees/mine` `401`; before/after counts `running=0`, `users=2`, `organizations=2`, `tasks=12`, `chat_runs=73`; same shared mounts |
| Remaining | Authenticated browser, creating a real worktree via Chat, GitHub branch publication, host pairing, snapshot transfer over a real link, Flutter host execution and coverage: NOT PERFORMED; `V3 unverified` |

### Chat Card and One-Click Pairing Update — API + Front

Human asked to test a repository from Chat instead of navigating Workspaces, and to pair the computer without transcribing a code. Implemented as `offer_local_review` plus a chat card and runner-initiated pairing; the transcribed code remains a fallback.

| Check | Observed receipt |
|---|---|
| Source verification | Agent-executed focused set across 15 files → 107 tests passed; `pnpm typecheck`, `pnpm build` (chunk warning only), `git diff --check` passed. Real browser, cross-machine transfer and host execution: NOT PERFORMED |
| New images | `arzov-org-api:chat-card-20261101` · `sha256:0ae9e810c0841125b8e352227c7ff7b0e40acee9f04a0d814922fb07170bc556`; `arzov-org-app:chat-card-20261101` · `sha256:61227a26b81ae8aed2237c1ae68554dec436cf52c9d11963510a5e3cdfb49ea7` |
| Quiescence | Active `chat_run` rows `0` immediately before update |
| Private backup | `backups/chat-card-before-20261101.dump` (1,224,696 bytes, mode 0600; `pg_restore --list` passed); `chat-card-app-data-20261101.tar.gz` (19,617,692 bytes), `chat-card-agent-home-20261101.tar.gz` (105,436,315 bytes), both mode 0600 and `gzip -t` passed. No restore rehearsal. |
| Update | Compose chain with prior overrides plus ignored `chat-card-20261101.override.yaml` **last**; `up -d --no-build --no-deps --wait --wait-timeout 180 api app` → both healthy; database/workspace not recreated |
| Receipts | Health `{"status":"ok"}`, root `200`, unauthenticated `local-review/devices` `401`, pairing request without an authorized origin `403` and with JSON but unknown offer `404`; before/after counts `running=0`, `users=2`, `organizations=2`, `tasks=13`, `chat_runs=76` (data grew between captures, unchanged by the update) |

### Paste-Anywhere Runner Launcher Update — API + Front

Human reported that the card command failed with `ERR_PNPM_RECURSIVE_EXEC_NO_PACKAGE` when pasted outside the `arz-org` checkout, asked for the review to live only in Chat, and asked for per-OS prerequisites. Implemented as a single-file runner served by the API, chat-only entry points, and an always-visible instructions block. Also fixed a real pairing block: a browser-less runner was rejected with `403 Same-origin request required`.

| Check | Observed receipt |
|---|---|
| Source verification | Agent-executed focused set across 19 files → 140 tests passed; `pnpm typecheck`, `pnpm build` (web + runner bundle, chunk warning only) and `git diff --check` passed. Real browser paste on macOS, Windows and Linux hosts: NOT PERFORMED |
| Bundle | `apps/local-runner/dist/runner.mjs` 220,664 bytes, only `node:` imports; `node … --help` prints the usage line; served at `/api/local-review/runner.mjs` (`text/javascript`, `x-runner-version: 01cdaed37f0c`) |
| New images | `arzov-org-api:runner-launcher-20261101` · `sha256:b244543d2204f2fc8ec736ad0ebd9f13883e99e78b8d97b476e2a0552223d8c0`; `arzov-org-app:runner-launcher-20261101` · `sha256:49742ef2313ec827e88cb93bfc702a892d7b53109fdddc1619ce61a36ec27c43` |
| Quiescence | Active `chat_run` rows `0` immediately before each update |
| Private backup | `backups/runner-launcher-before-20261101.dump` (1,225,795 bytes, mode 0600; `pg_restore --list` passed); `runner-launcher-app-data-20261101.tar.gz` (19,617,691 bytes), `runner-launcher-agent-home-20261101.tar.gz` (105,423,914 bytes), both mode 0600 and `gzip -t` passed. No restore rehearsal. |
| Update | Compose chain with prior overrides plus ignored `runner-launcher-20261101.override.yaml` **last**; `up -d --no-build --no-deps --wait --wait-timeout 180 api app` → both healthy; database/workspace not recreated |
| Receipts | Health `200`; both services healthy on the new images; counts `running=0`, `users=2`, `organizations=2`, `tasks=13`, `chat_runs=77`; from `/tmp`, the downloaded bundle printed usage and, with an unknown offer, `This review is no longer available. Ask in the chat for a fresh command.` |
| Removed | `apps/web/src/LocalReview.tsx`, its 18-case test, the Workspaces `Review this worktree locally` button and its panel, and the task-page `Set up local review` entry |

Keep `runner-launcher-20261101.override.yaml` last for future operations. Shape of the flow: Chat offers the review, the person pastes one `curl`+`node` line anywhere, approves the computer on the card, and approves each exact action; Workspaces and task pages no longer start reviews. Nothing was committed, pushed, published or released.

### zsh Launcher Repair — API Only

Human reported `zsh: no matches found` for the unquoted `?v=` URL. The command also lacked the runner's required `--api` argument. Both OS commands now quote the URL, pass `--api`, and the PowerShell form runs Node only after a successful download.

| Check | Observed receipt |
|---|---|
| Source | Regression first failed on the previous POSIX command; `pnpm exec vitest run tests/acceptance/local-review-offer.test.ts tests/acceptance/local-review-chat-card.test.tsx --maxWorkers=1` → 2 files, 7 tests passed after the fix; `pnpm typecheck`, `pnpm build`, `git diff --check` passed (Vite chunk warning only) |
| Image and backup | `arzov-org-api:runner-zsh-20261101` · `sha256:35a66683d6e55565e21599638f4b213932dba767234fd53b3e2b4c8c0e25dad7`; `runner-zsh-before-20261101.dump` (1,228,354 bytes, `pg_restore --list` passed), `runner-zsh-app-data-20261101.tar.gz` (19,618,343 bytes) and `runner-zsh-agent-home-20261101.tar.gz` (106,059,368 bytes), mode 0600; both archives passed `gzip -t` |
| Deployment | Existing Compose chain plus ignored `runner-zsh-20261101.override.yaml` last; API healthy, front unchanged and healthy; health `200`; counts `running=0`, `users=2`, `organizations=2`, `tasks=13`, `chat_runs=82` |
| Terminal proof | Agent ran the corrected `curl`+`node --api … --offer …` form with `zsh -f -c` from outside the repo. An intentionally unknown offer produced `This review is no longer available. Ask in the chat for a fresh command.`; authenticated offer approval and actual host repository run: NOT PERFORMED |

### Repository-Scoped Autonomy Update — API + Front

Human approved one-time, repository-scoped autonomy: while a local session stays connected, project-local dependency, build and test actions may run without another click; `sudo`, shell execution, system-wide installs and automatic Git commits/pushes stay forbidden.

| Check | Observed receipt |
|---|---|
| Consent | `POST /api/local-review/pairings/:code/authorize` with `scope: repository-user` stores the grant on that offer and copies it to its jobs; the card's button is `Allow and start local session` |
| Automatic actions | `createGuidedActions` auto-approves only `flutter`/`dart`/`npm`/`pnpm`/`yarn` subcommands (`get`, `install`, `ci`, `test`, `analyze`, `build`, `run`), in-checkout `cwd`, `privilege: user`, `shell: false`, no absolute/global flags, at most 20 per job; shell, `git`, `sudo`, and install-marked commands are rejected outright |
| Continuation | Runner `analysis`/`result` events start a real agent run through `chat.beginLocalEvent` (`origin: local-event`, migration `0003_local_event_run`) with no forged user message, dedupe per event, 8 events per session and three attempts; `Disconnect local computer` aborts it |
| Source verification | Focused `pnpm exec vitest run tests/acceptance/local-review-offer.test.ts tests/acceptance/local-review-chat-card.test.tsx tests/acceptance/local-guided-actions.test.ts tests/acceptance/chat-sessions.test.ts --maxWorkers=1` → 4 files, 44 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed. Full `pnpm test:coverage` → 122 files, 789 tests passed but failed the configured branch gate at 92.13% |
| Images | `arzov-org-api:autonomy-20261101` · `sha256:72c831d80f40493471fb8577b58840c531d13a77701e571a90365f7ec37bbebf`; `arzov-org-app:autonomy-20261101` · `sha256:8cb95b2341dc1f005c4a4d4f4138919c210cba5fff9b0e8a6f959d7fa5034a66` |
| Backup | `autonomy-before-20261101.dump` (1,231,364 bytes, `pg_restore --list` passed), `autonomy-app-data-20261101.tar.gz` (19,617,693 bytes) and `autonomy-agent-home-20261101.tar.gz` (106,116,452 bytes), mode 0600, `gzip -t` passed; no restore rehearsal |
| Deployment | Existing chain plus ignored `autonomy-20261101.override.yaml` last; both services healthy; migration applied (`chat_run_origin_check` now allows `local-event`); health `200`; unauthenticated disconnect `401`; counts `running=0`, `users=2`, `organizations=2`, `tasks=13`, `chat_runs=84` |
| Remaining | Real Flutter Hello World, emulator, cross-machine reconnect and host-install trial: `NOT PERFORMED`; branch coverage still below the configured gate; `V3 unverified` |

### Local Inspection Diagnostics Update — API + Front

Human reported `inspection-unavailable` twice from two computers with no terminal evidence. The runner now classifies its own inspection failures, the chat card names the cause with the exact fix, and a failed inspection is pushed to the agent instead of leaving the card silent.

| Check | Observed receipt |
|---|---|
| Cause codes | `apps/local-runner/src/diagnostics.ts` maps `github-cli-missing`, `github-unauthenticated`, `github-denied`, `network-unreachable`, `analysis-rejected`, `timeout` and the generic fallback; GitHub reads keep a bounded stderr used only for classification |
| Preflight | The pairing probe now records `githubCli.authenticated` (`gh auth status`), so the instructions distinguish "not installed" from "installed but not signed in" before any review runs |
| Fluid start | After the one-time approval the review starts automatically once the computer is connected; a `failed`/`stopped` job exposes `Retry local review`, and the agent is notified of the failure so it explains the fix instead of proposing project commands |
| Source verification | `pnpm exec vitest run tests/acceptance/local-review-chat-card.test.tsx tests/acceptance/local-runner-stop-hint.test.ts tests/acceptance/local-runner-diagnostics.test.ts tests/acceptance/local-guided-actions.test.ts tests/acceptance/local-review-offer.test.ts --maxWorkers=1` → 5 files, 30 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed |
| Images | `arzov-org-api:diagnostics-20261101` · `sha256:5e35447fbee3315165cff278804bd6b8320fec5b6e272ba4205872277e9fdd8d`; `arzov-org-app:diagnostics-20261101` · `sha256:fd02142f777951baee624a276153a0dc6e4c3b9c6e9aee0677f6fe63c035ff1c`; served bundle `x-runner-version: 7b3c5bb819d5` |
| Deployment | Chain plus ignored `diagnostics-20261101.override.yaml` last; both services healthy; health `200`; counts `running=0`, `users=2`, `organizations=2`, `tasks=13`, `chat_runs=86` (the two failed trials added runs) |
| Remaining | The real cause on the person's Mac is still unknown until the new card reports it; Flutter execution and emulator remain `NOT PERFORMED`; branch coverage still below the gate |

Keep `autonomy-20261101.override.yaml` last for future operations. Autonomy is bounded to the selected repository checkout and the connected session; a host process still runs with the person's account permissions, so this is not an OS sandbox. A new card load is needed for the corrected command; previously copied commands do not update themselves.

## OpenCode Provider Usage Update — API + Front

The requester explicitly authorized this `localhost:3000` update. It remains local-only; no commit, push, merge or external release.

| Check | Observed receipt |
|---|---|
| Source verification | `pnpm exec vitest run tests/acceptance/runtime-usage.test.ts tests/acceptance/runtime-connections.test.ts tests/acceptance/connectors-usage.test.tsx --maxWorkers=1` → 3 files, 23 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed. Full coverage ran 127 files / 829 tests, but statements 94.93% and branches 91.51% missed the 95% gate. |
| Candidate images | `arzov-org-app:opencode-usage-20261102` · `sha256:5a6a0c32b02410e102159cc080dc0892b6f78a68b694ecf3f73942e2e3f19f57`; `arzov-org-api:opencode-usage-20261102` · `sha256:f7bfa0a14d3a5e00ba2a2c08c60b393ce7c5fc737dcb971b5f634d6bdb3b4d46` |
| Pre-update state | Running Chat runs `0`; users `2`, organizations `2`, tasks `14`, chat runs `100`. |
| Private backup | Ignored `backups/opencode-usage-before-20261102.dump` (1,313,898 bytes), `opencode-usage-app-data-20261102.tar.gz` (19,618,335 bytes), `opencode-usage-agent-home-20261102.tar.gz` (106,920,999 bytes), all mode `0600`; container `pg_restore --list` and host `gzip -t` passed. No restore rehearsal. |
| Update | Existing Compose chain plus ignored `opencode-usage-20261102.override.yaml` last; `up -d --no-build --no-deps --wait --wait-timeout 180 api app` → both healthy. DB and workspace not recreated. |
| Readback | Root HTTP `200`; `/api/health` `{"status":"ok"}`; DB counts unchanged after update; `stg-mongo` was not touched. |
| Limitation | No user Go/Zen key was queried; live upstream response, real account usage and browser rendering: NOT PERFORMED. API restart invalidated local runner pairings/jobs; re-pair required. `V3 unverified`. |

### Single OpenCode Key Update — API + Front

The requester clarified that Go and Console should not appear as separate connectors. One API key now backs both internal OpenCode provider IDs, while provider routing remains internal. This is a second explicitly authorized update to the same local app/API and shared local data.

| Check | Observed receipt |
|---|---|
| Source validation | Focused `pnpm exec vitest run` → 5 files, 34 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed. Full coverage → 127 files / 830 tests; statements 94.83%, branches 91.38%, below the 95% configured gate. |
| Candidate images | `arzov-org-app:opencode-single-key-20261102` · `sha256:70cebea42e906dbcc26da5f66561d985e3aec6d7534163aba5ff1f54447277f9`; `arzov-org-api:opencode-single-key-20261102` · `sha256:31587f1ffe5946aa85581364f3ef0d482751edd48eb445c719247c162736043b` |
| Pre-update state | Running Chat runs `0`; users `2`, organizations `2`, tasks `14`, chat runs `100`. |
| Private backup | Ignored `backups/opencode-single-key-before-20261102.dump` (1,313,898 bytes), `opencode-single-key-app-data-20261102.tar.gz` (19,618,335 bytes), `opencode-single-key-agent-home-20261102.tar.gz` (106,923,942 bytes), all mode `0600`; container `pg_restore --list` and host `gzip -t` passed. No restore rehearsal. |
| Update | Existing Compose chain plus ignored `opencode-single-key-20261102.override.yaml` last; `up -d --no-build --no-deps --wait --wait-timeout 180 api app` → both healthy. DB and workspace were not recreated. |
| Readback | Root HTTP `200`; `/api/health` `{"status":"ok"}`; old provider-specific key route `404`; unauthenticated unified OpenCode status `401`; DB counts unchanged. |
| Limitation | No user's OpenCode key was read by the agent, and a real upstream Go usage response or browser view was NOT PERFORMED. Zen balance remains console-only via supported APIs. API restart invalidated local runner pairings/jobs; re-pair required. `V3 unverified`. |

## Organization Overview and Personal GitHub Update — API + Front

The requester authorized implementing this ORG-280 slice on `feat/org-280-port-paperclip` and updating the existing `localhost:3000` app. This is a local container update only; it does not authorize commit, push, merge, cloud deployment or release.

| Check | Observed receipt |
|---|---|
| Source verification | Focused `pnpm exec vitest run` → 9 files, 79 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed. Full `pnpm test:coverage` → 127 files, 826 tests passed, but statements 94.98% and branches 91.55% are below the 95% configured threshold. |
| Candidate images | `arzov-org-app:overview-github-20261102` · `sha256:27371cc34b4d517c837a22bf14b8341897501b76bea6a8ba41fe8d5a081ea70e`; `arzov-org-api:overview-github-20261102` · `sha256:6e3d41a0ccf8ca146cbe8c2c6081c4bfdf3ab81fa03a80361f8cca7e9b758ca7` |
| Pre-update state | Docker Compose labels identified the live config chain. PostgreSQL counts: running chat runs `0`, users `2`, organizations `2`, tasks `14`, chat runs `100`. |
| Private backup | Ignored `backups/overview-github-before-20261102.dump` (1,313,898 bytes), `overview-github-app-data-20261102.tar.gz` (19,618,335 bytes), `overview-github-agent-home-20261102.tar.gz` (106,919,835 bytes), all mode `0600`; PostgreSQL `pg_restore --list` and archive `gzip -t` passed. No restore rehearsal. |
| Update | The existing Compose chain plus ignored `overview-github-20261102.override.yaml` last; `up -d --no-build --no-deps --wait --wait-timeout 180 api app` → API/front healthy. DB and workspace containers were not recreated. |
| Readback | Root HTTP `200`; `/api/health` `{"status":"ok"}`; removed `/api/organization/github` route `404`; unauthenticated `/api/repositories` `401`; post-update counts unchanged. |
| Limitation | API restart invalidated process-local local-runner pairings/jobs; pair the runner again. Real browser review and live GitHub-denial workflow: NOT PERFORMED; `V3 unverified`. |

### No-Go-Key Usage Message — API Only

The user reported that rolling, weekly and monthly usage were not appearing. When no Go key is configured, the API now explicitly says an active OpenCode Go subscription/key is required instead of returning only the generic Zen credit note.

| Check | Observed receipt |
|---|---|
| Focused validation | `pnpm exec vitest run tests/acceptance/runtime-usage.test.ts tests/acceptance/runtime-connections.test.ts tests/acceptance/runtime-api.test.ts tests/acceptance/runtime-page.test.tsx tests/acceptance/connectors-usage.test.tsx --maxWorkers=1` → 5 files, 34 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed. Full coverage: 127 files / 830 tests, configured gate failed (statements 94.83%, branches 91.39%). |
| Candidate API image | `arzov-org-api:opencode-usage-guidance-20261102` · `sha256:bff0a9d92af05ad3b51308368c45c685d7e5eb0aa881521e00128f7308c162ef` |
| Private backup | Ignored `backups/opencode-usage-guidance-before-20261102.dump` (1,313,898 bytes), app-data archive (19,618,335 bytes), agent-home archive (106,927,306 bytes), all mode `0600`; `pg_restore --list` and `gzip -t` passed. No restore rehearsal. |
| API-only update | Existing Compose chain plus ignored `opencode-usage-guidance-20261102.override.yaml` last; API healthy; app/DB/workspace not recreated. Health `{"status":"ok"}`; DB counts unchanged. |
| Limitation | No actual OpenCode key/Go entitlement was inspected or queried; the user's current connector status and displayed note remain NOT PERFORMED. API restart invalidated local runner pairing/job state; re-pair required. `V3 unverified`. |

### OpenCode Usage Contract Fix — API + Front

The user reported that only local spend appeared. The production endpoints return a different shape than the merged PR: `{"usage":{"rolling":{status,percent,resetsAt},...}}` and `Console /api/go/status` with `useBalance` plus micro-cent meters. The reader now prefers the Console status (meters + Extra Usage flag), falls back to the percentage endpoint, and keeps the legacy shape.

| Check | Observed receipt |
|---|---|
| Secret-safe live probe | Inside the API container, using the already stored key without printing it: status `200`, `useBalance: true`, Rolling `34`, Weekly `16`, Monthly `58`, ISO resets returned. `billing/status` returned `403`. |
| Focused validation | 6 files, 38 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed. |
| Images | `arzov-org-app:opencode-usage-real-20261102`; `arzov-org-api:opencode-usage-real-20261102`. |
| Update | Existing Compose chain plus `opencode-usage-real-20261102.override.yaml` last; app/API healthy, health `{"status":"ok"}`, DB/workspace unchanged, counts unchanged; stale `usage-opencode.json` removed before reload. |
| Limitation | Numeric credit balance unavailable via supported API; browser rendering by the agent NOT PERFORMED; API restart requires re-pairing the local runner. `V3 unverified`. |

### OpenCode Usage Without Local Spend — API Only

Removed the OpenCode `Last 7 days on this server`, cost and token block at the user's request. The card keeps rolling/weekly/monthly meters and the Extra Usage flag. `opencode stats` is no longer invoked for this card.

| Check | Observed receipt |
|---|---|
| Focused validation | 6 files, 38 tests passed; `pnpm typecheck`, `git diff --check` passed. |
| Image | `arzov-org-api:opencode-usage-meters-20261102` · `sha256:e3a70bbfcc2e52d904501051f05629f55518f8c2cdc765ae60f1ae289bd9a3f0`; app unchanged. |
| Update | API-only via existing Compose chain plus `opencode-usage-meters-20261102.override.yaml`; API healthy, health `{"status":"ok"}`, DB counts unchanged, stale usage cache removed. |
| Limitation | Browser rendering by the agent NOT PERFORMED; API restart requires re-pairing the local runner. `V3 unverified`. |

### OpenCode Button Consistency — Front Only

The connected OpenCode card now shows a single `Disconnect` button like Claude Code and Codex, and the `Change API key` control was removed. Re-keying is done by disconnecting first.

| Check | Observed receipt |
|---|---|
| Focused validation | 6 files, 38 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed. |
| Image | `arzov-org-app:opencode-disconnect-20261102`; API unchanged (`opencode-usage-meters-20261102`). |
| Update | Front-only `up -d --no-build --no-deps --wait app`; app healthy, health `{"status":"ok"}`, API not restarted so the local pairing stayed valid; served JS has 0 `Change API key`. |
| Limitation | Browser rendering by the agent NOT PERFORMED. |

### OpenCode Connect Reveal — Front Only

The OpenCode card now shows only `Connect OpenCode` when disconnected; pressing it reveals the key form, matching Claude Code and Codex.

| Check | Observed receipt |
|---|---|
| Focused validation | 6 files, 38 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed. |
| Image | `arzov-org-app:opencode-connect-reveal-20261102`; API unchanged (`opencode-usage-meters-20261102`). |
| Update | Front-only `up -d --no-build --no-deps --wait app`; app healthy, health `{"status":"ok"}`, API not restarted so pairing stayed valid. |
| Limitation | Browser rendering by the agent NOT PERFORMED. |

### Chat Worktree Explorer — App and API

Chat now has one inspector column with `Files` and `Local Connect`. Files lists every file of the person's server-side worktree, including ignored ones, with Git state; opening a file replaces the chat with a read-only viewer and `Back to chat`. Worktree and environment management moved from the removed Workspaces page into the Files panel.

| Check | Observed receipt |
|---|---|
| Focused validation | `worktrees-api` 8 tests, `worktree-explorer` 3 tests, `worktrees` 10 tests; full suite 127 files, 830 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed. |
| Coverage | 94.51% statements, 90.79% branches, 94.97% functions: below the configured 95% threshold and reported as failing. |
| Database backup | `backups/arzov-20261102-185850.dump` (mode 0600), verified with `pg_restore --list`. |
| Images | `arzov-org-app:chat-files-20261102` · `sha256:b85b89d5bf2abeefefcdf1f1641f7d678b79252d89857c2ea81d1ad0fef5e49b`; `arzov-org-api:chat-files-20261102` · `sha256:37b3943b371187fa6e39c1680580991ea3bd5cf302da418787edd422db7cb742`. |
| Update | Existing Compose chain plus `chat-files-20261102.override.yaml`; app and API healthy, health `{"status":"ok"}`, `GET /api/worktrees/aaaa/tree` returns `401` unauthenticated, served bundle contains `Back to chat` and `Manage worktree`. |
| Limitation | Browser rendering and real worktree browsing by the agent NOT PERFORMED; the API restart requires re-pairing the local runner. `V3 unverified`. |

### Chat Inspector Panel Selector — Front Only

The expanded inspector header now carries a dropdown to switch between `Files` and `Local Connect` without collapsing the column.

| Check | Observed receipt |
|---|---|
| Focused validation | `chat-screen` and `worktree-explorer` 21 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed. |
| Image | `arzov-org-app:chat-inspector-select-20261102` · `sha256:11519a1bb03eef3846536017089afe1014bc5589eb32796211f56965b8ba90a5`; API unchanged. |
| Update | Front-only `up -d --no-deps app`; app recreated, health `{"status":"ok"}`, served bundle contains the `Inspector panel` selector. |
| Limitation | Browser rendering by the agent NOT PERFORMED. |

### Inspector Polish and Publishing-Aware Local Launcher

- Reference: https://github.com/pbakaus/impeccable (read-only review; no installation).
- CSS polish: aligned worktree selector and refresh, local-card icons and metadata, contained command typography and Copy controls, deliberate body scrolling and narrow-screen inspector overlay.
- Launcher origin: active Publishing URL, then configured hostname; Publishing off or missing address uses the service's localhost port. Both connection views use the same server-side resolver, never the request Host header.
- CEO-executed validation: `pnpm typecheck`, `pnpm build`, `git diff --check` passed; 24 tests across launcher-origin/chat-screen/worktree-explorer and 29 local-review protocol/card/offer tests passed. Resolver tests were observed failing before implementation.
- Worker-executed UI checks: `pnpm typecheck`, `pnpm build`, `git diff --check` passed. Build retains the >500 kB bundle warning.
- Backup: private `inspector-polish-20261102.dump`, verified through `pg_restore --list`.
- Deployment: app/API `inspector-polish-20261102`, Compose `--no-build --no-deps --wait app api`; both healthy, `/api/health` returned `{"status":"ok"}`. API restart requires local-runner re-pairing.
- Browser rendering and live tunnel connection NOT PERFORMED. Full coverage was not rerun; previous global coverage failure remains unresolved. `V3 unverified`.

### Inspector Controls and Text Syntax

- Removed the literal Inspector panel label and replaced the native selector with the shared themed Radix Select used by runtime controls. Accessible name remains `Panel`.
- Connect local is disabled and shows a spinner while the connection request is pending; finally restores the control on success or failure.
- Added pinned `highlight.js` 11.12.0 with a bounded grammar set for HTML/XML/SVG, JavaScript/TypeScript, JSON, CSS, YAML, shell, Python, Markdown and SQL. Unknown extensions and TXT remain escaped plain text; HTML is displayed as source, never executed. Existing 512 KiB and binary-preview limits remain.
- CEO observed Red before implementation; subsequent focused run: 4 files, 31 tests passed. `pnpm typecheck`, `pnpm build`, `git diff --check` passed. Build retains the >500 kB chunk warning.
- Front-only deployment: `arzov-org-app:inspector-syntax-20261102`, image `sha256:b63fbf49c285a71842fbbbd3a01bce3b4dfa3bb52ea5be82504bbc51bf11ce07`; Compose `--no-build --no-deps --wait app`, healthy, API health `{"status":"ok"}`. API not restarted.
- Browser rendering NOT PERFORMED; full suite/coverage not rerun. `V3 unverified`.

### Inspector Title Typography

- Files/Local Connect retain the shared dropdown and now share Chats title typography: sans family, `--text-md`, weight 600, line-height 1.25, tracking -0.02em and text color.
- CEO executed `pnpm build` and `git diff --check`: passed; existing bundle-size warning remains. CSS-only change; tests not rerun.
- Front-only rebuild/update of `inspector-syntax-20261102`, image `sha256:714636f7517f9f59040a967e9d9d008741bc1e114eaf09bc62ebb7f978c57f72`; app healthy and API health returned `{"status":"ok"}`. API unchanged.
- Browser rendering NOT PERFORMED.

### Shared Worktree Dropdown

- Replaced the native worktree select with the shared themed Radix Select; preserved repository/branch/state labels and constrained long trigger labels.
- CEO observed regression test Red before implementation. `pnpm typecheck`, `pnpm build`, `git diff --check` passed; chat-screen/worktree-explorer: 22 tests passed. Existing bundle-size warning remains.
- Front-only rebuild of `inspector-syntax-20261102`, image `sha256:16268969cd6afb5b7a749c4b43e0a87d412c5ba418851a83b819ccba88209249`; Compose `--no-build --no-deps --wait app`, app healthy and API health `{"status":"ok"}`. API unchanged.
- Browser rendering NOT PERFORMED; full suite/coverage not rerun.

### Worktree Image Preview

- The owned-file endpoint returns a bounded base64 image preview for recognized PNG, JPEG, GIF, WebP, AVIF, BMP, ICO and SVG content. Image limit: 10 MiB; existing text limit: 512 KiB. Ownership, traversal, `.git` and symlink restrictions remain.
- The viewer uses an `img` element with contained sizing rather than active HTML; SVG scripts are not embedded as document markup. Front/API CSP permits `data:` for images only; script and object policies remain unchanged.
- CEO observed Red before implementation; `pnpm typecheck`, `pnpm build`, `git diff --check` passed; worktree API/explorer, chat-screen and syntax: 33 tests passed. Existing build-size warning remains.
- Private backup `file-images-20261102.dump` verified through `pg_restore --list`. App `file-images-20261102`: `sha256:f4f75610fd59b83bcdf9a81f8cc0e20c24a34c1f13642c42be6f67ea55268b33`; API: `sha256:4723387e593996bedbbdb9ae68b64937995200ccd3c189c556722137559b8b2a`.
- Compose `--no-build --no-deps --wait app api`: both healthy; health `{"status":"ok"}` and served CSP includes `img-src 'self' data:`. API restart requires local-runner re-pairing.
- Browser image rendering NOT PERFORMED. Full suite and coverage not rerun; `V3 unverified`.

### Private Chat Artifacts

- Added the third inspector panel for supporting uploads and generated deliverables, with authenticated downloads and uploaded/generated labels. First upload can create the chat without sending a prompt or losing its draft.
- Durable bytes: API `/data/artifacts`, actual local volume `arzov-org_app-data-postgres-20261029`; PostgreSQL `chat_artifact` holds owner/org/chat/source/digest/run metadata. No artifact mount is exposed to nginx or the workspace container. Contract: `chat-artifacts.md` and `.ai/specs/org-280-chat-artifacts/spec.md`.
- Agent input is copied into its private run; small deliverables can use MCP `create_artifact`, other deliverables use `artifacts/output/`. Output is retained before finalization, recovered on restart and isolated on incomplete retention. No arbitrary-directory harvesting or document/OCR capability is claimed.
- CEO-authored tests cover private scope, immutable bytes, quotas, input materialization, interrupted/failed outputs, parent-directory replacement, integrity, rollback, quarantine deletion, failed-isolation reuse and late upload draft changes. Workers implemented bounded backend/UI packages; a separate worker statically reviewed security, with final blockers corrected by the CEO.
- CEO native full `pnpm test:coverage`: 132 files, 849 passed, 6 Linux-only cases skipped. Coverage threshold FAILED: statements 92.94%, branches 89.28%, functions 94.50%, lines 96.35%. Linux isolated Docker run: 4 files, 35 passed, including all platform-specific cases. Final UI/tool refinement: 3 files, 24 passed. `pnpm typecheck`, `pnpm build`, `git diff --check` passed; existing bundle-size warning remains.
- Pre-update running jobs: 0. Private backups: `chat-artifacts-20261102.dump` verified with `pg_restore --list`; `chat-artifacts-app-data-20261102.tar.gz` verified with `gzip -t`.
- App `arzov-org-app:chat-artifacts-20261102`: `sha256:cc5cae5a7d4ba320790d5330883b8bbc1a370d4f1abed19a08079245c5a28735`; API `arzov-org-api:chat-artifacts-20261102`: `sha256:5074139ee73efb502c4bf020ccfb9b9140a0137cda36c2103f8a569bb518d03c`.
- Existing Compose chain plus `chat-artifacts-20261102.override.yaml`, `config --quiet` and `up -d --no-build --no-deps --wait app api` succeeded. Both healthy; health `{"status":"ok"}`; table exists with 0 initial artifacts, running jobs remain 0; `nginx -t` passed; unauthorized list returns 401; served bundle includes the panel. `rg` was unavailable for bundle verification; fallback grep confirmed the marker.
- Browser rendering/live model document generation NOT PERFORMED; `V3 unverified`. API restart requires local-runner re-pairing. Quarantine requires operator disk monitoring; it is not covered by the chat artifact quota. Non-Linux secure collection is unsupported without working directory anchors; Docker/Linux is the evidenced runtime.

### Independent Global and Project Artifact Scopes

- **Scope correction:** uploaded/generated artifacts are owned by a user in the active organization and are independent of chats. Global means all of that owner's projects; project scope is exact. Other organization members do not get access automatically. Chat/run is optional provenance only.
- Panel adds Global/project selection and explicit reassignment, preserves authenticated downloads, and opens text/image previews in the main viewer. HTML is escaped/highlighted source, never executable markup. Uploads no longer create chats.
- MCP tools see the owner's Global plus the current run's immutable project snapshot. Generated artifacts inherit that project or Global when projectless. Deleting the origin chat sets provenance to null but preserves bytes and scope.
- Appended additive `0005_artifact_scopes`; deployed `0004` remains unchanged. Existing `logo-symbol.png` (15,954 bytes, previous chat with no project) retained its ID/bytes and migrated to Global. Owner/auth checks, migration copy, project quota and run-context persistence validated in PGlite acceptance tests.
- CEO final `pnpm test`: 134 files, 858 passed, 7 Linux-only skipped. Docker/Linux acceptance: 7 files, 53 passed. `pnpm typecheck`, `pnpm build`, `git diff --check` passed; existing bundle-size warning remains.
- `pnpm test:coverage` failed under instrumentation on 2 chat-session timeouts/cleanup races (856 passed/7 Linux-only skipped, `ENOTEMPTY` cleanup errors); resulting 18.14% statement summary is partial/invalid for full coverage. No coverage-pass claim.
- Pre-update jobs: 0. Backups `artifact-scopes-20261103.dump` (`pg_restore --list`) and `artifact-scopes-app-data-20261103.tar.gz` (`gzip -t`).
- App `arzov-org-app:artifact-scopes-20261103` · `sha256:5a6386c206ca9516f35fb9fc80f0eb501fe14e881948f029d3834e66b421e399`; API `arzov-org-api:artifact-scopes-20261103` · `sha256:1de434cbac20970e64c5497e2bbf3e6fc4fab7e0765694efd780a234bcb13bce`.
- Existing Compose chain + `artifact-scopes-20261103.override.yaml`, `config --quiet`, `up -d --no-build --no-deps --wait app api`. Both healthy; `/api/health` OK, migration applied, one prior artifact preserved, zero active runs, `nginx -t` passed, unauthenticated list returns 401, bundle contains Artifacts panel.
- Browser visual QA and live agent/project generation NOT PERFORMED; `V3 unverified`. API restart invalidated Local Connect pairing; re-pair runner. Global privacy assumption remains owner-private, not organization-shared.

### Artifact Project Deletion Guard — Final API Update

- Added a friendly project-deletion conflict when project artifacts or pending artifact runs remain. Final focused check: 6 files, 39 passed, 7 Linux-only skipped; typecheck/build/diff passed.
- A subsequent full-suite rerun was aborted by the human, who requested fewer tests. No further test suites or coverage runs performed; preceding full/Linux suite receipts are earlier checkpoints.
- Private backup `artifact-project-guard-20261103.dump` verified with `pg_restore --list`; no schema change. API-only image `arzov-org-api:artifact-project-guard-20261103`, `sha256:f8aae5ab62e2f85c663300ac9b5d41cad2c9ec313249efa0362c04a53bfb8ef0`; Compose `up -d --no-build --no-deps --wait api` succeeded. API healthy, `/api/health` returned `{"status":"ok"}`; one existing artifact remains Global, zero active runs. App unchanged.

### Artifact Search, Optional Filters and Chat Links

- Panel defaults to all owned Global/project artifacts via `?all=true`, adds name search and optional project filter, and moves per-item project selection behind Change project. Same owner/organization authorization and narrow agent visibility remain.
- Canonical `#artifact=ID` and same-origin API artifact links open the inspector filtered by exact ID, not a download/new tab; external URLs are not intercepted. Assistant and Worker report Markdown share the callback. Text artifact creation returns the canonical href and runtime instructions explain its use.
- CEO observed Red, then executed focused link/panel/chat/API scope validation: 4 files, 34 passed, 1 unchanged Linux-only test skipped. Typecheck/build/diff passed. Full-suite/coverage reruns skipped per human request; browser rendering NOT PERFORMED.
- Private `artifact-navigation-20261103.dump` verified via `pg_restore --list`; no schema change. App `artifact-navigation-20261103`: `sha256:e6167341dadb80121958acc3054c500ea6487d62d4cbe23834892e999eec805f`; API: `sha256:4a53885d785b1e064d8e4e8c6839af9a398a948ee87b0f01e28527552f621753`.
- Compose `up -d --no-build --no-deps --wait app api` succeeded; both healthy, `/api/health` OK, unauthorized `?all=true` returns 401; two stored artifacts and zero active runs observed. API restart invalidates Local Connect pairing.

### Artifact Deletion and Unified Search

- Added permanent owner-only artifact deletion with an explicit confirmation modal/body. Metadata commits before byte unlink; orphan cleanup is retried at startup. Pending generated-run recovery blocks deletion to prevent re-collection. No live user artifacts were deleted during implementation.
- Search is below Upload files and matches name, project name/key or extension with combined case-insensitive words; separate project filter removed. Linked-file filters remain clearable.
- CEO Red observed; final focused panel/API validation: 2 files, 13 passed, 1 unchanged Linux-only skipped. Typecheck/build/diff passed. Full suite/coverage deliberately not rerun; browser rendering NOT PERFORMED.
- Private backup `artifact-delete-search-20261103.dump` verified with `pg_restore --list`, data snapshot `artifact-delete-search-data-20261103.tar.gz` with `gzip -t`. No migration. App image `artifact-delete-search-20261103`: `sha256:889f9c7816a7866013dfa67389b1e8ee26a9bc47f38f415a1c9c7e73bf22613f`; API: `sha256:c7e81df67e3c968be8c5e9fbe18747d3c3dc94386f96a5c172aad43bbf8435e0`.
- Compose `up -d --no-build --no-deps --wait app api` succeeded; both healthy, `/api/health` OK, four stored artifacts and zero active runs observed. Local Connect needs re-pairing after API restart.

### Private Message Attachments — Not Artifacts

- Both chat composers accept file picker uploads and pasted clipboard files/screenshots. Draft and persisted message cards render raster thumbnails or document icons/name/size with authenticated download. Ordinary text paste stays message text. Attachment-only messages are supported; failed first sends preserve the draft, uploaded IDs and created chat for retry.
- Separate API-owned `/data/chat-attachments` storage, PostgreSQL `chat_attachment` + ordered `chat_message_attachment` links, migration0006. Stage is owner/org-private; binding is atomic with the message. Same-chat resends can reuse bytes; foreign owner/org/chat references are rejected. Chat deletion removes its attachment files after commit; Artifacts lifecycle remains independent.
- Native transports: Claude stream-JSON image blocks, Codex fresh/resume `--image`, OpenCode `--file` for supported images/PDF. Bounded UTF-8 excerpts enter user context as untrusted data. Other documents remain files for suitable readers; no OCR, office conversion or universal model capability guarantee. Installed CLI help verified; no live provider inference.
- CEO focused validation: five files/35 passed plus two selected legacy compatibility cases (20 unrelated cases omitted by name filter); typecheck/build/diff passed. Final composer check: five passed. Fresh worker static review confirmed corrected send-unmount lease protection and omitted-project/null retry fingerprints. Initial broad worker invocations timed out and supply no passing full-suite evidence. No complete full suite or coverage executed; existing chunk-size warning remains.
- Pre-deploy running jobs0; artifacts3. Private backups `message-attachments-20261103.dump` verified with `pg_restore --list`, `message-attachments-data-20261103.tar.gz` with `gzip -t`.
- App `message-attachments-20261103`: `sha256:170edfd7af979acc77d047efe23d1cc10a8da41610b87f9ea8cac808c22bad8f`; API `message-attachments-20261103`: `sha256:a3a30664c2aeeda2436f18782dc4c8319becdb150add58fa87795e60a33a5fae`. Compose config/wait succeeded, app/API healthy, healthOK, nginx config valid. New attachment/link tables initially0; existing artifacts3; active runs0. Unauthorized attachment download401.
- Architecture contract: `message-attachments.md`; spec `.ai/specs/org-280-chat-message-attachments/spec.md`. Browser/native clipboard visual QA and real model interpretation NOT PERFORMED; `V3 unverified`. Local Connect requires re-pairing after API restart. Changes remain uncommitted.

### Artifact Creation Order

- API scoped/all queries and immediate UI lists now sort creation date descending, with descending ID tie-breaker. No schema/data change.
- CEO observed one targeted ordering regression Red then Green: one test passed, six unrelated panel tests omitted by name filter. `pnpm typecheck`, `git diff --check` passed; no broader suite/coverage rerun per human preference.
- Private `artifact-order-20261103.dump` verified through `pg_restore --list`; no active runs before update. Docker builds passed. App `artifact-order-20261103`: `sha256:280556c57c7068cb5ab3ab9d609b14c593bea14e5d2c3720da6695e68854fa61`; API: `sha256:8d1b9b2c061099824af66a356ad9f4849fe5db16d81169c9203996db7735113b`.
- Compose `up -d --no-build --no-deps --wait app api`: both healthy; health `{"status":"ok"}`. Browser rendering NOT PERFORMED; API restart requires Local Connect re-pairing. No commit.

### Artifact Card Overflow and Timestamp — Front Only

- Preview remains the primary visible action; Download, Change project and confirmed Delete moved into the shared ellipsis menu. Menu trigger/items are disabled during pending operations. Cards show local creation date/time, preserving original ISO timestamp in the time element.
- Tests NOT PERFORMED at explicit human request. `pnpm typecheck`, `git diff --check` and Docker web compilation passed; browser rendering NOT PERFORMED. No full suite or coverage run.
- Private `artifact-card-20261103.dump` verified with `pg_restore --list`. App image `artifact-card-20261103`: `sha256:9b7ea95a5f5c81f14c2dbc871d5ae9bea565642e002ffed1a7b32ae946ab8eb9`. Compose `up -d --no-build --no-deps --wait app` succeeded; app healthy, API health OK. API container ID unchanged, so no API restart or pairing invalidation. No commit.

### Local Work Folder and Docker Preference

- Runner now defaults to `~/ArzovOrg`, supports `--root`, persists the choice in `~/.arzov-runner/config.json`, validates writable absolute paths and reports `worktreesRoot` in capabilities. Local Connect shows the active folder and can append a safely quoted `--root` to the launcher command.
- Approved build/test actions with `target: "container"` run in a pinned per-stack image with the worktree mounted at `/workspace`, UID/GID mapping, private cache/node_modules volumes and CPU/memory/PID limits. Docker absence is reported as `docker.usable: false` and host execution is the visible fallback. Long-running services remain host-executed in this iteration.
- Agent instructions now prefer container targets for project commands. No server-side local path authority.
- Validation: `pnpm typecheck` and `pnpm build` passed. No tests or full suite executed, per the human request for speed. Real Docker pulls, native folder dialog and browser rendering NOT PERFORMED. Deployment receipts pending in the next step.

### Local Workspace Deployment Receipt

- App/API `local-workspace-20261103` deployed with the existing Compose chain plus `local-workspace-20261103.override.yaml`. Both healthy; `/api/health` OK; unauthenticated `/api/local-review` returns 401; 0 active chat runs; five existing artifacts preserved. `git diff --check` passed.
- Runner bundle confirms `--root` and `~/ArzovOrg`; UI bundle confirms Work folder/Docker readiness text. Private DB backup `local-workspace-20261103.dump` verified with `pg_restore --list`. Final app image `sha256:32a2aa859fcd150186bd7951bdd9ea47227385ded2e621fe735913b6aae44c9f`; API image `sha256:612fb2749c077c3ed014e9cdd5014fcbea83dc6905aaacbff70ab547f8b0646a`.
- Stack commands emitted by the agent are containerized by default for known language/package-manager executables even if an older proposal says host; GUI/device/OS-specific or elevated installs stay on the host. Container services and previews remain host-based in this iteration.
- No tests or full coverage run, per explicit speed request. Real Docker image pull, runtime command execution, folder-dialog/browser interaction and native runner restart were NOT PERFORMED. API restart invalidates the previous local pairing: re-pair and relaunch the runner from the updated launcher. No commit.

### Local Work Folder Permissions and Working Indicators

- `~/ArzovOrg` is created as user-readable/writable (0750), and an elevated runner hands ownership of the root and cloned checkout back to the invoking account recursively. This assumes the intent is for the person to open repos with their own IDE; if the folder must be hidden from the user, that conflicts with IDE review and needs a different requirement.
- Local panel now shows a persistent spinner/status box for pending actions, pairing and active jobs. Chat shows “Local runner is working…” while a local job is active. Terminal statuses such as ready/stopped/failed do not keep the indicator on.
- Validation: `pnpm typecheck`, `pnpm build`, `git diff --check` passed. No tests or coverage run per speed request. Deployed app/API `local-workspace-20261103` rebuilt; both healthy, health OK, nginx valid, 0 active runs, unauthorized local review 401. Private DB backup `local-workspace-feedback-20261103.dump` verified. Browser rendering NOT PERFORMED; API restart requires re-pairing. No commit.

### Working Local Card in Chat

- Local job UI moved from the connection panel into a “Working Local” card rendered at the end of the selected chat, after agent turns/WorkBlock. It shows progress, output, snapshot approval and exact action approval; the connection panel now only handles connecting, root selection, launcher and pairing.
- The card is session-scoped (`/api/chat/sessions/:id/local-review`); the connection panel remains global. Both can poll independently. Chat no longer shows a separate duplicate “local runner working” banner.
- App-only deploy `local-working-20261103`, image `sha256:749c5891ff239fa001548ad2512362d001c48c28d278799f7280799112ffc056`; app healthy, health OK, API untouched so pairing is preserved. Served bundle contains “Working Local”.
- `pnpm typecheck`, `pnpm build`, `git diff --check` passed. No tests/coverage per speed request. Browser visual QA NOT PERFORMED; no commit.

### Unified Working Local Section

- Local work now uses the same collapsible `work-block` presentation as the agent Working block. The summary shows a spinner and “Working” while the runner is active, “Waiting for your approval” for approval states, and “Worked for …” from the job's server-recorded creation/update times after finishing.
- The section lives at the end of the chat; the connection panel remains connection-only. Action buttons inside stay expanded while waiting so they remain reachable.
- App-only deploy `local-work-section-20261103`, image `sha256:add2de9fb07439dc562ea3eef561b5b8557099b94946ffd3619d16206e6d9f91`; app healthy, health OK, API untouched so pairing preserved. Served bundle contains Waiting for your approval/Worked/local-work-block.
- `pnpm typecheck`, `pnpm build`, `git diff --check` passed. No tests/coverage per speed request. Browser visual QA NOT PERFORMED; no commit.

### Working Local Label and Device Target

- Local work summary now says “Working Local” while active, distinguishing it from the agent's “Working”.
- Enabled `target: "device"` for flutter, adb and emulator actions in server policy and runner execution. Added `mode: "device"` for long-running device app sessions with no loopback port. Device commands execute on the host; Docker remains for language/package-manager commands.
- This unblocks `flutter devices`, `flutter emulators`, `adb devices` and `flutter run -d <id>` as approved actions. Host toolchains (Flutter/Android SDK/emulator/Java and an AVD) are still prerequisites; the runner does not install or detect them yet. Android emulator virtualization cannot be provided by the app container.
- App/API `android-device-target-20261103` deployed healthy; health OK. App image `sha256:dcdaa62add5aa42e823e9e6d291455bdbd6d9cf74cb0b0414bb865a995733c9e`; API image `sha256:bae544e4f5a48b7372fc14f3879ee56e78cf65c317e587fc669eb4fce524f586`. Private backup `android-device-target-20261103.dump` verified.
- `pnpm typecheck`, `pnpm build`, `git diff --check` passed. No tests/coverage per speed request. Real emulator launch/app install NOT PERFORMED; API restart requires re-pairing and relaunching the runner. No commit.

### Local Runner Phase 1 Base

- Added canonical `.ai/skills/local-runner/SKILL.md` plus runtime stubs under `.opencode`, `.claude` and `.agents`. It defines technology-agnostic detection, Docker-first selection, repository-named resources, explicit host consent, and emulator/simulator-only Phase 1 device policy.
- Docker resources now carry repository identity: container/volume prefix `arzov-<owner>-<repo>-<hash>` and labels `com.arzov.repository`, `com.arzov.stack`, `com.arzov.worktree`. The hash comes from the worktree path to avoid collisions.
- Docker-target actions no longer fall back silently to host. If Docker is unavailable, the runner returns a clear blocker; the agent must propose a separate host action for user approval. Prompt updated accordingly.
- API-only deploy `local-runner-phase1-20261103`, image `sha256:718a529edecf32f6770a495f816b33743787b44973b45f7eb9c2b12bb5d64d1a`; API healthy, health OK; runner bundle contains the host blocker and stack label. Private DB backup verified. App unchanged.
- Pending for later phases: on-demand capability probe endpoint/tool, generic stack-provider registry and multi-image plans, device provider interface/UI, and a real Android emulator smoke. No tests/coverage per speed request; real Docker/emulator execution NOT PERFORMED. API restart invalidates pairing; re-pair and relaunch runner. No commit.

### Local Runner Phase 2 — Stack Registry

- Replaced the hardcoded image chooser with a technology registry in `apps/local-runner/src/containers.ts`: Node, Python, Go, Rust, Maven, Gradle, .NET and Flutter host-only. Detection reads manifests only; no repository code runs.
- Repository inspection now reports detected technologies, suggested Docker images, host-only technologies and declared devcontainer/compose files to the agent. Multi-technology repositories expose all images; the command image is selected from the nearest manifest at or above the command's working directory.
- Declared `.devcontainer`/compose files are surfaced for approval but not executed yet; generated per-technology containers remain the execution path. Capability probing, compose execution and generic device providers remain later phases.
- API `local-runner-phase2-20261103`, final image `sha256:14b0d2787e608ca8b4b194345cfc54a4093e06931f4bd3edd956c70338703b4b`; healthy, health OK, runner bundle contains detection notes and stack labels. Private backup `local-runner-phase2-20261103.dump` verified.
- `pnpm typecheck`, `pnpm build`, `git diff --check` passed. No tests/coverage per speed request. Real Docker/multi-image execution NOT PERFORMED. API restart requires re-pairing. No commit.

### Local Runner Phase 3 — Device Providers

- Added `packages/domain/src/local-devices.ts` as the provider/tool registry: Android (adb, emulator, flutter) and iOS simulator (xcrun, flutter), with platform restrictions. Server policy validates device-target tools against this registry, not a Flutter-only allowlist.
- Runner discovery in `apps/local-runner/src/devices.ts` lists running Android emulators and configured AVDs, plus available iOS simulators on macOS. Physical devices are filtered out. Discovery is on demand during repository inspection; notes include provider/name/state, and pairing capabilities expose available providers.
- Device mode remains generic (`target: "device"`, `mode: "device"`) and runs on the host. First deploy failed because an unescaped apostrophe broke `workspace.ts` parsing; fixed, rebuilt, and healthy.
- API `local-runner-phase3-20261103`, final image `sha256:3e960d4d7a774ed21d6d555d00fbea3f46e8355e3476c6d2008b7ffa507f8c56`; health OK; bundle contains discovery/provider notes. Private `local-runner-phase3-20261103.dump` verified.
- Pending: on-demand tool capability endpoint, devcontainer/compose execution, UI diagnostics, multi-image execution, and physical devices. `pnpm typecheck`, `pnpm build`, `git diff --check` passed. No tests/coverage per speed request; real emulator discovery NOT PERFORMED. API restart requires re-pairing. No commit.

### Local Runner Phase 4 — Diagnostics

- Local Connect now shows diagnostics from runner capabilities: platform/arch, Git, GitHub CLI sign-in, Docker installed/running, work folder, and declared device providers. Working Local shows the inspection's stack diagnostics: detected technologies, suggested images, host-only technologies, declared devcontainer/compose files, tool versions and discovered emulators/simulators.
- Tool probes are on demand during repository inspection, limited to technologies detected in the tree. Missing tools are reported explicitly; no repository code is executed.
- App/API `local-runner-phase4-20261103` deployed healthy; app image `sha256:62c65ea08ecb35a0b31b0b6db3b98d5672aa2671629d378f8bf565a2337afa76`, API image `sha256:9dc4fb9efb419531e09b854b04bcd0ac348a88a8e481e0dd36fd63fb1a1475f0`. Health OK; served bundle contains Local diagnostics/Stack diagnostics/Device providers. Private backup verified.
- `pnpm typecheck`, `pnpm build`, `git diff --check` passed. No tests/coverage per speed request. Real tool probes, Docker execution, emulator discovery and browser rendering NOT PERFORMED. API restart requires re-pairing. No commit.

### Worked Local and Flutter Docker Image

- The local work section now says `Worked Local` when finished, matching `Working Local` and distinguishing both from the agent's Working/Worked.
- Flutter is no longer host-only: `flutter pub get`, `flutter test` and `flutter build web` can run in `ghcr.io/cirruslabs/flutter:stable` with `PUB_CACHE` in a named cache volume. Flutter emulator/device commands remain host-only, and `flutter run -d chrome` still needs a host browser.
- The previous agent response assumed host installation because the registry marked Flutter host-only. The registry, prompt and skill now prefer the Flutter container for build/test/web; host fallback remains a separate approved action.
- App/API `local-flutter-docker-20261103` healthy; app image `sha256:41338102621b15499432979c5581e1a20ecac038777a71ce42fc4e299e3d1d13`, API image `sha256:25e2ba5a3ffd2e5c134b350c722350ef5fb1b5538a4b0424691b117d84dbff89`. Health OK; bundles contain Worked Local/PUB_CACHE/Flutter image. Private backup verified.
- `pnpm typecheck`, `pnpm build`, `git diff --check` passed. No tests/coverage per speed request. Real Flutter image pull/execution NOT PERFORMED; first pull is large. API restart requires re-pairing. No commit.

### Local Runner Skill — Docker/Host and Bridge Policy

- Skill updated with a Docker-vs-host decision matrix, Docker installation policy when absent, multi-provider StackPlan, and bridge patterns for React Native Android (Docker build/Metro, host emulator, adb/10.0.2.2/adb reverse).
- Explicit UX contract: agent owns technical setup, commands, ports, caches, troubleshooting and cleanup; the person validates visually/reviews/tests and approves install/privileged/irreversible actions. No silent host fallback.
- Documentation/skill only; no product deployment or tests. Runtime clients must be reloaded to pick up the updated skill.
