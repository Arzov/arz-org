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
