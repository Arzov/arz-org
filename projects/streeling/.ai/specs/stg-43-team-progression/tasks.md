# Tasks — Team RPG Progression

Status: not started — awaiting plan approval and work-start authorization · Executor: Developer · Fan-in owner: CTO

Central child: `Arzov/arz-org#43` (initiative `Arzov/arz-org#47`)

Implement only after the paired draft PRs exist at approved work start. Each checkbox is implementation evidence, not Issue lifecycle state. The CTO alone reconciles this shared checklist after verifying leaf evidence.

## Node S — API Shared Level Curve Engine (ready; refactor-safety gate for everything else)

- [ ] S1 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/shared/LevelCurve.kt` — a parameterized `LevelCurve(baseXp: Int, incrementXp: Int, minLevel: Int = 1, maxLevel: Int = 100)` exposing `xpRequiredAt(level): Int`, `nextLevelXp(level): Int?` (null at `maxLevel`), and a generic carry/cap `gainXp(level, xp, amount): Pair<Int, Int>` helper reusable by any entity's progression.
- [ ] S2 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/user/PlayerProgression.kt` — replace the private `xpRequiredAt`/level-bound constants with a `private val CURVE = LevelCurve(baseXp = 100, incrementXp = 5)` delegate; no behavior change for any existing level/XP value.
- [ ] S3 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/core/shared/LevelCurveTest.kt` — cover boundary levels (min, max), monotonicity, carry, and cap-discard for at least two different `(baseXp, incrementXp)` pairs.
- [ ] S4 MODIFY `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/core/user/PlayerProgressionTest.kt` — add an explicit before/after equivalence assertion proving the refactor changed no existing numeric output.

## Node A — API Team Domain, Document, and Migration (depends on S)

- [ ] A1 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/team/TeamProgression.kt` — model `level`/`xp`, defaults (1/0), `gainXp`, cap-discard, using `LevelCurve(baseXp = 500, incrementXp = 25)` (R5 — confirmed by the CEO 2026-08-04, see `plan.md` *Open decisions*); no skills, no SP.
- [ ] A2 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/team/TeamMatchRecord.kt` — model `matchesPlayed`/`matchesWon`/`matchesDrawn`/`matchesLost`/`rankingPoints`, defaults (all 0), `recordMatch(outcome: MatchXpAward.Outcome): TeamMatchRecord` (`WIN`→+1 played/+1 won/+3 points, `DRAW`→+1 played/+1 drawn/+1 point, `LOSS`→+1 played/+1 lost/+0 points; reject `NEUTRAL`).
- [ ] A3 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/team/TeamFeedbackReputation.kt` — model `feedbackVoteCount`/`feedbackAverageStars: Double?`, defaults (0/null), `recordVote(stars: Int): TeamFeedbackReputation` implementing the running-average formula `(oldAvg × oldCount + stars) / (oldCount + 1)`, first vote sets the average directly; reject `stars !in 1..5`.
- [ ] A4 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/team/Team.kt` — add `var progression: TeamProgression = TeamProgression.default()`, `var matchRecord: TeamMatchRecord = TeamMatchRecord.default()`, `var feedbackReputation: TeamFeedbackReputation = TeamFeedbackReputation.default()`; **remove** `Statistics`, `updateStatistics()`, `addVoteStatistics()`.
- [ ] A5 DELETE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/team/vo/GameCount.kt`, `AverageVote.kt`, `TotalVotes.kt` — confirmed zero remaining callers after A4 (verify at task time, not merely from this investigation).
- [ ] A6 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/team/mongo/TeamDocument.kt` — replace `statistics: StatisticsDocument` with 8 decode-safe flat fields (`level=1`, `xp=0`, `matchesPlayed=0`, `matchesWon=0`, `matchesDrawn=0`, `matchesLost=0`, `rankingPoints=0`, `feedbackVoteCount=0`, `feedbackAverageStars: Double? = null`); remove `StatisticsDocument`; verify/assert lenient decode of legacy documents still carrying the old `statistics` sub-document (unknown-field-tolerant).
- [ ] A7 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/team/port/TeamRepository.kt` — add abstract `suspend fun applyFeedbackVote(teamId: Id, stars: Int): Boolean` (real contract, not a default no-op — every implementer, including test doubles, must handle it).
- [ ] A8 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/team/mongo/TeamRepositoryMongo.kt` — implement `applyFeedbackVote(teamId, stars): Boolean` as one conditional `updateOne` applying `TeamFeedbackReputation.recordVote` semantics server-side (matched-count boolean); also drop any `Statistics`/vote-related read/write method tied to the retired struct.
- [ ] A9 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/team/mongo/TeamStateMigrationMongo.kt` — idempotently backfill only teams missing any of the 8 new fields with their defaults; modeled 1:1 on `UserProgressionMigrationMongo`; counts only, no `match_xp_awards`/`match_votes` history scan (R7 — no historical backfill, see `plan.md`).
- [ ] A10 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/ui/shared/web/RoutingPlugin.kt` — run `TeamStateMigrationMongo` at startup next to the existing player migration call; no cutover-flag change.
- [ ] A11 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/core/team/TeamProgressionTest.kt` — defaults, curve boundaries/carry at `base=500,increment=25`, level-100 discard.
- [ ] A12 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/core/team/TeamMatchRecordTest.kt` — defaults, per-outcome increments, `NEUTRAL` rejection.
- [ ] A13 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/core/team/TeamFeedbackReputationTest.kt` — defaults, first-vote null→value transition, running-average correctness across a multi-vote sequence, out-of-range `stars` rejection.
- [ ] A14 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/infra/team/mongo/TeamStateMigrationMongoTest.kt` — missing/partial fields, idempotency, no overwrite, no ledger/vote-history scan.
- [ ] A15 MODIFY (or CREATE if none exists) `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/infra/team/mongo/TeamDocumentTest.kt` — round-trip coverage of the 8 new fields including legacy-document decode safety (old `statistics` sub-document present, new fields absent).

## Node B — App Team Progression/Match-Record/Reputation Domain (independent of A; ready)

- [ ] B1 CREATE `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/core/team/TeamProgression.kt` — read-only model: `level`, `xp`, `nextLevelXp` (nullable at cap); no allocation/draft logic.
- [ ] B2 CREATE `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/core/team/TeamMatchRecord.kt` — read-only model: `matchesPlayed`, `matchesWon`, `matchesDrawn`, `matchesLost`, `rankingPoints`.
- [ ] B3 CREATE `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/core/team/TeamFeedbackReputation.kt` — read-only model: `feedbackVoteCount`, `feedbackAverageStars: Double?`.
- [ ] B4 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/core/team/Team.kt` — replace `statistics: TeamStatistics` with `progression: TeamProgression`, `matchRecord: TeamMatchRecord`, `feedbackReputation: TeamFeedbackReputation`.
- [ ] B5 DELETE the app-side `TeamStatistics` model (confirm zero remaining references after B4).
- [ ] B6 CREATE `projects/streeling/stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/core/team/TeamProgressionTest.kt` — mapping invariants and level-100 display state.
- [ ] B7 CREATE `projects/streeling/stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/core/team/TeamMatchRecordTest.kt` — mapping invariants.
- [ ] B8 CREATE `projects/streeling/stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/core/team/TeamFeedbackReputationTest.kt` — undefined-average display state at zero votes, mapping invariants otherwise.

## Node C — API Match Award Team Resolution (depends on A)

- [ ] C1 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/match/MatchXpAward.kt` — extend `create()` to accept `localTeamId`/`visitTeamId` and return non-empty `teamAwards` using new `TEAM_WIN_XP=100`/`TEAM_DRAW_XP=50`/`TEAM_LOSS_XP=20` constants over the existing `TERMINAL_CONSENSUS_STATES` guard; keep the player-award resolution untouched.
- [ ] C2 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchXpAwardDocument.kt` — remove the `require(award.teamAwards.isEmpty())` guard and map `teamAwards` the same way `userAwards` is already mapped.
- [ ] C3 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/core/match/MatchXpAwardTeamTest.kt` — cover 100/50/20 amounts per outcome, non-terminal-state rejection, exactly-once-per-team award shape.
- [ ] C4 MODIFY `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchXpAwardDocumentTest.kt` — replace the empty-`teamAwards` assumption with round-trip coverage of populated `teamAwards`.

## Node D — API Transaction and Result Integration (depends on A, C)

- [ ] D1 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/match/port/MatchResultUnitOfWork.kt` — add `suspend fun updateTeamState(teamId: Id, progression: TeamProgression, matchRecord: TeamMatchRecord): Boolean` to `Scope`.
- [ ] D2 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultUnitOfWorkMongo.kt` — add a `scopedTeamStateUpdate(progression, matchRecord): Bson` free function (same pattern as `scopedUserProgressionUpdate`); implement `updateTeamState` via `teams.updateOne(session, Filters.eq("_id", teamId()), scopedTeamStateUpdate(...)).matchedCount == 1L` against the existing raw `teams` collection field; no new collection, no new retry logic.
- [ ] D3 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/app/match/ReportMatchResultService.kt` — pass both team IDs into `MatchXpAward.create()` (`C1`); after the existing per-user award loop in `applyAward`, resolve both teams' `TeamProgression`/`TeamMatchRecord` from the already-fetched `localTeam`/`visitTeam`, apply `gainXp` + `recordMatch`, and call `updateTeamState` for each inside the same transaction.
- [ ] D4 MODIFY `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/app/match/ReportMatchResultServiceTest.kt` — add team-award assertions (both teams awarded once, progression + match record + ranking points updated together, non-terminal/discrepant/ineligible paths grant nothing) alongside existing player-award assertions.
- [ ] D5 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultUnitOfWorkMongoTeamIntegrationTest.kt` — replica-set integration: atomic user+team-state commit, concurrent/repeated submissions cannot double-award a team, injected failure rolls back both user and team-state writes together.

## Node E — API Team-Profile Contract (depends on A; may parallel C/D)

- [ ] E1 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/ui/team/web/TeamDtos.kt` — remove `StatisticsResponse`; add `TeamProgressionResponse` (`level`, `xp`, `nextLevelXp` nullable), `TeamMatchRecordResponse` (`matchesPlayed`, `matchesWon`, `matchesDrawn`, `matchesLost`, `rankingPoints`), `TeamFeedbackReputationResponse` (`feedbackVoteCount`, `feedbackAverageStars` nullable); replace `TeamResponse.statistics` with `progression`/`matchRecord`/`feedbackReputation`.
- [ ] E2 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/ui/team/web/TeamRoutes.kt` — populate the three new blocks at the existing `TeamResponse(...)` construction site (`:181`), removing the old `statistics = StatisticsResponse(...)` construction; no other route changes.
- [ ] E3 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/ui/team/web/TeamProgressionRoutesTest.kt` — response shape, `nextLevelXp` null at level 100, `feedbackAverageStars` null at zero votes, absence of `statistics`/skills/SP/private fields.
- [ ] E4 MODIFY `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/ui/security/SensitiveFieldsNotExposedTest.kt` — replace the hardcoded `statistics = StatisticsResponse(...)` fixture (`:79`) with the new `progression`/`matchRecord`/`feedbackReputation` fields; allow only the approved set; confirm no new sensitive/private data is exposed via `GET /team/{id}`.

## Node F — API Feedback-Vote Reputation Wiring (depends on A; independent of C/D/E)

- [ ] F1 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/app/match/SubmitMatchFeedbackService.kt` — on `MatchFeedbackInsertResult.INSERTED` only, iterate `submission.targets` and call `teamRepository.applyFeedbackVote(target.teamId, target.stars)` once per target; never on `IDEMPOTENT`/`CONFLICT`.
- [ ] F2 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/app/match/SubmitMatchFeedbackServiceTeamReputationTest.kt` — `applyFeedbackVote` fires exactly once per target on `INSERTED`; substitute (2-target) submissions increment both teams; roster (1-target) submissions increment only the opposing team; no call at all on `IDEMPOTENT`/`CONFLICT`.
- [ ] F3 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/infra/team/mongo/TeamRepositoryMongoFeedbackVoteTest.kt` — `applyFeedbackVote` running-average correctness across a multi-vote sequence, first-vote null→value transition, on the actual Mongo conditional update.

## Node G — App Team-Profile Contract and UI (depends on B, E's frozen contract; independent of C/D/F)

- [ ] G1 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/team/web/TeamWebRepository.kt` — replace the `statistics` block in `TeamDetailResponse` (`:77`) and the `getTeam()` mapping (`:196`/`:229`) with `progression`/`matchRecord`/`feedbackReputation`, matching `E1`'s frozen contract exactly.
- [ ] G2 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/team/screen/TeamProfileScreen.kt` — render team level, XP progress (`xp`/`nextLevelXp`), match record (played/won/drawn/lost), ranking points, and feedback-star reputation (votes + average, sane display when average is null); no feedback content/roster/private-user-data rendering added (R8).
- [ ] G3 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/composeResources/values/strings.xml` — add fallback team level/match-record/reputation display strings.
- [ ] G4 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/composeResources/values-es/strings.xml` — mirror the exact Spanish key set.
- [ ] G5 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/composeResources/values-en/strings.xml` — add the exact English key set.
- [ ] G6 CREATE `projects/streeling/stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/infra/team/web/TeamProgressionDtoTest.kt` — verify response deserialization matches the frozen API contract exactly (progression/matchRecord/feedbackReputation).
- [ ] G7 CREATE `projects/streeling/stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/team/screen/TeamProfilePresentationTest.kt` — verify level-100 display, undefined-average display, and that no allocation control is ever rendered for a team.

## Node H — Coverage and Fan-In (depends on A, B, C, D, E, F, G; CTO-owned shared reconciliation)

- [ ] H1 MODIFY `projects/streeling/stg-api/build.gradle.kts` (only if existing coverage/integration wiring needs extension for the new files) — keep changed-code line/branch/function coverage at or above 95%.
- [ ] H2 VERIFY API V3 — run the full API test/coverage suite against the LOC replica set; record exact commands, transaction/concurrency results for the enlarged (user+team-state) write set, feedback-vote wiring results, compiler warnings, and clean coverage.
- [ ] H3 VERIFY app V3 — run full available shared/Android/iOS-compilable verification and coverage; record exact commands, warnings, localization, and accessibility evidence.
- [ ] H4 VERIFY frozen-contract searches — prove `MATCH_RESULT_PROGRESSION_ENABLED` remains `false`, no second cutover flag was introduced anywhere (including the feedback-vote write path), no skills/SP field exists on `Team`/`TeamDocument`/`TeamResponse`, no historical-recompute code for either match results or feedback votes, no lingering `Statistics`/`GameCount`/`AverageVote`/`TotalVotes`/`StatisticsResponse`/app `TeamStatistics` reference anywhere, and the `S` curve-engine refactor produced no `PlayerProgression` numeric drift.
- [ ] H5 VERIFY control-plane scope — prove API/app DTO equality, branch/PR linkage, no gitlink change, no deployment/activation mutation, no product change in the central coordinator beyond its kickoff (if any).

## Deferred Dependencies

- Activation (flipping `MATCH_RESULT_PROGRESSION_ENABLED`) is a separate human-approved decision after `#43` merges — not part of these tasks.
- `#20` (team rankings/leaderboard) remains out of scope and has no plan/tasks or branch here; it will consume `matchesPlayed`/`matchesWon`/`matchesDrawn`/`matchesLost`/`rankingPoints` once built.
- Backfilling `feedbackVoteCount`/`feedbackAverageStars` from pre-existing `match_votes` history (R7's Option A) was explicitly declined by the CEO on 2026-08-04 (see `plan.md` *Open decisions*) and is out of these tasks unless a future planning decision reopens it.
