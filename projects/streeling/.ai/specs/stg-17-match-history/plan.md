# Plan — Private Match History

Slug: `stg-17-match-history` · Central: `Arzov/arz-org#17` (child of `#46`) · Status: approved scope correction / implementation not started by this replan

## Current lifecycle and branch gate

- Central Issue `Arzov/arz-org#17` is currently open with `state:todo`; the original Issue body still lacks approved `priority:*` and Target Date data.
- Local child repositories are on `feat/stg-17-match-history`, but no GitHub PRs exist for `Arzov/arz-org`, `Arzov/stg-api`, or `Arzov/stg-app` for the planned route at the time of this replan.
- This replan makes the approved behavior contract durable. It does **not** authorize new product-code execution, branch creation, PR creation, merge, closure, deployment, or publication. Work start still requires the canonical lifecycle/branch gate after the missing Priority/Target Date are supplied or confirmed from durable records.

## Investigation findings to preserve

- `stg-api/src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchRepositoryMongo.kt` already has `findNextMatches` including team membership **and** substitutes for active matches, but its current `findHistory` path resolves only team IDs and filters only `localId`/`visitId`; this misses substitute-played history.
- `MatchRepositoryMongo.closedMatchFilter(now)` currently translates the old fallback rule: `(schedule != null && schedule <= now - 1h) OR (schedule == null && expireAt <= now - 1h)`. The approved rule is `(scheduledAt + 1h <= now) OR (expiredAt <= now)`, so the `expiredAt` branch must be independent and must not subtract the 1h delay.
- `MatchResultRepositoryMongo.lastResultPromptCandidatePipeline(...)` still uses an STG-16 prompt window based on `schedule` only (`schedule <= now - 1h` and `schedule > now - 25h`). The approved correction requires app-entry prompt/reportability for any expired match by `scheduledAt + 1h` **or** `expiredAt`.
- `stg-app/.../ui/match/screen/MatchesScreen.kt` contains a private `MatchChatCard`/`MatchMetadata` implementation that renders the Matches screen card. `HistoryScreen.kt` currently renders a separate opponent-only `StgListItem`; this contradicts the approved card-equivalence contract.
- Existing result consensus semantics in `ReportMatchResultService.kt`, `MatchResult.kt`, `MatchRoutes.kt`, and `HistoryScreen.kt` already distinguish concordant terminal states from `DISCREPANT_UNRESOLVED`, `NOT_REPORTED`, and `PARTIALLY_REPORTED`; the replan keeps this rule and requires final scores only for concordant captain decisions.

## Approach

### API (`Arzov/stg-api`)

1. Keep STG-16 as the only result-write surface: `POST /match/report-result` and `ReportMatchResultService` remain authoritative for captain authorization, no-correction terminal behavior, shared-captain behavior, and consensus calculation.
2. Move the history membership filter to a unified participant predicate:
   - user team IDs from `teams.members._id` matching the caller;
   - OR `matches.substitutes` containing the caller user ID.
3. Replace the history expiration predicate with the approved OR:
   - `schedule != null AND schedule <= now - RESULT_REPORTING_DELAY`;
   - OR `expireAt != null AND expireAt <= now`.
   The `expireAt` branch is not gated by `schedule == null` and does not subtract one hour.
4. Extend the history read model/DTO so the app can render the Matches card equivalent plus result metadata:
   - include enough match data to construct the same card shape used by `MatchesScreen` (prefer wrapping/reusing `MatchResponse` rather than maintaining a divergent opponent-only DTO);
   - include result metadata: real state, `hasConsensus`, viewer-relative outcome and scores only for concordant captain decisions, no score for conflict/missing/partial;
   - include reportability metadata computed from existing team captain data (`canReportResult` or equivalent), true only when the caller captains one or both participating teams and the result is still reportable under STG-16 rules.
5. Update app-entry prompt candidate logic to use the same approved expiration predicate and captain-side suppression/report state rules. A prompted marker may still suppress repeated one-shot prompts, but eligibility must include both `scheduledAt + 1h` and `expiredAt` expiration paths.
6. Preserve retention fixes needed for history/reporting: terminal result writes continue to neutralize `expireAt` as already planned so Mongo TTL cannot delete records required for durable history.

### App (`Arzov/stg-app`)

1. Replace `HistoryScreen`'s divergent opponent-only card with a reusable card extracted from `MatchesScreen` (for example `ui/match/components/MatchSummaryCard.kt`) or an equivalent shared component used by both screens.
2. Keep `MatchesScreen` behavior visually unchanged while delegating to the reusable component.
3. Render history rows with the same match card presentation and add only the result display/action section:
   - final score/outcome only when `hasConsensus == true`;
   - `Sin consenso` / no-consensus tag for conflicting decisions;
   - pending/incomplete state without final score for missing/partial reports;
   - result-submission action only when API/app metadata says the viewer is an eligible captain.
4. Reuse `MatchResultPromptBottomSheet` for history action and app-entry prompt; no new mutation UI or endpoint is introduced.
5. Ensure app-entry prompt polling (`GetPendingResultPromptsService` / `MainScreen`) can surface prompts returned for either expiration path.

## Affected Repos

| Repo | Planned central branch | Planned child branch | Changes |
|---|---|---|---|
| `Arzov/arz-org` | `stg/17-match-history` | — | Planning artifacts and eventual central coordinator only after approved work start |
| `Arzov/stg-api` | `stg/17-match-history` | `feat/stg-17-match-history` | History participant/expiration query, prompt candidate predicate, response/reportability DTO, tests |
| `Arzov/stg-app` | `stg/17-match-history` | `feat/stg-17-match-history` | Reusable Matches-equivalent card, history rendering/action, app-entry prompt integration, tests |

## Domain Impact

- **BE core:** `MatchHistoryEntry` should represent the match, optional/current result, and viewer relationship (`TEAM_MEMBER` vs `SUBSTITUTE`, or equivalent) without inventing a new authorization primitive.
- **BE persistence:** `MatchRepository.findHistory/countHistory` remain the history read API, but their Mongo filter must include substitute participation and the corrected expiration OR.
- **BE prompt:** `MatchResultRepository.findLastResultPromptCandidate` / `lastResultPromptCandidatePipeline` must use the corrected expiration OR and existing captain-side prompted/report suppression.
- **BE HTTP:** `GET /match/history` stays authenticated under `/match/*`, with paginated `page`/`size` query params. Response shape changes to support Matches-card-equivalent rendering plus result/reportability metadata.
- **FE core/infra:** `MatchHistoryEntry` and `MatchHistoryEntryResponseDto` mirror the corrected BE response, including full match-card data and result/reportability metadata.
- **FE UI:** `MatchesScreen` and `HistoryScreen` share the card component; `HistoryScreen` adds result status/action only.

## Dependency graph

1. **N1 API read-model/query correction** — participant scope, expiration predicate, response/reportability contract.
2. **N2 API prompt correction** — app-entry bottom modal candidate predicate; depends on N1 expiration helper/contract where shared.
3. **N3 API tests** — depends on N1–N2.
4. **N4 App contract/domain** — consumes verified N1 response shape.
5. **N5 App reusable card extraction** — can run after code-read preflight; must serialize with edits to `MatchesScreen.kt`.
6. **N6 App history and prompt wiring** — depends on N4 and N5.
7. **N7 App tests** — depends on N4–N6.
8. **N8 CTO fan-in** — V3 validation, AC1–AC11 mapping, branch/PR receipts if work start was approved separately.

## Validation plan

Validation level for implementation: **V3**.

- `stg-api`: run full `./gradlew test`, require zero failures and clean ≥95% line/branch/function coverage on changed executable code. Targeted assertions must cover substitute history inclusion, team-member inclusion, non-participant exclusion, `scheduledAt + 1h` inclusion, `expiredAt` inclusion without the extra hour, not-yet-expired exclusion, prompt candidate eligibility for both expiration paths, captain reportability, and consensus/no-consensus/partial result mapping.
- `stg-app`: run `./gradlew :composeApp:testDebugUnitTest` plus the approved platform compilation check for the branch, require zero failures and clean ≥95% line/branch/function coverage on changed executable code. Targeted assertions must cover DTO mapping, shared card use/equivalence, result-action visibility, no-score display for conflict/missing/partial, and app-entry prompt rendering.
- Targeted searches after implementation must prove references to `substitute`/`substitutes`, `scheduledAt + 1 hour` or `schedule + 1 hour`, `expiredAt`/`expireAt`, `captain`, `consensus`/`Sin consenso`, and `bottom modal` exist in the corrected artifacts and code/tests where expected.

## Risks and mitigations

- **History omits substitute appearances** → include `matches.substitutes == callerId` in both history query and count; test it.
- **Expiration arithmetic drifts between pure Kotlin and Mongo filters** → centralize helper/constant where possible and pin Mongo filter structure in unit tests.
- **`expireAt` branch accidentally remains a fallback or applies an extra hour** → dedicated tests for scheduled matches whose `expireAt <= now` but `schedule + 1h` is not yet true, and for `expireAt == now` boundary.
- **History card diverges from Matches card** → extract/reuse the card component rather than copying; keep `MatchesScreen` golden/behavior tests where available.
- **Captains see action incorrectly** → compute reportability from current team captain IDs and preserve backend authorization in `ReportMatchResultService` as the final guard.
- **Final score leaks for conflict/partial/missing states** → DTO/UI tests for all `MatchResultState` values.
- **Prompt query re-prompts too broadly** → keep existing prompted/report suppression semantics while correcting only candidate expiration eligibility.

## Open lifecycle blockers before implementation work start

- `Arzov/arz-org#17` lacks durable Priority and Target Date approval in the current Issue receipt.
- The Issue is still `state:todo`; no lifecycle transition to `state:ready` or `state:in-progress` was performed in this replanning pass.
- No central/child draft PR receipts exist for this route. If the human supplies/approves the missing planning metadata and decides to start work, the CTO should run the canonical GitFlow work-start sequence before dispatching implementation.
