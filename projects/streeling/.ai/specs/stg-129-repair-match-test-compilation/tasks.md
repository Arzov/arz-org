# Tasks — Repair match test compilation broken by STG-18 (PR #24)

Status: ready · Executor: CTO (bounded chore) or `tch-developer` if dispatched

Central child: `Arzov/arz-org#129` (STG-129)

## Arzov/stg-api (branch `fix/stg-129-repair-match-test-compilation` from `dev`)

- [ ] T1 MODIFY `src/test/kotlin/com/arzov/streeling/app/match/GetPendingPostMatchPromptServiceTest.kt`
  - Remove import `com.arzov.streeling.core.match.MatchFeedbackPromptReceipt`.
  - Remove the `FakeFeedbackWriteRepository` private class (unused after `MarkPostMatchPromptedService` dropped its feedback-write dependency).
  - In `FakeFeedbackReadRepository`: remove the `prompted: Boolean` constructor param and the `override suspend fun promptReceiptExists(...)` method (interface no longer declares it).
  - In `Fixture` data class: remove the `feedbackWriteRepository` field.
  - In `fixture(...)`: remove the `prompted: Boolean = false` param, remove the `feedbackWrite` local, and change the `markService = MarkPostMatchPromptedService(...)` call from 6 args to the current 4-arg constructor `(matchRepository, teams, resultRepository, clock)`.
  - Delete whole `@Test` method `prompt is null when neither section is actionable` (only reachable via the removed receipt-suppression path; "neither section actionable" is still covered by `shared captain with ineligible feedback receives no prompt`).
  - Delete whole `@Test` method `one shot feedback receipt suppresses feedback but not an independent result action` (tests only the removed receipt-suppression behavior, no current equivalent).
  - Delete whole `@Test` method `marking an existing private receipt is idempotent` (tests only removed receipt-write idempotency; no live assertion remains once receipts are stripped).
  - In `@Test marking revalidates and persists both still valid sections independently`: drop the `assertEquals(1, fixture.feedbackWriteRepository.receipts.size)` and `assertEquals(callerId, fixture.feedbackWriteRepository.receipts.single().userId)` lines; keep the `resultRepository.markedTargets` assertion; rename title to drop "and persists" (e.g. `marking revalidates the result-report prompt target`).
  - In `@Test marking a terminal result persists only the independently valid feedback receipt`: drop the `assertEquals(1, fixture.feedbackWriteRepository.receipts.size)` line; keep the `resultRepository.markedTargets == emptyList()` assertion; rename title (e.g. `marking a terminal result writes no result marker`).
  - In `@Test marking a shared captain feedback only prompt writes no result marker`: drop the two `feedbackWriteRepository.receipts` assertion lines; keep the `resultRepository.markedTargets == emptyList()` assertion.
  - In the two direct-construction tests (`newer timing-ineligible candidate does not hide an older actionable match`, `newer submitted candidate does not hide an older actionable match`): update `FakeFeedbackReadRepository(...)` calls to drop the `prompted = false` named arg.

- [ ] T2 MODIFY `src/test/kotlin/com/arzov/streeling/app/match/SubmitMatchFeedbackServiceTest.kt`
  - Remove import `com.arzov.streeling.core.match.MatchFeedbackPromptReceipt`.
  - In `FakeFeedbackWriteRepository`: remove `override suspend fun insertPromptReceipt(...)` and the `promptReceiptInserts` var.
  - In `@Test different retry conflicts and no edit path is invoked`: remove the `assertEquals(0, writes.promptReceiptInserts)` line.

- [ ] T3 MODIFY `src/test/kotlin/com/arzov/streeling/app/user/DeleteAccountServiceTest.kt`
  - Remove import `com.arzov.streeling.core.match.MatchFeedbackPromptReceipt`.
  - In `FakeMatchFeedbackRepository`: remove `override suspend fun insertPromptReceipt(...)` and the `promptReceiptPresent` var (and its assignment inside `deleteByUserId`).
  - Rename `@Test execute removes authored feedback and prompt receipts once without deleting match history` to `execute removes authored feedback once without deleting match history` and remove the `assertFalse(f.matchFeedback.promptReceiptPresent)` line; keep the remaining assertions (`deletedForUserId`, `deleteCalls`, `authoredSubmissionPresent`, `historyUpdateCalls`, `historyDeleteCalls`).

- [ ] T4 MODIFY `src/test/kotlin/com/arzov/streeling/core/match/MatchFeedbackTest.kt`
  - Delete whole `@Test` method `prompt receipt and lookup key use deterministic match user identity` (tests only the deleted `MatchFeedbackPromptReceipt` class).
  - Remove any now-unused `MatchFeedbackPromptReceipt` import if it becomes unreferenced after the deletion.

- [ ] T5 MODIFY `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackDocumentTest.kt`
  - Delete whole `@Test` method `private prompt receipt round-trips deterministic identity and bounded fields` (tests only the deleted `MatchFeedbackPromptReceiptDocument`).
  - Remove the now-unused `com.arzov.streeling.core.match.MatchFeedbackPromptReceipt` import.

- [ ] T6 MODIFY `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackRepositoryMongoTest.kt`
  - Delete whole `@Test` method `prompt receipt insert is idempotent and malformed duplicate state fails closed` (exercises deleted `insertPromptReceiptIdempotently`).
  - Delete whole `@Test` method `first prompt receipt insert succeeds without a stored read and existence validates exact key` (exercises deleted `insertPromptReceiptIdempotently`/`trustedPromptReceiptExists`/`MatchFeedbackPromptReceiptDocument`).
  - Delete whole `@Test` method `account cleanup targets authored submissions and receipts by user only` (exercises deleted `feedbackAccountCleanupFilters`).
  - Delete whole `@Test` method `prompt receipt unique index is named idempotent and non-ttl` (exercises deleted `promptReceiptIndexes`/`MATCH_FEEDBACK_PROMPT_UNIQUE_INDEX`).
  - Remove the now-unused `com.arzov.streeling.core.match.MatchFeedbackPromptReceipt` import.

- [x] T9 MODIFY `src/test/kotlin/com/arzov/streeling/app/match/GetMatchHistoryServiceTest.kt`
  - Remove the orphaned `override suspend fun promptReceiptExists(key: MatchFeedbackSubmissionKey) = false` line from `FakeFeedbackReadRepository` (interface no longer declares it). No other change in this file.

- [x] T10 MODIFY `src/test/kotlin/com/arzov/streeling/app/match/GetMatchFeedbackStateServiceTest.kt`
  - Remove the orphaned `override suspend fun promptReceiptExists(key: MatchFeedbackSubmissionKey) = false` line from `FakeFeedbackReadRepository` (interface no longer declares it). No other change in this file.

- [x] T11 MODIFY `src/test/kotlin/com/arzov/streeling/core/match/MatchFeedbackTest.kt`
  - Defect 1 (CEO-approved scope amendment, 2026-08-04): fix stale precondition in `current roster and match substitute classification follows the complete fail-closed target matrix` (line ~391). The final assertion passed `outsiderUserId` inside `currentLocalRosterIds` while expecting `OUTSIDER` — a leftover from the removed participant-snapshot evidence model (pre-`25e8f5a`), where the snapshot, not current roster, was authoritative. Under current-roster-only classification (post-`25e8f5a`/STG-18), a user present in `currentLocalRosterIds` is by design `LOCAL_ROSTER` — confirmed by the sibling test `membership changes are reflected each time participation is classified`, which already asserts exactly this. Corrected the setup to `currentLocalRosterIds = emptySet()` (a genuine outsider absent from both rosters), preserving the `OUTSIDER` expectation. `src/main` classification logic (`Match.kt::classifyFeedbackParticipation`, `MatchFeedback.kt::resolveKind`) is unchanged — root cause confirmed as test-side, not production.

- [x] T12 MODIFY `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackRepositoryMongoTest.kt`
  - Defect 2 (CEO-approved scope amendment, 2026-08-04): fix `InvalidTestClassError` on `` `unknown or missing duplicate state fails closed`() ``. Its last expression was `assertFailsWith<IllegalArgumentException>{...}`, returning the caught `Throwable` instead of `Unit`, making the compiled JUnit4 method non-void and invalidating the whole test class. Added a trailing `Unit` statement; expected exception types and tested logic unchanged.

- [x] T7 VALIDATE — human-run `./gradlew test` from `stg-api` root per `README.md` → *Human validation*. Required evidence: `:compileTestKotlin` succeeds; full test module runs; the 8 repaired files' remaining tests pass; no regression in previously-passing tests outside these 8 files.
  - Result (2026-08-04, commit `0442ca0`): `BUILD SUCCESSFUL` — all tests pass, including the two defects fixed in T11/T12.

## Arzov/arz-org (branch `stg/129-repair-match-test-compilation`, coordination only)

- [ ] T8 No central-repo product change. Retain only the zero-diff kickoff commit if the central branch head would otherwise equal its PR base at work start; the `plan.md`/`tasks.md` in this folder are the durable planning artifacts.

## Notes

- No `src/main` file is touched by any task above — confirmed against the full `stg-api#24` production diff during planning.
- Task order T1–T6 is independent (6 disjoint files); T7 depends on T1–T6 all being applied; T8 is independent coordination.
- **Scope amendment (fan-in, 2026-08-04):** `tch-developer`'s static review during T1 found two more files outside the original allowlist that also implemented the removed `MatchFeedbackReadRepository.promptReceiptExists` in a local `FakeFeedbackReadRepository`, and would still break `:compileTestKotlin` after T1–T6: `GetMatchHistoryServiceTest.kt` and `GetMatchFeedbackStateServiceTest.kt`. Added as T9/T10, same single-line-removal pattern as T1's `promptReceiptExists` deletion, no other change. Original scope was 6 files; actual scope is 8.
- **Scope amendment (CEO-approved, 2026-08-04):** the first human-run `./gradlew test` (T7) surfaced 2 pre-existing defects unrelated to T1–T10 (both predate PR #24/STG-18, confirmed by `git log`/`git blame`) that were blocking a clean `BUILD SUCCESSFUL`. CEO authorized fixing both within this same branch rather than filing separate Issues. Added as T11 (test-side fix, investigated and confirmed *not* a production bug) and T12 (mechanical JUnit4 void-return fix). See T11/T12 above for root cause and fix detail.
