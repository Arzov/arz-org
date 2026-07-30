# Tasks — Post-Match Player Feedback

Status: in-progress · Executor: Developer · Fan-in owner: CTO

Central child: `Arzov/arz-org#18` · Spec: `projects/streeling/.ai/specs/stg-18-post-match-feedback/spec.md`

Each task changes exactly one file. A developer reports completed IDs and evidence; only the CTO updates this checklist after fan-in.

## Node A1 — API Domain and Ports

Dependencies: branch/PR topology and frozen `plan.md` contract. Independently ready with B1.

- [ ] A1.1 MODIFY `src/main/kotlin/com/arzov/streeling/core/match/Match.kt` — add versioned participant snapshot/evidence fields and fail-closed participation classification without changing result permissions.
- [ ] A1.2 CREATE `src/main/kotlin/com/arzov/streeling/core/match/MatchFeedback.kt` — define immutable submission/target/tag/category/participation/evidence/state models, normalization, code-point validation, severe-comment rule, deterministic ID, and canonical payload hash input.
- [ ] A1.3 DELETE `src/main/kotlin/com/arzov/streeling/core/match/MatchVote.kt` — remove the mutable per-target vote domain scaffold.
- [ ] A1.4 CREATE `src/main/kotlin/com/arzov/streeling/core/match/exception/MatchFeedbackExceptions.kt` — add coded eligibility, overlap, dual-roster, validation, and immutable-conflict exceptions.
- [ ] A1.5 MODIFY `src/main/kotlin/com/arzov/streeling/core/shared/dto/ErrorCode.kt` — register stable `MATCH_FEEDBACK_*` codes used by API and app localization.
- [ ] A1.6 CREATE `src/main/kotlin/com/arzov/streeling/core/match/port/MatchFeedbackReadRepository.kt` — define single/batched submission lookup and prompt-receipt query ports with no public raw-reader use case.
- [ ] A1.7 CREATE `src/main/kotlin/com/arzov/streeling/core/match/port/MatchFeedbackWriteRepository.kt` — define insert-only submission, prompt-receipt insert, migration/index initialization, and account-deletion cleanup ports.
- [ ] A1.8 DELETE `src/main/kotlin/com/arzov/streeling/core/match/port/MatchVoteReadRepository.kt` — remove legacy raw search/list operations.
- [ ] A1.9 DELETE `src/main/kotlin/com/arzov/streeling/core/match/port/MatchVoteWriteRepository.kt` — remove legacy mutable save/delete surface.
- [ ] A1.10 MODIFY `src/main/kotlin/com/arzov/streeling/core/match/port/MatchRepository.kt` — add snapshot-aware History/prompt candidate contract while retaining STG-16 result contracts.
- [ ] A1.11 CREATE `src/test/kotlin/com/arzov/streeling/core/match/MatchFeedbackTest.kt` — cover normalization, taxonomy, bounds, Unicode code points, severe tags, deterministic identity/hash input, and participation target matrix.

## Node A2 — API Persistence and Migration

Dependencies: A1. Path-disjoint from A3 after A1 fan-in.

- [ ] A2.1 MODIFY `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchDocument.kt` — serialize/deserialize participant snapshots and preserve absent-snapshot legacy compatibility.
- [ ] A2.2 CREATE `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackDocument.kt` — map schema-v1 immutable submissions and private prompt receipts without logging raw fields.
- [ ] A2.3 DELETE `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchVoteDocument.kt` — remove the mutable legacy document codec.
- [ ] A2.4 CREATE `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackRepositoryMongo.kt` — retain `match_votes`, implement insert-only duplicate/hash classification, batched lookup, receipt storage/cleanup, approved legacy-record discard, incompatible-index replacement, named indexes, and no TTL.
- [ ] A2.5 DELETE `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchVoteRepositoryMongo.kt` — remove legacy upsert/search/index behavior.
- [ ] A2.6 MODIFY `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchRepositoryMongo.kt` — make History/prompt selection snapshot-aware, include substitutes and legacy fallback, represent dual roster explicitly, and preserve Mongo pagination/sort.
- [ ] A2.7 CREATE `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackDocumentTest.kt` — verify schema-v1 round trip and that metadata mapping does not expose raw payload through response models.
- [ ] A2.8 CREATE `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackRepositoryMongoTest.kt` — cover atomic insert, exact/different retry including duplicate races, batched lookup, receipt/account cleanup, legacy discard, index idempotency/conflict failure, and no TTL.
- [ ] A2.9 MODIFY `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchRepositoryMongoTest.kt` — cover snapshot History discovery, dual roster, overlap, substitute, legacy-current-roster fallback, timing OR condition, and result-independence.

## Node A3 — API Application Services

Dependencies: A1. Path-disjoint from A2 after A1 fan-in.

- [ ] A3.1 MODIFY `src/main/kotlin/com/arzov/streeling/app/match/AcceptMatchService.kt` — atomically capture local/visit roster snapshots when a match becomes `ACCEPTED`.
- [ ] A3.2 MODIFY `src/main/kotlin/com/arzov/streeling/app/match/AcceptCoverService.kt` — reject either-roster members before substitute acceptance and append valid substitutes to participation evidence.
- [ ] A3.3 CREATE `src/main/kotlin/com/arzov/streeling/app/match/GetMatchFeedbackStateService.kt` — derive `AVAILABLE`/`SUBMITTED`/`INELIGIBLE`, exact targets, evidence source, and stable reason independent of results.
- [ ] A3.4 CREATE `src/main/kotlin/com/arzov/streeling/app/match/SubmitMatchFeedbackService.kt` — authorize and normalize one/both targets, enforce atomic immutable submission, and classify exact versus conflicting retry.
- [ ] A3.5 CREATE `src/main/kotlin/com/arzov/streeling/app/match/GetPendingPostMatchPromptService.kt` — compose the most-recent eligible feedback candidate with the unchanged pending-result action for the same match.
- [ ] A3.6 CREATE `src/main/kotlin/com/arzov/streeling/app/match/MarkPostMatchPromptedService.kt` — revalidate and independently persist result marker and/or feedback receipt.
- [ ] A3.7 MODIFY `src/main/kotlin/com/arzov/streeling/app/match/GetMatchHistoryService.kt` — batch-enrich History with feedback state/targets/reasons without raw feedback or N+1 reads.
- [ ] A3.8 DELETE `src/main/kotlin/com/arzov/streeling/app/match/VoteOnMatchService.kt` — remove mutable legacy write behavior.
- [ ] A3.9 DELETE `src/main/kotlin/com/arzov/streeling/app/match/GetMatchVotesService.kt` — remove authenticated raw feedback retrieval.
- [ ] A3.10 MODIFY `src/main/kotlin/com/arzov/streeling/core/match/MatchHistoryEntry.kt` — carry snapshot evidence and server-derived feedback action metadata including dual-roster ineligibility.
- [ ] A3.11 CREATE `src/test/kotlin/com/arzov/streeling/app/match/AcceptMatchServiceTest.kt` — prove accepted-match snapshot capture for both rosters.
- [ ] A3.12 CREATE `src/test/kotlin/com/arzov/streeling/app/match/AcceptCoverServiceTest.kt` — prove roster/substitute overlap rejection and valid substitute evidence update.
- [ ] A3.13 CREATE `src/test/kotlin/com/arzov/streeling/app/match/GetMatchFeedbackStateServiceTest.kt` — cover timing OR logic, result-independence, regular/substitute/dual/overlap/outsider, submitted state, and legacy evidence.
- [ ] A3.14 CREATE `src/test/kotlin/com/arzov/streeling/app/match/SubmitMatchFeedbackServiceTest.kt` — cover one-target/two-target authorization, validation, atomicity, exact idempotency, different retry conflict, and no edits.
- [ ] A3.15 CREATE `src/test/kotlin/com/arzov/streeling/app/match/GetPendingPostMatchPromptServiceTest.kt` — cover result-only, feedback-only, combined, no-action, one-shot receipt, and result-consensus independence.
- [ ] A3.16 MODIFY `src/test/kotlin/com/arzov/streeling/app/match/GetMatchHistoryServiceTest.kt` — cover batched feedback enrichment and privacy-safe History state.

## Node A4 — API Web, Wiring, Privacy, and Cleanup

Dependencies: A2 and A3. Serial owner for shared API wiring.

- [ ] A4.1 MODIFY `src/main/kotlin/com/arzov/streeling/ui/match/web/MatchDtos.kt` — replace legacy vote DTOs with submission/prompt/History metadata DTOs that never return raw feedback.
- [ ] A4.2 MODIFY `src/main/kotlin/com/arzov/streeling/ui/match/web/MatchRoutes.kt` — add submit/prompt/mark routes, map stable statuses/codes, enrich History, and remove legacy raw read/write routes.
- [ ] A4.3 MODIFY `src/main/kotlin/com/arzov/streeling/ui/shared/web/RoutingPlugin.kt` — wire feedback repository/services, run idempotent migration/index setup, and retain existing result services/routes.
- [ ] A4.4 MODIFY `src/main/kotlin/com/arzov/streeling/app/user/DeleteAccountService.kt` — remove authored feedback and prompt receipts while preserving match history.
- [ ] A4.5 MODIFY `src/test/kotlin/com/arzov/streeling/app/user/DeleteAccountServiceTest.kt` — verify both feedback stores are cleaned and history is untouched.
- [ ] A4.6 MODIFY `src/test/kotlin/com/arzov/streeling/ui/match/web/MatchHistoryResponseMappingTest.kt` — prove only feedback state/targets/reason are serialized and raw fields/author are absent.
- [ ] A4.7 CREATE `src/test/kotlin/com/arzov/streeling/ui/match/web/MatchFeedbackRoutesTest.kt` — verify authentication, first/exact/different status codes, prompt/mark shapes, validation codes, legacy-route unavailability, and response privacy.

## Node B1 — App Domain and Network Contract

Dependencies: branch/PR topology and frozen `plan.md` wire contract. Independently ready with A1.

- [ ] B1.1 CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/match/MatchFeedback.kt` — define feedback state/target/tag/reason/submission models without public raw-reader models.
- [ ] B1.2 DELETE `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/match/MatchVote.kt` — remove legacy raw-vote model.
- [ ] B1.3 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/match/PendingResultPrompt.kt` — evolve the prompt model into composed post-match result/feedback section metadata while keeping result fields explicit.
- [ ] B1.4 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/match/MatchHistoryEntry.kt` — add server-derived feedback state/targets/reason.
- [ ] B1.5 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/port/MatchRepository.kt` — replace legacy raw vote operations with submit/get-prompt/mark-post-match operations.
- [ ] B1.6 CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/SubmitMatchFeedbackService.kt` — expose the bounded feedback submission use case.
- [ ] B1.7 CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/GetPendingPostMatchPromptService.kt` — expose the composed nullable prompt use case.
- [ ] B1.8 CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/MarkPostMatchPromptedService.kt` — expose one-shot post-match prompt marking.
- [ ] B1.9 DELETE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/VoteOnMatchService.kt` — remove legacy mutable client use case.
- [ ] B1.10 DELETE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/GetMatchVotesService.kt` — remove raw feedback client use case.
- [ ] B1.11 CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/match/web/MatchFeedbackDtos.kt` — define private request/status/prompt DTOs and normalized domain mapping with no raw read response.
- [ ] B1.12 DELETE `composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/match/web/VoteDtos.kt` — remove raw vote DTOs.
- [ ] B1.13 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/match/web/MatchDtos.kt` — map History feedback metadata and stable enums/reasons.
- [ ] B1.14 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/match/web/MatchWebRepository.kt` — call submit/pending-post-match/mark endpoints, remove raw legacy calls, preserve existing result endpoints, and map structured errors.
- [ ] B1.15 CREATE `composeApp/src/commonTest/kotlin/com/arzov/streeling/core/match/MatchFeedbackTest.kt` — test app-side form bounds/tag metadata/code-point presentation helpers while keeping API authoritative.
- [ ] B1.16 CREATE `composeApp/src/commonTest/kotlin/com/arzov/streeling/infra/match/web/MatchFeedbackDtosTest.kt` — test prompt/submission mapping and absence of raw read models.
- [ ] B1.17 MODIFY `composeApp/src/commonTest/kotlin/com/arzov/streeling/infra/match/web/MatchHistoryDtosTest.kt` — test `AVAILABLE`/`SUBMITTED`/`INELIGIBLE`, targets, and dual-roster reason mapping.

## Node B2 — App Shared Modal, History, Localization, and Accessibility

Dependencies: B1. May proceed while A2–A4 execute because the wire contract is frozen.

- [ ] B2.1 CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/components/PostMatchModalState.kt` — implement the pure independent-section reducer, drafts, success locks, failures, and retry-only-failed transitions.
- [ ] B2.2 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/components/MatchResultPromptBottomSheet.kt` — make the existing sheet the shared conditional result/feedback modal with one/two-target forms, validation, accessibility, and independent submissions.
- [ ] B2.3 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/shared/screen/MainScreen.kt` — replace result-only resume orchestration with composed fetch/mark/show logic and preserve the one-shot mechanism.
- [ ] B2.4 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/screen/HistoryScreen.kt` — expose pending feedback through the same modal, retain result action independence, show dual-roster information, and refresh state after section success.
- [ ] B2.5 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/shared/error/ErrorCodeTranslator.kt` — map all `MATCH_FEEDBACK_*` codes to localized resources.
- [ ] B2.6 MODIFY `composeApp/src/commonMain/composeResources/values/strings.xml` — add fallback Spanish modal/tag/validation/retry/History/ineligibility/accessibility/error copy.
- [ ] B2.7 MODIFY `composeApp/src/commonMain/composeResources/values-es/strings.xml` — add explicit Spanish keys matching fallback exactly.
- [ ] B2.8 MODIFY `composeApp/src/commonMain/composeResources/values-en/strings.xml` — add English keys matching the Spanish/fallback key set.
- [ ] B2.9 CREATE `composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/match/components/PostMatchModalStateTest.kt` — exhaustively cover result-only, feedback-only, combined, partial network failure, draft preservation, success lock, and failed-section retry.
- [ ] B2.10 MODIFY `composeApp/src/commonTest/kotlin/com/arzov/streeling/app/match/MatchHistoryPresentationTest.kt` — cover feedback action, submitted state, dual-roster message, and result/feedback independence.
- [ ] B2.11 CREATE `composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/match/components/PostMatchFeedbackFormTest.kt` — cover zero preselection, one/two required targets, stars/tags/comment validation, severe explanations, Unicode count, and accessibility semantics.

## Node F1 — CTO Fan-In

Dependencies: A4 and B2 with all package evidence.

- [ ] F1.1 API V3 — full build/test/lint plus clean ≥95% line, branch, and function coverage for changed executable code; map every API acceptance and disclose skips.
- [ ] F1.2 App V3 — full KMP build/test/lint plus clean ≥95% line, branch, and function coverage for changed executable code; map every app acceptance and disclose skips.
- [ ] F1.3 Cross-repository contract review — verify route/DTO/error enum parity, result independence, modal transitions, History state, localization keys, privacy, migration, and account cleanup.
- [ ] F1.4 Targeted negative search — prove no `/vote-match`, `/match-votes`, raw feedback response/reader, legacy scaffold import, TTL, public rating, automated consequence, raw-payload logging, or product gitlink change remains.
- [ ] F1.5 Evidence fan-in — update this checklist only from verified reports; record exact commits/PR heads/checks/coverage/risks on `Arzov/arz-org#18`; request human review/closure only after all evidence passes.

## Implementation Work-Package Envelopes

### API contract/persistence package (`A1` + `A2`, then `A3`/`A4`)

1. **Repository and working directory:** `Arzov/stg-api`; `/Users/franco.barrientos/Documents/Arzov/arz-org/projects/streeling/stg-api`.
2. **Task IDs and objective:** execute assigned `A1.*`/`A2.*` (or the later dependency-ready `A3.*`/`A4.*`) for STG-18 exactly as listed above; replace legacy votes with private immutable feedback and snapshot-aware authorization.
3. **Allowed writes:** only the exact one-file task paths assigned from Node A1/A2/A3/A4; tests paired with that package; never `tasks.md`.
4. **Forbidden writes:** all unassigned paths; `spec.md`, `plan.md`, `tasks.md`; app/central repos; credentials/generated/build artifacts; `.git`; submodule pointers; result semantics; public readers; deployment/config outside listed wiring.
5. **Dependencies:** branch/PR topology; A1 before A2/A3; A2+A3 before A4; predecessor evidence must include exact changed paths and targeted tests.
6. **Frozen contracts:** every contract in `spec.md` and `plan.md`, especially result independence, timing OR rule, target matrix, overlap/dual fail-closed, immutable exact-retry semantics, schema/index migration, privacy, no TTL/consequences, and account cleanup.
7. **Acceptance criteria:** assigned task descriptions plus mapped API acceptance in the V3 plan; preserve unrelated changes and stop on contradictions.
8. **Validation level:** `V3`; package-targeted tests first, then repository full build/test/lint/coverage when package fan-in requests it; clean ≥95% line/branch/function coverage for changed executable code.
9. **Expected evidence:** completed IDs; exact created/modified/deleted paths; commands/results; clean coverage; migration/index receipts from tests; targeted privacy/legacy searches; skipped checks and blockers.
10. **External-mutation boundary:** no Git/GitHub, branch, commit, push, PR, database, deployment, publication, spend, outreach, or other external mutation. Local test databases only when explicitly configured by the repository test harness.

### App package (`B1`, then `B2`)

1. **Repository and working directory:** `Arzov/stg-app`; `/Users/franco.barrientos/Documents/Arzov/arz-org/projects/streeling/stg-app`.
2. **Task IDs and objective:** execute assigned `B1.*` or dependency-ready `B2.*` for STG-18 exactly as listed above; consume the frozen private feedback contract and extend the existing modal with independent sections.
3. **Allowed writes:** only the exact one-file task paths assigned from Node B1/B2; tests/resources paired with that package; never `tasks.md`.
4. **Forbidden writes:** all unassigned paths; `spec.md`, `plan.md`, `tasks.md`; API/central repos; credentials/generated/build artifacts; `.git`; submodule pointers; result semantics; raw feedback reader; deployment/publication.
5. **Dependencies:** branch/PR topology and frozen wire contract for B1; verified B1 evidence for B2. B1 is independent of A1; B2 may proceed while API persistence executes.
6. **Frozen contracts:** server-derived eligibility/targets, no raw feedback, three History states, exact dual-roster message semantics, no preselection, one/two-target requirement, independent section writes/retries, localization/accessibility, and no automated consequences.
7. **Acceptance criteria:** assigned task descriptions plus mapped app acceptance in the V3 plan; partial failure must preserve failed input and lock only successful sections.
8. **Validation level:** `V3`; targeted common tests first, then full KMP build/test/lint/coverage at fan-in; clean ≥95% line/branch/function coverage for changed executable code.
9. **Expected evidence:** completed IDs; exact created/modified/deleted paths; commands/results; clean coverage; DTO/error/resource parity; reducer transition evidence; accessibility/localization checks; skipped checks and blockers.
10. **External-mutation boundary:** no Git/GitHub, branch, commit, push, PR, deployment, publication, spend, outreach, or other external mutation.
