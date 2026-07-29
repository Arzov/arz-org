# Tasks — Private match result reporting and validation

Slug: `stg-16-private-match-results` · Central: `Arzov/arz-org#16` · Status: in-progress · Validation: **V3**

All product tasks are pending on the canonical kickoff-only child branches. Recovery refs are read-only evidence: inspect each candidate diff by exact path and replay/reimplement only when it matches this file. Whole-branch merge/cherry-pick is forbidden. Team/color DTO expansion and related unapproved UI refinements are outside scope.

Legend: `[BE]` = `Arzov/stg-api`, branch `feat/stg-16-private-match-results`; `[FE]` = `Arzov/stg-app`, same branch token. Paths are repository-relative. Every task owns exactly one file.

## Dependency graph

- **N1 API domain/persistence:** T1–T7, T12, T16–T17, T20, T22.
- **N2 API behavior/HTTP:** T8–T11, T13–T15, T18–T19, T21; depends on N1.
- **N3 App contract:** T23–T30B, T34–T35; depends on verified N2 DTO/routes.
- **N4 App UI:** T31–T33 and T31A–T31C; depends on N3.
- **N5 CTO fan-in:** depends on N1–N4; V3 and AC1–AC10 evidence, then human review gate.

N1→N2 is serialized because both modify the aggregate/repository contract. N3 starts only after N2's HTTP contract is verified. N4 starts after N3. The CTO alone reconciles this checklist.

## BE — `stg-api`

- [ ] **T1 [BE] CREATE** `src/main/kotlin/com/arzov/streeling/core/match/vo/MatchResultState.kt` — define only `NOT_REPORTED`, `PARTIALLY_REPORTED`, `CONCORDANT_VALIDATED`, and `DISCREPANT_UNRESOLVED`. Depends on: none.

- [ ] **T2 [BE] CREATE** `src/main/kotlin/com/arzov/streeling/core/match/matchResultEligibility.kt` — add pure `schedule + 1h` reporting closure and strict `< schedule + 25h` prompt-window predicates. Depends on: none.

- [ ] **T3 [BE] CREATE** `src/main/kotlin/com/arzov/streeling/core/match/exception/MatchResultExceptions.kt` — define finalized, not-closed, authorization-compatible, and CAS-contention-exhausted domain errors; no correction error/path. Depends on: none.

- [ ] **T4 [BE] CREATE** `src/main/kotlin/com/arzov/streeling/core/match/MatchResult.kt` — model reports, prompt markers, audit trail, and `version`; implement explicit distinct-captain transition plus shared-captain `NOT_REPORTED → CONCORDANT_VALIDATED` that writes identical reports with one actor/time and exactly one `SUBMIT_SHARED_CAPTAIN` audit entry. Terminal calls throw. Depends on: T1, T3.

- [ ] **T5 [BE] CREATE** `src/main/kotlin/com/arzov/streeling/core/match/port/MatchResultRepository.kt` — define load, versioned compare-and-set, single prompt-candidate lookup, and create-or-CAS marker contract using server-derived local/visit/both sides. No unconditional `upsert(MatchResult)` API. Depends on: T4.

- [ ] **T6 [BE] CREATE** `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultDocument.kt` — persist `_id=matchId`, `version`, both reports/markers, and ordered audit entries; tolerate missing legacy `version` as zero; no TTL/expiry field. Depends on: T1, T4.

- [ ] **T7 [BE] CREATE** `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultRepositoryMongo.kt` — implement version-filtered compare-and-set and duplicate-key-as-contention behavior; retain latest-match/24h query; create a missing result document when marking prompted; shared marker writes both sides with one timestamp. Never rely on blind read→replace. Depends on: T5, T6.

- [ ] **T8 [BE] CREATE** `src/main/kotlin/com/arzov/streeling/app/match/ReportMatchResultService.kt` — derive neither/local/visit/shared captain mode from both teams, accept no client side, apply the appropriate transition on a fresh copy, and use bounded CAS retry. Shared mode performs one atomic terminal write; retries after terminal follow no-correction. Depends on: T2–T7.

- [ ] **T9 [BE] CREATE** `src/main/kotlin/com/arzov/streeling/app/match/GetMatchResultService.kt` — enforce state-specific privacy: no raw reports for unrelated callers, own-only while partial or concordant, counterpart always hidden for concordant, both reports public only for discrepant. Depends on: T4–T5.

- [ ] **T10 [BE] CREATE** `src/main/kotlin/com/arzov/streeling/app/match/GetPendingResultPromptsService.kt` — return one nullable candidate and preserve repository-owned latest-match/window/no-fallback behavior. Depends on: T5.

- [ ] **T11 [BE] CREATE** `src/main/kotlin/com/arzov/streeling/app/match/MarkResultPromptedService.kt` — derive local/visit/both captain sides, use one timestamp, and execute bounded create-or-CAS retry so a missing aggregate is durable; shared captain marks both sides once. Depends on: T4–T7.

- [ ] **T12 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/core/shared/dto/ErrorCode.kt` — add only required match-result finalized/not-closed/contention codes, reusing generic authorization conventions. Depends on: T3.

- [ ] **T13 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/ui/match/web/MatchDtos.kt` — add report/result/prompt/marker DTOs; report request contains only match ID and score tuple; prompt stays one nullable match-level object without team/color expansion or side selector; counterpart field remains explicitly nullable. Depends on: T4.

- [ ] **T14 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/ui/match/web/MatchRoutes.kt` — mount the four authenticated match-result routes, resolve captain-held team IDs server-side, map domain errors, and preserve discrepancy-only public raw-report responses. No client side/shared flag. Depends on: T8–T13.

- [ ] **T15 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/ui/shared/web/RoutingPlugin.kt` — instantiate the repository/services and inject them into match routes without changing unrelated wiring. Depends on: T7–T14.

- [ ] **T16 [BE] CREATE** `src/test/kotlin/com/arzov/streeling/core/match/MatchResultTest.kt` — cover distinct concordant/discrepant/resubmission/terminal behavior and shared-captain direct transition, identical report values/actor/time, one audit entry, no partial state, and terminal retry rejection. Depends on: T4.

- [ ] **T17 [BE] CREATE** `src/test/kotlin/com/arzov/streeling/core/match/MatchResultEligibilityTest.kt` — cover accepted/null-schedule/status boundaries, exact +1h closure, strict +25h prompt cutoff, and pre-closure exclusion. Depends on: T2.

- [ ] **T18 [BE] CREATE** `src/test/kotlin/com/arzov/streeling/app/match/ReportMatchResultServiceTest.kt` — cover authorization, ordinary side derivation, shared-captain derivation without client side, CAS miss/retry, shared one-write terminal result, and retry-after-terminal rejection. Depends on: T8.

- [ ] **T19 [BE] CREATE** `src/test/kotlin/com/arzov/streeling/app/match/GetMatchResultServiceTest.kt` — map every caller/state combination; assert `counterpartReport=null` for `NOT_REPORTED`, `PARTIALLY_REPORTED`, and `CONCORDANT_VALIDATED`, and both reports visible to unrelated callers only for `DISCREPANT_UNRESOLVED`. Depends on: T9.

- [ ] **T20 [BE] CREATE** `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultRepositoryMongoTest.kt` — integration-test concurrent distinct-side first writes retaining both reports, CAS contention/retry inputs, missing-document prompt creation, shared both-marker write, latest candidate filtering, and no fallback. Depends on: T7.

- [ ] **T21 [BE] CREATE** `src/test/kotlin/com/arzov/streeling/app/match/MarkResultPromptedServiceTest.kt` — cover local/visit/shared side derivation, one shared timestamp, CAS retry, missing match, and non-captain rejection. Depends on: T11.

- [ ] **T22 [BE] CREATE** `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultDocumentTest.kt` — cover version/report/marker/audit round trips, missing-version default, shared identical reports, audit ordering, and absence of TTL fields. Depends on: T6.

## FE — `stg-app`

- [ ] **T23 [FE] CREATE** `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/match/vo/MatchResultState.kt` — mirror the four BE states only. Depends on: N2 contract.

- [ ] **T24 [FE] CREATE** `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/match/MatchResult.kt` — model match ID, state, own report, and nullable counterpart report without assuming all terminal reports are public. Depends on: T23.

- [ ] **T25 [FE] CREATE** `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/match/PendingResultPrompt.kt` — model one match-level prompt with match ID, opponent name, and schedule only; no team/color expansion or reporting side. Depends on: N2 contract.

- [ ] **T26 [FE] MODIFY** `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/port/MatchRepository.kt` — add report/get/pending/mark methods using one nullable prompt and no client-selected side. Depends on: T24–T25.

- [ ] **T27 [FE] CREATE** `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/ReportMatchResultService.kt` — pass token, match ID, and score tuple only; propagate typed failures. Depends on: T26.

- [ ] **T28 [FE] CREATE** `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/GetMatchResultService.kt` — thin result-read service preserving nullable counterpart semantics. Depends on: T26.

- [ ] **T29 [FE] CREATE** `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/GetPendingResultPromptsService.kt` — pass through one nullable prompt; null is a valid no-candidate result. Depends on: T26.

- [ ] **T30 [FE] CREATE** `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/MarkResultPromptedService.kt` — mark by match ID only; server derives ordinary/shared side(s). Depends on: T26.

- [ ] **T30A [FE] MODIFY** `composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/match/web/MatchWebRepository.kt` — implement the four HTTP calls and DTO mappings exactly to T13; no side/shared/team/color fields. Depends on: T23–T30 and N2.

- [ ] **T30B [FE] MODIFY** `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/shared/error/ErrorCodeTranslator.kt` — map only approved match-result errors to existing/new localized keys; preserve unknown fallback. Depends on: T30A.

- [ ] **T31 [FE] CREATE** `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/components/MatchResultPromptBottomSheet.kt` — one local/visit score-tuple form reused by app-open/detail entry points; submit once with no side selector; no unapproved versus/team-logo refinement. Depends on: T27.

- [ ] **T31A [FE] MODIFY** `composeApp/src/commonMain/composeResources/values/strings.xml` — add fallback/brand-language match-result prompt, status, action, and error strings required by T30B/T31/T33 only. Depends on: T30B–T31.

- [ ] **T31B [FE] MODIFY** `composeApp/src/commonMain/composeResources/values-es/strings.xml` — mirror T31A keys in explicit Spanish with exact key parity. Depends on: T31A.

- [ ] **T31C [FE] MODIFY** `composeApp/src/commonMain/composeResources/values-en/strings.xml` — mirror T31A keys in English with exact key parity. Depends on: T31A.

- [ ] **T32 [FE] MODIFY** `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/shared/screen/MainScreen.kt` — on resume fetch one prompt, await successful durable mark before showing it, store one prompt, and submit one tuple; no queue/side selection/navigation expansion. Depends on: T29–T31C.

- [ ] **T33 [FE] MODIFY** `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/screen/MatchDetailScreen.kt` — add standing report/status entry using the same sheet, captain-of-either authorization display, and privacy-safe result rendering; do not infer a reporting side or display concordant counterpart raw metadata. Depends on: T24, T28, T31C.

- [ ] **T34 [FE] CREATE** `composeApp/src/commonTest/kotlin/com/arzov/streeling/app/match/ReportMatchResultServiceTest.kt` — verify exact match-only score submission and typed failure propagation; no side/shared client field exists. Depends on: T27.

- [ ] **T35 [FE] CREATE** `composeApp/src/commonTest/kotlin/com/arzov/streeling/app/match/GetPendingResultPromptsServiceTest.kt` — verify single candidate, null pass-through, failure propagation, and match-level prompt shape without side/team/color fields. Depends on: T25, T29.

## Acceptance mapping and fan-in

| Acceptance | Primary tasks/evidence |
|---|---|
| AC1 captain authorization | T8, T11, T14, T18, T21 |
| AC2 state/concordance/discrepancy | T4, T8, T16, T18 |
| AC3 discrepancy-only public privacy | T9, T13–T14, T19, T24, T33 |
| AC4 idempotency/concurrency | T4–T8, T16, T18, T20 |
| AC5 indefinite private audit | T4, T6–T7, T16, T20, T22 |
| AC6 closure eligibility | T2, T8, T17–T18 |
| AC7 durable one-shot prompt | T5, T7, T10–T11, T20–T21, T25–T32, T35 |
| AC8 no correction | T3–T4, T8, T16, T18 |
| AC9 V3/human acceptance | N5 CTO fan-in and human gate |
| AC10 shared-captain direct validation | T4–T8, T11, T14, T16, T18, T20–T21, T27, T31–T35 |

## Required final evidence

- Exact changed paths and completed task IDs per repository.
- `stg-api`: `./gradlew test` with test count and zero failures.
- `stg-app`: `./gradlew :composeApp:testDebugUnitTest` plus approved platform compile result.
- Targeted search proving no client side selector, no correction path, no concordant counterpart-public wording, and no blind unconditional result replacement.
- Current branch/PR head SHAs, skipped checks with reasons, and preservation refs left unchanged.
- CTO AC1–AC10 mapping before any readiness or merge recommendation.
