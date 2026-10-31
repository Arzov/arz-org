# Local Validation — Synthetic Browser Preview

## Current Preview — Simplified Workflow

The current UI supersedes the Testing-card instructions below: open **Tasks → Try local validation — synthetic demo → Work in Chat**. Check that a task-referencing draft opens without sending, and that neither task details nor Chat shows automatic Testing/revision/report controls. Existing draft replacement still requires confirmation. The synthetic preview cannot run a model; conditional visual-review suggestions are agent instructions, not a verified live-model demonstration. Do not execute commands for the fake repository. Account and isolation details below remain valid; older testing-panel steps are historical.

Work: Arzov/arz-org#280 · [feature contract](local-validation.md).

## Access

| Item | Value |
|---|---|
| Browser URL | `http://localhost:3001` on this computer only |
| Synthetic email | `preview@example.invalid` |
| Synthetic password | `Preview-Only-2026!` — public fixture credential, never an installation password |
| Organization | `PREVIEW — synthetic data, GitHub simulated` |
| Task | **Tasks** → **Try local validation — synthetic demo** → **Testing** summary / **View testing history** |
| Linked Chat | **Chat** → **Try the chat-first testing flow** |
| Example branches | `preview/v1` and `preview/v2`; fake commits beginning `aaaaaaaa` and `bbbbbbbb` |

## What to Try

1. Sign in with the synthetic account above, not a real account.
2. Open the seeded task. **Testing** shows the latest accessible fake commit (`bbbbbbbb`) and the previous synthetic human report; **View testing history** reveals both revisions.
3. Open the seeded linked Chat session **Try the chat-first testing flow**. Its task card is pinned to the latest revision; inspect **See how to test**, the fake SHA and selectable revision history.
4. Choose **Works**, **Found a problem** or **Couldn't test**, enter synthetic-only feedback and environment, then **Save feedback**. This is a browser interaction against isolated preview data, not a real test result.
5. Return to the task and reopen its Testing summary/history to inspect the stored report. Task lifecycle remains unchanged.
6. From the seeded task, click **Work in Chat** to inspect the natural-language unsent task draft. The preview has no model runtime: Send remains unavailable and no agent is invoked. An existing draft requires explicit confirmation before replacement.
7. Expand **Local validation** and record another revision using `Demo/local-validation`, branch `preview/v1` or `preview/v2`, and sample instructions. This stores a synthetic record; it does not push Git.
8. A nonexistent branch should show an explicit unavailable-branch error.

**Do not execute the generated Git commands for `Demo/local-validation`: that repository and its SHAs are synthetic.** This preview tests the web interaction, persistence, task/revision-bound Chat card, human feedback, summary/history, task-to-Chat draft handoff and error paths—not real repository delivery, a model runtime, actual local builds or emulators. Chat MCP tools are separately verified with mocked server runners. No real provider connection can be established here. Signing out the simulated GitHub connector disables those preview reads until the preview API is restarted; do not use this instance for real connector setup.

## Isolation

| Concern | Boundary |
|---|---|
| Docker project | `arzov-local-validation-preview`, distinct from `arzov-org` |
| Compose definition | `docker/compose.local-validation-preview.yaml`; invoked with `--env-file /dev/null`, no real environment file loaded |
| HTTP | Only the front publishes `127.0.0.1:3001`; API/database have no published ports |
| Networks | Front can receive loopback traffic; API/database share an internal-only network with no provider egress |
| Storage | Separate new preview application and PostgreSQL volumes; no real volume, host home, workspace or Docker socket mounts |
| Fixtures | Known synthetic owner and preview marker; unknown existing installation refused before migration/seeding |
| Bootstrap fence | Preview entrypoint accepts only the dedicated `db` service / `preview` database target; unknown application-schema relations and migrated-unmarked databases are refused before migration or auth-secret creation |
| Auth secret | Newly generated private preview file; original installation secret never copied |
| Cookies | `arzov-validation-preview` prefix prevents replacing the habitual application's auth cookie on localhost |
| Runtimes/providers | In-memory GitHub responses only; no publisher, model runtime, real agent runner, real connector login or workspace execution implementation |
| Main application | Existing `http://localhost:3000` installation is not rebuilt, restarted or reconfigured by preview startup |
| Mobile access | Loopback preview is not published to a phone or the Internet |

## Operations

Run from the ORG-280 worktree:

```sh
docker compose --env-file /dev/null -f docker/compose.local-validation-preview.yaml up --build -d --wait --wait-timeout 180
docker compose --env-file /dev/null -f docker/compose.local-validation-preview.yaml ps
docker compose --env-file /dev/null -f docker/compose.local-validation-preview.yaml stop
```

`stop` retains synthetic records. No volume deletion or modification of the habitual app is needed. A successful preview is not authorization to deploy the feature to the real installation or publish Git changes.

## Execution Receipts

| Executor / command | Observed result |
|---|---|
| CEO · initial focused preview tests | Red: preview module absent before implementation |
| Worker · `pnpm typecheck && pnpm exec vitest run tests/acceptance/local-validation-preview.test.ts --maxWorkers=1` | Passed; two tests cover synthetic login, isolated cookie names, feedback, health and unknown-installation refusal |
| CEO · Compose parser/build/up command above | Passed; three separate preview services healthy; frozen-lockfile dependencies reused; web assets built |
| CEO · HTTP preview smoke | Root HTTP200; `/api/health` returned `{"status":"ok"}`; `/api/preview-info` identifies synthetic data and simulated GitHub |
| CEO · authenticated native HTTP | Synthetic sign-in succeeded using a private cookie jar; seeded task history returned two revisions, correct fake branches/SHA prefixes, unrestricted/nontruncated |
| CEO · main app readback | `http://localhost:3000/api/health` remained `{"status":"ok"}`; original images/containers preserved |
| CEO · preview checkpoint refresh | Earlier isolated API/front rebuild on synthetic volumes; prior to review hardening |
| CEO · final source suite | `pnpm test:coverage`: 730 tests across108 files; statements97.40% (8261/8481), branches95.03% (6081/6399), functions97.43% (2359/2421), lines99.37% (6155/6194) |
| CEO · final source checks | `pnpm typecheck && pnpm build && git diff --check` · passed; 2323 web modules; >500 kB minified-chunk advisory retained |
| CEO · final isolated refresh | `docker compose --env-file /dev/null -f docker/compose.local-validation-preview.yaml up --build -d --wait --wait-timeout 180` · passed; API/app healthy; PostgreSQL container/volume retained; loopback port `3001` only |
| CEO · post-refresh readback | Preview `/api/health` returned `{"status":"ok"}`; `/api/preview-info` reported `synthetic:true`, `github:"simulated"`; root returned HTTP 200; `localhost:3000/api/health` returned `{"status":"ok"}` |
| Validation limits | No agent-executed graphical browser interaction or live model; human UI acceptance pending |
| Git/lifecycle | Source changes remain uncommitted; no push, merge, Issue closure or destructive cleanup |
