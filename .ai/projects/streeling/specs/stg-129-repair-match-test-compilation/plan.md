# Plan — Repair match test compilation broken by STG-18 (PR #24)

Status: approved · Owner: CTO

Central child: `Arzov/arz-org#129` (STG-129)

## Investigation Summary

`Arzov/stg-api#24` ("fix(match): remove feedback prompt receipts", merge `fe2d873`, linked to `STG-18`) is the exact, deliberate scope approved in `STG-18`'s reopened planning record: *"Remove the feedback prompt-receipt model, repository operations, Mongo document/collection/indexes, pending suppression, and account-deletion cleanup … Pending unsubmitted feedback is suppressed only by an existing `match_votes` submission and may reappear on a later app entry after dismissal."* The PR body itself states: *"Validation: V1 static only … tests and all executable checks are explicitly deferred and unmodified"* — i.e., the test breakage was a known, accepted, deferred cost of that merge, not an accident. STG-129 is that deferred repair.

Reading the full production diff (`gh pr diff 24`) resolves the option (a) vs (b) question **per symbol, not per file** — this is not a uniform answer:

**Pure removal, no replacement concept (option b — delete the covering test code):**
- `MatchFeedbackPromptReceipt` (core class) — deleted entirely, no successor type.
- `MatchFeedbackPromptReceiptDocument` (Mongo document) — deleted entirely.
- `MatchFeedbackReadRepository.promptReceiptExists(key)` — removed from the port, no successor method.
- `MatchFeedbackWriteRepository.insertPromptReceipt(receipt)` — removed from the port, no successor method.
- `MatchFeedbackRepositoryMongo`: `promptReceipts` collection, `insertPromptReceiptIdempotently`, `trustedPromptReceiptExists`, `feedbackAccountCleanupFilters`, `promptReceiptIndexes`, `MATCH_FEEDBACK_PROMPT_UNIQUE_INDEX` — all deleted, replaced only by a one-shot legacy-collection drop at startup (`LEGACY_MATCH_FEEDBACK_PROMPT_RECEIPTS_COLLECTION`), which is not a data model and has no corresponding domain/unit-test shape.

**Refactored/simplified behavior, replacement flow still exists (option a — update the test to the current model):**
- `GetPendingPostMatchPromptService`: still exists, same constructor shape minus the removed `promptReceiptExists` check — feedback is now `AVAILABLE` whenever state is `AVAILABLE` (no more "already prompted once" suppression). Still fully unit-testable.
- `MarkPostMatchPromptedService`: still exists but its constructor dropped `feedbackReadRepository`/`feedbackWriteRepository` — it now only marks the result-report prompt state; it no longer participates in feedback at all.
- `DeleteAccountService` → `MatchFeedbackWriteRepository.deleteByUserId`: still exists, still removes the user's authored feedback; only the "and prompt receipts" half of the description is gone.
- `SubmitMatchFeedbackService`: unaffected by PR #24's production diff; its test only needs to drop the now-nonexistent `insertPromptReceipt` port override.

**Conclusion:** neither pure (a) nor pure (b) — this is a symbol-level split. Each of the 6 files gets exactly the treatment matching what happened to the specific symbols it references: delete the sub-parts (imports, fakes, whole `@Test` methods) that exercised now-nonexistent receipt symbols, and update the surviving parts (constructor arity, fake shape, assertions) to compile and pass against the current, still-live flow. No file is 100% delete or 100% mechanical update.

## Approach — File by File

| File | Domain | Treatment |
|---|---|---|
| `src/test/kotlin/.../app/match/GetPendingPostMatchPromptServiceTest.kt` | match | **Mixed.** Delete `FakeFeedbackWriteRepository` (unused — `MarkPostMatchPromptedService` no longer takes a feedback write port); delete `promptReceiptExists` override and the `prompted: Boolean` param from `FakeFeedbackReadRepository`; delete 3 whole `@Test` methods that only exercised receipt suppression/persistence with no current equivalent (`prompt is null when neither section is actionable`, `one shot feedback receipt suppresses feedback but not an independent result action`, `marking an existing private receipt is idempotent`); update 3 `@Test` methods that still test live `MarkPostMatchPromptedService` result-marking behavior by dropping only their `feedbackWriteRepository.receipts` assertions and renaming away from "feedback receipt" language; fix `fixture()`/direct-constructor call sites to the current 4-arg `MarkPostMatchPromptedService` and 4-arg (no `prompted`) `FakeFeedbackReadRepository` shape; drop the now-unused `MatchFeedbackPromptReceipt` import. |
| `src/test/kotlin/.../app/match/SubmitMatchFeedbackServiceTest.kt` | match | **Update only.** `SubmitMatchFeedbackService` itself is untouched by PR #24. Drop the `MatchFeedbackPromptReceipt` import, the `insertPromptReceipt` override in `FakeFeedbackWriteRepository`, the `promptReceiptInserts` counter field, and its one assertion (`assertEquals(0, writes.promptReceiptInserts)`) in `different retry conflicts and no edit path is invoked`. |
| `src/test/kotlin/.../app/user/DeleteAccountServiceTest.kt` | user | **Update only.** Drop the `MatchFeedbackPromptReceipt` import, the `insertPromptReceipt` override and `promptReceiptPresent` var in `FakeMatchFeedbackRepository`; rename the test `execute removes authored feedback and prompt receipts once without deleting match history` to drop "and prompt receipts", and drop its `assertFalse(f.matchFeedback.promptReceiptPresent)` line. The rest of the test (authored-feedback deletion, match-history preservation) is unaffected. |
| `src/test/kotlin/.../core/match/MatchFeedbackTest.kt` | match | **Delete only.** Delete the single trailing `@Test fun \`prompt receipt and lookup key use deterministic match user identity\`()` method (exercises only the deleted `MatchFeedbackPromptReceipt` class) and its now-unused import. No other change — every other test in the file is unrelated to the receipt model. |
| `src/test/kotlin/.../infra/match/mongo/MatchFeedbackDocumentTest.kt` | match (infra) | **Delete only.** Delete the single `@Test fun \`private prompt receipt round-trips deterministic identity and bounded fields\`()` method (exercises only the deleted `MatchFeedbackPromptReceiptDocument`) and its now-unused `MatchFeedbackPromptReceipt` import. No other change. |
| `src/test/kotlin/.../infra/match/mongo/MatchFeedbackRepositoryMongoTest.kt` | match (infra) | **Delete only.** Delete 4 `@Test` methods that exercise now-deleted internal repository functions/constants: `prompt receipt insert is idempotent and malformed duplicate state fails closed`, `first prompt receipt insert succeeds without a stored read and existence validates exact key`, `account cleanup targets authored submissions and receipts by user only`, `prompt receipt unique index is named idempotent and non-ttl`. Drop the now-unused `MatchFeedbackPromptReceipt` import. No other change — the remaining 16 `@Test` methods (submission insert/classify, migration, index planning for `match_votes`) are unaffected by PR #24. |

No production code (`src/main`) changes. No new behavior, no new tests, no coverage target change — this is a pure compilation/test-debt repair scoped exactly to the 6 files and the symbols PR #24 already removed.

## Affected Repos

| Repo | Central branch | Child branch | Changes |
|---|---|---|---|
| Arzov/arz-org | `stg/129-repair-match-test-compilation` | — | Coordination only (zero-diff kickoff if needed); planning artifacts (`plan.md`/`tasks.md`) live here under `projects/streeling/.ai/specs/`. |
| Arzov/stg-api | `stg/129-repair-match-test-compilation` | `fix/stg-129-repair-match-test-compilation` | 6 test files listed above; no `src/main` changes. |

## Domain Impact

None. No entities, endpoints, DTOs, or schema change. Purely test-source realignment with already-shipped production removal.

## Risks

- **Risk:** deleting a `@Test` method could silently drop real coverage if the deleted method actually asserted something still relevant beyond the receipt mechanism. → **Mitigation:** each deletion candidate above was read in full; none asserts anything outside the removed receipt symbols. Where a method mixed live and dead assertions (`GetPendingPostMatchPromptServiceTest.kt`'s 3 "marking …" tests), the live assertion is preserved and only the dead one is dropped — not the whole method.
- **Risk:** `FakeFeedbackReadRepository`/`FakeFeedbackWriteRepository` shape drift could hide a real interface-contract violation if the fakes are updated too "loosely" (e.g., leaving a stray unused parameter that happens to still compile). → **Mitigation:** fakes must exactly implement the current `MatchFeedbackReadRepository`/`MatchFeedbackWriteRepository`/`MarkPostMatchPromptedService` signatures read from `src/main` in this investigation, not a guessed shape.
- **Risk:** fixing only `:compileTestKotlin` without running the full `./gradlew test` could leave newly-runnable-but-failing assertions undiscovered (e.g., a test that now compiles but asserts stale expected values because the "no suppression" behavior changes which matches are returned). → **Mitigation:** acceptance criterion requires full `./gradlew test` human evidence, not just a successful compile.
- **Risk:** scope creep into re-adding receipt-like functionality "to make tests pass easily." → **Mitigation:** explicitly out of scope per the Issue; this plan deletes/updates tests to match already-approved production removal, never reintroduces the removed symbols.

## Validation

`V2` — executable Kotlin test-module change, no external contract change, no production behavior change. Required evidence: human-supplied `./gradlew test` output (per `stg-api/README.md` → *Human validation*) showing `:compileTestKotlin` succeeds and the full test module runs (pass or fail on its own merits, not a compile error), covering all 6 repaired files plus the ordinarily-passing existing suite (no regression).
