# Specification — Match-Result UI (Score-Entry Step)

Slug: `stg-match-result-ui`
Central work: `Arzov/arz-org#106`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | draft |
| §2 Delivery Plan | tch-cto | draft |
| §3 Evidence | tch-cto | draft |
| §4 Work Packages | tch-cto | draft |

## 1. Intent — WHAT/WHY

### Problem

`stg-app` already ships a working match-result reporting surface (`MatchResultPromptBottomSheet` + `PostMatchModalState`/`reducePostMatchModal`, from STG-16/STG-17), but its score-entry visual design predates the human-approved mockup (`streeling-bottom-modal.html`, `data-view="score"`). The mockup shows a dedicated bottom-sheet step with team crests, a VS scoreboard, and a `+`/`−` stepper per team (clamped `[0, 20]`), ending in a single "CONFIRMAR RESULTADO" action — visually and interactionally different from today's two free-text `StgTextField` score inputs. This Issue closes that visual/interaction gap for the score-entry step only, without moving the underlying result state machine, API, consensus, privacy, eligibility, or correction policy (all frozen by STG-16/STG-17).

### Decision Filter

Inherited from parent initiative `#46` (Entertain ✅ · Connect ✅ · Transcend ✅), unchanged for this child.

### Requirements

- R1 — Score-entry visual/interaction fidelity: adapt stg-app's score-entry surface to the mockup's score step (team identity/crests, VS scoreboard, stepper controls, single confirm action) using stg-app's existing design system (`StgBottomSheet`, `StgPrimaryButton`, `StgColors`, `MaterialTheme.stg`), not a literal HTML port.
- R2 — Preserve the existing result contract: `ReportMatchResultService`, `MatchResultDraft`/`PostMatchModalState`/`reducePostMatchModal` state semantics, STG-16 consensus/privacy/eligibility/correction-policy rules, and STG-17 shared-captain ineligibility remain unchanged in this Issue.
- R3 — Preserve and surface existing accessible states: loading (`SUBMITTING`), error (`FAILED` + `errorCode` via `ErrorCodeTranslator`), retry (`FAILED` → resubmit), and success (`SUCCEEDED`) already implemented by `reducePostMatchModal`/`ResultSection` must remain reachable and accessible in the redesigned score step.
- R4 — Clear score and team identity: both team names/crests and the running score for each team must be unambiguous on screen at all times during entry.
- R5 — Discrepancy-state accessibility: once a captain submits and the match result becomes visible/known to be `DISCREPANT_UNRESOLVED`, the score-entry surface (or its immediate post-submit hand-off) must communicate that outcome accessibly — not silently show a generic success message. *(Open design question — see below; not resolved by this document.)*

### Done When

- [ ] AC1: The score-entry bottom-sheet step matches the approved mockup's layout/interaction intent (team identity, VS scoreboard, stepper input, single confirm action) on Android and iOS, built from stg-app's design-system components.
- [ ] AC2: Score and team identity are unambiguous (both team names and both running scores visible together at all times pre-submit).
- [ ] AC3: Loading, error, retry, and success states for score submission remain accessible (screen-reader reachable, not merely visual) after the redesign.
- [ ] AC4: The discrepancy state (R5) is addressed by an explicit, human-approved design decision before implementation — not by agent assumption.
- [ ] AC5: `ReportMatchResultService`, the result state machine (`MatchResultState`), consensus/privacy/eligibility/correction-policy rules (STG-16/STG-17) are unchanged; existing `PostMatchModalStateTest` suite continues to pass unmodified.
- [ ] AC6: `V3` evidence passes — authored characterization/acceptance tests execute via `./gradlew :composeApp:testDebugUnitTest` (and `iosSimulatorArm64Test` where the environment permits) — and `fjbarrientosg` explicitly accepts the feature before closure.

### Not Included

- The rating/feedback step (`data-view="rating"`) and its shared success hand-off (`data-view="success"`) — owned by STG-105, not touched here.
- Any change to `stg-api`, the result state machine, consensus rule, privacy rule, eligibility rule, or correction policy.
- Deployment, release, or public exposure of results.
- Resolving the component-split question (see Delivery Plan) by unilateral agent decision — flagged for human/CEO decision.

## 2. Delivery Plan — HOW

### Current-Reality Investigation (read-only, this round)

- `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/components/MatchResultPromptBottomSheet.kt` — single `StgBottomSheet` composable that renders **both** the result section and the feedback section stacked in one sheet (not the mockup's stepped 2-view wizard with "PASO 1 DE 2"/"PASO 2 DE 2"). `ResultSection` uses two `StgTextField(keyboardType = Number)` inputs, not a `+`/`−` stepper.
- `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/components/PostMatchModalState.kt` — `PostMatchSectionStatus` (`HIDDEN`/`EDITING`/`SUBMITTING`/`SUCCEEDED`/`FAILED`), `MatchResultDraft` (free-text `localScoreText`/`visitScoreText`, digit-filtered, 2-char max, no upper-value clamp), `reducePostMatchModal` (pure reducer, already unit-tested). This is the frozen interaction/state contract R2 preserves.
- `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/match/ReportMatchResultService.kt` — thin service wrapping `MatchRepository.reportMatchResult`; untouched by this Issue.
- `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/match/vo/MatchResultState.kt` / `MatchResult.kt` — `NOT_REPORTED`/`PARTIALLY_REPORTED`/`LOCAL_WIN`/`VISIT_WIN`/`DRAW`/`DISCREPANT_UNRESOLVED`; `MatchDetailScreen.kt`/`HistoryScreen.kt` already render `DISCREPANT_UNRESOLVED` as "sin consenso" **outside** the score-entry sheet (history/detail screens), but the score-entry sheet itself (`ResultSection`/`SectionSucceededMessage`) does not branch on the returned `MatchResult.state` at all today — `onSubmitted(result)` is called but the generic `SUCCEEDED` message does not distinguish a concordant outcome from an immediate `DISCREPANT_UNRESOLVED` one.
- Mounted from `MainScreen.kt` (two call sites: app-entry prompt and an equivalent path) and reachable from `HistoryScreen.kt` / `MatchDetailScreen.kt`.
- No Compose UI test harness (`createComposeRule`) exists anywhere in the repo; all existing coverage for this surface is pure-function/reducer-level (`PostMatchModalStateTest.kt`, `PostMatchFeedbackFormTest.kt`) in `commonTest`, consistent with the project's no-infra-dependent-tests convention.
- STG-16/STG-17 baselines (`projects/streeling/.ai/specs/stg-16-private-match-results/spec.md`, `stg-17-match-history/spec.md`) confirm: only distinct-team captains report (shared-captain shortcut superseded by STG-17 R8 — shared-captain reporting is now ineligible, not a valid path to design for); no corrections after a terminal state; privacy masks the counterpart's raw score until `DISCREPANT_UNRESOLVED`.

### Open Design Questions (explicitly not resolved here — do not guess)

1. **Component structure.** The mockup renders score and rating as two sequential steps of one wizard-style sheet ("PASO 1 DE 2"/"PASO 2 DE 2"), sharing one sheet instance and hand-off to a shared success view. Today's code renders both sections stacked in a single non-stepped sheet. Splitting into a stepped wizard is a structural change that affects `MatchResultPromptBottomSheet` — the same component STG-105 (rating/feedback step) depends on. This Issue is scoped to the score step only; the human/CEO should decide whether STG-106 (a) redesigns only the score section's internals while keeping the stacked-sections structure, or (b) introduces the stepped-wizard shell now (touching shared structure, which would need coordinated planning with STG-105) before implementation is delegated.
2. **Score input mechanism.** Adopting the mockup's `+`/`−` stepper (clamped `[0, 20]`, optimistic local state, no keyboard) is a product-behavior change from today's free-text numeric entry — not merely visual. Needs explicit confirmation this is desired (vs. keeping text entry but restyling it to match the mockup's visual language).
3. **Loading/error/retry/discrepancy states absent from the mockup.** The approved mockup's score step has no visual state for network loading, submit error, retry, or a discrepant outcome — it only shows optimistic `+`/`−` and a single always-enabled confirm button. R3/R5 require these states to remain accessible; the exact visual treatment (e.g., disable stepper + spinner on button during `SUBMITTING`; inline error banner + relabeled "REINTENTAR" button on `FAILED`; a distinct message when the submit response's `MatchResult.state == DISCREPANT_UNRESOLVED`) needs human/product sign-off before implementation, since the mockup does not show it.
4. **Discrepancy hand-off ownership.** Whether the discrepant-outcome message belongs to the score step (STG-106) or the shared success view (STG-105/shared) needs a decision, since `data-view="success"` in the mockup is shared/mostly STG-105 scope per this Issue's brief.

### Approach (pending the above decisions)

Once open questions are resolved: restyle `ResultSection`'s score inputs to a stepper matching the mockup's visual language while keeping `MatchResultDraft`/`reducePostMatchModal` as the frozen state contract (extended only with new pure reducer events for increment/decrement + clamping, tested first); add team identity/crest presentation; keep `SUBMITTING`/`FAILED`/`SUCCEEDED` wired to the existing service call; extend `SectionSucceededMessage` (or an equivalent) to branch on `MatchResult.state` for the discrepancy case once R5 is resolved. No `stg-api` change.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Spec | `projects/streeling/.ai/specs/stg-match-result-ui/spec.md` | central `stg/106-match-result-ui` |
| Central coordinator branch/PR | `Arzov/arz-org` | `stg/106-match-result-ui` → `main`, draft |
| Child branch/PR | `Arzov/stg-app` | `feat/stg-106-match-result-ui` → `dev`, draft, non-closing |
| Characterization tests | `stg-app` `commonTest` | same child branch |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| STG-105 shares `MatchResultPromptBottomSheet`/`PostMatchModalState` | This Issue does not restructure the shared sheet/component boundary without a human decision (open question 1); STG-105's own Issue/spec is untouched |
| Mockup omits loading/error/retry/discrepancy states | Flagged as open design questions 3/4; not resolved by assumption |
| Stepper vs. free-text is a product-behavior delta, not cosmetic | Flagged as open design question 2 |
| No production code authorized this round | This spec and its tests stop at the planning/characterization boundary; implementation is a follow-up delegation |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC5 | Existing regression suite unmodified/passing | `composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/match/components/PostMatchModalStateTest.kt` | V3 |
| E2 | AC5, R2 (baseline lock-in) | New characterization test of today's score-draft bounds/validity (no upper clamp, digit-only, 2-char max) — a regression safety net before any redesign | `composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/match/components/ScoreEntryCharacterizationTest.kt` | V3 |
| E3 | AC1–AC4 | Deferred — acceptance tests for the redesigned stepper/discrepancy behavior await the open design questions above | n/a this round | n/a |

### Technology Tests

Executable applicability: yes

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | characterization | `ScoreEntryCharacterizationTest.kt` | n/a — asserts current passing behavior as a baseline, no production code changed | none (pure `MatchResultDraft`/`reducePostMatchModal` logic, no network/DB) |

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | tch-cto | none | This spec §1/§2, work-start branches/PRs, characterization test | this delegation |
| W2 | tch-cto (replanning) | human decision on open design questions 1–4 | §2 approach finalized, acceptance tests (TT2+) for stepper/discrepancy behavior | future delegation |
| W3 | tch-developer | W2 | Production implementation of the redesigned score-entry step | future delegation |
