# Tasks — First-time tutorial on the Play screen

Status: in-progress · Executor: Developer

Central child: `Arzov/arz-org#42`

Design note (2026-07-23-b): supersedes the prior "reuse `StgDialog`, text-only, no anchor" design (11 tasks) after user review of the first implementation. The tutorial now anchors a pulsing beacon + a new anchored dialog to the real mode cards / bottom-nav icons it explains, and Profile's replay control navigates to Play before restarting the sequence. `T1`-`T5` (persistence) and `T10` (Profile wiring) from the prior list are already shipped and unchanged. Everything else is revised or new.

Design note (2026-07-23-c, human-confirmed by `fjbarrientosg`, not assumed by the CTO): for steps 1 and 3 (each with two targets), each target gets its own independent, equally-weighted beacon — no "primary" element is chosen between the two mode cards, or between Teams/Requests. The confirm dialog positions once near the shared row-zone of the group. `StgTutorialDialog` takes `anchors: List<Rect>` (T10), not a `primaryAnchor`/`secondaryAnchor` pair.

Design note (2026-07-23-d, human-confirmed by `fjbarrientosg`, content/copy round — no architecture change): after review of the merged/pending-acceptance tutorial, the sequence grows from 6 to 8 steps with a full content restructure (spec R2 revised), no step title may contain "ícono"/"icon" (R8, retroactively fixes 4 of the 6 prior titles), and a `N/T` progress tag is added to `StgTutorialDialog` reusing the existing `StgTag` component verbatim (R9, no new component). One CTO-caught bug fixed in the same round: `PlayTutorialController`'s `LAST_STEP_INDEX` was a hardcoded `= 5`, not derived from `steps.size` as the coordinator's forwarded assumption expected — see T18.

## stg-app — Round 1-2, shipped, unchanged (no new task)

- [x] Persistence: `TutorialPreferences` port + Android/iOS adapters + `MainActivity.kt` wiring (`8945179`).
- [x] `ProfileScreen.kt`: `onReplayTutorial` parameter + `StgBottomSheetItem` wiring (`16a186e`) — only the lambda `MainScreen` passes in changes, `ProfileScreen.kt` itself does not.
- [x] T6 `PlayTutorialStep.kt` — `PlayTutorialTarget` enum + `targets` field, 6-step mapping (`1b0e314`) — **superseded in content by T15 below** (enum/field shape stays, step count and per-step targets are revised).
- [x] T7 `PlayTutorialControllerTest.kt` — targets assertion, 9/9 tests (`1b0e314`) — **extended again by T17**.
- [x] T8 `StgPulseBeacon.kt` (new) — always-on pulse (`1b0e314`), untouched this round.
- [x] T9 `StgMotion.kt` — beacon-pulse constants (`1b0e314`), untouched this round.
- [x] T10 `StgTutorialDialog.kt` (new) — anchored dialog, no `Dialog`, per-anchor beacons (`78d563a`) — **extended by T19** (progress tag).
- [x] T11 `PlayScreen.kt` — mode-card position callbacks (`1b0e314`), untouched this round.
- [x] T12 `StgBottomScrollBar.kt` — icon position callback (`1b0e314`), untouched this round.
- [x] T13 `MainScreen.kt` — anchor wiring, `StgTutorialDialog` call, replay navigation (`a655b81`) — **extended by T20** (progress-tag args).
- [x] T14 `values-en/strings.xml` — R7 "Desafío"→"Challenge" fix (`1b0e314`) — the 4 keys it touched are among the 6 whose *content* T16 now rewrites again for the 8-step restructure; R7's exactness rule still applies to the new content.

## stg-app — Round 3 (this update), new tasks

Two independent nodes (path-disjoint, no code dependency between them — see plan.md Round 3):

**Node H — content restructure (app/shared + strings + tests):**

- [ ] T15 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/shared/PlayTutorialStep.kt` — grow `playTutorialSteps` from 6 to 8 entries per the revised spec R2. No change to `PlayTutorialTarget`'s 5 existing values or to `PlayTutorialStep`'s field shape (`titleRes`/`messageRes`/`confirmTextRes`/`targets`) — only the list's content and length change. Exact mapping (all confirmed by `fjbarrientosg`, 2026-07-23-d, including step 2's target by symmetry with step 4): step1→`[MODE_INDIVIDUAL, MODE_CHALLENGE]`, step2→`[MODE_INDIVIDUAL]`, step3→`[MATCHES_ICON]`, step4→`[MODE_CHALLENGE]`, step5→`[REQUESTS_ICON]`, step6→`[MATCHES_ICON]`, step7→`[TEAMS_ICON]`, step8→`[REQUESTS_ICON]`. `confirmTextRes` = `play_tutorial_confirm_seguir` for steps 1-7, `play_tutorial_confirm_done` for step 8 (both keys already exist, reused as-is — no new confirm-label key).
- [ ] T16 MODIFY `composeApp/src/commonMain/composeResources/values/strings.xml`, `values-es/strings.xml`, `values-en/strings.xml` — rewrite the **values** of the 6 existing `play_tutorial_step{1..6}_title`/`_message` keys per the plan.md Round 3 copy table (key *names* stay positional/unchanged), and CREATE 2 new key-pairs `play_tutorial_step7_title`/`_message`, `play_tutorial_step8_title`/`_message`. Hard constraints: (a) no title in any of the 3 files may contain "ícono"/"icon" (R8) — this also fixes the 4 prior titles that violated it (`step2`, `step3`, `step5`, `step6` old titles all said "Ícono de..."/"...icon(s)"); (b) every mode-name mention stays exactly `Individual`/`Desafío` in `values/`+`values-es/` and `Individual`/`Challenge` in `values-en/`, matching `play_card_legend_tag`/`play_card_kickoff_tag` verbatim (R7, unchanged rule, now applied to the new content). `values/` and `values-es/` stay byte-identical to each other (ES is the brand/fallback language). The plan.md copy table is **approved as final** by `fjbarrientosg` (2026-07-23-d) — implement it verbatim, not a placeholder.
- [ ] T17 MODIFY `composeApp/src/commonTest/kotlin/com/arzov/streeling/app/shared/PlayTutorialControllerTest.kt` — update the existing step-order/targets/confirm-label assertions for 8 steps instead of 6: (a) `steps.size == 8`; (b) each step's `targets` matches T15's mapping exactly (AC5); (c) `confirmTextRes` is `play_tutorial_confirm_seguir` for `steps[0..6]` and `play_tutorial_confirm_done` for `steps[7]` (was `steps[0..4]`/`steps[5]`); (d) the full-sequence `next()` test (`"next advances through all 6 steps..."`) must now advance through all **8** steps before ending/marking seen — rename the test description accordingly. No change to `maybeAutoStart`/`forceReplay`/`skip`/`dismiss` behavioral tests beyond whatever step-count-dependent literals they contain (audit each for a hardcoded `5`/`6`).
- [ ] T18 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/shared/PlayTutorialController.kt` — **CTO-caught bugfix, not in the human's request.** Replace the hardcoded `private const val LAST_STEP_INDEX = 5` (line 9) and its usage in `next()` with a value derived from the actual list, e.g. `private val lastStepIndex = playTutorialSteps.lastIndex` (or reference `steps.lastIndex` directly inside `next()`, removing the top-level constant entirely) — must scale automatically with `playTutorialSteps.size`, not be re-hardcoded to `7`. Without this fix, growing to 8 steps (T15) would silently cap the tutorial at 6 steps and steps 7-8 would be unreachable.

**Node I — progress tag (ui/shared/components + ui/shared/screen):**

- [ ] T19 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/shared/components/StgTutorialDialog.kt` — add two new **required** params `stepNumber: Int` (1-based), `totalSteps: Int` (no defaults — single caller, tag is not optional per R9). Wrap the existing `Surface`'s content (`Column`) in a `Box` so an `StgTag` can `Modifier.align(Alignment.TopEnd)` over it (with reasonable padding, e.g. `12.dp`, so it doesn't collide with the card's own `24.dp` content padding). Render `StgTag(text = "$stepNumber/$totalSteps", backgroundColor = StgColors.Secondary, textColor = StgColors.Background, uppercase = false)` — reusing the exact convention already used by `MatchDetailScreen.kt`'s `FormatSection` (`StgTag(..., backgroundColor = StgColors.Secondary, textColor = StgColors.Background, ...)`). **Do not modify `StgTag.kt`** — it already supports arbitrary `backgroundColor`/`textColor` overrides, confirmed by direct read.
- [ ] T20 MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/shared/screen/MainScreen.kt` — pass the two new `StgTutorialDialog` args at its one call site: `stepNumber = index + 1, totalSteps = tutorialController.steps.size` (where `index` is the existing `tutorialStepIndex` non-null value already in scope at that call site). No other change to this file.

## No changes (explicitly confirmed not needed)

- `ui/shared/components/StgDialog.kt` — untouched in every round; other screens keep using it for their own centered-confirmation cases.
- `ui/shared/components/StgTag.kt` — untouched; the progress indicator (T19) reuses it exactly as-is, confirmed by direct read that it already accepts arbitrary `backgroundColor`/`textColor`.
- `app/shared/port/TutorialPreferences.kt` + Android/iOS adapters + `MainActivity.kt` — persistence layer unaffected by any visual/content round.
- `ui/user/screen/ProfileScreen.kt` — its `onReplayTutorial` parameter and settings-sheet item are unchanged.
- `ui/play/screen/PlayScreen.kt`, `ui/shared/components/StgBottomScrollBar.kt` — this round is pure content/copy plus a dialog-internal tag; no new anchor/callback surface needed (all 5 targets already bubble up from Round 1-2).
- `PlayTutorialTarget` enum, `PlayTutorialStep`'s field shape, `StgPulseBeacon.kt`, `StgMotion.kt` — unchanged this round.

## Validation

`V2` for all tasks (confirmed, no `stg-api` slice, no persistence/schema change — see spec.md Architecture decision). Required: `./gradlew :composeApp:testDebugUnitTest` passing (T17's updated 8-step assertions + all pre-existing, 149 baseline + any net-new). A manual pass on Android is required before merge to confirm: beacon(s) render at the correct anchor(s) for all **8** steps (including the new steps 2/7/8), the progress tag reads `1/8` through `8/8` correctly as the user advances (including via replay, which must show `1/8`, not resume mid-sequence), the card avoids overlapping its own beacon(s) and the new tag, no step title visibly says "icon"/"ícono", and the Profile→Play replay jump still lands on Play with the mode cards already visible before step 1 renders.
