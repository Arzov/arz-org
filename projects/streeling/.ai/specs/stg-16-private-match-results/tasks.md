# Tasks — Private match result reporting and validation

Slug: `stg-16-private-match-results` · Central: `Arzov/arz-org#16` · Validation level: **V3** (all tasks)

> See `plan.md` for the structural investigation (new `MatchResult` aggregate, one document per `matchId`, vs. bolting result state onto `Match` — rejected) and the closure/one-shot-prompt/privacy-masking mechanisms — none of that is repeated here. **R7 (no corrections) is enforced structurally**: `MatchResult.applyReport` throws once `state` is terminal (`CONCORDANT_VALIDATED` or `DISCREPANT_UNRESOLVED`) — there is no correction task anywhere below, by design.

Legend: `[BE]` = repo `stg-api`, branch `feat/stg-16-private-match-results` (base/target `dev`); `[FE]` = repo `stg-app`, branch `feat/stg-16-private-match-results` (base/target `dev`). Paths are relative to each repo's root.

## BE — `stg-api`

### T1 — CREATE `src/main/kotlin/com/arzov/streeling/core/match/vo/MatchResultState.kt`
`enum class MatchResultState { NOT_REPORTED, PARTIALLY_REPORTED, CONCORDANT_VALIDATED, DISCREPANT_UNRESOLVED }` with `operator fun invoke(): String = name`, mirroring `MatchStatus.kt`'s shape.
Depends on: none.

### T2 — CREATE `src/main/kotlin/com/arzov/streeling/core/match/matchResultEligibility.kt`
`fun Match.isClosedForResultReporting(now: Instant = Instant.now()): Boolean = status == RequestStatus.ACCEPTED && schedule != null && now >= schedule!!.invoke().plus(1, ChronoUnit.HOURS)` (R4 closure rule — "Uber-style", `schedule + 1h`). Pure extension function, no side effects, reused by T8 (submission guard) and T10 (pending-prompt query).
**Refined 2026-07-28 (direct CEO decision on the modal-trigger scope):** also add `fun Match.isWithinResultPromptWindow(now: Instant = Instant.now()): Boolean = isClosedForResultReporting(now) && now < schedule!!.invoke().plus(25, ChronoUnit.HOURS)` — closed (`+1h`) **and** still less than 24h past that closure (`schedule + 1h + 24h = schedule + 25h`). This second predicate gates only the modal's freshness window (T10); it never gates `ReportMatchResultService` (T8), which keeps using `isClosedForResultReporting` alone per R4's "no separate reporting deadline."
Depends on: none.

### T3 — CREATE `src/main/kotlin/com/arzov/streeling/core/match/exception/MatchResultExceptions.kt`
`MatchResultAlreadyFinalizedException` (R7 — thrown by `applyReport` once terminal), `MatchNotClosedForResultException` (R4 — submission attempted before closure or on a match with no `schedule`), `MatchResultNotFoundException` (R5 read of a match with no `MatchResult` document yet — treated as `NOT_REPORTED`, not a 404, at the service layer; this exception is for internal defensive use only if ever needed). Mirror the existing per-entity exception file convention (`core/team/exception/*`).
Depends on: none.

### T4 — CREATE `src/main/kotlin/com/arzov/streeling/core/match/MatchResult.kt`
The aggregate (see `plan.md` "Domain shape" for the exact fields): `MatchResult(matchId, state = NOT_REPORTED, localReport: TeamReport? = null, visitReport: TeamReport? = null, localPromptedAt: Instant? = null, visitPromptedAt: Instant? = null, auditTrail: MutableList<AuditEntry> = mutableListOf())`. Nested `data class TeamReport(localScore: Int, visitScore: Int, reportedBy: Id, reportedAt: Instant)` and `data class AuditEntry(actorId: Id, action: String, at: Instant, beforeState: MatchResultState, afterState: MatchResultState)`. Method `fun applyReport(teamId: Id, match: Match, report: TeamReport, actorId: Id)`: throws `MatchResultAlreadyFinalizedException` (T3) if `state` is already `CONCORDANT_VALIDATED` or `DISCREPANT_UNRESOLVED` (R7 terminal guard); otherwise assigns `localReport`/`visitReport` by comparing `teamId` to `match.localId`/`match.visitId` (overwrite in place — R6 idempotency, no second record possible by construction); recomputes `state` (`PARTIALLY_REPORTED` if either report still null, else tuple-equality of `(localScore, visitScore)` between both reports → `CONCORDANT_VALIDATED` else `DISCREPANT_UNRESOLVED` — R2/R3); appends an `AuditEntry` with before/after state (R8).
Depends on: T1, T3.

### T5 — CREATE `src/main/kotlin/com/arzov/streeling/core/match/port/MatchResultRepository.kt`
Interface: `suspend fun findByMatchId(matchId: Id): MatchResult?`, `suspend fun upsert(matchResult: MatchResult)` (atomic full-document replace keyed by `matchId`, single-document Mongo write — plan.md's concurrency guard), `suspend fun findLastResultPromptCandidate(teamIds: List<Id>, now: Instant): Match?` (R4 detection query, **refined 2026-07-28**: returns the single most-recently-closed, still-within-24h, unreported/unprompted match for the caller's teams — `null` when none qualifies, including when the last match exists but aged past the 24h window; no list, no fallback to an older match), `suspend fun markPrompted(matchId: Id, teamId: Id, promptedAt: Instant)` (targeted single-field update on whichever side's `promptedAt`).
Depends on: T4.

### T6 — CREATE `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultDocument.kt`
`@Serializable data class MatchResultDocument(@SerialName("_id") val id: String, val state: String = MatchResultState.NOT_REPORTED.name, val localReport: TeamReportDocument? = null, val visitReport: TeamReportDocument? = null, val localPromptedAt: Instant? = null, val visitPromptedAt: Instant? = null, val auditTrail: List<AuditEntryDocument> = emptyList())` with nested `TeamReportDocument`/`AuditEntryDocument` (mirrors `MatchDocument`'s serializer usage — `BsonInstantSerializer`, `BsonFlexibleIdSerializer` for `_id`). Companion `fromDomain(matchResult: MatchResult): MatchResultDocument` and instance `fun toDomain(): MatchResult`. `_id` is the `matchId` string directly — one document per match, no separate id generation. **No TTL index or expiry field anywhere in this document** (R8 — deliberate exception to the codebase's shared-TTL sub-entity pattern; comment this explicitly in the file).
Depends on: T4, T1.

### T7 — CREATE `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultRepositoryMongo.kt`
Implements T5's port. `findByMatchId`: `findOneById(matchId)` → `toDomain()` or `null`. `upsert`: `replaceOne(Filters.eq("_id", matchId), doc, ReplaceOptions().upsert(true))` — single atomic document write (plan.md's concurrency guard, no app-level lock). `findLastResultPromptCandidate(teamIds, now)` (**refined 2026-07-28** — was `findEligibleForResultPrompt(...): List<Match>`, now returns `Match?`): aggregation pipeline on the `matches` collection — `$match` (`localId`/`visitId` `$in teamIds`, `status = "ACCEPTED"`, `schedule + 1h <= now` **and** `schedule + 25h > now` — closed and still inside the 24h prompt window, T2's `isWithinResultPromptWindow`) → `$lookup` into `match_results` on `localId: "matchId"` → project the minimal fields, then in application code (not a further pipeline stage, to keep the aggregation simple) filter out the candidate when the caller's side (local or visit, whichever of the match's two teams is in `teamIds`) already has a non-null `promptedAt` or a non-null report in the looked-up `MatchResultDocument` → **`$sort` `schedule` descending, `$limit 1`**, return the single result or `null` (Performance Patterns: `$match` → `$lookup` → project shape, here capped to one document — no fallback to an older match once the most recent one is filtered out). `markPrompted(matchId, teamId, promptedAt)`: targeted `updateOne` on `_id = matchId`, `$set` on `localPromptedAt` or `visitPromptedAt` depending on which side `teamId` is (resolve via a lookup at the caller — `MarkResultPromptedService`, T11 — passes the resolved side, not raw `teamId`, to avoid this repository needing `Match` access; **decide the exact signature at implementation time to avoid a repository-to-repository dependency**, mirroring how `TeamRepositoryMongo`'s targeted updates never reach into another entity's collection).
Depends on: T5, T6.

### T8 — CREATE `src/main/kotlin/com/arzov/streeling/app/match/ReportMatchResultService.kt`
`data class Input(val callerId: Id, val matchId: Id, val localScore: Int, val visitScore: Int)`. `suspend fun execute(input: Input): MatchResult`: `matchRepository.findById(matchId) ?: throw MatchNotFoundException()`; resolve the caller's team — `teamRepository.findById(match.localId)`/`findById(match.visitId)`, whichever has `isCaptain(callerId) == true` (R1 — **never** `isCaptainOrAdmin`); if neither, throw `NotAuthorizedException()` (AC1); if `!match.isClosedForResultReporting()` (T2), throw `MatchNotClosedForResultException()` (AC6); load or initialize `MatchResult` (`matchResultRepository.findByMatchId(matchId) ?: MatchResult(matchId)`); call `applyReport(callerTeam.id, match, TeamReport(localScore, visitScore, callerId, Instant.now()), callerId)` (T4 — throws `MatchResultAlreadyFinalizedException` per R7 if already terminal, propagates as-is); `matchResultRepository.upsert(result)`; return it.
Depends on: T4, T5, T2, T3.

### T9 — CREATE `src/main/kotlin/com/arzov/streeling/app/match/GetMatchResultService.kt`
`suspend fun execute(callerId: Id, matchId: Id): MatchResultView` (a new response-shaping type, not the raw domain `MatchResult` — see T13 for the actual DTO; this service returns whatever intermediate shape `MatchRoutes` needs to build it). Loads `match` and `matchResult` (treat missing `matchResult` as `state = NOT_REPORTED`, no exception); if `state` is `NOT_REPORTED` or `PARTIALLY_REPORTED` (R5): return the caller's own report (if `callerId` is a captain of either side) plus a coarse status (`not-yet-reported` / `awaiting-other-side` / — never the counterpart's raw scores, for **any** caller, captain or not — AC3); if `state` is `CONCORDANT_VALIDATED` or `DISCREPANT_UNRESOLVED`: return both raw reports to **any** caller (R5's public-in-terminal-state rule, no additional gating).
Depends on: T4, T5.

### T10 — CREATE `src/main/kotlin/com/arzov/streeling/app/match/GetPendingResultPromptsService.kt`
`suspend fun execute(callerId: Id, teamIds: List<Id>): Match?` (**refined 2026-07-28** — was `List<Match>`): `matchResultRepository.findLastResultPromptCandidate(teamIds, Instant.now())` (T5/T7 — R4 detection query, refined to the single-last-match/24h-window rule, AC6/AC7). Thin pass-through — the filtering, ordering, and single-result capping logic lives in the repository (T7) per the Performance Patterns `$lookup`-over-N+1 rule; this service exists only to keep the route handler's authorization/DI shape consistent with every other `app/match/*Service` in this codebase.
Depends on: T5.

### T11 — CREATE `src/main/kotlin/com/arzov/streeling/app/match/MarkResultPromptedService.kt`
`data class Input(val callerId: Id, val matchId: Id)`. `suspend fun execute(input: Input)`: `matchRepository.findById(matchId) ?: throw MatchNotFoundException()`; resolve which of local/visit team `callerId` is `isCaptain` of (R1 — same authorization boundary as T8; reject with `NotAuthorizedException()` if neither); `matchResultRepository.markPrompted(matchId, callerTeam.id, Instant.now())` (T5/T7 — R4 one-shot marker, AC7).
Depends on: T4, T5, T2.

### T12 — MODIFY `src/main/kotlin/com/arzov/streeling/core/shared/dto/ErrorCode.kt`
Add to a new `// ─── Match Result ───` block: `MATCH_RESULT_ALREADY_FINALIZED` (R7, 409), `MATCH_NOT_CLOSED_FOR_RESULT` (R4, 409 or 422), `MATCH_RESULT_NOT_AUTHORIZED` (R1 — or reuse the existing generic `NotAuthorizedException`/its code if `MatchRoutes` already has a shared 403 mapping; confirm existing convention at implementation time before adding a duplicate code).
Depends on: none.

### T13 — MODIFY `src/main/kotlin/com/arzov/streeling/ui/match/web/MatchDtos.kt`
Add `ReportMatchResultRequest(val matchId: String, val localScore: Int, val visitScore: Int)`, `MatchResultResponse(val matchId: String, val state: String, val ownReport: TeamReportResponse?, val counterpartReport: TeamReportResponse?)` (R5 — `counterpartReport` is `null` whenever the caller isn't entitled to see it, per T9's masking rule; **never** omit the field vs. null it, so the FE has one shape to parse either way), `TeamReportResponse(val localScore: Int, val visitScore: Int, val reportedBy: String, val reportedAt: Long)`, `PendingResultPromptResponse(val matchId: String, val opponentTeamName: String, val schedule: Long?)` (**refined 2026-07-28**: the `GET /match/pending-result-prompts` route now returns this type as a single **nullable** body — `PendingResultPromptResponse?` — not a `List<...>`, per the R4 modal-trigger scope refinement; the DTO's own field shape is unchanged), `MarkResultPromptedRequest(val matchId: String)`.
Depends on: none.

### T14 — MODIFY `src/main/kotlin/com/arzov/streeling/ui/match/web/MatchRoutes.kt`
Add four routes inside the existing `authenticate { route("/match") { ... } }` block (mirror the existing `put`/`post`/`get` handler shape, JWT principal resolution exactly like `/accept`/`/vote` already do):
1. `post("/report-result")` → `ReportMatchResultService.execute(...)` (T8) → `200 OK` with `MatchResultResponse`; catch `MatchNotFoundException` → `404`, `NotAuthorizedException` → `403`, `MatchNotClosedForResultException` → `409`/`422` (T12's code), `MatchResultAlreadyFinalizedException` → `409` (T12's code).
2. `get("/result/{matchId}")` → `GetMatchResultService.execute(...)` (T9) → `200 OK` with `MatchResultResponse`.
3. `get("/pending-result-prompts")` → resolve caller's `teamIds` the same way `GetMyMatchRequestsService`'s existing call site already does (confirm exact pattern at implementation time — likely from the caller's `User`/team-membership lookup) → `GetPendingResultPromptsService.execute(...)` (T10) → `200 OK` with `PendingResultPromptResponse?` (**refined 2026-07-28**: nullable single object, not `List<...>` — `null`/empty body when no candidate qualifies).
4. `post("/mark-result-prompted")` → `MarkResultPromptedService.execute(...)` (T11) → `200 OK`; catch `NotAuthorizedException` → `403`.
Depends on: T8, T9, T10, T11, T13.

### T15 — MODIFY `src/main/kotlin/com/arzov/streeling/ui/shared/web/RoutingPlugin.kt`
Instantiate `val matchResultRepository = MatchResultRepositoryMongo(database)` (or the existing DB-handle pattern this file already uses for `MatchRepositoryMongo`), then `val reportMatchResultService = ReportMatchResultService(matchRepository, teamRepository, matchResultRepository)`, `val getMatchResultService = GetMatchResultService(matchRepository, matchResultRepository)`, `val getPendingResultPromptsService = GetPendingResultPromptsService(matchResultRepository)`, `val markResultPromptedService = MarkResultPromptedService(matchRepository, matchResultRepository)` — pass all four into the `matchRoutes(...)` call (T14).
Depends on: T7, T8, T9, T10, T11, T14.

### T16 — CREATE `src/test/kotlin/com/arzov/streeling/core/match/MatchResultTest.kt`
Pure domain coverage on `applyReport` (T4): first report on either side → `PARTIALLY_REPORTED`; second report with matching `(localScore, visitScore)` → `CONCORDANT_VALIDATED`; second report with a mismatch → `DISCREPANT_UNRESOLVED`; resubmission by the same side before the other side reports overwrites in place, still `PARTIALLY_REPORTED`, no duplicate report (R6 at the domain level); calling `applyReport` again once `CONCORDANT_VALIDATED` or `DISCREPANT_UNRESOLVED` throws `MatchResultAlreadyFinalizedException` (R7 — AC8); every call appends exactly one `AuditEntry` with correct `beforeState`/`afterState` (R8/AC5).
Depends on: T4.

### T17 — CREATE `src/test/kotlin/com/arzov/streeling/core/match/MatchResultEligibilityTest.kt`
`isClosedForResultReporting()` (T2): `true` when `ACCEPTED` + `schedule + 1h <= now`; `false` when `status = PENDING` regardless of schedule; `false` when `schedule == null`; `false` when `now` is before `schedule + 1h` (boundary case just under the hour); `true` exactly at the `+1h` boundary (AC6).
**Refined 2026-07-28 — add `isWithinResultPromptWindow()` coverage (T2):** `true` just after closure (e.g. `schedule + 1h + 1m`); `true` exactly at the `schedule + 25h` boundary is **false** (strictly `<`, not `<=` — matches T2's `now < schedule + 25h`); `false` once `now >= schedule + 25h` (more than 24h since closure); `false` when the match isn't even closed yet (`isClosedForResultReporting` is `false`), regardless of how the 24h math alone would evaluate — the window predicate always requires closure first (AC7).
Depends on: T2.

### T18 — CREATE `src/test/kotlin/com/arzov/streeling/app/match/ReportMatchResultServiceTest.kt`
AC1: a captain of the local or visit team can submit; a plain (non-captain) member of a participating team is rejected (`NotAuthorizedException`); a captain of a non-participating team is rejected; an admin who is not captain is rejected (confirms R1's "no admin backup," not just "captain works"). AC6: submission before `match.isClosedForResultReporting()` is rejected (`MatchNotClosedForResultException`). R6/AC4: two submissions from the same captain before the other side reports overwrite, not duplicate — assert `matchResultRepository.upsert` was called with a `MatchResult` still `PARTIALLY_REPORTED` and only one `TeamReport` on that side (no growing list). AC2: matching second-side submission transitions to `CONCORDANT_VALIDATED`; mismatched to `DISCREPANT_UNRESOLVED`. AC8/R7: a third submission attempt after either terminal state throws `MatchResultAlreadyFinalizedException`.
Depends on: T8.

### T19 — CREATE `src/test/kotlin/com/arzov/streeling/app/match/GetMatchResultServiceTest.kt`
AC3: while `NOT_REPORTED`/`PARTIALLY_REPORTED`, a captain sees their own report (if submitted) and never the counterpart's; a non-captain/non-participant sees the same masked view (never the counterpart's raw score either); while `CONCORDANT_VALIDATED` or `DISCREPANT_UNRESOLVED`, both reports are visible to a captain, a non-captain team member, and a caller unrelated to either team — same response shape for everyone once terminal.
Depends on: T9.

### T20 — CREATE `src/test/kotlin/com/arzov/streeling/app/match/GetPendingResultPromptsServiceTest.kt`
AC6/AC7 via a fake `MatchResultRepository` (**refined 2026-07-28** — service now returns `Match?`, not `List<Match>`): returns the caller's single last-played match when it's closed per `isClosedForResultReporting`, still within the 24h prompt window (`isWithinResultPromptWindow`), and unprompted/unreported on the caller's side, for the caller's `teamIds`; returns `null` when the caller's side already has a non-null `promptedAt`; returns `null` when the caller's side already has a non-null report (already reported via `MatchDetailScreen`'s standing action, not the modal); returns `null` for a not-yet-closed match; returns the match when closed but only the *other* side's report/prompted state is populated (own side still eligible); **returns `null`, with no fallback to an older match, when the caller's actual last-played match closed 24h or more ago** — even if that same match would otherwise have qualified (this is the refined rule's key new behavior, distinct from the old "return everything eligible" list shape); includes a boundary case at exactly `schedule + 25h` (must be `null`, matching T17's strict `<`).
Depends on: T10.

### T21 — CREATE `src/test/kotlin/com/arzov/streeling/app/match/MarkResultPromptedServiceTest.kt`
AC7: sets `localPromptedAt` when the caller is captain of the local team, `visitPromptedAt` when captain of the visit team; rejects a non-captain caller (`NotAuthorizedException`, same R1 boundary as T18); `MatchNotFoundException` path for an unknown `matchId`.
Depends on: T11.

### T22 — CREATE `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultDocumentTest.kt`
`fromDomain`/`toDomain` round-trip for a `MatchResult` with both reports populated, one report populated, and neither (defaults); the `auditTrail` list round-trips in order with all fields intact (R8); confirms no TTL-related field/index helper exists on this document (R8 exception — a simple structural assertion, e.g. no `expireAt`/TTL field present on `MatchResultDocument`, guarding against a future accidental copy-paste from a TTL-bearing document).
Depends on: T6.

## FE — `stg-app`

### T23 — CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/match/vo/MatchResultState.kt`
FE mirror of T1: `enum class MatchResultState { NOT_REPORTED, PARTIALLY_REPORTED, CONCORDANT_VALIDATED, DISCREPANT_UNRESOLVED }`.
Depends on: none.

### T24 — CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/match/MatchResult.kt`
FE mirror shape: `data class MatchResult(val matchId: String, val state: MatchResultState, val ownReport: TeamReport?, val counterpartReport: TeamReport?)` and `data class TeamReport(val localScore: Int, val visitScore: Int, val reportedBy: String, val reportedAt: Long)` — matches BE's `MatchResultResponse` (T13) field-for-field; `counterpartReport` is `null` whenever T9's masking rule hides it (never a separate "forbidden" signal the FE has to branch on).
Depends on: T23.

### T25 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/port/MatchRepository.kt`
Add `suspend fun reportMatchResult(token: String, matchId: String, localScore: Int, visitScore: Int): Result<MatchResult>`, `suspend fun getMatchResult(token: String, matchId: String): Result<MatchResult>`, `suspend fun getPendingResultPrompts(token: String): Result<PendingResultPrompt?>` (**refined 2026-07-28** — was `Result<List<PendingResultPrompt>>`; new small `PendingResultPrompt(matchId, opponentTeamName, schedule)` type alongside, now returned singly/nullable per the R4 modal-trigger scope), `suspend fun markResultPrompted(token: String, matchId: String): Result<Unit>`.
Depends on: T24.

### T26 — CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/ReportMatchResultService.kt`
Shape of `TransferCaptainService.kt` (FE, from `#14`): `class ReportMatchResultService(private val matchRepo: MatchRepository) { data class Input(val token: String, val matchId: String, val localScore: Int, val visitScore: Int); suspend fun execute(input: Input): MatchResult = matchRepo.reportMatchResult(input.token, input.matchId, input.localScore, input.visitScore).getOrThrow() }`.
Depends on: T25.

### T27 — CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/GetMatchResultService.kt`
Same thin shape: `execute(token, matchId): MatchResult = matchRepo.getMatchResult(token, matchId).getOrThrow()`.
Depends on: T25.

### T28 — CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/GetPendingResultPromptsService.kt`
Same thin shape (**refined 2026-07-28**): `execute(token): PendingResultPrompt? = matchRepo.getPendingResultPrompts(token).getOrThrow()`.
Depends on: T25.

### T29 — CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/MarkResultPromptedService.kt`
Same thin shape: `execute(token, matchId): Unit = matchRepo.markResultPrompted(token, matchId).getOrThrow()`.
Depends on: T25.

### T30 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/match/web/MatchWebRepository.kt`
Implement T25's four methods: `reportMatchResult` → `POST /match/report-result`, `bearerAuth(token)`, JSON body `{matchId, localScore, visitScore}`, map response to `MatchResult`; `getMatchResult` → `GET /match/result/{matchId}`; `getPendingResultPrompts` → `GET /match/pending-result-prompts`, map the (possibly `null`) response body to `PendingResultPrompt?` (**refined 2026-07-28** — was a list mapping); `markResultPrompted` → `POST /match/mark-result-prompted`, JSON body `{matchId}`. Private DTOs mirroring T13's BE response shapes, `403`/`409` → the FE's existing `NotAuthorizedException`/generic error mapping (mirror `setRole`/`transferCaptain`'s existing catch shape).
Depends on: T25.

### T31 — CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/components/MatchResultPromptBottomSheet.kt`
New composable using the existing `StgBottomSheet` (`ui/shared/components/StgBottomSheet.kt`): two numeric score inputs (local/visit), submit button calling `ReportMatchResultService.execute(...)` (T26), a dismiss/"later" action that just closes the sheet (the one-shot `promptedAt` marker — T29 — is already set by the caller *before* this sheet is shown, per `plan.md`'s FE trigger design, so dismissal here needs no extra bookkeeping). Reused both from `MainScreen`'s one-shot app-open trigger (T32) and from `MatchDetailScreen`'s standing action (T33) — same composable, two call sites.
Depends on: T24, T26.

### T32 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/shared/screen/MainScreen.kt`
In the existing `LifecycleResumeEffect(Unit)` block (currently only calls `store.loadUser()` on a location-permission check): after `store.loadUser()`, call `GetPendingResultPromptsService.execute(token)` (T28); **refined 2026-07-28** — the result is now `PendingResultPrompt?` (single nullable candidate, not a list), so there is no "pick the oldest" step: if the result is non-null, call `MarkResultPromptedService.execute(token, matchId)` (T29) immediately (so a killed/backgrounded app still counts as "shown," per R4), then show `MatchResultPromptBottomSheet` (T31) for that match via a new `pendingResultPromptMatchId: String?` state variable; if `null`, do nothing. Wire the DI instantiation of the three new FE services (T26/T28/T29) next to the existing `transferCaptainService`-style `remember(...)` block.
Depends on: T28, T29, T31.

### T33 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/screen/MatchDetailScreen.kt`
Add a "Report result" action (button/section), visible only when: the current user is `isCaptain()` (per `#14`'s FE `TeamMember.isCaptain()`) of the local or visit team, the match's BE-supplied closure state indicates it's eligible (fetch via `GetMatchResultService`, T27, on screen load — or thread through the already-loaded `Match` plus a BE-computed `isClosedForResultReporting` flag on the match response if `MatchDtos`/`MatchResponse` gains one; **confirm exact field-vs-fetch approach at implementation time**), and the result isn't already terminal (`state` not `CONCORDANT_VALIDATED`/`DISCREPANT_UNRESOLVED`). Tapping it opens `MatchResultPromptBottomSheet` (T31) — this is the spec's "report later from match history" fallback, since `#17`'s dedicated history screen doesn't exist yet (`plan.md` Risk 3).
Depends on: T24, T27, T31.

### T34 — CREATE `composeApp/src/commonTest/kotlin/com/arzov/streeling/app/match/ReportMatchResultServiceTest.kt`
AC1/AC2 thin pass-through coverage (fake `MatchRepository`, structured like the existing FE `TransferCaptainServiceTest.kt`): `execute()` calls `matchRepo.reportMatchResult` with the exact input values and propagates a repository failure via `getOrThrow()` — authorization/state-machine enforcement is the BE's job (T18 covers it).
Depends on: T26.

### T35 — CREATE `composeApp/src/commonTest/kotlin/com/arzov/streeling/app/match/GetPendingResultPromptsServiceTest.kt`
Same thin pass-through shape for `GetPendingResultPromptsService` (T28, **refined 2026-07-28**): calls `matchRepo.getPendingResultPrompts(token)`, propagates the nullable `PendingResultPrompt?` result/failure unchanged (a `null` value is a valid pass-through result, not an error — asserted explicitly).
Depends on: T28.

## Summary

| # | Repo | Kind | Path |
|---|---|---|---|
| T1 | BE | CREATE | `core/match/vo/MatchResultState.kt` |
| T2 | BE | CREATE | `core/match/matchResultEligibility.kt` |
| T3 | BE | CREATE | `core/match/exception/MatchResultExceptions.kt` |
| T4 | BE | CREATE | `core/match/MatchResult.kt` |
| T5 | BE | CREATE | `core/match/port/MatchResultRepository.kt` |
| T6 | BE | CREATE | `infra/match/mongo/MatchResultDocument.kt` |
| T7 | BE | CREATE | `infra/match/mongo/MatchResultRepositoryMongo.kt` |
| T8 | BE | CREATE | `app/match/ReportMatchResultService.kt` |
| T9 | BE | CREATE | `app/match/GetMatchResultService.kt` |
| T10 | BE | CREATE | `app/match/GetPendingResultPromptsService.kt` |
| T11 | BE | CREATE | `app/match/MarkResultPromptedService.kt` |
| T12 | BE | MODIFY | `core/shared/dto/ErrorCode.kt` |
| T13 | BE | MODIFY | `ui/match/web/MatchDtos.kt` |
| T14 | BE | MODIFY | `ui/match/web/MatchRoutes.kt` |
| T15 | BE | MODIFY | `ui/shared/web/RoutingPlugin.kt` |
| T16 | BE | CREATE | `src/test/.../core/match/MatchResultTest.kt` |
| T17 | BE | CREATE | `src/test/.../core/match/MatchResultEligibilityTest.kt` |
| T18 | BE | CREATE | `src/test/.../app/match/ReportMatchResultServiceTest.kt` |
| T19 | BE | CREATE | `src/test/.../app/match/GetMatchResultServiceTest.kt` |
| T20 | BE | CREATE | `src/test/.../app/match/GetPendingResultPromptsServiceTest.kt` |
| T21 | BE | CREATE | `src/test/.../app/match/MarkResultPromptedServiceTest.kt` |
| T22 | BE | CREATE | `src/test/.../infra/match/mongo/MatchResultDocumentTest.kt` |
| T23 | FE | CREATE | `core/match/vo/MatchResultState.kt` |
| T24 | FE | CREATE | `core/match/MatchResult.kt` |
| T25 | FE | MODIFY | `app/match/port/MatchRepository.kt` |
| T26 | FE | CREATE | `app/match/ReportMatchResultService.kt` |
| T27 | FE | CREATE | `app/match/GetMatchResultService.kt` |
| T28 | FE | CREATE | `app/match/GetPendingResultPromptsService.kt` |
| T29 | FE | CREATE | `app/match/MarkResultPromptedService.kt` |
| T30 | FE | MODIFY | `infra/match/web/MatchWebRepository.kt` |
| T31 | FE | CREATE | `ui/match/components/MatchResultPromptBottomSheet.kt` |
| T32 | FE | MODIFY | `ui/shared/screen/MainScreen.kt` |
| T33 | FE | MODIFY | `ui/match/screen/MatchDetailScreen.kt` |
| T34 | FE | CREATE | `commonTest/.../app/match/ReportMatchResultServiceTest.kt` |
| T35 | FE | CREATE | `commonTest/.../app/match/GetPendingResultPromptsServiceTest.kt` |

35 tasks (22 BE, 13 FE). New domain surface only — no migration/backfill task exists or is needed (`MatchResult` is a brand-new collection, nothing pre-existing to convert, unlike `#14`'s `Team.captainId` backfill).
