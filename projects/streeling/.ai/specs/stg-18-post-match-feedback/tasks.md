# Tasks — Post-Match Player Feedback

Status: in-progress (reopened correction) · Executor: Developer · Fan-in owner: CTO

Central child: `Arzov/arz-org#18` · Spec: `projects/streeling/.ai/specs/stg-18-post-match-feedback/spec.md`

Each task changes exactly one file. A developer reports completed IDs and evidence; only the CTO updates this checklist after fan-in.

## Node A1 — API Domain and Ports

Dependencies: branch/PR topology and frozen `plan.md` contract. Independently ready with B1.

- [x] A1.1 MODIFY `src/main/kotlin/com/arzov/streeling/core/match/Match.kt` — add versioned participant snapshot/evidence fields and fail-closed participation classification without changing result permissions.
- [x] A1.2 CREATE `src/main/kotlin/com/arzov/streeling/core/match/MatchFeedback.kt` — define immutable submission/target/tag/category/participation/evidence/state models, normalization, code-point validation, severe-comment rule, deterministic ID, and direct normalized-target equality.
- [x] A1.3 DELETE `src/main/kotlin/com/arzov/streeling/core/match/MatchVote.kt` — remove the mutable per-target vote domain scaffold.
- [x] A1.4 CREATE `src/main/kotlin/com/arzov/streeling/core/match/exception/MatchFeedbackExceptions.kt` — add coded eligibility, overlap, dual-roster, validation, and immutable-conflict exceptions.
- [x] A1.5 MODIFY `src/main/kotlin/com/arzov/streeling/core/shared/dto/ErrorCode.kt` — register stable `MATCH_FEEDBACK_*` codes used by API and app localization.
- [x] A1.6 CREATE `src/main/kotlin/com/arzov/streeling/core/match/port/MatchFeedbackReadRepository.kt` — define single/batched submission lookup and prompt-receipt query ports with no public raw-reader use case.
- [x] A1.7 CREATE `src/main/kotlin/com/arzov/streeling/core/match/port/MatchFeedbackWriteRepository.kt` — define insert-only submission, prompt-receipt insert, migration/index initialization, and account-deletion cleanup ports.
- [x] A1.8 DELETE `src/main/kotlin/com/arzov/streeling/core/match/port/MatchVoteReadRepository.kt` — remove legacy raw search/list operations.
- [x] A1.9 DELETE `src/main/kotlin/com/arzov/streeling/core/match/port/MatchVoteWriteRepository.kt` — remove legacy mutable save/delete surface.
- [x] A1.10 MODIFY `src/main/kotlin/com/arzov/streeling/core/match/port/MatchRepository.kt` — add snapshot-aware History/prompt candidate contract while retaining STG-16 result contracts.
- [x] A1.11 CREATE `src/test/kotlin/com/arzov/streeling/core/match/MatchFeedbackTest.kt` — cover normalization, taxonomy, bounds, Unicode code points, severe tags, deterministic identity/direct target equality, and participation target matrix.

## Node A2 — API Persistence and Migration

Dependencies: A1. Path-disjoint from A3 after A1 fan-in.

- [x] A2.1 MODIFY `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchDocument.kt` — serialize/deserialize participant snapshots and preserve absent-snapshot legacy compatibility.
- [x] A2.2 CREATE `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackDocument.kt` — map immutable submissions with scalar participation and standard immutable timestamps, plus private prompt receipts, without logging raw fields.
- [x] A2.3 DELETE `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchVoteDocument.kt` — remove the mutable legacy document codec.
- [x] A2.4 CREATE `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackRepositoryMongo.kt` — retain `match_votes`, implement insert-only duplicate/direct-target classification, batched lookup, receipt storage/cleanup, shape-aware legacy discard/interim transformation, incompatible-index replacement, named indexes, and no TTL.
- [x] A2.5 DELETE `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchVoteRepositoryMongo.kt` — remove legacy upsert/search/index behavior.
- [x] A2.6 MODIFY `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchRepositoryMongo.kt` — make History/prompt selection snapshot-aware, include substitutes and legacy fallback, represent dual roster explicitly, and preserve Mongo pagination/sort.
- [x] A2.7 CREATE `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackDocumentTest.kt` — verify simplified-document round trip, scalar participation, equal immutable timestamps, and bounded private metadata.
- [x] A2.8 CREATE `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackRepositoryMongoTest.kt` — cover atomic insert, exact/different direct-target retry including duplicate races, batched lookup, receipt/account cleanup, shape-aware migration, index idempotency/conflict failure, and no TTL.
- [x] A2.9 MODIFY `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchRepositoryMongoTest.kt` — cover snapshot History discovery, dual roster, overlap, substitute, legacy-current-roster fallback, timing OR condition, and result-independence.

## Node A3 — API Application Services

Dependencies: A1. Path-disjoint from A2 after A1 fan-in.

- [x] A3.1 MODIFY `src/main/kotlin/com/arzov/streeling/app/match/AcceptMatchService.kt` — atomically capture local/visit roster snapshots when a match becomes `ACCEPTED`.
- [x] A3.2 MODIFY `src/main/kotlin/com/arzov/streeling/app/match/AcceptCoverService.kt` — reject either-roster members before substitute acceptance and append valid substitutes to participation evidence.
- [x] A3.3 CREATE `src/main/kotlin/com/arzov/streeling/app/match/GetMatchFeedbackStateService.kt` — derive `AVAILABLE`/`SUBMITTED`/`INELIGIBLE`, exact targets, evidence source, and stable reason independent of results.
- [x] A3.4 CREATE `src/main/kotlin/com/arzov/streeling/app/match/SubmitMatchFeedbackService.kt` — authorize and normalize one/both targets, set equal immutable creation/update timestamps, enforce atomic immutable submission, and classify exact versus conflicting retry.
- [x] A3.5 CREATE `src/main/kotlin/com/arzov/streeling/app/match/GetPendingPostMatchPromptService.kt` — compose the most-recent eligible feedback candidate with the unchanged pending-result action for the same match.
- [x] A3.6 CREATE `src/main/kotlin/com/arzov/streeling/app/match/MarkPostMatchPromptedService.kt` — revalidate and independently persist result marker and/or feedback receipt.
- [x] A3.7 MODIFY `src/main/kotlin/com/arzov/streeling/app/match/GetMatchHistoryService.kt` — batch-enrich History with feedback state/targets/reasons without raw feedback or N+1 reads.
- [x] A3.8 DELETE `src/main/kotlin/com/arzov/streeling/app/match/VoteOnMatchService.kt` — remove mutable legacy write behavior.
- [x] A3.9 DELETE `src/main/kotlin/com/arzov/streeling/app/match/GetMatchVotesService.kt` — remove authenticated raw feedback retrieval.
- [x] A3.10 MODIFY `src/main/kotlin/com/arzov/streeling/core/match/MatchHistoryEntry.kt` — carry snapshot evidence and server-derived feedback action metadata including dual-roster ineligibility.
- [x] A3.11 CREATE `src/test/kotlin/com/arzov/streeling/app/match/AcceptMatchServiceTest.kt` — prove accepted-match snapshot capture for both rosters.
- [x] A3.12 CREATE `src/test/kotlin/com/arzov/streeling/app/match/AcceptCoverServiceTest.kt` — prove roster/substitute overlap rejection and valid substitute evidence update.
- [x] A3.13 CREATE `src/test/kotlin/com/arzov/streeling/app/match/GetMatchFeedbackStateServiceTest.kt` — cover timing OR logic, result-independence, regular/substitute/dual/overlap/outsider, submitted state, and legacy evidence.
- [x] A3.14 CREATE `src/test/kotlin/com/arzov/streeling/app/match/SubmitMatchFeedbackServiceTest.kt` — cover one-target/two-target authorization, validation, atomicity, direct normalized-target idempotency, different retry conflict, equal immutable timestamps, and no edits.
- [x] A3.15 CREATE `src/test/kotlin/com/arzov/streeling/app/match/GetPendingPostMatchPromptServiceTest.kt` — cover result-only, feedback-only, combined, no-action, one-shot receipt, and result-consensus independence.
- [x] A3.16 MODIFY `src/test/kotlin/com/arzov/streeling/app/match/GetMatchHistoryServiceTest.kt` — cover batched feedback enrichment and privacy-safe History state.

## Node A4 — API Web, Wiring, Privacy, and Cleanup

Dependencies: A2 and A3. Serial owner for shared API wiring.

- [x] A4.1 MODIFY `src/main/kotlin/com/arzov/streeling/ui/match/web/MatchDtos.kt` — replace legacy vote DTOs with submission/prompt/History metadata DTOs that never return raw feedback.
- [x] A4.2 MODIFY `src/main/kotlin/com/arzov/streeling/ui/match/web/MatchRoutes.kt` — add submit/prompt/mark routes, map stable statuses/codes, enrich History, and remove legacy raw read/write routes.
- [x] A4.3 MODIFY `src/main/kotlin/com/arzov/streeling/ui/shared/web/RoutingPlugin.kt` — wire feedback repository/services, run idempotent migration/index setup, and retain existing result services/routes.
- [x] A4.4 MODIFY `src/main/kotlin/com/arzov/streeling/app/user/DeleteAccountService.kt` — remove authored feedback and prompt receipts while preserving match history.
- [x] A4.5 MODIFY `src/test/kotlin/com/arzov/streeling/app/user/DeleteAccountServiceTest.kt` — verify both feedback stores are cleaned and history is untouched.
- [x] A4.6 MODIFY `src/test/kotlin/com/arzov/streeling/ui/match/web/MatchHistoryResponseMappingTest.kt` — prove only feedback state/targets/reason are serialized and raw fields/author are absent.
- [x] A4.7 CREATE `src/test/kotlin/com/arzov/streeling/ui/match/web/MatchFeedbackRoutesTest.kt` — verify authentication, first/exact/different status codes, prompt/mark shapes, validation codes, legacy-route unavailability, and response privacy.

## Node B1 — App Domain and Network Contract

Dependencies: branch/PR topology and frozen `plan.md` wire contract. Independently ready with A1.

- [x] B1.1 CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/match/MatchFeedback.kt` — define feedback state/target/tag/reason/submission models without public raw-reader models.
- [x] B1.2 DELETE `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/match/MatchVote.kt` — remove legacy raw-vote model.
- [x] B1.3 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/match/PendingResultPrompt.kt` — evolve the prompt model into composed post-match result/feedback section metadata while keeping result fields explicit.
- [x] B1.4 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/match/MatchHistoryEntry.kt` — add server-derived feedback state/targets/reason.
- [x] B1.5 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/port/MatchRepository.kt` — replace legacy raw vote operations with submit/get-prompt/mark-post-match operations.
- [x] B1.6 CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/SubmitMatchFeedbackService.kt` — expose the bounded feedback submission use case.
- [x] B1.7 CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/GetPendingPostMatchPromptService.kt` — expose the composed nullable prompt use case.
- [x] B1.8 CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/MarkPostMatchPromptedService.kt` — expose one-shot post-match prompt marking.
- [x] B1.9 DELETE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/VoteOnMatchService.kt` — remove legacy mutable client use case.
- [x] B1.10 DELETE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/GetMatchVotesService.kt` — remove raw feedback client use case.
- [x] B1.11 CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/match/web/MatchFeedbackDtos.kt` — define private request/status/prompt DTOs and normalized domain mapping with no raw read response.
- [x] B1.12 DELETE `composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/match/web/VoteDtos.kt` — remove raw vote DTOs.
- [x] B1.13 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/match/web/MatchDtos.kt` — map History feedback metadata and stable enums/reasons.
- [x] B1.14 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/match/web/MatchWebRepository.kt` — call submit/pending-post-match/mark endpoints, remove raw legacy calls, preserve existing result endpoints, and map structured errors.
- [x] B1.15 CREATE `composeApp/src/commonTest/kotlin/com/arzov/streeling/core/match/MatchFeedbackTest.kt` — test app-side form bounds/tag metadata/code-point presentation helpers while keeping API authoritative.
- [x] B1.16 CREATE `composeApp/src/commonTest/kotlin/com/arzov/streeling/infra/match/web/MatchFeedbackDtosTest.kt` — test prompt/submission mapping and absence of raw read models.
- [x] B1.17 MODIFY `composeApp/src/commonTest/kotlin/com/arzov/streeling/infra/match/web/MatchHistoryDtosTest.kt` — test `AVAILABLE`/`SUBMITTED`/`INELIGIBLE`, targets, and dual-roster reason mapping.

## Node B2 — App Shared Modal, History, Localization, and Accessibility

Dependencies: B1. May proceed while A2–A4 execute because the wire contract is frozen.

- [x] B2.1 CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/components/PostMatchModalState.kt` — implement the pure independent-section reducer, drafts, success locks, failures, and retry-only-failed transitions.
- [x] B2.2 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/components/MatchResultPromptBottomSheet.kt` — make the existing sheet the shared conditional result/feedback modal with one/two-target forms, validation, accessibility, and independent submissions.
- [x] B2.3 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/shared/screen/MainScreen.kt` — replace result-only resume orchestration with composed fetch/mark/show logic and preserve the one-shot mechanism.
- [x] B2.4 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/screen/HistoryScreen.kt` — expose pending feedback through the same modal, retain result action independence, show dual-roster information, and refresh state after section success.
- [x] B2.5 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/shared/error/ErrorCodeTranslator.kt` — map all `MATCH_FEEDBACK_*` codes to localized resources.
- [x] B2.6 MODIFY `composeApp/src/commonMain/composeResources/values/strings.xml` — add fallback Spanish modal/tag/validation/retry/History/ineligibility/accessibility/error copy.
- [x] B2.7 MODIFY `composeApp/src/commonMain/composeResources/values-es/strings.xml` — add explicit Spanish keys matching fallback exactly.
- [x] B2.8 MODIFY `composeApp/src/commonMain/composeResources/values-en/strings.xml` — add English keys matching the Spanish/fallback key set.
- [x] B2.9 CREATE `composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/match/components/PostMatchModalStateTest.kt` — exhaustively cover result-only, feedback-only, combined, partial network failure, draft preservation, success lock, and failed-section retry.
- [x] B2.10 MODIFY `composeApp/src/commonTest/kotlin/com/arzov/streeling/app/match/MatchHistoryPresentationTest.kt` — cover feedback action, submitted state, dual-roster message, and result/feedback independence.
- [x] B2.11 CREATE `composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/match/components/PostMatchFeedbackFormTest.kt` — cover zero preselection, one/two required targets, stars/tags/comment validation, severe explanations, Unicode count, and accessibility semantics.

## Node F1 — CTO Fan-In

Dependencies: A4 and B2 with all package evidence.

- [ ] F1.1 API V3 — **SKIPPED and accepted as a closure limitation by explicit human instruction:** no build, test, compile, lint, coverage, API, Docker, or Mongo command ran; no executable API evidence is proven.
- [ ] F1.2 App V3 — **SKIPPED and accepted as a closure limitation by explicit human instruction:** no KMP/Gradle build, test, compile, lint, coverage, app, simulator, or device command ran; no executable app evidence is proven.
- [x] F1.3 Cross-repository contract review — verified route/DTO/error enum parity, result independence, modal transitions, History state, localization keys, privacy, migration, and account cleanup through existing static evidence and the accepted manual exercise.
- [x] F1.4 Targeted negative search — production legacy route/reader symbols are absent; feedback TTL exists only as a fail-closed index guard; no feedback response/logging/public-rating/automated-consequence surface or committed product gitlink change was found. The legacy route strings remain only in the route-unavailability test.
- [x] F1.5 Evidence fan-in — final closure evidence records exact heads, verified tasks, the accepted manual exercise, skipped executable checks, residual risk, and the human completed-code closure decision.

### Final closure fan-in — 2026-07-31

- Human acceptance: `fjbarrientosg` manually exercised the feature and explicitly requested completed-code closure. The accepted scope includes the disclosed absence of executable validation; it does not convert skipped V3 checks into passing evidence.
- Exact heads: API PR #20 `8f7f10ac97eef10967a48759cff3a51b8b6ffb44`; app PR #20 `a26f816a4b0ff4ec8249f943543efb6f5dbeafef`; central PR #80 was `88e9e2aec1973b3992e6244d0f77a68f867153aa` before this final evidence update.
- Acceptance mapping: API immutable private feedback, simplified seven-field storage, snapshot/overlap authorization, composed prompt selection, batched History enrichment, side-aware result actions, account cleanup, and exact ordinary-versus-legacy-TTL startup index planning map to AC1–AC5 and AC8–AC13. App contract, independent modal reducer/forms, app-entry/History orchestration, ineligibility fallback, localization, and accessibility map to AC6–AC7, AC9, AC11, and R16. Existing tests were authored for these paths but deliberately not executed.
- Latest startup correction: API `8f7f10a` accepts the exact ordinary `expireAt_1` index as a no-op, replaces only the exact legacy `{ expireAt: 1, expireAfterSeconds: 0 }` index, and fails closed on same-name/key/option conflicts. Focused regressions were authored but not run.
- Child PRs are non-closing, target `dev`, have no `work:final`, and contain only product/test paths. The central PR alone targets `main`, carries `work:final`, and closes `Arzov/arz-org#18`; its diff contains only the three approved STG-18 SDD files and no gitlink update.
- Checks/reviews: child PRs have no status checks or submitted reviews. Central operations-quality checks failed during workspace checkout, so their lint/runtime/test steps were skipped and produced no validation result. No agent-authored approval exists or will be created.
- Validation limitations: no Gradle, tests, build, compile, lint, coverage, app, API, Docker, MongoDB, simulator, device, or direct database command ran. Clean >=95% line/branch/function coverage is not proven, and V3 did not pass.
- Residual risk accepted for closure: Kotlin/Compose compilation, generated resources, runtime serialization, Mongo migration/index behavior, integration behavior, and regressions remain unverified by executable checks. The human manual exercise is acceptance evidence, not a substitute claim that these checks passed.
- External execution boundary: closure permits dependency-ordered PR readiness/merge, terminal Issue/Project reconciliation, eligible initiative evaluation, and post-terminal merged-branch cleanup only. No deployment, release, publication, force, ruleset change, database mutation, spend, or outreach is authorized.

## Node A5 — Approved `match_votes` Schema Simplification

Dependencies: approved CEO `spec.md` delta, committed CTO `plan.md`/`tasks.md` replan, and Issue #18 replan receipt. Serialized on the existing API branch after A4; no app dependency or app write.

- [x] A5.1 MODIFY `src/main/kotlin/com/arzov/streeling/core/match/MatchFeedback.kt` — remove schema/hash/submission-time fields and hashing code from the submission domain, introduce persisted `LOCAL`/`VISIT`/`SUBSTITUTE` participation, retain normalized targets, and carry equal immutable `createdAt`/`updatedAt`.
- [x] A5.2 MODIFY `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackDocument.kt` — persist exactly `_id`, `matchId`, `userId`, scalar participation, `targets`, `createdAt`, and `updatedAt`; retain the separate prompt-receipt document unchanged.
- [x] A5.3 MODIFY `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackRepositoryMongo.kt` — compare validated normalized stored targets on duplicate, classify all migration documents before mutation, discard only recognized target-less legacy votes, transform validated interim target documents idempotently/fail-closed, and replace the team-time index with `createdAt`.
- [x] A5.4 MODIFY `src/main/kotlin/com/arzov/streeling/app/match/SubmitMatchFeedbackService.kt` — construct the simplified immutable submission with one timestamp copied to `createdAt` and `updatedAt`; do not change the wire response.
- [x] A5.5 MODIFY `src/test/kotlin/com/arzov/streeling/core/match/MatchFeedbackTest.kt` — replace hash/schema assertions with scalar participation, normalized target equality, and immutable timestamp assertions.
- [x] A5.6 MODIFY `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackDocumentTest.kt` — assert the exact seven-field stored shape, scalar enum values, equal timestamps, round trips, and rejection of invalid persisted timestamps/targets.
- [x] A5.7 MODIFY `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackRepositoryMongoTest.kt` — specify direct-target duplicate classification, legacy/interim/current/unknown migration decisions, migration idempotency/fail-closed behavior, and `createdAt` indexes.
- [x] A5.8 MODIFY `src/test/kotlin/com/arzov/streeling/app/match/SubmitMatchFeedbackServiceTest.kt` — specify direct normalized-target retry behavior and equal unchanged submission timestamps without hash use.
- [x] A5.9 CTO V1 FAN-IN — inspected the complete API diff, ran targeted schema/index/wire searches and `git diff --check`, recorded all skipped executable checks and residual risks, and updated API PR #20 and Issue #18 evidence.

### A5 V1 evidence — 2026-07-30

- Central approved replan: `b955b9e3918240ab31804bf025a030f74f96a887`; Issue receipt: `https://github.com/Arzov/arz-org/issues/18#issuecomment-5138613789`.
- API implementation: `ab7128be1e084184dcc032f115248066d72d676f`; PR receipt: `https://github.com/Arzov/stg-api/pull/20#issuecomment-5138720655`.
- Exact API paths: the four A5 production files and four focused test files listed above; no route, DTO, app, Match snapshot, result-semantic, account-cleanup, prompt-receipt, or unrelated path changed.
- Static review verified the exact seven-field submission document; scalar participation; equal immutable timestamps; direct validated stored-target duplicate comparison; all-documents-first legacy/interim/current/unknown migration classification; retry-safe transformation; the `targets.teamId + createdAt` index; and unchanged `{ state, idempotent }` wire response.
- Targeted source searches found no `schemaVersion`, `payloadHash`, `submittedAt`, canonical hash input, or old submitted-time index symbol in the new domain/document/write path. Historical field names remain only in the bounded interim migration/index recognizer; unrelated notification schema versions and authentication hashing remain outside STG-18.
- `git diff --check` passed before the API commit. Focused tests were updated but **NOT RUN**. Gradle, tests, build, compilation, lint, coverage, API, Docker, and MongoDB were skipped by explicit human V1-only instruction.
- Residual risk: compilation, runtime serialization/codec behavior, real MongoDB migration behavior, and executable regressions remain unproven until separately authorized validation. This evidence does not authorize readiness, merge, closure, deployment, force, deletion, or database mutation.

### F1 static checkpoint — 2026-07-30

- Exact open draft heads verified from local refs and GitHub: API PR #20 `6e6ff43de3a263a84c8d0a56ef5337582940f8ea`; app PR #20 `82f3c09da7e5b11e56dd058ed01de5c7dfa3342a`; central PR #80 was `e8d7568d1f548c1d30a42532402a49579f9c82e2` before this evidence-only update.
- Static checks run: complete changed-path/diff inspection, targeted searches, feature localization-key count/parity (53 matching keys in fallback Spanish, explicit Spanish, and English), commit ancestry, and `git diff --check` in API and app. No executable validation ran.
- Verified implementation remains incomplete at A3.2, A3.5, A3.7, B1.1, B1.11, B1.13, B2.2, and B2.3. F1.3 remains unchecked because cross-repository contract review found blockers.
- **Likely compile blocker:** `MatchResultPromptBottomSheet.kt` uses experimental `FlowRow` without the repository-standard `ExperimentalLayoutApi` opt-in.
- **Wire/runtime blockers:** the app ineligibility enum accepts only `DUAL_ROSTER_MEMBERSHIP` while the API can emit three additional reasons; cover acceptance checks current rosters but not the accepted snapshot and can create historical roster/substitute overlap; the composed prompt query limits to one match before receipt/submission/result-action checks and can suppress an older still-pending action after replacing the existing app-entry result prompt flow; legacy History fallback performs per-entry team reads.
- **Scope deviation:** three app result/history test fakes outside the enumerated B1/B2 task paths were changed mechanically for the new repository methods: `GetMatchHistoryServiceTest.kt`, `GetPendingResultPromptsServiceTest.kt`, and `ReportMatchResultServiceTest.kt`.
- Ready for human manual compile/test: **no**. Product fixes and then the deferred executable validation are required; merge, closure, deployment, and database mutation remain unauthorized.

## Node A6 — Remove Match Participant Snapshot

Dependencies: approved CEO spec correction, reopened/replanned Issue #18, and verified central/API draft topology. Serialized API package; app remains read-only unless a wire change is proven.

- [x] A6.1 MODIFY `src/main/kotlin/com/arzov/streeling/core/match/Match.kt` — remove `participantSnapshot` and its snapshot type/version; classify feedback only from supplied current local/visit rosters plus `substituteIds`.
- [x] A6.2 MODIFY `src/main/kotlin/com/arzov/streeling/core/match/MatchFeedback.kt` — remove obsolete snapshot/legacy evidence-source modeling while preserving participation kinds, targets, scalar stored participation, and feedback validation.
- [x] A6.3 MODIFY `src/main/kotlin/com/arzov/streeling/core/match/port/MatchRepository.kt` — make History/prompt/current-roster contracts explicitly current-membership based with no snapshot fallback semantics.
- [x] A6.4 MODIFY `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchDocument.kt` — remove snapshot document type, field, codec mapping, and reads.
- [x] A6.5 MODIFY `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchRepositoryMongo.kt` — filter History/prompt by current team IDs plus `matches.substitutes`; add idempotent startup `$unset` for only exact `participantSnapshot`; preserve result and index behavior.
- [x] A6.6 MODIFY `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackRepositoryMongo.kt` — adapt interim feedback migration to the evidence-source-free participation model without changing the simplified stored schema or migration decisions.
- [x] A6.7 MODIFY `src/main/kotlin/com/arzov/streeling/app/match/AcceptMatchService.kt` — stop capturing participant evidence while preserving acceptance and notification behavior.
- [x] A6.8 MODIFY `src/main/kotlin/com/arzov/streeling/app/match/AcceptCoverService.kt` — reject current local/visit members and existing substitutes, append only to `matches.substitutes`, and store no copied evidence.
- [x] A6.9 MODIFY `src/main/kotlin/com/arzov/streeling/app/match/GetMatchFeedbackStateService.kt` — always load both current rosters and derive state/targets without evidence-source metadata.
- [x] A6.10 MODIFY `src/main/kotlin/com/arzov/streeling/app/match/SubmitMatchFeedbackService.kt` — authorize every submission from current rosters plus match substitutes while preserving immutable feedback writes.
- [x] A6.11 VERIFY `src/main/kotlin/com/arzov/streeling/app/match/GetPendingPostMatchPromptService.kt` — no edit required: feedback already derives from the current `ParticipatingTeams` loaded for prompt composition; result behavior remains unchanged.
- [x] A6.12 MODIFY `src/main/kotlin/com/arzov/streeling/app/match/GetMatchHistoryService.kt` — batch current rosters for every History entry and derive feedback metadata without snapshot branches or N+1 reads.
- [x] A6.13 MODIFY `src/test/kotlin/com/arzov/streeling/core/match/MatchFeedbackTest.kt` — replace snapshot/evidence tests with current-roster/substitute classification and membership-change tradeoff specifications.
- [x] A6.14 MODIFY `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackDocumentTest.kt` — remove obsolete evidence-source fixtures while preserving exact simplified-document tests.
- [x] A6.15 MODIFY `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackRepositoryMongoTest.kt` — preserve interim/current migration coverage with evidence-source-free restored participation.
- [x] A6.16 MODIFY `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchRepositoryMongoTest.kt` — prove no snapshot serialization/update field, current-membership/substitute filters, exact `$unset`, idempotency, and no unrelated match mutation.
- [x] A6.17 MODIFY `src/test/kotlin/com/arzov/streeling/app/match/AcceptMatchServiceTest.kt` — prove acceptance stores no copied roster evidence while preserving acceptance/notification.
- [x] A6.18 MODIFY `src/test/kotlin/com/arzov/streeling/app/match/AcceptCoverServiceTest.kt` — prove current-roster overlap rejection, existing-substitute rejection, and substitute-only mutation.
- [x] A6.19 MODIFY `src/test/kotlin/com/arzov/streeling/app/match/GetMatchFeedbackStateServiceTest.kt` — cover current local/visit/substitute/dual/overlap/outsider and membership-change effects.
- [x] A6.20 MODIFY `src/test/kotlin/com/arzov/streeling/app/match/SubmitMatchFeedbackServiceTest.kt` — cover current-roster authorization and substitute targets with no snapshot fixtures.
- [x] A6.21 MODIFY `src/test/kotlin/com/arzov/streeling/app/match/GetPendingPostMatchPromptServiceTest.kt` — use current team fixtures and preserve result/feedback independence regressions.
- [x] A6.22 MODIFY `src/test/kotlin/com/arzov/streeling/app/match/GetMatchHistoryServiceTest.kt` — prove one batched current-roster read for all entries and privacy-safe feedback state.
- [x] A6.23 MODIFY focused route/document tests only where obsolete evidence-source constructors prevent compilation; do not change wire assertions or app DTOs.
- [x] A6.24 CTO V1 FAN-IN — verify allowed paths, unchanged result/wire/`match_votes` contracts, no app diff, targeted negative searches, `git diff --check`, authored-but-unrun tests, manual steps, and residual risk.

### A6 V1 evidence — 2026-07-31

- Central replan: `0a66fd18f0f7b34db61345d28468391becdd4a0b`; API implementation: `25e8f5a944cc88700257552864dc341c47c4fecd`; API draft: https://github.com/Arzov/stg-api/pull/22.
- Production removals: Match has no snapshot field/type; MatchDocument has no snapshot codec/field/read; acceptance captures no copied roster; cover acceptance reads current rosters and mutates only `substituteIds`; feedback state/submission always load current rosters; prompt reuses current participating teams; History uses current team IDs plus match substitutes and one bounded roster batch.
- Startup migration: `MatchRepositoryMongo.ensureIndexes()` selects documents where the exact top-level `participantSnapshot` field exists and applies only `$unset` for that field before unchanged index planning. Once removed, the same selector matches nothing, so repeated startup is a no-op. No direct database command ran.
- Frozen contracts: result files and shared-captain/side-aware behavior were not changed; `match_votes` remains `_id`, `matchId`, `userId`, scalar `participation`, `targets`, `createdAt`, `updatedAt`; route/DTO/app contracts did not change; the app repository remains clean on `dev`.
- Focused tests were updated for current membership changes, regular/substitute/dual/overlap/outsider classification, cover checks, one History roster batch, migration BSON, privacy, and unchanged wire values. They were **NOT RUN**.
- Static checks: `git diff --check` passed before commit; changed-path allowlist passed. Production search finds `participantSnapshot` exactly once, as the migration field constant, and finds no `MatchParticipantSnapshot`; tests contain no snapshot symbol/literal. `MatchFeedbackEvidenceSource` is absent. `evidenceSource` remains only in the bounded interim-`match_votes` migration recognizer/fixture and a privacy-negative assertion. No result path or app path changed.
- Skipped by explicit instruction: Gradle, tests, build, compile, lint, coverage, API/app execution, Docker, MongoDB, simulator, device, and direct DB mutation. Residual compile/runtime/serialization/real-migration/integration/regression risk remains; clean >=95% coverage is not claimed.

Manual follow-up after separately authorized API/database execution:
1. Capture a non-production database backup or equivalent rollback point and compare a sample match document before startup.
2. Start the corrected API once; verify every `matches.participantSnapshot` field is absent and all other sampled match fields are byte/value-equivalent. Start it a second time and verify no further match mutation.
3. Exercise feedback and History for current local-only, visit-only, substitute-only, dual-roster, current-roster/substitute overlap, and outsider users; then remove/add a team membership and verify eligibility/History follow current membership.
4. Accept a cover as a current roster member (reject), existing substitute (reject), and outsider (append only to `matches.substitutes`).
5. Recheck result reporting/prompt behavior, including local-first, visit-first, and shared-captain STG-17 cases, to confirm this correction changed no result semantics.

## Node A7 — Remove Feedback Prompt Receipts

Dependencies: approved CEO spec correction, reopened/replanned Issue #18, committed central replan, and verified central/API draft topology. Serialized API production package; app remains read-only because the existing wire contract is compatible.

- [x] A7.1 MODIFY `src/main/kotlin/com/arzov/streeling/core/match/MatchFeedback.kt` — delete the feedback prompt-receipt domain model while preserving immutable submissions, submission keys, and feedback state.
- [x] A7.2 MODIFY `src/main/kotlin/com/arzov/streeling/core/match/port/MatchFeedbackReadRepository.kt` — remove receipt-existence reads; retain only private submission existence/batch metadata.
- [x] A7.3 MODIFY `src/main/kotlin/com/arzov/streeling/core/match/port/MatchFeedbackWriteRepository.kt` — remove receipt inserts and describe account cleanup as authored-submission cleanup only.
- [x] A7.4 MODIFY `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackDocument.kt` — delete the receipt document and codec; preserve the exact `match_votes` submission document.
- [x] A7.5 MODIFY `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchFeedbackRepositoryMongo.kt` — remove receipt collection/index/helpers/read/write/cleanup and drop only the exact legacy collection idempotently during schema initialization without recreating it.
- [x] A7.6 MODIFY `src/main/kotlin/com/arzov/streeling/app/match/GetPendingPostMatchPromptService.kt` — keep feedback actionable whenever state is `AVAILABLE`; submission existence remains the only suppression condition.
- [x] A7.7 MODIFY `src/main/kotlin/com/arzov/streeling/app/match/MarkPostMatchPromptedService.kt` — retain the combined endpoint service but mark only eligible result prompts; store no feedback marker and preserve result behavior.
- [x] A7.8 MODIFY `src/main/kotlin/com/arzov/streeling/app/user/DeleteAccountService.kt` — document and retain authored-feedback deletion with no receipt cleanup.
- [x] A7.9 MODIFY `src/main/kotlin/com/arzov/streeling/ui/shared/web/RoutingPlugin.kt` — update mark-service construction for the removed feedback dependencies; keep routes and DTOs unchanged.
- [x] A7.10 VERIFY `src/main/kotlin/com/arzov/streeling/ui/match/web/MatchRoutes.kt` and `src/main/kotlin/com/arzov/streeling/ui/match/web/MatchDtos.kt` — no edit required unless static inspection disproves wire compatibility; stop rather than broaden scope.
- [x] A7.11 CTO V1 FAN-IN — verify only allowed production paths changed, exact collection-drop behavior, submission-only pending logic, unchanged result/wire/`match_votes` contracts, no app diff, no test diff, targeted negative searches, `git diff --check`, skipped checks, and residual risk.

### A7 validation contract

- Validation level is V1 static only. Run targeted production searches and `git diff --check`; inspect the complete production diff and app wire call sites.
- Do not modify or run tests. Do not run Gradle, build, compile, lint, coverage, API, app, Docker, MongoDB, simulator, device, or direct database commands.
- Test sources that reference deleted receipt contracts remain deliberately unmodified and may not compile until separately authorized follow-up work updates them. This is disclosed evidence, not a passing test claim.

### A7 V1 evidence — 2026-08-02

- Central replan: `da732422487daf038822c09a8f02f66f23230d06`; API implementation: `ac5d87c5f068e22a76236bf4f9c4c75fd76d5d9b`; API draft: https://github.com/Arzov/stg-api/pull/24; central draft: https://github.com/Arzov/arz-org/pull/84.
- Exact API diff: nine production files A7.1-A7.9, with 179 receipt-related lines removed and eight lines added. No test, route/DTO, app, build/config, progression, result-repository, participant, or unrelated path changed.
- Production negative search finds no `MatchFeedbackPromptReceipt`, `MatchFeedbackPromptReceiptDocument`, `promptReceiptExists`, `insertPromptReceipt`, receipt index/helper symbol, or receipt cleanup helper. The exact string `match_feedback_prompt_receipts` occurs once, in the private legacy collection constant used by the conditional startup drop.
- Startup lists collection names, conditionally drops only the exact legacy collection, and retains no typed receipt collection/reference afterward; absence is a no-op and request handling cannot recreate it. No API, MongoDB, or direct database execution ran.
- Pending selection now exposes every `AVAILABLE` feedback state and uses `findSubmission` as the submission-existence input. The retained combined mark service has only match/team/result dependencies and writes only the existing `PromptTarget` result marker. Existing route/DTO and app `{ matchId }` call sites remain unchanged.
- Account deletion still calls the feedback repository but that repository now deletes only authored `match_votes` documents. The submission codec/schema, participant logic, result marker repository, and XP/progression paths are unchanged.
- `git diff --check` passed before the API commit; post-commit branch/remote/PR head all equal `ac5d87c5f068e22a76236bf4f9c4c75fd76d5d9b`. Tests were deliberately unmodified and **NOT RUN**; existing receipt-contract test references are stale by explicit instruction.
- Skipped by explicit instruction: Gradle, tests, build, compile, lint, coverage, API/app execution, Docker, MongoDB, simulator, device, and direct DB mutation. Residual Kotlin/test-compilation, Mongo driver collection-drop, real startup idempotency, integration, and regression risk remains; no passing executable or coverage claim is made.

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

### Approved schema-simplification package (`A5.1`–`A5.8`)

1. **Repository and working directory:** `Arzov/stg-api`; `/Users/franco.barrientos/Documents/Arzov/arz-org/projects/streeling/stg-api` on existing branch `feat/stg-18-post-match-feedback` at approved predecessor `41b959d6fa3e608310a6360c9e177298f256a4d9`.
2. **Task IDs and objective:** execute A5.1–A5.8 for STG-18; simplify `match_votes` to the approved scalar-participation, target-backed, standard-timestamp schema while preserving immutable one-time feedback and direct normalized-target idempotency.
3. **Allowed writes:** exactly the eight A5.1–A5.8 paths listed above; no route/DTO file unless static inspection proves a public wire field changed, in which case stop and report the blocker instead of broadening scope.
4. **Forbidden writes:** every other path; `spec.md`, `plan.md`, `tasks.md`; app/central repos; Match snapshot/result semantics; raw feedback exposure; credentials/generated/build artifacts; `.git`; gitlinks/submodule pointers; database contents; deployment/config/publication.
5. **Dependencies:** approved and committed central replan plus Issue #18 replan receipt; API head exactly `41b959d6fa3e608310a6360c9e177298f256a4d9`; no unresolved implementation predecessor.
6. **Frozen contracts:** collection `match_votes`; one immutable document per `(matchId,userId)`; exact stored shape; participation only `LOCAL|VISIT|SUBSTITUTE`; normalized bounded targets; exact retry idempotent by direct normalized stored-target comparison; different retry conflicts; equal immutable timestamps; no TTL/raw exposure/result changes; legacy/interim/current/unknown migration behavior from `plan.md`.
7. **Acceptance criteria:** A5 task descriptions plus AC8/R10/R11 from the approved spec; preserve unrelated changes and stop on any wire-contract or unknown-shape contradiction.
8. **Validation level:** `V1` static only by explicit human instruction. Required checks are targeted source/test searches and `git diff --check`. Do not run Gradle, tests, build, compilation, lint, coverage, API, Docker, or MongoDB.
9. **Expected evidence:** completed A5 IDs; exact changed paths; final JSON/BSON example; migration decision table/idempotency; tests authored but not run; targeted search and diff-check results; skipped checks/residual risks; blockers.
10. **External-mutation boundary:** leaf performs no Git/GitHub/branch/commit/push/PR, database, deployment, force, merge, closure, deletion, publication, spend, outreach, or other external mutation. CTO alone performs the separately authorized commit/push and PR/Issue comments after fan-in.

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
