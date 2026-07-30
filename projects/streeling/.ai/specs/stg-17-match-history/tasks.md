# Tasks — Private Match History

Slug: `stg-17-match-history` · Central: `Arzov/arz-org#17` (child of `#46`) · Status: approved replan / not in progress · Validation: **V3**

Every task owns exactly one file unless explicitly marked as a cross-file extraction pair. Do not implement product code from this file until the central Issue lifecycle/work-start gate is complete.

## Dependency graph

- **N1 API read-model/query correction:** T1–T5.
- **N2 API app-entry bottom-modal prompt correction:** T6–T7; depends on T3's expiration predicate decision.
- **N3 API tests:** T8–T12; depends on N1–N2.
- **N4 App contract/domain:** T13–T15; depends on the verified API response shape from N1.
- **N5 App reusable card extraction:** T16–T17; serialize these two because they share the Matches card implementation.
- **N6 App history/rendering/prompt wiring:** T18–T21; depends on N4–N5.
- **N7 App tests:** T22–T25; depends on N4–N6.
- **N8 CTO fan-in:** T26; depends on N1–N7.

## BE — `Arzov/stg-api` (`projects/streeling/stg-api`)

- [ ] **T1 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/core/match/MatchHistoryEntry.kt` — update the read model so it can represent team-member and substitute participation, carry the `Match` and current/default `MatchResult`, and expose only derived viewer relationship needed by routing/DTO mapping. Depends on: none.

- [ ] **T2 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/core/match/port/MatchRepository.kt` — keep `findHistory(userId, page, size)` and `countHistory(userId)` as the canonical history read methods; update comments/defaults to require team or substitute participation and the corrected expiration predicate. Depends on: T1.

- [ ] **T3 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchRepositoryMongo.kt` — correct history filtering/counting: resolve caller team IDs, include `substitutes == callerId`, and apply `(schedule != null && schedule <= now - RESULT_REPORTING_DELAY) OR (expireAt != null && expireAt <= now)` with explicit null guards. Preserve deterministic most-recent-first sort. Depends on: T1, T2.

- [ ] **T4 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/ui/match/web/MatchDtos.kt` — update `MatchHistoryEntryResponse`/`MatchHistoryResponse` to support Matches-card-equivalent rendering (prefer a nested/reused `MatchResponse` or equivalent full card payload) plus result metadata: `resultState`, `hasConsensus`, nullable viewer-relative scores/outcome only for concordant decisions, and reportability metadata (`canReportResult` or equivalent). Depends on: T3.

- [ ] **T5 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/ui/match/web/MatchRoutes.kt` — map `GET /match/history` with the corrected DTO: same full match-card data as Matches where appropriate, `canReportResult` true only for captain(s) of local/visit while result remains non-terminal/reportable, `Sin consenso`/no-score semantics for conflicts, and no score for missing/partial. Depends on: T4.

- [ ] **T6 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultRepositoryMongo.kt` — update `lastResultPromptCandidatePipeline(...)` to use the approved app-entry bottom-modal eligibility: captain team's matches expired by `schedule + 1 hour` OR by `expireAt`, while preserving existing per-side report/prompt suppression and terminal-result behavior. Depends on: T3.

- [ ] **T7 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/core/match/matchResultEligibility.kt` — if needed after T3/T6, extract/clarify shared constants/helpers so API code and Mongo filters stay aligned: `RESULT_REPORTING_DELAY` for `schedule + 1h`, no extra delay for direct `expireAt <= now`. Depends on: T3, T6.

- [ ] **T8 [BE] MODIFY** `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchRepositoryMongoTest.kt` — add/replace tests for team-member inclusion, substitute inclusion, non-participant exclusion, `schedule + 1h` inclusion, independent `expireAt <= now` inclusion, no extra 1h on `expireAt`, not-yet-expired exclusion, count/list filter parity, and deterministic sort. Depends on: T3.

- [ ] **T9 [BE] MODIFY** `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultRepositoryMongoTest.kt` — test app-entry bottom-modal prompt candidates for both expiration paths, preservation of prompted/report suppression, and no terminal re-prompt. Depends on: T6.

- [ ] **T10 [BE] MODIFY** `src/test/kotlin/com/arzov/streeling/ui/match/web/MatchHistoryResponseMappingTest.kt` — cover all result states: concordant final scores/outcome, `DISCREPANT_UNRESOLVED` as no consensus with no score, `NOT_REPORTED`/`PARTIALLY_REPORTED` with no score, captain/non-captain reportability, and substitute participant non-reportability unless the user is also a team captain. Depends on: T5.

- [ ] **T11 [BE] MODIFY** `src/test/kotlin/com/arzov/streeling/app/match/GetMatchHistoryServiceTest.kt` — keep service passthrough aligned to `MatchRepository` and corrected read-model shape. Depends on: T2.

- [ ] **T12 [BE] MODIFY** `src/test/kotlin/com/arzov/streeling/app/match/ReportMatchResultServiceTest.kt` — add or update regression coverage proving the existing report-result endpoint permits reporting after either approved expiration path and still rejects non-captains/terminal corrections. Depends on: T7.

## FE — `Arzov/stg-app` (`projects/streeling/stg-app`)

- [ ] **T13 [FE] MODIFY** `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/match/MatchHistoryEntry.kt` — mirror the corrected API contract: full match-card data, real result state, consensus flag, nullable score/outcome only for concordant decisions, and reportability metadata. Depends on: verified T4/T5 contract.

- [ ] **T14 [FE] MODIFY** `composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/match/web/MatchDtos.kt` — map the corrected history response DTO into the updated domain model, preserving null scores for conflict/missing/partial states. Depends on: T13.

- [ ] **T15 [FE] MODIFY** `composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/match/web/MatchWebRepository.kt` — keep `GET /match/history?page=&size=` list-fetch behavior and map the corrected DTO; keep the existing `getPendingResultPrompts`/`markResultPrompted` client contract compatible with the corrected API prompt candidates. Depends on: T14.

- [ ] **T16 [FE] CREATE** `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/components/MatchSummaryCard.kt` — extract the Matches-screen card presentation (teams, colors, metadata, press/glow behavior, optional last-message/extra content slots) into a reusable component that can render both active matches and history cards. Depends on: none.

- [ ] **T17 [FE] MODIFY** `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/screen/MatchesScreen.kt` — replace the private card implementation with `MatchSummaryCard` without changing Matches-screen behavior. Depends on: T16.

- [ ] **T18 [FE] MODIFY** `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/screen/HistoryScreen.kt` — replace the opponent-only `StgListItem` card with `MatchSummaryCard`; add only the history result display/action section; show final score only for consensus, `Sin consenso` for conflict, no score for missing/partial, and the report action only when `canReportResult` is true. Reuse `MatchResultPromptBottomSheet`. Depends on: T13–T17.

- [ ] **T19 [FE] MODIFY** `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/shared/screen/MainScreen.kt` — ensure the app-entry `pendingResultPrompt` bottom modal flow continues to surface prompts returned by the corrected API for both `schedule + 1h` and `expireAt` expiration paths; no new modal component. Depends on: T15.

- [ ] **T20 [FE] MODIFY** `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/port/MatchRepository.kt` — update comments/types if the corrected history domain or prompt DTO changes the port contract. Depends on: T13–T15.

- [ ] **T21 [FE] MODIFY** `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/GetMatchHistoryService.kt` — keep the thin service passthrough aligned with the corrected domain type. Depends on: T20.

- [ ] **T22 [FE] MODIFY** `composeApp/src/commonTest/kotlin/com/arzov/streeling/infra/match/web/MatchHistoryDtosTest.kt` — cover corrected DTO mapping, including full match-card payload, `canReportResult`, consensus score, no-consensus no-score, and pending no-score. Depends on: T14.

- [ ] **T23 [FE] MODIFY** `composeApp/src/commonTest/kotlin/com/arzov/streeling/app/match/GetMatchHistoryServiceTest.kt` — keep passthrough tests aligned with corrected domain model. Depends on: T21.

- [ ] **T24 [FE] CREATE** `composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/match/components/MatchSummaryCardTest.kt` — test the reusable card's stable rendering inputs/slots where Compose test coverage is available; otherwise document a V3 skipped-check reason and cover through screen tests. Depends on: T16.

- [ ] **T25 [FE] MODIFY** existing UI/screen tests for `HistoryScreen` if present, otherwise add coverage in the nearest approved test location — verify card equivalence path, report-action visibility, `Sin consenso`, and no final score for missing/partial states. Depends on: T18.

## Fan-in

- [ ] **T26 [CTO] FAN-IN** — verify diffs, path boundaries, AC1–AC11 mapping, V3 command outputs, coverage, targeted searches, and current Git/GitHub receipts before recommending any human review/merge decision. Depends on: N1–N7.

## Required implementation evidence

- Exact changed paths and completed task IDs per repository.
- `stg-api`: `./gradlew test` with zero failures and coverage evidence for changed executable code.
- `stg-app`: `./gradlew :composeApp:testDebugUnitTest` plus the approved platform compilation check, zero failures, and coverage evidence for changed executable code.
- Targeted searches proving the corrected implementation covers `substitute`/`substitutes`, `scheduledAt + 1 hour` or `schedule + 1 hour`, `expiredAt`/`expireAt`, `captain`, `consensus`/`Sin consenso`, and `bottom modal`.
- Current branch/PR head SHAs and draft PR links only after a separately approved work-start sequence creates them.
- Skipped checks with exact reasons; no deployment/publication evidence because neither is authorized.
