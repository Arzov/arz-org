# Plan — Private match result reporting and validation

Slug: `stg-16-private-match-results` · Central: `Arzov/arz-org#16` (child of `#46`) · Status: approved, ready for dispatch

> spec.md's R1/R3/R4/R5/R7/R8 are now human-resolved (CEO `fjbarrientosg`, 2026-07-28). This plan reflects the resolved rules only — no alternative/pending designs are carried here. Investigation was performed by reading `origin/dev` in both `stg-api` and `stg-app` submodules directly (this workspace's checked-out submodule pointers predate `#14`'s merge — confirmed via `git log origin/dev` vs. local `HEAD` in both repos).

## Approach

A new aggregate, `MatchResult`, one document per match, is the sole home for reporting/validation/audit state — it is **not** a field bolted onto `Match`. `Match` itself is untouched by this feature except being read (never written) for its `status`/`schedule`/`localId`/`visitId`.

### Structural investigation: new `MatchResult` aggregate vs. extending `Match`

**Chosen: `core/match/MatchResult.kt` — new aggregate, `1:1` with `Match` via `matchId`, its own Mongo collection `match_results`.**

1. `Match` (`core/match/Match.kt`) models pre-match request/acceptance (`RequestStatus`) and in-match extras (votes, substitutes, colors). Bolting `NOT_REPORTED`/`PARTIALLY_REPORTED`/`CONCORDANT_VALIDATED`/`DISCREPANT_UNRESOLVED` onto it would conflate two different lifecycles (request lifecycle vs. result lifecycle) in one document, and would force every `Match` read (`GetNextMatchesService`, `GetNearMatchesService`, the whole `MatchRoutes.toFullResponse`) to reason about result-privacy masking even when nobody asked for a result. A separate aggregate keeps `Match` reads unaffected and lets result reads apply R5's privacy masking in exactly one place.
2. R8's audit trail (indefinite retention, own array of `{actor, action, at, before, after}` entries) is naturally an **append-only sub-array inside `MatchResult`**, following this codebase's existing "append-only sub-entities as separate write-only collections" performance pattern loosely — except deliberately **without** the shared-TTL half of that pattern (R8 is a stated, human-approved exception: no TTL, ever, on this one entity). Embedding the audit trail inside the same document as the two team reports (rather than a fourth collection) keeps the "one aggregate, one atomic write per report" property R6 (idempotency) needs — see below.
3. **Zero interference with `#14`'s captain work.** `Team.isCaptain(userId)` (confirmed present on `origin/dev`, `core/team/Team.kt`) is consumed read-only; nothing in this feature writes to `Team`.

A per-`Match`-field design was rejected specifically because it would spread result/privacy/audit concerns into every existing `Match` read path for no benefit — the separate-aggregate shape isolates the new surface completely.

### Domain shape

```kotlin
// core/match/MatchResult.kt
data class MatchResult(
    val matchId: Id,
    var state: MatchResultState = MatchResultState.NOT_REPORTED,
    var localReport: TeamReport? = null,
    var visitReport: TeamReport? = null,
    var localPromptedAt: Instant? = null,   // R4 one-shot marker, local captain
    var visitPromptedAt: Instant? = null,   // R4 one-shot marker, visit captain
    val auditTrail: MutableList<AuditEntry> = mutableListOf(), // R8, indefinite, append-only
) {
    data class TeamReport(
        val localScore: Int,
        val visitScore: Int,
        val reportedBy: Id,     // the captain who submitted this side
        val reportedAt: Instant,
    )

    data class AuditEntry(
        val actorId: Id,
        val action: String,     // "SUBMIT_LOCAL" | "SUBMIT_VISIT" | "RESUBMIT_LOCAL" | "RESUBMIT_VISIT"
        val at: Instant,
        val beforeState: MatchResultState,
        val afterState: MatchResultState,
    )
}

// core/match/vo/MatchResultState.kt
enum class MatchResultState { NOT_REPORTED, PARTIALLY_REPORTED, CONCORDANT_VALIDATED, DISCREPANT_UNRESOLVED }
```

`localScore`/`visitScore` are **both** scores from the reporting captain's perspective (not just "their own team's tally") — this is what makes R2's "if the two submitted scores match exactly" a direct tuple-equality check (`local.localScore == visit.localScore && local.visitScore == visit.visitScore`) rather than an ambiguous asymmetric comparison.

### State transitions (R3) — pure domain method, single source of truth

```kotlin
fun applyReport(teamId: Id, match: Match, report: TeamReport, actorId: Id) {
    require(state == MatchResultState.NOT_REPORTED || state == MatchResultState.PARTIALLY_REPORTED) {
        // R3/R7: both terminal states reject any further write — no corrections, ever.
        throw MatchResultAlreadyFinalizedException()
    }
    val before = state
    if (teamId == match.localId) localReport = report else visitReport = report
    state = when {
        localReport == null || visitReport == null -> MatchResultState.PARTIALLY_REPORTED
        localReport!!.localScore == visitReport!!.localScore &&
            localReport!!.visitScore == visitReport!!.visitScore -> MatchResultState.CONCORDANT_VALIDATED
        else -> MatchResultState.DISCREPANT_UNRESOLVED
    }
    auditTrail.add(AuditEntry(actorId, actionFor(teamId, before), Instant.now(), before, state))
}
```

This single method is called by `ReportMatchResultService` (BE) and covered directly by a pure domain test (`MatchResultTest.kt`) — no duplicated transition logic in the Mongo layer, mirroring `#14`'s `resolveCaptainId` single-shared-helper precedent.

### R6 idempotency — upsert keyed by `matchId`, single-writer-per-team via optimistic guard

Not a `(matchId, teamId)`-keyed separate-record upsert (the spec's R6 "illustrative, not binding" sketch) — instead **one document per `matchId`**, and idempotency is enforced by re-running `applyReport` with the same inputs: resubmission by the same captain before the other side reports simply **overwrites that captain's own `TeamReport` in place** (same `teamId` branch, `localReport = report` or `visitReport = report`), never appending a second one — the shape already prevents a second competing record structurally (`TeamReport?` is a single nullable field, not a list). Concurrent double-submission from the same captain is handled by the Mongo repository doing a targeted `findOneAndUpdate` on `_id = matchId` (atomic at the document level — Mongo's own single-document atomicity is the concurrency guard, no application-level lock needed, matching this codebase's existing style of relying on Mongo single-document atomicity rather than distributed locks anywhere else in the codebase).

### R4 — closure rule, on-demand detection, one-shot prompt marker

> **Modal-trigger scope refined 2026-07-28 (direct CEO decision, after this plan's initial approval).** The original design below queried for a *list* of closed-and-unprompted matches and let the FE pick "the oldest" to show one at a time (see the now-superseded "FE trigger design" note further down). The refined rule is narrower and simpler: the modal considers **exactly one candidate — the captain's single most-recently-played (closed) match** — and shows it **only if that match closed less than 24 hours ago**. Past that window, the modal never fires for that match (no fallback to an older match); the match still remains reportable indefinitely from match history. This section reflects the refined design; nothing below carries the superseded list/queue shape forward except where explicitly marked "superseded" for audit purposes.

- **Closure predicate** (pure function, `core/match/matchResultEligibility.kt` or a `Match` extension): `fun Match.isClosedForResultReporting(now: Instant = Instant.now()): Boolean = status == RequestStatus.ACCEPTED && schedule != null && now >= schedule!!.invoke().plus(1, ChronoUnit.HOURS)`. Reused by both the submission-time guard (AC6) and the pending-prompt query (AC7). **Unchanged by the refinement** — this predicate governs reporting eligibility (indefinite), not the modal's 24h display window.
- **New: prompt-window predicate**, same file: `fun Match.isWithinResultPromptWindow(now: Instant = Instant.now()): Boolean = isClosedForResultReporting(now) && now < schedule!!.invoke().plus(25, ChronoUnit.HOURS)` — closed (`+1h`) **and** still within 24h of that closure (`schedule + 1h + 24h = schedule + 25h`). This is the modal's freshness gate; it is never used to gate the submission endpoint itself (R4's "no separate reporting deadline" still holds for `ReportMatchResultService`).
- **Detection is on-demand**, confirmed no scheduler/job precedent exists in `stg-api` (`grep -ri scheduler|quartz|cron` across `origin/dev` returns nothing) — this feature does not introduce one. `GetPendingResultPromptsService` (BE) is called by the FE at app resume.
- **One-shot marker**: `MatchResult.localPromptedAt` / `visitPromptedAt`, set by a dedicated `MarkResultPromptedService` call the FE fires the instant it shows the modal (not after the user finishes reporting) — so a killed app or an ignored/dismissed modal still counts as "shown," never re-firing. `GetPendingResultPromptsService`'s query filters out the candidate match when the caller's side already has a non-null `promptedAt` **or** a non-null report (already reported some other way, e.g. from `MatchDetailScreen`'s standing action — see FE section — should also suppress the modal).
- **Mongo query shape, refined** (Performance Patterns — `$lookup` over N+1): `MatchResultRepositoryMongo` exposes `findLastResultPromptCandidate(teamIds: List<Id>, now: Instant): Match?` — an aggregation pipeline on the `matches` collection: `$match` (`localId`/`visitId` in `teamIds`, `status = ACCEPTED`, `schedule + 1h <= now` **and** `schedule + 25h > now` — i.e. closed and still within the 24h prompt window) → `$lookup` into `match_results` on `_id = matchId` → `$match` (the caller's side's `promptedAt` and report both null) → `$sort` (`schedule` descending, so the *most recent* qualifying match wins if more than one somehow qualifies) → `$limit 1` → project the minimal `MatchRef` the FE needs (matchId, opponent name, schedule). Returns `null`, not an empty list, when no candidate qualifies — including when the captain's actual last match exists but fell outside the 24h window (no fallback to an earlier match). **Superseded shape (kept here for audit only):** the original design had this method return `List<Match>` with no 24h upper bound, relying on the FE to pick one from a potentially multi-match result; that shape is replaced by the single-candidate query above.

### R5 — privacy masking, single read path

`GetMatchResultService.execute(callerId, matchId): MatchResultView` is the **only** BE-side read of a `MatchResult` that reaches any HTTP response. It:
1. Resolves whether `callerId` is `isCaptain` on the local or visit team (or neither/a plain member — plain members and non-participants get the same masked/coarse view as an unreported opposing captain; nobody outside the two captains gets more than "not-yet-reported"/"awaiting-other-side" while the match isn't terminal).
2. If `state` is `NOT_REPORTED` or `PARTIALLY_REPORTED`: returns the caller's own `TeamReport` (if any) plus a coarse status string; **never** the counterpart's raw scores, for **any** caller including a non-captain.
3. If `state` is `CONCORDANT_VALIDATED` or `DISCREPANT_UNRESOLVED`: returns **both** raw reports to **any** caller — R5's public-in-terminal-state rule, with no additional admin/support carve-out (none is built, per spec.md).

### R7 — no corrections, enforced structurally

`applyReport` (above) throws `MatchResultAlreadyFinalizedException` for any call once `state` is `CONCORDANT_VALIDATED` or `DISCREPANT_UNRESOLVED` — this is the **entire** correction-prevention mechanism. No admin override path, no time-boxed grace window, no flag to disable the guard. `ReportMatchResultService` surfaces this as `409 Conflict` with a dedicated `ErrorCode`.

### R8 — audit, indefinite retention, explicit TTL exception

`MatchResult.auditTrail` lives inside the same document as the reports (no separate collection, no TTL index — explicitly the opposite of the `core/shared/` "shared TTL constants" pattern used for other append-only sub-entities). `MatchResultDocument` carries **no TTL index** at the Mongo level (confirmed: no `ensureIndexes()`-style TTL call added for this collection) — flagged here so a future reviewer applying the general TTL pattern by reflex does not "fix" this by mistake.

### Every read/write path touching `MatchResult`

- **`ReportMatchResultService`** (new) — R1 auth (`team.isCaptain(callerId)` on whichever of local/visit team the caller belongs to; the caller's team is derived server-side from `matchId` + `callerId`, never trusted from the request body), R4 closure guard (`match.isClosedForResultReporting()`), R6 idempotent upsert, R7 terminal guard (via `applyReport`), R8 audit append — one service, one atomic Mongo write.
- **`GetMatchResultService`** (new) — R5 masking, described above. Any authenticated user may call it (coarse/masked view unless terminal); unauthenticated calls are rejected the same way every other authenticated route in `MatchRoutes` is.
- **`GetPendingResultPromptsService`** (new; refined 2026-07-28) — R4 detection query, called at app resume with the caller's `teamIds` (same pattern `GetMyMatchRequestsService` already uses — FE supplies `teamIds` it already holds from the loaded user/teams state). Returns `Match?` (a single nullable candidate — the caller's last-played match if it closed less than 24h ago and is unreported/unprompted on the caller's side), not a list, per the refined modal-trigger scope above.
- **`MarkResultPromptedService`** (new) — R4 one-shot marker write, called the instant the FE shows the modal.

### Domain Impact

- **`stg-api` — new:** `core/match/MatchResult.kt`, `core/match/vo/MatchResultState.kt`, `core/match/matchResultEligibility.kt` (the `isClosedForResultReporting()` extension), `core/match/exception/MatchResultExceptions.kt` (`MatchResultAlreadyFinalizedException`, `MatchNotClosedForResultException`, `MatchResultNotFoundException`), `core/match/port/MatchResultRepository.kt`, `infra/match/mongo/MatchResultDocument.kt`, `infra/match/mongo/MatchResultRepositoryMongo.kt`, `app/match/ReportMatchResultService.kt`, `app/match/GetMatchResultService.kt`, `app/match/GetPendingResultPromptsService.kt`, `app/match/MarkResultPromptedService.kt`.
- **`stg-api` — extended:** `core/shared/dto/ErrorCode.kt` (new `MATCH_RESULT_*` codes), `ui/match/web/MatchDtos.kt` (new request/response DTOs), `ui/match/web/MatchRoutes.kt` (four new routes, see below), `ui/shared/web/RoutingPlugin.kt` (DI wiring for the four new services + `MatchResultRepositoryMongo`).
- **`stg-app` — new:** `core/match/MatchResult.kt` (thin mirror: state, own report, counterpart report when visible), `core/match/vo/MatchResultState.kt`, `app/match/ReportMatchResultService.kt`, `app/match/GetMatchResultService.kt`, `app/match/GetPendingResultPromptsService.kt`, `app/match/MarkResultPromptedService.kt`, `ui/match/components/MatchResultPromptBottomSheet.kt` (the reportable UI — score input for both teams, submit button — used both from the one-shot app-open trigger and from `MatchDetailScreen`'s standing entry point).
- **`stg-app` — extended:** `app/match/port/MatchRepository.kt` (four new methods), `infra/match/web/MatchWebRepository.kt` (four new HTTP calls), `ui/shared/screen/MainScreen.kt` (the existing `LifecycleResumeEffect` block gains a call to `GetPendingResultPromptsService`; on a non-null result — the single last-played, closed-<24h, unprompted match, per the refined R4 rule — show `MatchResultPromptBottomSheet` for it and call `MarkResultPromptedService` the instant it's shown; on `null`, do nothing — see FE trigger design below), `ui/match/screen/MatchDetailScreen.kt` (new standing "Report result" action, visible only when `isClosedForResultReporting` and the caller is a captain of a participating team and the match isn't already terminal — this is the "report later from history" fallback the spec requires; `#17`'s dedicated history screen doesn't exist yet, so this reuses the existing match-detail screen rather than inventing scope belonging to `#17`).

**FE trigger design, one match at a time (superseded 2026-07-28 by the R4 modal-trigger refinement above — kept here for audit).** The original design anticipated `GetPendingResultPromptsService` returning more than one eligible match (e.g. the user missed several weekends) and had the FE pick "the oldest pending match" to show one at a time, marking it prompted and relying on the next app resume to surface the next one. **This is now moot**: `GetPendingResultPromptsService` returns at most one candidate — the captain's single last-played match, gated by the 24h freshness window (R4 refinement) — so there is no list to pick from and no client-side "oldest of N" logic to write. The FE simply shows the modal when the response is non-null and does nothing when it is null (including when an older, never-prompted match exists but has aged past 24h — it is never surfaced by this endpoint, only reachable from match history per R4).

### Affected Repos

| Repo | Branch (central: `stg/16-private-match-results`, `Arzov/arz-org`, `main`→`main`) | Base → Target | Changes |
|---|---|---|---|
| `Arzov/arz-org` (central) | `stg/16-private-match-results` | `main` → `main` | Carries `spec.md`, `plan.md`, `tasks.md` |
| `stg-api` | `feat/stg-16-private-match-results` | `dev` → `dev` | `MatchResult` aggregate, 4 services, 4 routes, migration-free (new collection, nothing to backfill), tests |
| `stg-app` | `feat/stg-16-private-match-results` | `dev` → `dev` | `MatchResult` mirror, 4 services, `MatchResultPromptBottomSheet`, `MainScreen`/`MatchDetailScreen` wiring, tests |

Cross-repository code work: two non-closing child PRs (both referencing `Arzov/arz-org#16`) plus the central coordinator PR (`work:final`, closing reference) — same shape as `#14`.

### New Routes (BE)

Following this codebase's `/{entity}/{action-verb}` convention, all under the existing `match` entity:

| Route | Method | Auth | Purpose |
|---|---|---|---|
| `/match/report-result` | `POST` | JWT, caller must be `isCaptain` of a participating team | R1/R2/R6/R7 — submit/overwrite the caller's team's report |
| `/match/result/{matchId}` | `GET` | JWT, any authenticated user | R5 — masked/coarse or full view depending on state and caller |
| `/match/pending-result-prompts` | `GET` | JWT, any authenticated user (query by caller's `teamIds`) | R4 (refined 2026-07-28) — the caller's single last-played, closed match, only if closed <24h ago and unreported/unprompted on the caller's side; `null` body otherwise (no list, no fallback to an older match) |
| `/match/mark-result-prompted` | `POST` | JWT, caller must be `isCaptain` of the target match's team | R4 — one-shot marker write |

### Validation Level

**`V3`** — per spec AC9 (authorization / state-machine / privacy / idempotency / closure / one-time-prompt / audit / terminal-guard all need behavioral proof). `stg-api`: `./gradlew test`. `stg-app`: `./gradlew :composeApp:testDebugUnitTest`. Neither repo has coverage tooling configured (carried-over, unchanged fact from `#13`/`#14`'s plans) — the acceptance bar is a manual criterion → test mapping, not an automated coverage report.

## Risks

1. **`MatchResultAlreadyFinalizedException` as the sole correction-prevention mechanism (R7, accepted, by design).** There is deliberately no override — if a captain fat-fingers a score and both sides happen to (mis)report the same wrong scoreline, `CONCORDANT_VALIDATED` is permanent. This is the explicit, human-approved tradeoff (R7), not an oversight.
2. **One-modal-per-app-open-session scope decision (superseded 2026-07-28).** The original minimal-scope FE call (show one of potentially several pending matches, pick "the oldest") is replaced by the R4 modal-trigger refinement: the query itself now returns at most one candidate (the captain's last-played match), gated by the 24h window, so there is no multi-match scope decision left to make. A queue/badge UX for surfacing several missed matches at once remains a possible future follow-up, but it is now a distinct feature decision, not a leftover open question from this plan.
3. **`#17` doesn't exist yet**, so the "report later" fallback lives in `MatchDetailScreen` instead of a dedicated history surface. When `#17` ships, it will likely want to surface the same action — no conflict, `ReportMatchResultService`/`GetMatchResultService` are the shared contract either screen calls.
4. **No coverage tooling in either repo** (same carried-over fact as `#13`/`#14`).
5. **Matches with `schedule == null` never close under this rule** (R4) — accepted, out of scope; noted so it isn't mistaken for a bug during review.
6. **Concurrency guard relies on Mongo single-document atomicity** (`findOneAndUpdate` on `_id = matchId`), not an explicit application-level lock — consistent with the rest of this codebase's style, called out for review since R6/AC4 explicitly requires proof under concurrent requests.

## Decisions (human-confirmed, 2026-07-28)

- **R1: captain-only, no admin backup** — confirmed, `Team.isCaptainOrAdmin` is never called by this feature.
- **R4: Uber-style `schedule + 1h` closure, on-demand detection at app open (no scheduler), one-shot `promptedAt` marker, no separate reporting deadline** — confirmed, richer than the original spec draft's placeholder; replaces it entirely rather than merely resolving an open question.
- **R5: privacy holds pre-terminal only; `DISCREPANT_UNRESOLVED` is public to everyone, no XP to anyone** — confirmed; this also closes the original draft's separate open question about admin/support visibility (moot — it's public to everyone once discrepant).
- **R7: no corrections, ever, after `CONCORDANT_VALIDATED`** — confirmed; implemented as a structural guard in `MatchResult.applyReport`, not a policy documented-but-unenforced.
- **R8: indefinite retention, no purge job, explicit exception to the codebase's general shared-TTL pattern** — confirmed.
- **R4 modal-trigger scope, refined 2026-07-28 (direct CEO decision, after this plan's initial approval on the same date)** — the report/feedback bottom-sheet modal is scoped down from "a list of pending-result-prompts, FE picks the oldest" to "the captain's single last-played, closed match, shown only if that closure happened less than 24 hours ago; otherwise no modal, and the match simply waits in match history for the captain to act on at their own initiative." This is a genuinely material design/acceptance change to an already-`state:ready` Issue (`#16`), applied directly per the CEO's explicit, same-message decision rather than a separate reopen-and-reapprove cycle — see `#16`'s refinement comment for the auditable rationale. Implemented as: (1) a new `isWithinResultPromptWindow` pure predicate alongside the existing `isClosedForResultReporting`; (2) `findLastResultPromptCandidate`/`GetPendingResultPromptsService` return a single nullable `Match?` instead of a list, sorted-desc-limit-1 in the aggregation pipeline; (3) the now-moot "FE trigger design, one match at a time" client-side "pick the oldest" logic is removed — the endpoint itself never returns more than one candidate.
