# Tasks — Team Rankings

Status: not started — planning gate complete, awaiting explicit CEO work-start authorization · Executor: Developer · Fan-in owner: CTO

Central child: `Arzov/arz-org#20` (initiative `Arzov/arz-org#47`)

Implement only after the paired draft PRs exist at approved work start. Each checkbox is implementation evidence, not Issue lifecycle state. The CTO alone reconciles this shared checklist after verifying leaf evidence.

## Node A — API Ranking Query (repository port, Mongo implementation, indexes)

- [ ] A1 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/team/TeamRankingType.kt` — enum `PROGRESSION`/`ACTIVITY` (R2/R3).
- [ ] A2 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/team/TeamRankingEntry.kt` — domain record: `rank: Int`, `teamId: Id`, `name`, `nickname`, `acronym`, `logoUrl: String?`, `progression: TeamProgression`, `validatedMatches: Int` (= `matchRecord.matchesPlayed`); no win/draw/loss/rankingPoints fields (R6).
- [ ] A3 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/team/TeamRankingCursor.kt` — opaque cursor codec: encode/decode `{ type, rank, level, xp, matchesPlayed, createdAtEpochMs, id }` as base64 JSON; decode failure and `type` mismatch both surface as a typed rejection (not a silent default), matching `plan.md`'s Frozen Contract exactly.
- [ ] A4 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/team/port/TeamRepository.kt` — add `suspend fun findRankings(type: TeamRankingType, cursor: TeamRankingCursor?, size: Int): List<TeamRankingEntry>` as a default-`emptyList()` body (same `FakeTeamRepository`-compilation-safety idiom `#43`'s A7 used for `applyFeedbackVote`).
- [ ] A5 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/team/mongo/TeamRepositoryMongo.kt` — implement `findRankings`: eligibility filter (`matchesPlayed >= 3`) `$and`-combined with the cursor's seek-filter `$or` chain (only when `cursor != null`), sorted per `type`'s tuple (R2/R3), limited to `size`, mapped to `TeamRankingEntry` with `rank` computed as `(cursor?.rank ?: 0) + indexInPage + 1`.
- [ ] A6 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/team/mongo/TeamRepositoryMongo.kt` (`ensureIndexes()`) — add `idx_team_ranking_progression` and `idx_team_ranking_activity` partial compound indexes exactly as specified in `plan.md`'s Frozen Contracts.
- [ ] A7 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/core/team/TeamRankingCursorTest.kt` — encode/decode round-trip, type-mismatch rejection, malformed-input rejection (bad base64, bad JSON, missing field).
- [ ] A8 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/infra/team/mongo/TeamRepositoryMongoRankingsTest.kt` — eligibility boundary (2 vs 3 `matchesPlayed`), both sort tuples' full tie-break chain including a degenerate multi-team tie fixture, multi-page walk asserting contiguous 1-based `rank` with no gap/duplicate for both `type`s, index-presence verification after `ensureIndexes()`.

## Node B — API Route and DTOs (depends on A)

- [ ] B1 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/ui/team/web/TeamDtos.kt` — add `TeamRankingEntryResponse` (`rank`, `id`, `name`, `nickname`, `acronym`, `logoUrl`, `level`, `xp`, `nextLevelXp`, `validatedMatches`) and `TeamRankingsResponse` (`entries`, `nextCursor: String?`), reusing `TeamProgressionResponse.fromDomain()`'s `level`/`xp`/`nextLevelXp` mapping.
- [ ] B2 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/ui/team/web/TeamRoutes.kt` — add `get("/rankings")` inside the existing `authenticate("jwt") { route("/team") { ... } }` block: parse/validate `type` (400 if missing/invalid), `size` (400 if non-numeric, `<= 0`, or `> 50`; default 20), `cursor` (400 if present and undecodable/malformed/type-mismatched); call `teamRepository.findRankings(...)`; map to `TeamRankingsResponse`.
- [ ] B3 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/ui/team/web/TeamRankingsRoutesTest.kt` — 401 unauthenticated; 400 for each invalid `type`/`size`/`cursor` case from `plan.md`'s Frozen Contract; 200 shape with only the R6-approved fields present.
- [ ] B4 MODIFY `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/ui/security/SensitiveFieldsNotExposedTest.kt` — extend to `GET /team/rankings`: confirm `matchesWon`/`matchesDrawn`/`matchesLost`/`rankingPoints`/`feedbackReputation`/`location`/`captainId`/`members`/roster never appear.

## Node C — App Ranking Domain and Data Access (depends on B's frozen contract)

- [ ] C1 CREATE `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/core/team/TeamRankingEntry.kt` — read-only model matching `B1`'s DTO shape exactly (`rank`, `id`, `name`, `nickname`, `acronym`, `logoUrl`, `level`, `xp`, `nextLevelXp`, `validatedMatches`).
- [ ] C2 CREATE `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/app/team/GetTeamRankingsService.kt` — input `type`/`cursor`/`size`; output a page of `TeamRankingEntry` + `nextCursor`.
- [ ] C3 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/team/web/TeamWebRepository.kt` (or a new sibling `TeamRankingsWebRepository.kt` if `TeamWebRepository`'s scope discipline argues against extending it — decide at implementation time by following whichever existing file boundary convention the two follow-on reviewers judge cleaner) — call `GET /team/rankings`, decode `TeamRankingsResponse` into `List<TeamRankingEntry>` + `nextCursor`.
- [ ] C4 CREATE `projects/streeling/stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/infra/team/web/TeamRankingsDtoTest.kt` — verify response deserialization matches the frozen API contract exactly (`B1`).

## Node D — App Screen and Navigation (depends on C)

- [ ] D1 CREATE `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/play/screen/TeamRankingsScreen.kt` — Progression / Validated Matches tabs (R7); infinite-scroll pagination reusing `MatchTimeline`/`KickoffScreen`'s existing `isLoading`/`hasMore`/`onLoadMore` pattern; loading/empty/error states (AC4); cutover-history copy (AC5); tab switch resets pagination state without leaking the other tab's cursor.
- [ ] D2 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/play/screen/PlayScreen.kt` — add one secondary Team Rankings entry point (not a third `PlayModeCard`, R7) below the existing Legend/Kickoff row, wired via a new `onTeamRankingsClick` callback parameter.
- [ ] D3 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/shared/screen/MainScreen.kt` — add `MainNavState.TeamRankings`, wire `PlayScreen`'s new `onTeamRankingsClick` to it, add the dispatch `when` branch rendering `TeamRankingsScreen(...)`, and verify (not assume) whether the two existing `listOf(... MainNavState.Legend, MainNavState.Kickoff ...)` guard lists at `MainScreen.kt:534`/`553` should also include `MainNavState.TeamRankings` based on what those lists actually gate.
- [ ] D4 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/composeResources/values/strings.xml`, `values-es/strings.xml`, `values-en/strings.xml` — add rankings title, tab labels, empty/error copy, and AC5's cutover-history notice, in all three files with the same key set.
- [ ] D5 CREATE `projects/streeling/stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/play/screen/TeamRankingsPresentationTest.kt` — loading/empty/error/pagination/tab-switching states reachable; no roster/feedback/private-user data ever rendered.

## Node E — Coverage and Fan-In (depends on A, B, C, D; CTO-owned shared reconciliation)

- [ ] E1 VERIFY API V3 — run `./gradlew test` (`stg-api/README.md`); record exact command output, index-presence/ordering/tie/cursor/eligibility results, compiler warnings, and a manual changed-code coverage assessment ≥95% (this repo configures no automated coverage tool — same convention `#43`'s `H2` used).
- [ ] E2 VERIFY app V3 — run `./gradlew :composeApp:testDebugUnitTest` and `./gradlew :composeApp:iosSimulatorArm64Test` (`stg-app/README.md`); record exact command output, localization/accessibility evidence, and the same manual changed-code coverage bar.
- [ ] E3 VERIFY frozen-contract searches — prove no cutover flag (existing or new) was reintroduced anywhere in this feature's diff; no response field outside R6's exact allowlist; no third `PlayModeCard`; no `skip`/`limit` pagination substituted for the keyset cursor; no cross-`type` cursor reuse.
- [ ] E4 VERIFY control-plane scope — API/app DTO equality (`B1` vs `C1`), branch/PR linkage, no gitlink change, no deployment/activation mutation, no product change in the central coordinator beyond its kickoff (if any).

## Deferred Dependencies

- `#133` (surfacing `feedbackReputation` on team-list-style payloads elsewhere in the app) remains unplanned (`state:todo`) and is explicitly not coupled to this feature — `#20`'s ranking entry never carries `feedbackReputation` (R6).
- Any future exposure of `matchesWon`/`matchesDrawn`/`matchesLost`/`rankingPoints` on a ranking-adjacent surface is out of this feature's scope and would need a new planning decision reopening R6.
