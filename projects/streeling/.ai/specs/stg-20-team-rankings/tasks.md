# Tasks — Team Rankings

Status: not started — planning gate complete, awaiting explicit CEO work-start authorization ·
Executor: Developer · Fan-in owner: CTO · Rewrite of the task list dated 2026-08-05 (first pass;
shipped as `stg-api#29`/`stg-app#27`/`arz-org#138`, all closed unmerged after the CEO's spec
amendment) — this file replaces it entirely, it is not a delta.

Central child: `Arzov/arz-org#20` (initiative `Arzov/arz-org#47`)

Implement only after the paired draft PRs exist at approved work start. Each checkbox is
implementation evidence, not Issue lifecycle state. The CTO alone reconciles this shared checklist
after verifying leaf evidence.

## Node A — API Ranking Query (repository port, Mongo implementation, one index)

- [ ] A1 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/team/TeamRankingEntry.kt` — domain record: `rank: Int`, `teamId: Id`, `name`, `nickname`, `acronym`, `logoUrl: String?`, `matchRecord: TeamMatchRecord`, `createdAt: Instant`. No `progression`/`TeamProgression` field (R6 amendment removes level/xp from the ranking surface).
- [ ] A2 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/team/TeamRankingCursor.kt` — opaque cursor codec: encode/decode `{ rank, rankingPoints, matchesPlayed, createdAtEpochMs, id }` as base64 JSON. No `type` field. Decode failure (bad base64, bad JSON, missing field) surfaces as a typed rejection (`MalformedTeamRankingCursorException` or equivalent), never a silent default. No cross-type rejection case exists (only one ranking).
- [ ] A3 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/team/port/TeamRepository.kt` — add `suspend fun findRankings(cursor: TeamRankingCursor?, size: Int): List<TeamRankingEntry> = emptyList()` as a default-body method (same `FakeTeamRepository`-compilation-safety idiom the port already uses for `findDocumentsMissingCaptain`/`setCaptainId`/`applyFeedbackVote`).
- [ ] A4 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/team/mongo/TeamRepositoryMongo.kt` — implement `findRankings`: eligibility filter (`matchesPlayed >= 3`) `$and`-combined with the cursor's seek-filter `$or` chain (only when `cursor != null`), sorted `rankingPoints DESC, matchesPlayed DESC, createdAt ASC, _id ASC`, limited to `size`, mapped to `TeamRankingEntry` with `rank` computed as `(cursor?.rank ?: 0) + indexInPage + 1`.
- [ ] A5 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/team/mongo/TeamRepositoryMongo.kt` (`ensureIndexes()`) — add exactly one new partial compound index, `idx_team_ranking: { rankingPoints: -1, matchesPlayed: -1, createdAt: 1, _id: 1 }`, `partialFilterExpression: { matchesPlayed: { $gte: 3 } }`, per `plan.md`'s Frozen Contracts.
- [ ] A6 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/core/team/TeamRankingCursorTest.kt` — encode/decode round-trip, malformed-input rejection (bad base64, bad JSON, missing field). No type-mismatch case.
- [ ] A7 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/infra/team/mongo/TeamRepositoryMongoRankingsTest.kt` — eligibility boundary (2 vs 3 `matchesPlayed`), the single sort tuple's full tie-break chain including a degenerate multi-team tie fixture (identical `rankingPoints`/`matchesPlayed`/`createdAt`, differing only by `_id`), multi-page walk asserting contiguous 1-based `rank` with no gap/duplicate, index-presence verification after `ensureIndexes()`.

## Node B — API Route and DTOs (depends on A)

- [ ] B1 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/ui/team/web/TeamDtos.kt` — add `TeamRankingEntryResponse` (`rank`, `id`, `name`, `nickname`, `acronym`, `logoUrl`, `matchesPlayed`, `matchesWon`, `matchesDrawn`, `matchesLost`, `rankingPoints` — flat, no `matchRecord` nesting, no `level`/`xp`/`nextLevelXp`) and `TeamRankingsResponse` (`entries`, `nextCursor: String?`).
- [ ] B2 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/ui/team/web/TeamRoutes.kt` — add `get("/rankings")` inside the existing `authenticate("jwt") { route("/team") { ... } }` block, extracted as its own testable function (`teamRankingsRoute`, mirroring `MatchRoutes.kt`'s `matchFeedbackRoutes` split, same idiom the first pass used): parse/validate `size` (400 if non-numeric, `<= 0`, or `> 50`; default 20), `cursor` (400 if present and undecodable/malformed); call `teamRepository.findRankings(...)`; map to `TeamRankingsResponse`. **No `type` parameter.**
- [ ] B3 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/ui/team/web/TeamRankingsRoutesTest.kt` — 401 unauthenticated; 400 for each invalid `size`/`cursor` case from `plan.md`'s Frozen Contract; 200 shape with only the R6-approved fields present (assert `matchesWon`/`matchesDrawn`/`matchesLost`/`rankingPoints` present AND `level`/`xp`/`nextLevelXp` absent).
- [ ] B4 MODIFY `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/ui/security/SensitiveFieldsNotExposedTest.kt` — extend to `GET /team/rankings`: confirm `level`/`xp`/`nextLevelXp`/`feedbackReputation`/`location`/`captainId`/`members`/roster never appear (the first three are a regression risk specific to this rescope — the first pass's response had them).

## Node C — App Ranking Domain and Data Access (depends on B's frozen contract)

- [ ] C1 CREATE `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/core/team/TeamRankingEntry.kt` — read-only flat model matching `B1`'s DTO shape exactly (`rank`, `id`, `name`, `nickname`, `acronym`, `logoUrl`, `matchesPlayed`, `matchesWon`, `matchesDrawn`, `matchesLost`, `rankingPoints`).
- [ ] C2 CREATE `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/app/team/GetTeamRankingsService.kt` — input `cursor`/`size` (no `type`); output a page of `TeamRankingEntry` + `nextCursor`.
- [ ] C3 CREATE `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/app/team/port/TeamRankingsRepository.kt` + `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/team/web/TeamRankingsWebRepository.kt` — call `GET /team/rankings` (no `type` query param), decode `TeamRankingsResponse` into `List<TeamRankingEntry>` + `nextCursor`.
- [ ] C4 CREATE `projects/streeling/stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/infra/team/web/TeamRankingsDtoTest.kt` — verify response deserialization matches the frozen API contract exactly (`B1`), including that no `level`/`xp`/`nextLevelXp` field is expected/consumed.

## Node D — App Embedded Component and PlayScreen Wiring (depends on C)

- [ ] D1 CREATE `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/play/components/TeamRankingsSection.kt` — embedded (NOT a screen) composable: bounded non-lazy `Column` of ranking rows (rank, identity, `matchesPlayed`/`Won`/`Drawn`/`Lost`/`rankingPoints` reusing the existing `team_stats_label_*` string keys from `#43`), an explicit "load more" row/button shown when `hasMore` is true (no `LazyColumn`, no `StgInfiniteScrollEffect` — see `plan.md`'s Frozen Contracts for why), loading/empty/error states (AC4), non-dismissible cutover-history notice (AC5).
- [ ] D2 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/play/screen/PlayScreen.kt` — add `rankingEntries: List<TeamRankingEntry>`, `rankingIsLoading: Boolean`, `rankingHasMore: Boolean`, `onLoadMoreRankings: () -> Unit`, `rankingError: String?` parameters (mirroring the existing `matchesIsLoading`/`matchesHasMore`/`onLoadMoreMatches` naming convention); render `TeamRankingsSection(...)` inline inside the existing `Column(Modifier.verticalScroll(scrollState))`, below the Legend/Kickoff `PlayModeCard` row. Confirm (do not assume) exact placement relative to the "next matches" section at implementation time — R7 only requires "alongside, not replacing" the existing cards. **No third `PlayModeCard`, no new navigation callback.**
- [ ] D3 MODIFY the call site that currently supplies `PlayScreen`'s `matchesIsLoading`/`matchesHasMore`/`onLoadMoreMatches` (locate exactly at implementation time — likely `MainScreen.kt` or a dedicated Play view-model/state holder; verified, not assumed here) — wire `GetTeamRankingsService`, own the ranking pagination state (initial load on screen entry, load-more trigger from `D1`'s button), pass the new `D2` parameters down. **No `MainNavState` entry, no new screen route.**
- [ ] D4 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/composeResources/values/strings.xml`, `values-es/strings.xml`, `values-en/strings.xml` — add the ranking section's title, "load more" action label, empty/error copy, and AC5's cutover-history notice, in all three files with the same key set. Reuse the existing `team_stats_label_matches_played`/`_matches_won`/`_matches_drawn`/`_matches_lost`/`_ranking_points` keys for column labels — do not create parallel duplicates.
- [ ] D5 CREATE `projects/streeling/stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/play/components/TeamRankingsSectionTest.kt` — loading/empty/error/load-more states reachable; no roster/feedback/private-user data ever rendered; confirm the component does not introduce a `LazyColumn`/`LazyRow`.

## Node E — Coverage and Fan-In (depends on A, B, C, D; CTO-owned shared reconciliation)

- [ ] E1 VERIFY API V3 — run `./gradlew test` (`stg-api/README.md`); record exact command output, index-presence/ordering/tie/cursor/eligibility results, compiler warnings, and a manual changed-code coverage assessment ≥95%.
- [ ] E2 VERIFY app V3 — run `./gradlew :composeApp:testDebugUnitTest` and `./gradlew :composeApp:iosSimulatorArm64Test` (`stg-app/README.md`); record exact command output, localization/accessibility evidence, and the same manual changed-code coverage bar.
- [ ] E3 VERIFY frozen-contract searches — prove no cutover flag was reintroduced; no response field outside R6's exact allowlist (**explicitly confirm `level`/`xp`/`nextLevelXp` are absent** — regression risk called out in `plan.md`'s Adversarial Review); no third `PlayModeCard`; no new `MainNavState` entry; no `LazyColumn`/`LazyRow` nested inside `PlayScreen`'s outer `verticalScroll` `Column`; no `skip`/`limit` pagination substituted for the keyset cursor.
- [ ] E4 VERIFY control-plane scope — API/app DTO equality (`B1` vs `C1`), branch/PR linkage, no gitlink change, no deployment/activation mutation, no product change in the central coordinator beyond its kickoff (if any).

## Deferred Dependencies

- `#133` (surfacing `feedbackReputation` on team-list-style payloads elsewhere in the app) remains unplanned (`state:todo`) and is explicitly not coupled to this feature — `#20`'s ranking entry never carries `feedbackReputation` (R6).
- Level/XP display within the ranking table is explicitly out of scope (R6 amendment) — it remains a team-profile-only concern (`#43`). Any future request to add it back would need a new planning decision reopening R6.
- Removing the `match_xp_awards` immutable ledger is tracked in its own annex Issue per the amended spec's Out of Scope — not part of this feature.
