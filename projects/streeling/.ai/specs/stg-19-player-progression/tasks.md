# Tasks — Player RPG Progression

Status: in-progress · Executor: Developer · Fan-in owner: CTO

Central child: `Arzov/arz-org#19` (initiative `Arzov/arz-org#47`)

Implement only after the paired draft PRs exist. Each checkbox is implementation evidence, not Issue lifecycle state. The CTO alone reconciles this shared checklist after verifying leaf evidence.

## Node A — API Domain, Migration, and LOC Foundation (ready)

- [x] A1 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/user/PlayerProgression.kt` — model the seven skills, defaults, XP curve/carry/cap, SP grants, and positive bounded allocation rules.
- [x] A2 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/user/User.kt` — add direct player progression initialized from the single domain default.
- [x] A3 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/match/MatchXpAward.kt` — define immutable user/team award shapes, participation/outcome enums, recipient precedence, dual-roster exclusion, substitute neutrality, and award formulas.
- [x] A4 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/user/mongo/UserDocument.kt` — persist/map progression and safely decode legacy documents with approved defaults.
- [x] A5 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/user/mongo/UserRepositoryMongo.kt` — preserve progression on profile writes and expose session-safe progression reads/writes without whole-document races.
- [x] A6 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/user/mongo/UserProgressionMigrationMongo.kt` — idempotently backfill only missing player fields and return non-sensitive migration counts.
- [x] A7 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/shared/mongo/DatabasePlugin.kt` — retain the Mongo client/session capability alongside the database and close it once at shutdown.
- [x] A8 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/ui/shared/web/RoutingPlugin.kt` — run the player migration before route service wiring; shared final service/route wiring remains owned by fan-in.
- [x] A9 MODIFY `projects/streeling/stg-api/docker-compose.yml` — run LOC Mongo as one-node `rs0` and idempotently initialize/health-check the replica set.
- [x] A10 MODIFY `projects/streeling/stg-api/.env.example` — use the LOC replica-set/direct-connection URI and document disabled `PLAYER_PROGRESSION_CUTOVER_AT` without setting a shared cutover.
- [x] A11 MODIFY `projects/streeling/stg-api/README.md` — document LOC replica-set startup/readiness and the fact that startup does not activate progression.
- [x] A12 MODIFY `projects/streeling/stg-api/docs/environment.md` — document the cutover gate, disabled default, ISO-8601 format, and LOC-only replica-set requirement.
- [ ] A13 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/core/user/PlayerProgressionTest.kt` — cover defaults, curve boundaries, carry, multi-level gain, SP grants, skill bounds, overspend, and level-100 discard.
- [ ] A14 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/core/match/MatchXpAwardTest.kt` — cover 100/60/30, neutral substitutes, deduplication, single-side precedence, and dual-roster exclusion.
- [ ] A15 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/infra/user/mongo/UserProgressionMigrationMongoTest.kt` — cover missing/partial fields, idempotency, no overwrite, and no historical award reconstruction.
- [ ] A16 MODIFY `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/infra/user/mongo/UserDocumentBsonIdTest.kt` — extend round-trip coverage to progression while retaining flexible `_id` behavior.

## Node B — App Domain and Profile (ready, independent of A)

- [x] B1 CREATE `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/core/user/PlayerProgression.kt` — model the frozen private response, seven skills, next-level state, and allocation draft validation.
- [x] B2 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/core/user/UserProfile.kt` — add `progressionEnabled` and the authenticated user's progression.
- [x] B3 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/app/user/port/UserRepository.kt` — add the frozen expected-value allocation operation with a compatibility-safe default for unrelated fakes.
- [x] B4 CREATE `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/app/user/AllocateSkillPointsService.kt` — validate a positive draft, call the repository once, and return authoritative server progression without optimistic double spend.
- [x] B5 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/user/web/UserWebRepository.kt` — map additive private profile fields and implement `POST /user/allocate-skill-points` with coded stale/error handling.
- [x] B6 CREATE `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/user/components/PlayerProgressionCard.kt` — render level/XP/SP/seven skills and accessible allocation controls with disabled/loading/error states.
- [x] B7 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/user/screen/ProfileScreen.kt` — replace placeholder level/skills with the progression card, keep positions intact, hide live controls while disabled, and refresh profile after allocation conflict/success.
- [x] B8 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/composeResources/values/strings.xml` — add Spanish fallback progression/allocation/accessibility/error strings for all seven authoritative skills.
- [x] B9 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/composeResources/values-es/strings.xml` — mirror the exact Spanish progression key set.
- [x] B10 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/composeResources/values-en/strings.xml` — add the exact English progression key set.
- [ ] B11 CREATE `projects/streeling/stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/core/user/PlayerProgressionTest.kt` — cover mapping invariants, display order, level-100 state, and allocation draft validation.
- [ ] B12 CREATE `projects/streeling/stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/app/user/AllocateSkillPointsServiceTest.kt` — cover one-call success, invalid drafts, stale conflict propagation, refresh-required outcome, and no optimistic mutation.
- [ ] B13 CREATE `projects/streeling/stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/infra/user/web/UserProgressionDtosTest.kt` — verify request/response serialization exactly matches the frozen API contract.
- [ ] B14 CREATE `projects/streeling/stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/user/components/PlayerProgressionPresentationTest.kt` — verify seven-skill ordering and enabled/disabled/loading/error presentation state.

## Node C — API Transaction and Result Integration (depends on A)

- [x] C1 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/match/port/MatchResultUnitOfWork.kt` — define the session-scoped reads/writes required for result, current rosters/substitutes, users, ledger, and reserved team awards without Mongo types.
- [x] C2 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchXpAwardDocument.kt` — encode `_id=matchId`, immutable user awards, empty reserved `teamAwards`, and equal timestamps.
- [x] C3 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultUnitOfWorkMongo.kt` — implement fresh session reads, transaction retry, result/ledger/user writes, unique-ledger idempotency, and full abort on failure.
- [x] C4 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/app/match/ReportMatchResultService.kt` — execute authorization/state transition inside the unit of work and award only the first eligible post-cutover terminal consensus.
- [x] C5 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultRepositoryMongo.kt` — retain prompt/read behavior while routing result finalization through the transaction adapter; add no progression marker.
- [x] C6 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/ui/shared/web/RoutingPlugin.kt` — wire one cutover policy and one transaction adapter into result reporting; this shared file remains fan-in-owned.
- [ ] C7 MODIFY `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/app/match/ReportMatchResultServiceTest.kt` — add disabled/pre-cutover/terminal award decisions while preserving existing eligibility behavior.
- [ ] C8 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchXpAwardDocumentTest.kt` — verify exact immutable BSON shape, `_id`, empty `teamAwards`, and equal timestamps.
- [ ] C9 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultUnitOfWorkMongoIntegrationTest.kt` — prove replica-set transactions, concurrent/repeated submissions, unique ledger, recipient resolution, and injected rollback.

## Node D — API Allocation and Private Contract (depends on A; may parallel C)

- [x] D1 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/app/user/UserProgressionExceptions.kt` — define coded disabled, invalid-allocation, and stale-progression errors.
- [x] D2 CREATE `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/app/user/AllocateSkillPointsService.kt` — validate expected-value allocation and return the authoritative progression after one conditional repository update.
- [x] D3 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/core/user/port/UserRepository.kt` — add the dedicated conditional allocation contract required by D2.
- [x] D4 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/infra/user/mongo/UserRepositoryMongo.kt` — implement one expected-value conditional allocation update that cannot decrease skills or spend twice.
- [x] D5 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/ui/user/web/UserDtos.kt` — add private progression response and exact allocation request/response DTOs.
- [x] D6 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/ui/user/web/UserRoutes.kt` — extend authenticated `GET /user` and add `POST /user/allocate-skill-points`; expose no other user's progression.
- [x] D7 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/ui/shared/web/RoutingPlugin.kt` — wire D2 and the shared cutover policy; this shared file remains fan-in-owned.
- [ ] D8 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/app/user/AllocateSkillPointsServiceTest.kt` — cover positivity, exact key sets, range, overspend, stale values, and authoritative success.
- [ ] D9 CREATE `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/ui/user/web/UserProgressionRoutesTest.kt` — cover authentication, privacy, disabled gate, profile response, allocation success, stale conflict, and validation errors.
- [ ] D10 MODIFY `projects/streeling/stg-api/src/test/kotlin/com/arzov/streeling/ui/security/SensitiveFieldsNotExposedTest.kt` — allow only the approved self-progression fields and keep credentials/recovery/internal data excluded.

## Node E — Coverage and Fan-In (depends on A, B, C, D; CTO-owned shared reconciliation)

- [ ] E1 MODIFY `projects/streeling/stg-api/gradle/libs.versions.toml` — add only the approved transaction-integration/coverage test dependencies required for reproducible V3.
- [ ] E2 MODIFY `projects/streeling/stg-api/build.gradle.kts` — wire transaction integration tests and changed-code line/branch/function coverage verification at `>=95%` without weakening existing tests.
- [ ] E3 MODIFY `projects/streeling/stg-app/composeApp/build.gradle.kts` — wire app changed-code line/branch/function coverage verification at `>=95%` without release signing or deployment.
- [ ] E4 VERIFY API V3 — run the full API test/coverage suite against the LOC replica set; record exact commands, transaction/concurrency results, compiler warnings, and clean coverage.
- [ ] E5 VERIFY app V3 — run full available shared/Android/iOS-compilable verification and coverage; record exact commands, warnings, localization, and accessibility evidence.
- [ ] E6 VERIFY frozen-contract searches — prove absence of `progressionAppliedAt`, `participantSnapshot`, ledger mutation/TTL/schema/hash, respec/decay, public player rankings, feedback/matchmaking coupling, and non-empty `teamAwards`.
- [ ] E7 VERIFY control-plane scope — prove API/app DTO equality, disabled shared activation, exact PR linkage, no product change in the central coordinator, no gitlink change, and no database/deployment mutation.

## Deferred Dependencies

- `#43` extends C1/C3/C6 with direct team progression and non-empty `teamAwards` in the same transaction, then participates in a separate human-approved cutover decision.
- `#20` remains blocked by accepted #43 evidence and has no plan/tasks or branch in this work start.

## Approved Split Activation — 2026-08-02

### Node F — API Profile/Allocation Availability (ready; depends on A and D)

- [x] F1 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/ui/shared/web/RoutingPlugin.kt` — separate migrated profile/allocation availability from the hard-disabled match-result XP switch; wire profile/allocation available and result XP disabled.
- [x] F2 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/app/user/AllocateSkillPointsService.kt` — make valid expected-value self-allocation independent of match-XP cutover while retaining atomic stale/overspend safeguards.
- [x] F3 MODIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/ui/user/web/UserRoutes.kt` — return migrated self-progression and accept allocation without rejecting solely because result XP is disabled.
- [x] F4 VERIFY `projects/streeling/stg-api/src/main/kotlin/com/arzov/streeling/ui/user/web/UserDtos.kt` — confirm the API remains the sole formula source and returns `nextLevelXp`, null at level 100, without changing the frozen self-only response shape.
- [x] F5 VERIFY API result path — confirm `ReportMatchResultService` remains wired to the non-progression path, creates no ledger/XP while disabled, and no non-empty `teamAwards`, `participantSnapshot`, or `progressionAppliedAt` is introduced.

### Node G — App Always-Visible Progression (ready; independent of F)

- [x] G1 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/core/user/PlayerProgression.kt` — consume API-provided `nextLevelXp` without calculating or validating against the API formula; retain generic level, XP, skill, and level-100 invariants.
- [x] G2 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/user/web/UserWebRepository.kt` — map the required private progression response and API-provided threshold without a client formula fallback.
- [x] G3 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/user/components/PlayerProgressionCard.kt` — always render migrated level, exact `xp / nextLevelXp`, level-100 cap, SP, seven skills, and allocation controls.
- [x] G4 MODIFY `projects/streeling/stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/user/screen/ProfileScreen.kt` — remove match-activation gating from draft/allocation invocation while preserving authoritative refresh on success/stale conflict and no optimistic spend.
- [x] G5 VERIFY app resources — confirm fallback, Spanish, and English sets contain exact XP-value, cap, accessibility, seven-skill, and allocation keys; modify no resource unless an exact key is missing.

### Node H — CTO Static Fan-In (depends on F and G)

- [x] H1 VERIFY API/app wire parity — profile/allocation availability, seven skills, expected-value request, response fields, and `nextLevelXp` nullability match.
- [x] H2 VERIFY forbidden behavior — result XP/ledger remains disabled; `teamAwards` stays empty; no #18, feedback, ranking, team-progression, participant-snapshot, or progression-marker change exists.
- [x] H3 VERIFY V1 source/resource checks and `git diff --check`; record that tests, Gradle, compile, lint, coverage, Docker, API/app execution, Mongo, database, deployment, merge, and closure were not run/performed.

### Split-Activation Static Fan-In — 2026-08-02

- API commit `a29d7c9042776e5aa657ce06d15aaea39b80a5d9` separates `MIGRATED_PLAYER_PROGRESSION_AVAILABLE=true` from `MATCH_RESULT_PROGRESSION_ENABLED=false`. The private profile and allocation route use the former; `ReportMatchResultService` uses the latter for both transaction selection and award eligibility.
- Valid self-allocation retains exact expected unspent SP and expected skill values, positive increments, max 99, overspend rejection, one conditional repository update, and stale conflict. It no longer shares the match-award switch.
- `PlayerProgressionResponse.fromDomain` remains the API formula boundary: level 1 / XP 0 returns `nextLevelXp=100`; level 100 returns null.
- App commit `52cde63326cc03fdf938b38cabd12ac82ad6b746` requires the private progression wire payload, maps nullable `nextLevelXp`, and removes the client formula calculation/equality check. Existing card/profile code renders `xp / nextLevelXp`, the level-100 cap, all seven skills, and expected-value allocation with authoritative refresh after success or stale conflict.
- Existing fallback, Spanish, and English resource sets contain the required XP value/cap/accessibility, seven-skill, allocation, and progression error keys; no resource file changed.
- Static path and contract review found no result-XP activation, ledger write on the disabled result path, non-empty `teamAwards`, new `participantSnapshot`, `progressionAppliedAt`, #18, feedback, team-progression, ranking, build, test, generated-artifact, database, or deployment change.
- `git diff --check` passed in the API, app, and central worktrees. Gradle, build, compile, tests, lint, coverage, API/app execution, Docker, Mongo, database mutation, deployment, merge, and closure were not run or performed by explicit human instruction.
- Residual risk: this slice has no compile or runtime evidence. API/app syntax, serialization, and interaction remain statically reviewed only; deferred test files are untouched.

## Fast Static Fan-In — 2026-07-31

- Reviewed exact production heads `Arzov/stg-api@04ec93bb6bae307c8cf590e00271e70933390ea0` (PR #23) and `Arzov/stg-app@607be844748bf9342af2bf788a03be24354ed32f` (PR #21) at V1 only.
- Statically verified production tasks: A1–A12, B1–B10, C1–C6, and D1–D7. API/app profile, allocation request/response, route, and error-code shapes match; all seven skills and the three locale key sets match.
- B6/B7 reconciliation verified the two app production files directly: the progression card renders level/XP/SP and all seven skills, provides accessible bounded allocation controls with disabled/loading/error states, and hides live controls while progression is disabled; the profile screen keeps positions intact, submits expected-value allocations, and refreshes the authoritative profile after success or stale conflict.
- Frozen safeguards were observed in the reviewed diffs: progression is hard-disabled pending #43; the result and ledger add no progression marker or participant snapshot; `teamAwards` is empty; current roster/substitute precedence, dual-roster exclusion, neutral substitute 60 XP, and private self-profile exposure are retained; no feedback, matchmaking, or public-ranking coupling was added.
- Explicitly deferred by human instruction: A13–A16, B11–B14, C7–C9, D8–D10, and all E tasks. No build, compile, test, lint, coverage, Docker, API, Mongo, deployment, or database command was run, and no test claim is made.
- Manual compile readiness: ready to hand off for manual compile because this static pass found no obvious unresolved production import, constructor, signature, DTO, or generated-resource reference blocker. This is not compile evidence; progression remains disabled until #43, and the feature is not ready for merge/closure while the explicitly deferred tests and E validation remain open.
