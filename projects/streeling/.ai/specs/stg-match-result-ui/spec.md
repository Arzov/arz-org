# Specification — Match-Result UI (Score-Entry + Rating/Feedback Wizard)

Slug: `stg-match-result-ui`
Central work: `Arzov/arz-org#106`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | draft |
| §2 Delivery Plan | tch-cto | in-progress |
| §3 Evidence | tch-cto | in-progress |
| §4 Work Packages | tch-cto | in-progress |

## 1. Intent — WHAT/WHY

### Problem

`stg-app` already ships a working match-result reporting surface (`MatchResultPromptBottomSheet` + `PostMatchModalState`/`reducePostMatchModal`, from STG-16/STG-17), but its visual design predates the human-approved mockup (`streeling-bottom-modal.html`). The mockup shows a two-step wizard bottom sheet — score entry (`data-view="score"`, team crests, VS scoreboard, `+`/`−` stepper clamped `[0, 20]`) then rating/feedback (`data-view="rating"`) — with a step indicator ("PASO 1 DE 2"/"PASO 2 DE 2") and back navigation from step 2 to step 1.

**Scope note (2026-08-18, explicit human direction "hagamos todo en este issue"):** STG-106 was originally scoped to the score-entry step only, with the rating/feedback step deferred to STG-105. The human explicitly broadened this Issue's delivery scope to implement **both** steps together, inside STG-106's branches, because the wizard shell and shared state (`PostMatchModalState`) are the same artifact for both steps. STG-105 (`Arzov/arz-org#105`) remains open, unlabeled, and is not closed by this work — its own closure decision is separate and follows once this lands.

**Second scope note (2026-08-18, explicit human direction "hazlo todo en esta rama"):** two visually/functionally unrelated Play-screen refactors — the match timeline card (`MatchTimeline.kt`) and the team-ranking table (`TeamRankingsSection.kt`) — were bundled into these same STG-106 branches/PR by explicit human direction, same pattern as the STG-105 consolidation above. Neither touches match-result reporting, `stg-api`, ranking data, or any business logic — both are visual/layout-only (V1). Recorded here so a later PR reader understands why unrelated screens changed in a match-result-UI PR. See "Bundled Visual Refactors" under §2 for what changed and why.

### Decision Filter

Inherited from parent initiative `#46` (Entertain ✅ · Connect ✅ · Transcend ✅), unchanged for this child.

### Requirements

- R1 — Wizard shell: one bottom sheet with two sequential steps (score, then feedback), a step indicator, and back navigation from step 2 to step 1, matching the mockup's structure — built from stg-app's design system, not a literal HTML port.
- R2 — Score-entry fidelity: `+`/`−` stepper per team (clamped `[0, 20]`), team identity/crests via the existing `StgMatchVersus` component.
- R3 — Feedback tag selection converted from one-off toggle chips to a multiselect dropdown, preserving the same `MatchFeedbackTag` values and submission contract.
- R4 — Preserve the existing result/feedback contract: `ReportMatchResultService`, `SubmitMatchFeedbackService`, `MatchResultDraft`/`PostMatchModalState`/`reducePostMatchModal` section-status semantics, STG-16 consensus/privacy/eligibility/correction-policy rules, and STG-17 shared-captain ineligibility remain unchanged.
- R5 — Preserve and surface existing accessible states: loading (`SUBMITTING`), error (`FAILED` + `errorCode`), retry (`FAILED` → resubmit), and success (`SUCCEEDED`) remain reachable in the wizard.
- R6 — Clear score and team identity: both team names/crests and each team's running score are unambiguous on screen at all times during entry.
- R7 — Discrepancy display: no new instruction from the human on relocating this — default is to **preserve current behavior** (rendered in `HistoryScreen`/`MatchDetailScreen`, not inside the reporting sheet itself). Not changed by this Issue.

### Done When

- [x] AC1: The wizard shell (two steps, step indicator, back navigation) is implemented and used by all three existing call sites (`MainScreen`, `HistoryScreen`, `MatchDetailScreen`).
- [x] AC2: The score step uses a `+`/`−` stepper (clamped `[0, 20]`) with team identity via `StgMatchVersus` where richer team data is available, text-identity fallback otherwise.
- [x] AC3: The feedback step's tag selector is a multiselect dropdown (`StgMultiSelectDropdown`), same `MatchFeedbackTag` values/contract.
- [x] AC4: Loading, error, retry, and success states remain accessible after the redesign (unchanged `PostMatchSectionStatus` wiring, restyled presentation).
- [x] AC5: `ReportMatchResultService`, `SubmitMatchFeedbackService`, the result state machine, consensus/privacy/eligibility/correction-policy rules (STG-16/STG-17) are unchanged; existing `PostMatchModalStateTest`/`PostMatchFeedbackFormTest` suites continue to pass unmodified.
- [x] AC6: `V3` evidence passes — authored characterization/acceptance tests execute via `./gradlew :composeApp:testDebugUnitTest` and `./gradlew :composeApp:iosSimulatorArm64Test`. Human acceptance (`fjbarrientosg`) remains outstanding before closure.

### Not Included

- Any change to `stg-api`, the result state machine, consensus rule, privacy rule, eligibility rule, or correction policy.
- Relocating the discrepancy-outcome display into the reporting sheet (R7 — preserved as-is; a future decision, not this Issue).
- Deployment, release, or public exposure of results.
- Closing or relabeling `#105` — it stays open pending its own closure decision.

## 2. Delivery Plan — HOW

### Resolved Design Decisions (human, 2026-08-18 — supersede the four open questions below)

1. **Component structure — build the wizard shell now, both steps functional.** Not a placeholder: `PostMatchWizardNavigation` (new, pure) derives the active step from the existing `PostMatchModalState` section statuses (no new business state) and drives which section `MatchResultPromptBottomSheet` renders.
2. **Score entry — adopt the interactive stepper.** `MatchResultDraft` gained `withLocalScoreDelta`/`withVisitScoreDelta` (clamped via new `MatchResultFormConstraints`, `MIN_SCORE=0`/`MAX_SCORE=20` — no existing domain-level max-score rule was found in this codebase); `PostMatchModalEvent` gained `ResultLocalScoreStepped`/`ResultVisitScoreStepped`. The prior free-text events/reducer paths are untouched (still valid, still tested) — the stepper is additive to the frozen contract, not a replacement of it.
3. **Feedback tags → multiselect dropdown.** `FeedbackTagControl` (one-off toggle-chip composable) removed; replaced by the new generic `StgMultiSelectDropdown`. Same `MatchFeedbackTag.entries`, same `onTagToggled` contract into the existing reducer.
4. **Component reuse mandate.** Applied throughout — see "New Components" below for the exhaustive list of what had no existing equivalent; everything else reuses existing design-system primitives (`StgBottomSheet`, `StgSubTitle`, `StgMatchVersus`/`StgMatchVersusTeam`, `StgTeamLogo`, `StgBackButton`, `StgTag`/`StgTagStyle.TERTIARY` for the step indicator — reusing the exact same "Paso N/T" i18n pattern `StgTutorialDialog` already established — `StgCheckbox`, `StgPrimaryButton`, `StgTextButton`, `StgTextField`, `StgColors`, `StgConstants`, `MaterialTheme.stg`).

### New Components (exhaustive — none silently invented beyond this list)

| Component | Path | Why new |
|---|---|---|
| `StgScoreStepper` | `ui/shared/components/StgScoreStepper.kt` | No `+`/`−` numeric-stepper primitive existed; reuses the codebase's established bordered-circle button language (`StgOutlinePill`/`StgBackButton`) rather than a new shape |
| `StgMultiSelectDropdown` | `ui/shared/components/StgMultiSelectDropdown.kt` | No dropdown/multiselect primitive existed anywhere in the codebase (verified: no `Dropdown`/`ExposedDropdownMenu` usage before this Issue); generic (`<T>`, no match-domain types) so any future multiselect need can reuse it |
| `PostMatchWizardNavigation` + `PostMatchWizardStep` | `ui/match/components/PostMatchWizardNavigation.kt` | Pure step-derivation logic; not a UI component, but a new abstraction — no prior wizard/step concept existed over `PostMatchModalState` |

No new step-indicator primitive, no new team-identity/avatar primitive, no new back-button primitive, no new checkbox primitive — all reused from existing `StgTag`/`StgMatchVersus`/`StgTeamLogo`/`StgBackButton`/`StgCheckbox`.

### Current-Reality Investigation (superseded by implementation below, kept for record)

- `MatchResultPromptBottomSheet.kt` previously rendered both sections stacked in one non-stepped sheet with two free-text `StgTextField` score inputs — now a two-step wizard (`WizardHeader` + step-gated `ResultSection`/`FeedbackSection`) with a stepper.
- `PostMatchModalState.kt`'s `PostMatchSectionStatus`/`reducePostMatchModal` remain the single frozen source of truth for section status; nothing in `submitResult`/`completeResult`/`submitFeedback`/`completeFeedback` changed.
- No Compose UI test harness (`createComposeRule`) exists in this repo (no-infra-dependent-tests convention) — the wizard/stepper/dropdown composables are covered by static review + successful `testDebugUnitTest`/`iosSimulatorArm64Test` compilation and execution of their underlying pure logic; new product behavior (stepper clamp, wizard-step derivation) is covered by pure-function acceptance tests.
- **Team-identity data-availability gap (unchanged from investigation, still real):** `PendingResultPrompt`/`PendingPostMatchPrompt` (the `MainScreen` app-entry prompt's DTO) carries only `opponentTeamName: String` — no own-team name, no ids/logos — because the wire DTO (`MatchWebRepository.kt`) itself only sends that field; widening it is a `stg-api` change, out of scope. `MatchDetailScreen`/`HistoryScreen` already hold full `Match`/`TeamInfo` objects (used for their own existing `StgMatchVersus` calls) and now pass real team identity into the sheet; `MainScreen`'s app-entry path still uses the text-only fallback (`match_result_own_team_label` "Tu equipo" + `opponentTeamName`, both fed into `StgMatchVersus`/`StgTeamLogo`'s built-in name-to-initials normalization — no fabricated data, just no crest image).

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Spec | `projects/streeling/.ai/specs/stg-match-result-ui/spec.md` | central `stg/106-match-result-ui` |
| Central coordinator branch/PR | `Arzov/arz-org` | `stg/106-match-result-ui` → `main`, draft, PR #155 |
| Child branch/PR | `Arzov/stg-app` | `feat/stg-106-match-result-ui` → `dev`, draft, non-closing, PR #31 |
| Production implementation | `stg-app` `commonMain` | same child branch |
| Tests | `stg-app` `commonTest` | same child branch |
| Cross-reference comments | `Arzov/arz-org#106` and `#105` | noting scope broadening, `#105` stays open/unlabeled |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| STG-105 scope absorbed into STG-106 | Explicit human direction 2026-08-18; `#105` left open/unlabeled, cross-referenced on both Issues |
| MainScreen app-entry prompt lacks own-team name/crest data | Text-identity fallback (no fabrication); widening the DTO is a `stg-api` change, out of scope this round — flagged, not resolved |
| Discrepancy-outcome display location | Preserved as-is (History/MatchDetail) per default instruction; not relocated into the sheet |

### Bug Found and Fixed During Implementation (2026-08-18, not a new Issue)

A read-only investigation prompted by a human question ("what happens when a user is captain of both participating teams") surfaced a genuine, pre-existing client-side eligibility bug in `MatchDetailScreen.kt`, unrelated to and predating this round's wizard restructuring:

- **Bug:** `isCaptainOfEitherTeam = isCaptainOfLocalTeam || isCaptainOfVisitTeam` (plain OR) evaluated `true` for a user captaining **both** participating teams, so `canShowReportResultAction` showed an editable "INFORMAR RESULTADO" action to that user. Server-side, `ReportMatchResultService`/`deriveResultReportingSide` (`stg-api`, `matchResultEligibility.kt:24-36`) treats `captainsLocal == captainsVisit` (both true, same as both false) as ineligible and unconditionally throws `NotAuthorizedException` — confirmed by the existing `stg-api` test `` `shared captaincy is rejected before result persistence access` `` (`ReportMatchResultServiceTest.kt:130-140`). STG-17 R8 supersedes STG-16 R1/R2's shared-captain shortcut; there is no successful shared-captain result-submission path left in the codebase. `MainScreen` and `HistoryScreen` were unaffected — both consume a server-computed `canReportResult`/eligibility signal (`GetPendingPostMatchPromptService.kt:49-56`; `MatchRoutes.kt:457,469` → `HistoryScreen.kt:477-484`) that already reflects this correctly; only `MatchDetailScreen` re-derived eligibility client-side and got the exclusivity wrong.
- **Boundary decision (human explicitly asked for this judgment call):** no `stg-api` change was made or needed. The client already fetches both teams' `captainId` fresh per screen load via the same `GetTeamService`/`Team` aggregate the server itself reads (`MatchDetailScreen.kt`, `LaunchedEffect(match.id, ...)`), so the exact same exclusivity condition the server computes can be — and was — replicated client-side from data already present, with no new field, no new endpoint, and no staleness/authority change versus before. Adding a server DTO field was considered and judged unnecessary: it would be a strictly weaker solution (an extra API surface for a value the client can already derive byte-for-byte identically), not a naturally in-scope necessity.
- **Fix:** new pure function `isEligibleResultReportingCaptain(isCaptainOfLocalTeam, isCaptainOfVisitTeam) = isCaptainOfLocalTeam != isCaptainOfVisitTeam` (`MatchDetailScreen.kt`, top-level `internal`), replacing the OR at the one call site that gated the button (`canShowReportResultAction`). `ReportMatchResultService`'s own authorization/state-machine logic is unchanged — this is a client-only correctness fix that makes the client stop offering an action the server was always going to reject; the server remains the sole authority.
- **Test-first:** `MatchDetailScreenEligibilityTest.kt` (new, 4 tests) asserts eligibility for exactly-local-captain, exactly-visit-captain, both-captain (the bug case — was `true`, now `false`), and neither-captain, before/alongside the one-line fix.

**Second fix, same round (2026-08-18):** the first fix only replicated `deriveResultReportingSide`'s exclusivity half of stg-api's `isResultActionEligible` (`GetPendingPostMatchPromptService.kt:78-90`). Its second condition — the caller's own side must not have already reported (`result?.localReport == null` / `result?.visitReport == null`) — was still unreplicated, so a single-side captain whose own side had already submitted could still see an actionable button.

- **Data-availability check:** the client-relative equivalent of "own side already reported" is `MatchResult.ownReport == null` — already fetched by `MatchDetailScreen`'s existing `GetMatchResultService` call (`GetMatchResultService.kt`'s `selectOwnReport` resolves this caller-relative, privacy-masked field server-side, mirroring STG-16 R5). No new data was needed.
- **Boundary decision:** again, no `stg-api` change — same reasoning as the first fix: the client already holds the exact signal needed, so widening the DTO would be a strictly weaker solution for a value already available.
- **Fix:** `isEligibleResultReportingCaptain` extended to a third parameter, `hasOwnReportSubmitted: Boolean`, and now returns `(isCaptainOfLocalTeam != isCaptainOfVisitTeam) && !hasOwnReportSubmitted`. The one call site passes `matchResult?.ownReport != null`. The separately-gated terminal-result check (`!resultStateIsTerminal`) is untouched — it already correctly covered the first `isResultActionEligible` condition.
- **Test-first:** `MatchDetailScreenEligibilityTest.kt` extended to 5 tests, covering both-captain-regardless-of-own-report and the new own-report-submitted-for-a-single-side-captain case.

### Bundled Visual Refactors (2026-08-18, explicit human direction "hazlo todo en esta rama")

Two Play-screen refactors, unrelated to match-result reporting, bundled into these same branches by explicit human direction (same pattern as the STG-105 consolidation — see the second scope note in §1). Both are visual/layout-only, V1: no `stg-api`, ranking data, or match-result-reporting logic touched.

**Refactor 1 — Play screen match timeline card (`MatchTimeline.kt`).** The card's team-identity display changed from `StgMatchVersus` (a shared ticker name-on-stripe component, left untouched everywhere else it's used — `MatchDetailScreen`, `HistoryScreen`, `MatchResultPromptBottomSheet`) to a new card-local layout: each team's crest (`StgTeamLogo` — reused, not rebuilt) with its name in `MaterialTheme.stg.captionRegular` below it, "VS" centered between the two logos via two equal-`weight(1f)` columns. The card background became translucent (`StgColors.Surface.copy(alpha = 0.85f)`, same alpha precedent as `StgNotification.kt`'s own translucent Surface backgrounds) with a contained glow spot on each side — `StgColors.Primary` (yellow) on the left, `StgColors.Secondary` (green) on the right — reusing the existing `StgAmbientGlow` primitive (`ui/shared/components/StgAmbientGlow.kt`), with card-scale size/blur/alpha overrides (its defaults are tuned for a full-screen ambient light, not a compact card). The existing outer press-glow/pulse effect (`stgCtaPressedGlow`/`stgCtaPulseDecoration`, intentionally spilling past the card border on press) is unchanged; the new glow spots are clipped to the card's rounded shape, contained "behind frosted glass" rather than spilling.

**Refactor 2 — Team ranking screen (`TeamRankingsSection.kt`).** The section previously rendered edge-to-edge: `PlayScreen.kt` never wraps it in horizontal padding, unlike every sibling section on that screen (greeting row, title, mode cards, the `StgSubTitle` immediately below it) which each apply `StgConstants.SCREEN_HORIZONTAL_PADDING_DP` themselves. Added that same padding self-contained inside `TeamRankingsSection`'s own root `Column`, matching the established per-section pattern. The ranking table's six fixed-width stat columns plus the team-name column can exceed the padded content width on narrow devices; the header row and data rows now share one `Modifier.horizontalScroll(rememberScrollState())` container (so they always scroll together, staying column-aligned) instead of clipping or wrapping. This required changing the team-name column from `weight(1f)` to a fixed `120.dp` width (`weight()` is invalid inside an unbounded-width scrollable `Row`) — ellipsis overflow protection was added to the acronym/name/header text as a result.

**New components:** none. Both refactors reuse existing primitives exhaustively — `StgTeamLogo`, `StgAmbientGlow`, `StgConstants.SCREEN_HORIZONTAL_PADDING_DP`, `Modifier.horizontalScroll`/`rememberScrollState()` (the same pattern `RankingPageJumpRow` already used in the same file), and `MaterialTheme.stg.captionRegular` (confirmed as this codebase's established typography access pattern by grep before use).

**Test-first:** neither component had pre-existing tests exercising the composables directly (`TeamRankingsSectionTest.kt` exists but tests only pure presentation-state/cursor-stack logic, not the `TeamRankingsSection`/`RankingHeader`/`RankingRow` composables themselves — confirmed unaffected by this diff). Neither refactor introduces new branching/business logic (no function decides "which glow color goes on which side" — it's two fixed calls — and no scroll-threshold logic — `horizontalScroll` self-determines from measured content width). Per the human's own stated allowance, evidence is successful compile + full-suite green on both platforms, same as the wizard/stepper work.

### Visual-Review Revisions to the Bundled Refactors (2026-08-18)

A human visual pass on the two refactors above requested three adjustments, same branches, same lightweight V1 approach.

1. **Ranking table right padding looked wrong.** Root cause, confirmed by reading the code, not guessed: `RankingHeader`/`RankingRow` deliberately don't `fillMaxWidth()` (required for `horizontalScroll` to work at all — `weight()`/`fillMaxWidth()` under unbounded scroll constraints is unsafe). On a screen wide enough that the table's own natural six-fixed-column width is narrower than the padded viewport, that left-aligned, natural-width content stops short of the same right edge every other `PlayScreen` section reaches — the alternating row-highlight background visibly stopping early read as an oversized/inconsistent right gutter, not an actual padding-value mismatch (the `SCREEN_HORIZONTAL_PADDING_DP` value itself was already correct and already matched every sibling section). **Structural fix:** `RankingContent` now wraps the scrollable table in `BoxWithConstraints` to capture the already-padded viewport's width once (`maxWidth`), threaded down to `RankingHeader`/`RankingRow` as a `minWidth: Dp` parameter applied via `Modifier.widthIn(min = minWidth)` — a concrete-Dp floor, not `fillMaxWidth()`, so it stays valid inside the unbounded-scroll context. This floors the row/background width at the viewport boundary without stretching any individual column's own fixed width (rank/name/stat columns are byte-for-byte unchanged) — only the trailing background fill grows to close the gap. When the table's natural width exceeds the viewport (narrow devices), `widthIn`'s `min` has no effect and horizontal scroll behaves exactly as before.
2. **Match card glow — blended gradient, not two spots.** `StgAmbientGlow` has no gradient mode (confirmed by reading its source: a single `color` parameter only) — per the human's own stated contingency, this reuses a different existing primitive instead: `StgPrimaryAccentGradient` (`ui/shared/styles/StgGradients.kt`), this codebase's already-established Primary→Secondary diagonal `Brush.linearGradient`, already used by `StgPrimaryButton`/`StgSocialButton`/auth title accents. The two `StgAmbientGlow` spots were replaced by one `Box` using `Modifier.blur(radius = 50.dp, edgeTreatment = BlurredEdgeTreatment.Unbounded)` (the same blur pattern `StgAmbientGlow` itself uses internally) plus `Modifier.background(brush = StgPrimaryAccentGradient, alpha = 0.35f)` (`Modifier.background`'s brush overload accepts `alpha` directly — `Brush` has no `Color`-style `.copy(alpha=)`). **Judgment call, flagged plainly:** `StgPrimaryAccentGradient` is diagonal (~45°, established as the app's canonical Primary→Secondary blend), not a precise horizontal left-to-right gradient matching the old two-spot layout exactly — reusing the existing, already-branded gradient was judged preferable to hand-building a new precise horizontal one.
3. **Match card logo size + name casing.** `AvatarSize.NORMAL` → `AvatarSize.SMALL` — the exact size `StgMatchVersus.kt`'s own `TeamLogoWithColorAccent` already used for these same logos before this card stopped calling `StgMatchVersus`, not a new size token. Team name `Text` now renders `team.name.uppercase()`.

**Test-first:** no new branching logic in any of the three fixes (the padding fix is a pure layout-constraint change; the gradient swap and size/casing changes are direct value substitutions) — evidence is successful compile + full-suite green on both platforms, consistent with the rest of this bundled scope.

### Second Visual-Review Pass (2026-08-18)

A further human visual pass requested four adjustments to `TeamRankingsSection.kt` and a significant layout redesign of `MatchTimeline.kt`'s match card (superseding parts of the previous two rounds), same branches, same lightweight V1 approach.

**Team ranking (`TeamRankingsSection.kt`), 4 changes:**

1. **Stat columns pushed toward the right edge, "Lv." given breathing room.** Root cause: `RankingHeader`/`RankingRow` (already `widthIn(min = viewportWidth)`-floored from the prior round) used the default `Arrangement.Start`, so when that floor made the row wider than its own content, all the slack landed as trailing blank space *after* the last stat column ("Pts") — the stat block sat immediately after the name column, not hugging the right edge. Fix: both composables now group their children into exactly two inner `Row`s — `{rank, name}` and the six stat columns — with `Arrangement.SpaceBetween` on the *outer* Row between those two groups. `Arrangement.SpaceBetween` only needs the Row's own resolved size (already provided by `widthIn(min=...)`), unlike `weight()` (still unusable here — same unbounded-horizontalScroll reasoning as before). Because that `SpaceBetween` gap shrinks toward zero once natural content already exceeds the viewport (narrow devices/scrolling), a separate fixed `Modifier.padding(start = 12.dp)` on the "Lv." column (`RankingLevelColumnStartMargin`) is what actually guarantees it never sits flush against the name column's ellipsis in that case.
2. **Cutover-history caption removed entirely.** The `play_ranking_cutover_notice` `Text` and its `Spacer` were deleted from `TeamRankingsSection`; the now-orphaned string resource was removed from all three locale files (confirmed no other reference first). Visual-only — does not touch the underlying cutover-history data/business logic.
3. **Pagination simplified to two small square icon buttons.** Replaced the previous text links with `StgBackButton` (`ui/shared/components/StgBackButton.kt` — the same square-frame/press-state component `LegendScreen.kt` uses for navigation-back, via `StgNavBar`), reused rather than forked. **Component change, flagged:** `StgBackButton` previously had a hardcoded 48dp container size and a hardcoded `ic_back_arrow` icon — both generalized to optional parameters (`size: Dp`, `icon: DrawableResource`), each defaulting to the exact prior values, so every existing caller (`StgNavBar`, `MatchResultPromptBottomSheet`) is unaffected. The ranking pagination buttons pass `size = AvatarSize.SMALL.size` (36dp, this codebase's established "small" control token — not a new magic number) and a judgment-call `iconSize = 16.dp` (StgBackButton's own 24dp default icon would leave almost no border at the smaller container size). Forward direction reuses `ic_arrow_right.xml`, an existing drawable already documented in-repo as "espejo de ic_back_arrow.xml" (mirror of the back arrow) — no new icon asset.
4. **Team names uppercase** in ranking rows (`entry.name.uppercase()`) — same treatment already applied to the Play match card's team names in the prior round.

**Match timeline card (`MatchTimeline.kt`) — layout redesign, supersedes parts of the previous two rounds:**

- **Background reverted to solid `StgColors.Surface`.** The translucent "glass" alpha treatment and the blurred `StgPrimaryAccentGradient` overlay (both added in the previous visual-review round) are fully removed — replaced by the diagonal band below, not layered with it.
- **Diagonal band.** The human described `StgTeamLogo`'s `colorBar` parameter (dropped from this card two rounds ago) as a "diagonal split" mechanism to reuse. Reading `StgTeamLogo`'s actual source (`StgUserAvatar.kt`) shows `colorBar` renders a plain flat 4dp horizontal bar *under* the logo — not a diagonal split of anything — **flagged explicitly since this is not what the band's diagonal actually reuses.** The closest existing diagonal-clip precedent found in this codebase is `StgMatchVersus.kt`'s private `MatchVersusBadgeShape` (a `GenericShape` slanted-parallelogram clip used for its small "VS" plate); the band's new `MatchCardBandDiagonalShape` reuses that same `GenericShape` technique, generalized to a full band, rather than an unrelated approach. Left half: `StgPrimaryAccentGradient` (reused, not rebuilt). Right half: solid `StgColors.Background`. Band height = `AvatarSize.SMALL.size` (kept from the prior round) plus vertical padding — a ribbon, not full card height.
- **Team names moved beside each logo** (inline, not stacked below as the prior round had it), max 2 lines, wrapped (not ellipsis — `maxLines = 2` with default `TextOverflow.Clip`), **all lowercase** (opposite of the ranking screen's uppercase — the two conventions are intentionally not crossed), typography `MaterialTheme.stg.smallExtraBoldItalic` (`StgTypography.kt`). `smallExtraBoldItalic`'s 16sp line-height at 14sp font is left un-overridden — a deliberately tight pairing already used elsewhere in this scale — flagged for a quick on-device visual confirmation since there is no way to render/preview this from here.
- **VS kept centered**, now specifically *between the two logos* (mirrored ordering: local team renders `{name, logo}`, visit team renders `{logo, name}`, so both logos flank VS) — chosen because the band's diagonal makes plain-floating VS text risky for contrast; wrapped in a small `StgColors.Background`-plated pill reusing `StgMatchVersus.kt`'s own "solid plate behind the VS label" pattern, rather than floating text over a variable-color backdrop.
- **Text-color-per-side judgment call, please confirm on-device:** local/left team's name sits over the gradient half → `StgColors.Background` (dark) for contrast; visit/right team's name sits over the solid `StgColors.Background` half → `StgColors.Title` (light) for contrast. Implemented exactly as interpreted from the request; flagged explicitly as the piece most worth a visual check.
- **Bottom tag strip.** The existing hour/game-mode/classification tags row (already at the bottom of the card, unchanged content) is now wrapped in its own `StgColors.Surface`-background container, separated from the band above by a top divider — reusing this same card's own pre-existing thin `StgColors.Line` divider technique (previously placed *after* the tags row; repositioned to sit *before* the strip instead) as the "surface-on-surface" distinction, rather than inventing elevation/shadow.

**New components:** none forked. `StgBackButton` was *generalized* (backward-compatible optional parameters), not duplicated — flagged as the one genuine shared-component change this round.

**Test-first:** no new branching logic (all four ranking changes and the card redesign are layout/value changes, no new conditionals worth unit-testing) — evidence is successful compile + full-suite green on both platforms.

### Third Visual-Review Pass (2026-08-18)

A third human visual pass requested the ranking section become collapsible like `KickoffScreen`, a pagination-row restructure, and a reversal of the match card's name-casing choice from the previous round.

1. **Team ranking made collapsible, reusing `KickoffScreen.kt`'s existing mechanism.** Read `KickoffScreen.kt` fully first: it already collapses its "select team" and "game format" sections via a private `CollapsibleSubTitle` (title + rotating triangle indicator, `animateFloatAsState` 0°→180°) paired with `AnimatedVisibility` (`expandVertically(tween(200)) + fadeIn(tween(200))` / `shrinkVertically(tween(200)) + fadeOut(tween(200))`). `CollapsibleSubTitle` itself was already fully generic (`title`/`expanded`/`onToggle` only) — only its *callers'* local `remember` booleans were Kickoff-specific, not the composable. **Extracted, not copy-pasted:** moved it to a new shared `StgCollapsibleSubTitle` (`ui/shared/components/StgCollapsibleSubTitle.kt`); `KickoffScreen.kt` now calls the shared version and its own private copy was deleted (no duplication left behind). `TeamRankingsSection` uses the same shared component with its own local `rankingsExpanded` state (`remember { mutableStateOf(true) }`, defaulting open like KickoffScreen's own sections) and the identical `AnimatedVisibility` enter/exit spec.
2. **Pagination restructured: back — page number ("N/T") — forward, one row, bottom-right.** The previous round's separate "página X de Y" sentence and the prev/next icon-button row are merged into one `Arrangement.End`-aligned row (respecting the section's existing outer horizontal padding): `StgBackButton` (previous) → compact `"$currentPage/$totalPages"` label → `StgBackButton` (next). `StgBackButton` itself (size/icon parameters, small-icon-button styling) is unchanged from the prior round — only this row's composition and position changed. The now-orphaned `play_ranking_page_indicator` string resource was removed from all three locales. The separate page-jump row (`RankingPageJumpRow`, visited-pages-only) is untouched — out of this round's explicitly-scoped "last round's pagination" ask.
3. **Match card team names reverted to uppercase**, undoing the previous round's lowercase choice per explicit new direction; font, 2-line wrap, and per-side contrast color are all unchanged.

**New components:** one — `StgCollapsibleSubTitle` — but it is an *extraction* of already-existing, already-generic logic (not new behavior), immediately adopted by its original caller (`KickoffScreen.kt`) too, so no duplication remains anywhere in the codebase.

**Test-first:** no new branching logic (the collapse trigger reuses `KickoffScreen`'s own already-established pattern verbatim; the pagination and casing changes are layout/value changes) — evidence is successful compile, no new warnings on any changed file, and full-suite green on both platforms.

### Fourth Visual-Review Pass (2026-08-18)

A fourth human visual pass asked for the leftover left-side ranking page-jump row to be removed, the ranking table's default page size to be lowered, and a decorative diagonal-line texture added to the match card band.

1. **Removed the leftover left-aligned page-number-chip jump row (`RankingPageJumpRow`).** Confirmed as a genuine, separate element from the bottom-right back/number/forward row built in the third pass — not visual confusion (also independently corroborated by that pass's own note that this row was "untouched" and out of scope then). Removed the composable entirely from `TeamRankingsSection.kt`, along with its now-unreachable `maxVisitedPage`/`onJumpToPage` parameters and their callers through `PlayScreen.kt` into `MainScreen.kt`, including deleting `MainScreen`'s dedicated `jumpToRankingsPage()` function — avoiding dead parameters/functions per the no-dead-code standard. `MainScreen`'s `rankingPageCursors` cursor-stack *state* is unchanged and fully preserved, since `loadPreviousRankingsPage()` still depends on it.
2. **Ranking table default page size lowered to 10 (was 20).** Changed the `size` argument passed to `GetTeamRankingsService.Input` inside `MainScreen.kt`'s `loadRankingsPage()`. Purely a pagination-density default; no page-size control exists in the UI to preserve, no ranking calculation/ordering/eligibility logic touched.
3. **Diagonal-line texture added to the match card band's right (solid-Background) half.** A human-provided reference image (a different match-card mockup) was consulted for one isolated visual detail only — a subtle, evenly-spaced diagonal hatch texture on its dark side — not its layout/logos/tags/button. Grepped the codebase first ("stripe"/"hatch"/"diagonal"/"drawWithCache"/"repeating") and confirmed no existing stripe/hatch-texture drawing utility exists anywhere; the only near-hit, `MatchVersusStripeHeight`, is an unrelated dimension constant. Implemented as new: a `MatchCardBandRightRegionShape` (`GenericShape`, the geometric complement of the pre-existing `MatchCardBandDiagonalShape` split) clips a new `Box` to exactly the right half, over which a `Modifier.drawBehind` draws repeated parallel 45° `StgColors.Line` strokes at low opacity (`0.20f`) and fixed spacing (`8.dp`) via a `drawLine` loop. Left (gradient) half, logos, "VS" pill, and tag strip are untouched.

**New components:** one — `MatchCardBandRightRegionShape` plus the accompanying `drawBehind` texture block in `MatchTimeline.kt` — both new, confirmed no existing utility to reuse.

**Test-first:** no new branching logic (removal of dead UI/wiring, a numeric default change, and a pure decorative draw addition) — evidence is successful compile, no new warnings on any changed file, and full-suite green on both platforms (314/314).

### Fifth Visual-Review Pass (2026-08-18)

A fifth human visual pass asked for `StgColors.Primary` to read more dominant in the match card band's left-half gradient, without changing Primary's actual color value.

1. **Gradient stop shift, Primary → 65% before transitioning to Secondary.** The band's left half previously reused the shared `StgPrimaryAccentGradient` asset (`StgGradients.kt`) — an even Primary/Secondary blend, softened at both ends, also backing ~15 unrelated call sites app-wide (`StgButton`, `StgSubTitle`, `StgBottomScrollBar`, auth-screen title accents, etc.). Editing that shared asset in place would have widened this single-card ask into an app-wide visual change well beyond the requested scope, so a local `MatchCardBandGradient` brush was forked in `MatchTimeline.kt` instead: `0f to StgColors.Primary, 0.65f to StgColors.Primary, 1f to StgColors.Secondary` — same two brand colors and hue/brightness, only the stop position moved. `StgPrimaryAccentGradient`'s import was removed from `MatchTimeline.kt` as it's no longer referenced there; `StgGradients.kt` itself is untouched, so all other consumers are unaffected.

**New components:** one — `MatchCardBandGradient`, a local `Brush` constant in `MatchTimeline.kt`, deliberately not a shared asset since this ask is scoped to a single card.

**Test-first:** no new branching logic (a single-parameter Brush/color-stop change) — evidence is successful compile, no new warnings on the changed file, and full-suite green on both platforms (314/314).

### Sixth Visual-Review Pass (2026-08-18, bug fix)

The human reported that Secondary was not visible at all in the fifth pass's band gradient. Investigated and confirmed the human's own hypothesis exactly: the fifth pass's stops (`0f`/`0.65f`/`1f`) were fractions of the *full, unclipped* `Box` — a bare `Brush.linearGradient(colorStops)` defaults its `end` to `Offset.Infinite`, which resolves to the full drawing bounds at paint time, not the narrower quadrilateral `MatchCardBandDiagonalShape` actually leaves visible after clipping. That shape's widest visible point (top edge, y=0) only reaches `size.width * (0.5 + MatchCardBandDiagonalSlantRatio)` = 0.60 * `size.width` — below the 0.65 stop — so the entire 0.65→1.0 transition to Secondary fell inside the clipped-away region and never rendered; only pure Primary was ever visible on screen.

**Fix:** the static `MatchCardBandGradient` brush val was replaced with a size-aware `matchCardBandGradient(size: Size)` function (a static Brush can't reference layout size, which is only known at draw time), building the Brush per-draw with an explicit `end` Offset of `Offset(size.width * (0.5 + MatchCardBandDiagonalSlantRatio), size.height)` — matching the same 0.60 * width boundary the diagonal shape actually clips to, so pure Secondary (t=1) lands exactly at the diagonal cut's widest corner instead of a point that was always clipped away. The `0.65f` stop fraction itself is unchanged; it now correctly measures against the visible span, so Primary still reads dominant while Secondary is visibly present at the cut edge.

**Test-first:** bug fix on a decorative Brush construction, no new branching logic — evidence is successful compile, no new warnings on the changed file, and full-suite green on both platforms (314/314).

### Seventh Visual-Review Pass (2026-08-18, refinement)

The human confirmed the sixth pass's fix but asked for the gradient's direction to be a true 45° diagonal. The sixth pass's `end = Offset(size.width * (0.5 + MatchCardBandDiagonalSlantRatio), size.height)` fixed Secondary's visibility but wasn't geometrically 45° — since the band is far wider than tall, that vector's x/y deltas were very unequal, closer to horizontal than diagonal.

**Fix:** switched to `end = Offset(d, d)` — equal x/y deltas, which is geometrically 45° by construction, regardless of the band's aspect ratio. `d` is derived, not guessed: `MatchCardBandDiagonalShape`'s visible left region is a convex quadrilateral, so the point that maximizes `x + y` (the farthest point along the `(1,1)` gradient direction, i.e. where `t=1` must land so Secondary isn't clipped away again) is necessarily one of its two diagonal-boundary corners — `(width/2 + slant, 0)` (top) or `(width/2 - slant, height)` (bottom) — never a left-edge corner, since those are fixed at `x=0`. `d` is set to half the larger of those two corners' `x + y` sums, computed per-draw from the real size so the derivation holds for any band aspect ratio, not just today's width-dominant one. Stop fractions unchanged (`0f`/`0.65f`/`1f`).

**Test-first:** a geometric refinement to the same Brush-construction function, no new branching logic — evidence is successful compile, no new warnings on the changed file, and full-suite green on both platforms (314/314).

### Eighth Visual-Review Pass (2026-08-18)

Human request (Spanish): (1) rankings "equipos" column not in i18n; (2) Matches screen must use the same versus/match card as Play timeline; same branches.

1. **Rankings team-column header i18n.** `TeamRankingsSection.kt` hard-coded `"Equipo"`. Added `play_ranking_header_team` in `values`/`values-es` (`Equipo`) and `values-en` (`Team`); header now uses `stringResource`. Stat abbreviations already i18n'd; no leftover hard-coded team column title.
2. **Shared Play band card on Matches.** Extracted Play timeline's private diagonal-band `MatchCard` (band + metadata strip + press/glow) to `ui/shared/components/StgMatchCard.kt`. `MatchTimeline` thin-wraps it; `MatchSummaryCard` (Matches list + History) is a thin facade preserving `bottomContent` (chat preview / history result). No business-logic, navigation, or API change. `StgMatchVersus` remains for detail/request/need-patch surfaces that still need that component.

**Test-first / validation:** shared-component extraction (V2 compile + unit tests). `./gradlew :composeApp:compileDebugKotlinAndroid :composeApp:testDebugUnitTest` — BUILD SUCCESSFUL (rerun-tasks). iOS suite not run this pass. stg-app `6aff065`.

**Ninth pass (parallel session, stg-app `3a45bb2`, no spec.md entry made at the time — noted here for the record):** `StgMatchCard`'s `bottomContent` slot had an extra pre-divider `Spacer(8.dp)` that made the tag-strip's bottom gap 20.dp vs its own 12.dp top when a chat preview/history result was present (Matches/History only, since Play never passes `bottomContent`). Removed the extra spacer so top/bottom padding match.

### Tenth Visual-Review Pass (2026-08-18)

Builds directly on the parallel session's eighth pass (`StgMatchCard`/`MatchSummaryCard` extraction, already wired into `HistoryScreen.kt`/`MatchesScreen.kt`) and ninth pass (tag-strip padding fix) above. The human wants visual consistency across all four match-card surfaces (Play timeline, Matches, History, Requests) — `RequestsScreen.kt`'s request card was the one remaining gap, still using the older `StgMatchVersus` component directly.

1. **Extracted the band into a public `StgMatchCardBand`.** `StgMatchCard`'s private `MatchCardBand` was promoted to a public composable in the same file, gaining optional `onLocalTeamClick`/`onVisitTeamClick` params (default `null`, no click) so `StgMatchCard`'s own internal call is unaffected — Play/Matches/History keep a non-interactive band exactly as before.
2. **`RequestsScreen.kt` swapped `StgMatchVersus` for `StgMatchCardBand`.** Inspected `StgMatchCard`'s current API first: it now owns its *full* card chrome (background/border/shape) plus its own tag-strip (time/game-mode/classification tags, positioned *after* the band) — neither fits Requests' request card, which has different tags (match-type + game-mode, positioned *before* the band), no whole-card click, and a divider + accept/reject button row instead. Wrapping the full `StgMatchCard` there would mean double chrome (Requests' own outer `Column` background/border) or fabricating tag semantics that don't apply. So only the inner band is reused — Requests' own outer `Column` chrome, tag row, and divider+accept/reject row are unchanged; only the inner `StgMatchVersus` call was replaced with `StgMatchCardBand`, passing `onLocalTeamClick`/`onVisitTeamClick` to preserve the pre-existing per-team tap-to-navigate behavior (now on the whole name+logo block rather than just the logo, since the shared band groups them as one unit). `match.localColor`/`visitColor` (`StgMatchVersus`'s per-team `colorBar`) has no equivalent on the shared band — dropped, matching the same already-established behavior on Play/Matches/History.

**New components:** none — `StgMatchCardBand` is an extraction (promotion of an existing private composable, same rendering logic), not new behavior.

**Test-first:** no new branching logic (a component-reuse swap plus optional click-handler passthrough) — evidence is successful compile, no new warnings on either changed file, and full-suite green on both platforms (314/314, confirmed unchanged from the parallel session's rounds via a fresh test run before this pass).

### Eleventh Visual-Review Pass (2026-08-18)

Small follow-up on the tenth pass's `RequestsScreen.kt` integration. The human wants the band sandwiched between two dividers (a divider previously existed only below the band, between it and the accept/reject row) — and, rather than just inserting a new divider on top of the existing spacing untouched, to tighten the vertical spacing around the band so the card uses the minimum height needed.

1. **Added a `HorizontalDivider` above the band** (between the tag row and `StgMatchCardBand`), mirroring the one that already existed below it.
2. **Tightened the two `Spacer(Modifier.height(12.dp))` calls surrounding the band** to a single shared `RequestCardBandDividerSpacing = 6.dp`, used on every divider-adjacent edge (tag row → divider → band → divider → buttons). A divider now does part of the visual-separation work on both edges, so the previous flat 12.dp of empty space on each side was more than needed. Net: 13dp before the band (6+1+6, was 12dp with no divider) and 7dp after (6+1, was 12+1=13dp) — a net height reduction despite the added divider line. The button row's own internal padding is unchanged.

**New components:** none — a spacing/divider tune on the same composable touched last pass.

**Test-first:** no new branching logic (spacing values + one new divider) — evidence is successful compile, no new warnings on the changed file, and full-suite green on both platforms (314/314).

### Twelfth Visual-Review Pass (2026-08-18)

Quick follow-up on the eleventh pass. The human wants the two dividers sitting flush against `StgMatchCardBand` — no gap on the band-adjacent side of either divider — while keeping the 6.dp spacing on the non-band side of the top divider (tag row → divider). A one-sided spacing change, not a removal of all spacing around the dividers.

1. **Removed the `RequestCardBandDividerSpacing` `Spacer` on the band-adjacent side of each divider.** Top divider → band and band → bottom divider are now flush (0dp gap, divider line directly touches the band). The `Spacer(RequestCardBandDividerSpacing)` between the tag row and the top divider is unchanged (kept). The bottom divider → buttons gap was always the button row's own top padding (never a `Spacer` using this constant), so nothing there needed touching.

**New components:** none — a one-sided spacing removal on the same composable touched last pass.

**Test-first:** no new branching logic (removing two `Spacer` calls) — evidence is successful compile, no new warnings on the changed file, and full-suite green on both platforms (314/314).

### Thirteenth Visual-Review Pass (2026-08-18)

Two items: the offer card's (`TeamOfferCard`) left-side layout/text, and the match-card band's gradient/diagonal geometry — the latter shared by all four match-card surfaces (Play, Matches, History, Requests) via `StgMatchCardBand`, confirmed still genuinely shared (not drifted) before implementing, so this is a single implementation that propagates everywhere automatically.

1. **Offer card transfer row.** The left-side row now shows both ends of "who's being transferred, to which team" — user avatar/logo → transfer icon → team logo — in both branches, instead of a single leading avatar. `isReceived` gains the current user's own avatar (via `userProfile`, threaded into `TeamOfferCard`; falls back to the pre-existing team-logo-only layout if `userProfile` is somehow null). `!isReceived` gains `offer.team`'s logo (already shown for `isReceived`, now on the other side) alongside the already-shown target user avatar, and its logo click is wired to the already-passed `onTeamClick` for consistency with the received branch's existing team-logo click.
2. **New transfer icon.** No XML transfer/swap icon existed (only raster `transfer.png`/`transfer_active.png`, confirmed by search) — added `ic_transfer.xml`, a new hand-drawn vector (two stacked opposite-facing arrows, a swap/exchange glyph), following the exact single-path/stroke convention of `ic_arrow_right.xml`/`ic_back_arrow.xml`.
3. **Offer text styling.** `requests_offer_sent`'s two interpolated tokens (`offer.user.username`, `offer.team.nickname`) now render as `@`-prefixed spans in `subTitleRegular` typography (this codebase's Source Code Pro/monospace-flavored token) and `StgColors.Secondary`, distinct from the surrounding plain sentence. Compose Multiplatform's `stringResource(resource, *args)` only returns a fully-formatted plain `String`, so the raw template is fetched instead (`stringResource(resource)` with no args, literal `%1$s`/`%2$s` intact) and split around those two tokens into an `AnnotatedString`, preserving whatever wording/order each locale's translator used. `requests_offer_invite` (the `isReceived` branch's second line) has no placeholder — purely generic copy — so this treatment doesn't apply there, left unchanged as instructed.
4. **Band gradient — reuse `StgPrimaryAccentGradient`'s color stops.** The round-5 fork's raw two-color Primary/Secondary brush is replaced with the shared gradient's exact three tinted stops, newly exposed as `internal val StgPrimaryAccentGradientColors` in `StgGradients.kt` (the private `Start`/`Mid`/`End` values themselves stay file-private; this list is the intended reuse surface). The band's own `end` Offset geometry is kept — a plain reuse of `StgPrimaryAccentGradient`'s own default Offset would regress to the round-5/6 bug (Secondary clipped away), since the band's diagonal shape differs from a button's bounds.
5. **New left diagonal.** A second diagonal cut on the band's far left, same slant/inclination as the existing middle diagonal (`MatchCardBandDiagonalSlantRatio` reused, not a second angle), starting at the band's bottom-left corner — the gradient region is now a parallelogram between the two parallel diagonals, not a rectangle with one plain vertical edge. The small top-left sliver this leaves outside the region needed no extra drawing — it shows the band's own `Background` base layer through, since that's already painted full-width underneath.
6. **Middle diagonal repositioned — layout-dependent, not a fixed ratio.** Its bottom vertex now aligns with the visit-team logo's actual left edge instead of a fixed `W/2`. This value can only be known after layout, so it's measured via `onGloballyPositioned` on both the band `Box` and the visit-team identity `Row` (whose own left edge equals its logo's left edge, since that `Row` renders the logo first with no leading padding), translated into the band's local coordinate space via `LayoutCoordinates.localPositionOf`. Both coordinates are `null` on the very first composition — the shape/gradient functions fall back to the old `W/2`-based position until the first layout pass reports the real one, so there's a one-frame settle on first render; flagged as the one genuinely non-trivial part of this pass, though not a functional defect (standard pattern for measured-position decorations in Compose).
7. **Team name typography.** `smallExtraBoldItalic` (14sp/16sp line-height) → `bodyExtraBoldItalic` (16sp/24sp) per explicit human direction. Checked the `maxLines = 2` wrap budget against the band's fixed 60.dp height (`AvatarSize.SMALL` 36.dp + `MatchCardBandVerticalPadding` 12.dp×2): two lines at 24sp line-height need ~48dp, comfortably under 60dp — should not need adjustment, though there's no Compose UI test harness in this repo to render and confirm visually.

**New components:** `ic_transfer.xml` (new vector drawable, confirmed no existing XML transfer icon). `StgPrimaryAccentGradientColors` (new `internal` export of already-existing private values in `StgGradients.kt`, not new computation). Everything else is a rework of existing functions/composables, not new components.

**Test-first:** no new branching logic (component-reuse/layout/typography/geometry changes) — evidence is successful compile, no new warnings on any changed file, and full-suite green on both platforms (314/314).

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC5 | Existing regression suites unmodified/passing | `PostMatchModalStateTest.kt` (8 tests), `PostMatchFeedbackFormTest.kt` (7 tests) | V3 |
| E2 | AC5 (baseline lock-in) | Characterization of pre-stepper free-text score-draft bounds/validity | `ScoreEntryCharacterizationTest.kt` (5 tests) | V3 |
| E3 | AC2 | Acceptance tests for the new `+`/`−` stepper reducer events/clamp | `ScoreStepperAcceptanceTest.kt` (6 tests) | V3 |
| E4 | AC1 | Acceptance tests for wizard-step derivation/back-navigation eligibility | `PostMatchWizardNavigationTest.kt` (5 tests) | V3 |
| E5 | AC1–AC4 | Static review + successful compile/build of `StgScoreStepper`/`StgMultiSelectDropdown`/wizard-gated `MatchResultPromptBottomSheet` on both targets (no Compose UI test harness in this repo) | `testDebugUnitTest` + `iosSimulatorArm64Test` full-suite green (314/314 both targets) | V3 |
| E6 | Bug fixes (MatchDetailScreen result-action gating: exclusivity + not-already-reported) | Acceptance tests for the corrected predicate — exclusivity (4 combinations) and own-report-submitted (2 additional cases) | `MatchDetailScreenEligibilityTest.kt` (5 tests) | V3 |
| E7 | Bundled visual refactors (Play match card glass/logo layout; ranking table padding + horizontal scroll) + human visual-review revisions (blended gradient glow; small logos + uppercase names; ranking right-padding structural fix) | No branching logic introduced (visual/layout only, V1) — successful compile + existing `TeamRankingsSectionTest.kt` (19 tests, presentation-state logic, confirmed unaffected) + full-suite green both targets (314/314) | `MatchTimeline.kt`, `TeamRankingsSection.kt` | V1 |
| E8 | Second visual-review pass (ranking column alignment/pagination/casing; match-card diagonal-band redesign; `StgBackButton` size+icon generalization) | No branching logic introduced (visual/layout only, V1) — successful compile, no new warnings, existing `TeamRankingsSectionTest.kt` (19 tests) confirmed unaffected, full-suite green both targets (314/314) | `MatchTimeline.kt`, `TeamRankingsSection.kt`, `StgBackButton.kt` | V1 |
| E9 | Third visual-review pass (collapsible ranking section reusing `KickoffScreen`'s mechanism; back/page-number/forward pagination row; match-card name casing reverted to uppercase) | No branching logic introduced (visual/layout only, V1) — successful compile, no new warnings on any changed file, full-suite green both targets (314/314) | `TeamRankingsSection.kt`, `MatchTimeline.kt`, `KickoffScreen.kt`, `StgCollapsibleSubTitle.kt` | V1 |
| E10 | Fourth visual-review pass (removed leftover left-side ranking page-jump row and its dead wiring incl. `jumpToRankingsPage()`; ranking default page size lowered to 10; new diagonal-line texture on match-card band's right half) | No branching logic introduced (visual/layout only, V1) — successful compile, no new warnings on any changed file, full-suite green both targets (314/314) | `TeamRankingsSection.kt`, `PlayScreen.kt`, `MainScreen.kt`, `MatchTimeline.kt` | V1 |
| E11 | Fifth visual-review pass (match-card band left-half gradient stop shift — Primary dominant to 65% — via new local `MatchCardBandGradient`, forked from the shared `StgPrimaryAccentGradient` to keep the change scoped to this card only) | No branching logic introduced (single-parameter Brush/color-stop change, V1) — successful compile, no new warnings on the changed file, full-suite green both targets (314/314) | `MatchTimeline.kt` | V1 |
| E12 | Sixth visual-review pass (bug fix — Secondary invisible in the fifth pass's band gradient because its stops were fractions of the full unclipped Box, not the diagonally-clipped visible region; fixed via a size-aware `matchCardBandGradient(size)` with an explicit `end` Offset matching the shape's actual 0.60 * width visible boundary) | No branching logic introduced (Brush-construction bug fix, V1) — successful compile, no new warnings on the changed file, full-suite green both targets (314/314) | `MatchTimeline.kt` | V1 |
| E13 | Seventh visual-review pass (gradient direction constrained to a true 45° via `end = Offset(d, d)`, `d` derived from the diagonal-cut shape's farthest visible corner along the (1,1) direction) | No branching logic introduced (geometric refinement to the same Brush-construction function, V1) — successful compile, no new warnings on the changed file, full-suite green both targets (314/314) | `MatchTimeline.kt` | V1 |
| E14 | Eighth visual-review pass (rankings team-column i18n `play_ranking_header_team`; extract Play band card to shared `StgMatchCard`; Matches/History via `MatchSummaryCard` facade) | Shared extraction + string resources — `compileDebugKotlinAndroid` + `testDebugUnitTest` BUILD SUCCESSFUL (rerun-tasks); iOS suite skipped this pass | `StgMatchCard.kt`, `MatchTimeline.kt`, `MatchSummaryCard.kt`, `TeamRankingsSection.kt`, `values*/strings.xml` | V2 |
| E15 | Tenth visual-review pass (Requests screen adopts the shared band — `StgMatchCard`'s private band promoted to public `StgMatchCardBand` with optional per-team click params; `RequestsScreen.kt`'s `StgMatchVersus` call replaced, outer chrome/tag-row/accept-reject row unchanged) | No branching logic introduced (component-reuse swap, V1) — successful compile, no new warnings on either changed file, full-suite green both targets (314/314) | `StgMatchCard.kt`, `RequestsScreen.kt` | V1 |
| E16 | Eleventh visual-review pass (request card band sandwiched between two dividers — new divider above, existing one below — with surrounding `Spacer` values tightened from a flat 12.dp to a shared 6.dp `RequestCardBandDividerSpacing`, net shorter card despite the added divider) | No branching logic introduced (spacing/divider tune, V1) — successful compile, no new warnings on the changed file, full-suite green both targets (314/314) | `RequestsScreen.kt` | V1 |
| E17 | Twelfth visual-review pass (request card dividers now sit flush against `StgMatchCardBand` — `RequestCardBandDividerSpacing` `Spacer` removed on the band-adjacent side of each divider only, kept on the tag-row side of the top divider) | No branching logic introduced (one-sided spacing removal, V1) — successful compile, no new warnings on the changed file, full-suite green both targets (314/314) | `RequestsScreen.kt` | V1 |
| E18 | Thirteenth visual-review pass (offer card user/team transfer row + new `ic_transfer.xml` + styled `@handle` offer-text spans; shared match-card band reuses `StgPrimaryAccentGradient`'s color stops, gains a new left diagonal, repositions the middle diagonal to the layout-measured visit-team-logo x-position, team name typography `smallExtraBoldItalic`→`bodyExtraBoldItalic`) | No branching logic introduced (component-reuse/layout/typography/geometry changes, V1) — successful compile, no new warnings on any changed file, full-suite green both targets (314/314) | `RequestsScreen.kt`, `StgMatchCard.kt`, `StgGradients.kt`, `ic_transfer.xml` | V1 |

### Technology Tests

Executable applicability: yes

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | characterization | `ScoreEntryCharacterizationTest.kt` | n/a — asserts pre-existing passing behavior | none (pure logic) |
| TT2 | acceptance | `ScoreStepperAcceptanceTest.kt` | Initial run had one test-authoring bug (invalid `isValid` assertion), fixed same round — see PR history | none (pure logic) |
| TT3 | acceptance | `PostMatchWizardNavigationTest.kt` | n/a — written alongside `PostMatchWizardNavigation` | none (pure logic) |
| TT4 | acceptance | `MatchDetailScreenEligibilityTest.kt` | n/a — new pure function, no prior implementation to be red against | none (pure logic) |

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | tch-cto | none | Planning/spec/tests-only round (score-entry step only) | complete |
| W2 | tch-cto | human decision 2026-08-18 | Wizard shell + stepper + multiselect dropdown, both steps, production implementation | complete (this round) |
| W3 | human | W2 | Visual review / acceptance on device or simulator; `#105` closure decision | outstanding |
