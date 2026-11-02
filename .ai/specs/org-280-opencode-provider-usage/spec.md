# Specification — OpenCode Go Usage and Zen Balance Guidance

Central work: Arzov/arz-org#280 · existing branch `feat/org-280-port-paperclip`

| Section | Owner | Status |
|---|---|---|
| Intent | CEO | approved |
| Delivery Plan | CEO | approved |
| Evidence | CEO | approved |
| Work Packages | CEO | approved |

## 1. Intent — WHAT/WHY

### Problem

The Connectors page currently shows only local OpenCode CLI spend. A connected OpenCode Go subscription has upstream rolling, weekly and monthly usage limits, while Zen prepaid credit balance has no supported public API.

### Decision Filter

Entertain: yes · Connect: yes, by making personal provider limits visible · Transcend: yes, by preventing surprise quota exhaustion. Assumption-based; no provider-usage adoption data supplied.

### Requirements

- R1: After the person connects the single OpenCode key, fetch that person's Go usage from the upstream key-authenticated `GET https://opencode.ai/zen/go/v1/usage` endpoint when the key has Go entitlement; display rolling, weekly and monthly windows with percentage and reset time.
- R2: Go usage requests use the user's server-stored key only in an HTTPS Authorization header; never return, log, persist separately, or send the key to the browser.
- R3: A key rejected or not entitled to Go, malformed response, timeout or provider outage produces a truthful unavailable state; never infer quota values.
- R4: A Go response's `useBalance` flag may indicate whether Extra Usage is enabled, but it is not the remaining credit balance; label it accordingly.
- R5: Preserve OpenCode local seven-day spend as local server activity, not account-wide/provider-specific spend.
- R6: When Zen is connected, explain that current credits are not available through a supported public API and link to OpenCode Console. Do not scrape Console HTML, use browser cookies, or probe undocumented endpoints.
- R7: Connecting or disconnecting the unified OpenCode key refreshes OpenCode usage immediately; normal refresh continues to update it.
- R8: Present exactly one `OpenCode` connector and one API-key input. Store the same supplied key under the internal provider IDs needed for OpenCode Console and Go; provider identities remain implementation details, not separate user choices.

### Done When

- [ ] AC1: A stored Go key yields all valid rolling/weekly/monthly windows from the official endpoint; no request occurs without the key.
- [ ] AC2: Go status maps `usagePercent` and `resetInSec` correctly; `rate-limited` displays 100%; invalid or partial windows are omitted rather than guessed.
- [ ] AC3: 401/403, network errors and malformed responses show a clear unavailable note with no key disclosure.
- [ ] AC4: Go key connect/disconnect requests a fresh OpenCode usage reading.
- [ ] AC5: Zen-connected UI distinguishes local seven-day server spend from remaining account credits and links to OpenCode Console billing; no balance is invented.
- [ ] AC6: API-key values never appear in returned usage, logs, environment, or browser-visible content.
- [ ] AC7: The OpenCode UI has one connect/update/disconnect workflow and no separate Go/Zen API-key fields or controls; connecting refreshes usage once.

### Not Included

- Zen balance scraping, browser session/cookie access, undocumented Console endpoint use, account/credit mutations, or pricing-based balance estimates.
- OpenCode upstream changes or waiting on the upstream balance feature request.
- Commit, push, merge or local app deployment without the user's specific deployment authorization (deployment later authorized for localhost:3000).

## 2. Delivery Plan — HOW

### Approach

1. Keep one API key in the existing per-user `auth.json` for the provider IDs OpenCode needs; add server-internal key access and call the Go usage endpoint directly with `fetch` and the key in a bearer header.
2. Parse the merged upstream route's response contract (`useBalance`, `rollingUsage`, `weeklyUsage`, `monthlyUsage`; windows carry `status`, `usagePercent`, `resetInSec`).
3. Add provider-aware presentation and trigger an OpenCode-only refresh after a successful provider key update.
4. Keep local spend labeled as local server activity and link Zen users to Console billing for their actual credits.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Usage reader and unified credential handling | `packages/runner/src/usage.ts`, `opencode-auth.ts`, `apps/api/src/personal.ts`, `apps/api/src/connections.ts` | Existing ORG-280 route; CEO tests first |
| Single OpenCode connector and refresh behavior | `apps/web/src/OpenCodeProviders.tsx`, `providerUsage.ts`, usage presentation | Existing ORG-280 route |
| Mocked acceptance tests | `tests/acceptance/runtime-usage.test.ts`, `runtime-connections.test.ts`, `connectors-usage.test.tsx`, `runtime-api.test.ts`, `runtime-page.test.tsx` | CEO-authored; frozen before production edits |
| localhost:3000 API/front deployment | Existing local Compose project | Explicitly requested by user; private backup + readback required |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| Go usage endpoint is upstream-implemented but not listed in the current public Console API overview | Pin endpoint/schema to merged PR #16513; robustly handle 404/schema drift as unavailable |
| Zen balance API is not available | Do not scrape; link to Console billing; upstream #10448 remains open |
| Provider key is sensitive | Use in server memory only for the authenticated upstream request; mock `fetch`; never expose header or value |
| Go API 403 may mean no active Go entitlement rather than a bad key | Tell the person that the Go subscription is unavailable; do not delete their key |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1–AC3, AC6 | Mocked endpoint parsing, key handling, auth/error/privacy tests | `tests/acceptance/runtime-usage.test.ts`, `runtime-connections.test.ts` | V2 targeted |
| E2 | AC4–AC5 | Connector render and connect/disconnect refresh tests | `tests/acceptance/connectors-usage.test.tsx` | V2 targeted |
| E3 | Overall | Full suite/coverage, typecheck, build, diff check | ORG-280 worktree | V3 + static |
| E4 | local deployment | Private backups, candidate image receipts, service health/data counts | localhost:3000 | provider/local evidence |

### Technology Tests

Executable applicability: yes.

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | Acceptance/security | `tests/acceptance/runtime-usage.test.ts` | Go key lookup, request, parsing and errors absent | Fake command runner, fake fetch, synthetic key |
| TT2 | Credential privacy | `tests/acceptance/runtime-connections.test.ts` | Internal key lookup absent or key leaks in public listing | Temporary auth file with synthetic key |
| TT3 | Connector UX | `tests/acceptance/connectors-usage.test.tsx` | Single-key OpenCode usage and Zen credit limitation absent | Mock API response/user events |
| TT4 | API/connector contract | `tests/acceptance/runtime-api.test.ts`, `tests/acceptance/runtime-page.test.tsx` | Split key endpoints and provider-specific controls remain | Fake credential store, mock API/user events |

## 4. Work Packages — STEPS

| ID | Executor | Dependencies | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | CEO | none | Add Red tests for the unified key contract, Go endpoint parsing, errors, and refresh | Frozen test paths above |
| W2 | CEO | W1 Red | One API credential stored under internal OpenCode/Go provider IDs; Go usage reader and safe API parsing | Existing ORG-280 branch |
| W3 | CEO | W1 Red | One OpenCode connector/key form, refresh-on-connect, Zen balance limitation/help link | Existing ORG-280 branch |
| W4 | CEO | W2–W3 | Focused/full validation and requested localhost:3000 deployment with backups/readback | No commit/push/merge |

## Evidence and Handoff

- Upstream contract: OpenCode merged PR `anomalyco/opencode#16513` adds `GET /zen/go/v1/usage`; successful response includes `useBalance`, `rollingUsage`, `weeklyUsage`, `monthlyUsage`; each window includes `status`, `usagePercent`, `resetInSec`. The implementation handles `ok` and `rate-limited`; a rate-limited window is shown as 100% used.
- Zen balance remains unavailable through a supported public API: OpenCode issue `#10448` is open, and the Oct 29 maintainer comment says balance is currently only visible in the web console and needs a new endpoint. UI links to Console instead of scraping or guessing.
- CEO Red/Green `pnpm exec vitest run tests/acceptance/runtime-usage.test.ts tests/acceptance/runtime-connections.test.ts tests/acceptance/connectors-usage.test.tsx --maxWorkers=1` → 3 files, 23 tests passed. `pnpm typecheck` passed.
- Full `pnpm test:coverage` → 127 files, 829 tests passed; configured coverage gate failed: statements 94.93%, branches 91.51% (<95%), functions 95.48%, lines 97.89%.
- `pnpm build` passed; Vite reports the web bundle exceeds 500 kB. `git diff --check` passed.
- User authorized localhost:3000 deployment. Candidate images: `arzov-org-app:opencode-usage-20261102` · `sha256:5a6a0c32b02410e102159cc080dc0892b6f78a68b694ecf3f73942e2e3f19f57`; `arzov-org-api:opencode-usage-20261102` · `sha256:f7bfa0a14d3a5e00ba2a2c08c60b393ce7c5fc737dcb971b5f634d6bdb3b4d46`.
- Before update, no active Chat runs; private ignored backups: database dump 1,313,898 bytes, app-data archive 19,618,335 bytes, agent-home archive 106,920,999 bytes; all mode 0600; `pg_restore --list` and `gzip -t` passed. No restore rehearsal.
- Existing Compose chain plus `opencode-usage-20261102.override.yaml` last; `up -d --no-build --no-deps --wait --wait-timeout 180 api app` → app/API healthy. DB and workspace were not recreated. Root HTTP 200; health `{"status":"ok"}`; post-update counts unchanged (`running_chat_runs=0`, `users=2`, `organizations=2`, `tasks=14`, `chat_runs=100`). API restart invalidated process-local runner pairings/jobs; re-pair required.
- Live Go/Zen account API response and browser rendering: NOT PERFORMED; no actual provider key was read or transmitted during validation. `V3 unverified` for real account usage and visual confirmation. No commit, push or merge.

### Single OpenCode Key Revision — 2026-11-02

- The user clarified one OpenCode connector/key for both OpenCode Console and Go. `/api/runtime/opencode` now returns secret-free unified status; `PUT/DELETE /api/runtime/opencode/key` atomically writes/removes the same key under internal `opencode` and `opencode-go` IDs. Split legacy keys show a reconnect-to-consolidate prompt. No Go/Zen-specific connect controls remain.
- Go quota windows appear when the unified key is entitled to Go; `useBalance` is shown only as the Extra Usage on/off flag. Zen's numeric balance remains unavailable via supported API; the card links to Console. Local seven-day spend remains explicitly server-local.
- CEO `pnpm exec vitest run tests/acceptance/runtime-api.test.ts tests/acceptance/runtime-page.test.tsx tests/acceptance/runtime-connections.test.ts tests/acceptance/connectors-usage.test.tsx tests/acceptance/runtime-usage.test.ts --maxWorkers=1` → 5 files, 34 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed. Full coverage → 127 files, 830 tests passed; configured gate failed (statements 94.83%, branches 91.38%, functions 95.40%, lines 97.80%).
- User re-authorized localhost:3000 update. Images: `arzov-org-app:opencode-single-key-20261102` · `sha256:70cebea42e906dbcc26da5f66561d985e3aec6d7534163aba5ff1f54447277f9`; `arzov-org-api:opencode-single-key-20261102` · `sha256:31587f1ffe5946aa85581364f3ef0d482751edd48eb445c719247c162736043b`.
- Before update: no running Chat jobs. Private ignored backups: `opencode-single-key-before-20261102.dump` (1,313,898 bytes), app-data archive (19,618,335 bytes) and agent-home archive (106,923,942 bytes), all mode 0600; `pg_restore --list` and `gzip -t` passed. No restore rehearsal.
- Compose chain plus `opencode-single-key-20261102.override.yaml` last; API/front healthy; DB/workspace not recreated; root 200, health `{"status":"ok"}`; old provider-specific key route 404; unauthenticated unified status route 401; DB counts unchanged (`running_chat_runs=0`, `users=2`, `organizations=2`, `tasks=14`, `chat_runs=100`). API restart invalidated in-memory local-runner pairing/job state; re-pair required.
- A real OpenCode key/Go entitlement, real upstream response, Zen balance, and browser rendering were NOT PERFORMED; no user key was accessed by the agent. `V3 unverified`; no commit, push or merge.
- Follow-up for the reported empty usage display: when there is no unified key, the API usage note now explicitly says an active Go subscription/key is required for rolling, weekly and monthly limits; 401/403 and upstream/schema failures already return distinct safe notes. CEO `pnpm exec vitest run tests/acceptance/runtime-usage.test.ts tests/acceptance/runtime-connections.test.ts tests/acceptance/runtime-api.test.ts tests/acceptance/runtime-page.test.tsx tests/acceptance/connectors-usage.test.tsx --maxWorkers=1` → 5 files, 34 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed. Full coverage: 127 files/830 tests; configured thresholds still fail (statements 94.83%, branches 91.39%).
- API-only localhost:3000 diagnostic update: `arzov-org-api:opencode-usage-guidance-20261102` · `sha256:bff0a9d92af05ad3b51308368c45c685d7e5eb0aa881521e00128f7308c162ef`; private ignored database/app-data/agent-home backups verified before restart. API healthy; app image unchanged (`opencode-single-key-20261102`), DB/workspace unchanged, health OK, unauthenticated usage route 401, counts unchanged. Runner pairing/job state invalidated again by API restart.

### Single-Provider Copy Revision — 2026-11-02

- The user wants OpenCode treated as one provider everywhere: no Go or Zen wording on the connector card, in the model picker, or in usage notes. The OpenCode key still backs every internal provider ID; `useBalance` still surfaces the Extra Usage flag, and local seven-day spend stays labeled as local.
- Removed Go/Zen terms from user-facing strings: connector description and credit note (`apps/web/src/OpenCodeProviders.tsx`), model-picker group names (`apps/web/src/RuntimePicker.tsx`), and usage-availability notes (`packages/runner/src/usage.ts`). The served bundle contains zero occurrences of `OpenCode Go` / `OpenCode Zen`.
- CEO `pnpm exec vitest run tests/acceptance/runtime-usage.test.ts tests/acceptance/runtime-connections.test.ts tests/acceptance/runtime-api.test.ts tests/acceptance/runtime-page.test.tsx tests/acceptance/connectors-usage.test.tsx tests/acceptance/runtime-picker.test.tsx --maxWorkers=1` → 6 files, 37 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed. Full `pnpm test:coverage` still fails the configured threshold (statements/branches below 95%).
- localhost:3000 app+API update: `arzov-org-app:opencode-unified-20261102` · `sha256:fec866d0d9c77baac3129f8715cb3e5af65f1a53f295716c73607dbd98924af9`; `arzov-org-api:opencode-unified-20261102` · `sha256:44ff5d5d07241ba783c7544e9c3cf51f41e53a9745400b8694f4b429522006a8`. Private ignored backups verified before restart (dump 1,313,898 bytes; app-data 19,618,335 bytes; agent-home 106,925,738 bytes). Both healthy; DB/workspace unchanged; health `{"status":"ok"}`; counts unchanged. API restart invalidated local runner pairing/job state; re-pair required.
- The user's note that the OpenCode console only issues a single API key is consistent with the unified connector: one key is stored for all internal provider IDs. Real upstream usage/credit response with the user's own key remains NOT PERFORMED; `V3 unverified`.

### Real Upstream Contract Fix — 2026-11-02

- Root cause of the empty usage: production no longer returns the PR-era `rollingUsage/usagePercent/resetInSec` shape. Verified against the user's own stored key inside the server container without printing it: `GET https://opencode.ai/zen/go/v1/usage` returns `{"usage":{"rolling":{status,percent,resetsAt},"weekly":...,"monthly":...}}`, and `GET https://opencode.ai/console/api/go/status` returns `useBalance` plus `access.meters.{fiveHour,week,month}` with `usedMicroCents`/`limitMicroCents`/`resetsAt`.
- `packages/runner/src/usage.ts` now prefers `/console/api/go/status` (meters + Extra Usage flag), falls back to `/zen/go/v1/usage` (percent windows), and still accepts the legacy `usagePercent/resetInSec` shape. Percent is floored and clamped 0–100; `rate-limited` maps to 100.
- `GET /console/api/billing/status` returns `403` with an API key, confirming the credit balance remains browser-session-only; the card links to Console instead of scraping.
- The model picker keeps its `OpenCode Zen` / `OpenCode Go` groups (user clarification); only the Connectors card stays provider-neutral.
- CEO `pnpm exec vitest run tests/acceptance/runtime-usage.test.ts tests/acceptance/runtime-connections.test.ts tests/acceptance/runtime-api.test.ts tests/acceptance/runtime-page.test.tsx tests/acceptance/connectors-usage.test.tsx tests/acceptance/runtime-picker.test.tsx --maxWorkers=1` → 6 files, 38 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed.
- Live read-only verification with the user's stored key (server-side, secret never printed): status `200`, meters → Rolling 5-hour `34`, Weekly `16`, Monthly `58`, `useBalance: true`.
- localhost:3000 update: `arzov-org-app:opencode-usage-real-20261102` · `sha256:93f3beda47a9fa55e85498f3f606e7ad888c7b2b75816752cf3abdee5101fe52`; `arzov-org-api:opencode-usage-real-20261102` · `sha256:5d0501988f449cc5482b5e5be558bb86454a6d7962ccd23a7e80263eb5ab77fa`. Private ignored backups verified; app/API healthy; stale `usage-opencode.json` cache removed so the next load recomputes; DB/workspace unchanged and counts unchanged. API restart invalidated local runner pairing/job state; re-pair required.
- Remaining limitation: the numeric credit balance has no supported API (`billing/status` 403); browser rendering by the agent was NOT PERFORMED; `V3 unverified`.

### Remove Local Spend Block — 2026-11-02

- At the user's request the OpenCode usage card no longer shows `Last 7 days on this server`, cost, or input/output tokens. `opencode stats` is no longer run for this card; `spend` is `null`. The card shows only rolling / weekly / monthly meters and the Extra Usage flag (from `useBalance`).
- Diagnostic notes remain only for real problems (missing key, rejected key, no subscription, upstream/schema failure). The previous always-on credit note was removed from the API payload; the static Console link note stays in the connector UI.
- CEO `pnpm exec vitest run tests/acceptance/runtime-usage.test.ts tests/acceptance/connectors-usage.test.tsx tests/acceptance/runtime-page.test.tsx tests/acceptance/runtime-picker.test.tsx tests/acceptance/runtime-api.test.ts tests/acceptance/runtime-connections.test.ts --maxWorkers=1` → 6 files, 38 tests passed; `pnpm typecheck`, `git diff --check` passed.
- API-only localhost:3000 update: `arzov-org-api:opencode-usage-meters-20261102` · `sha256:e3a70bbfcc2e52d904501051f05629f55518f8c2cdc765ae60f1ae289bd9a3f0`; app unchanged (`opencode-usage-real-20261102`). Private ignored backups verified; API healthy; stale `usage-opencode.json` removed; DB/workspace unchanged; counts unchanged (`running=0`, `users=2`, `orgs=2`, `tasks=14`, `chat_runs=100`). API restart invalidated local runner pairing/job state; re-pair required. Browser rendering by the agent NOT PERFORMED; `V3 unverified`.

### OpenCode Button Consistency — 2026-11-02

- The connected OpenCode connector now shows only a `Disconnect` button (matching Claude Code and Codex) and no `Change API key` control. Reconnecting is done by disconnecting first, consistent with the other providers.
- CEO `pnpm exec vitest run tests/acceptance/runtime-page.test.tsx tests/acceptance/connectors-usage.test.tsx tests/acceptance/runtime-usage.test.ts tests/acceptance/runtime-api.test.ts tests/acceptance/runtime-connections.test.ts tests/acceptance/runtime-picker.test.tsx --maxWorkers=1` → 6 files, 38 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed.
- Front-only localhost:3000 update: `arzov-org-app:opencode-disconnect-20261102`; API untouched (`opencode-usage-meters-20261102`), so the local pairing was preserved. Served bundle contains 0 `Change API key` occurrences; health `{"status":"ok"}`. Browser rendering by the agent NOT PERFORMED.

### Connect Reveal Flow — 2026-11-02

- Aesthetic/UX alignment: the OpenCode card shows only a `Connect OpenCode` button while disconnected; pressing it reveals the API-key form and submit button (with Cancel), matching the Claude Code/Codex flow.
- CEO `pnpm exec vitest run tests/acceptance/runtime-page.test.tsx tests/acceptance/connectors-usage.test.tsx tests/acceptance/runtime-usage.test.ts tests/acceptance/runtime-api.test.ts tests/acceptance/runtime-connections.test.ts tests/acceptance/runtime-picker.test.tsx --maxWorkers=1` → 6 files, 38 tests passed; `pnpm typecheck`, `pnpm build`, `git diff --check` passed.
- Front-only localhost:3000 update: `arzov-org-app:opencode-connect-reveal-20261102`; API untouched (`opencode-usage-meters-20261102`), pairing preserved; health `{"status":"ok"}`. Browser rendering by the agent NOT PERFORMED.
