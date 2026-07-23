# Plan — First-time tutorial on the Play screen

Status: approved · Owner: CTO

Central child: `Arzov/arz-org#42`

## Approach

Single-repo feature, `stg-app` only (confirmed by the device-local persistence decision — no `stg-api` slice).

1. **Persistence** — mirror the existing `ChatInfoPreferences` port/adapter shape exactly, not the generic "DataStore" label the initial framing used: the real precedent is Android `SharedPreferences` (singleton object + `init(context: Context)` called once from `MainActivity.kt`) and iOS `NSUserDefaults` — no Jetpack DataStore dependency exists in this repo today. New `TutorialPreferences` port with `hasSeenPlayTutorial(): Boolean` / `setPlayTutorialSeen(Boolean)`, plus `expect fun createTutorialPreferences()` and its two `actual` implementations, wired into `MainActivity.kt` the same way `AndroidChatInfoPreferences.init(...)` is today.

2. **Step-sequencing logic extracted into a plain, unit-testable class** — `PlayTutorialController` (mirrors the `KickoffResultsController` precedent from `STG-52`: this repo has no Compose UI-test harness, so any logic that needs real automated coverage must live outside the Composable). It owns the ordered step list, `next()`/`skip()`/`dismiss()` transitions, completion state, and the `shouldAutoStart(hasSeenBefore, isOnPlayTabRoot)` decision — fully testable via `kotlin.test` with no Compose dependency.

3. **Design change (2026-07-23, `fjbarrientosg`), superseding the original anchored-overlay approach: reuse `StgDialog` as-is, no new visual component.** Confirmed by direct read of `StgDialog.kt` — it already is "scrim + centered `Surface` card" (`androidx.compose.ui.window.Dialog`, `DialogProperties(dismissOnBackPress, dismissOnClickOutside)`, `title`/`message`/`confirmText`/`onConfirm`/`dismissText`/`onDismiss`), which is exactly the desired shape for a sequence of plain modal steps. Each of the 6 steps supplies its own `title`/`message` text (per R2) and is rendered as one `StgDialog` call, driven by the controller below. No spotlight/highlight/arrow — text-only, per the explicit decision. `confirmText` is a step-indexed string: "Seguir" for steps 1-5, distinct closing copy for step 6 (e.g. "Entendido" — exact wording is a product call, same as all other tutorial copy). `dismissText`/`onDismiss` doubles as the "skip" action on every step (`dismissable = true` so back-press/outside-tap also skips, matching R5/AC4 — dismissing must not partially apply anything).

4. **`PlayTutorialStep` model simplifies — no target/anchor fields needed.** Since nothing is visually highlighted, each step is just `data class PlayTutorialStep(val titleRes: StringResource, val messageRes: StringResource)` in a fixed 6-entry list — the `PlayTutorialTarget` enum and `secondaryTarget` field from the superseded design are dropped entirely; step 3's "Teams icon and Requests icon" content is simply two sentences inside one `message` string, no structural modeling needed.

5. **`PlayTutorialController` from the original plan is unaffected in shape, only in what it carries.** It still owns the ordered step list, `currentStepIndex`/`currentStep`, `next()`/`skip()`/`dismiss()`, `maybeAutoStart(isOnPlayTabRoot)`, and `forceReplay()` — exactly as before, just returning `PlayTutorialStep` (title+message text) instead of a target+anchor. Still a plain Kotlin class, still fully unit-testable with no Compose dependency.

6. **`MainScreen` still owns orchestration — reason changes from "cross-composable anchor access" to "matches this repo's existing hoisted-dialog convention."** With no anchor coordinates to collect, `StgBottomScrollBar` and `PlayScreen` need **no changes at all** now (the anchor-bubbling callbacks from the superseded design are dropped). `MainScreen` remains the right home because: (a) it already renders exactly this shape of state-driven `StgDialog` for other cross-cutting interruptions (`pendingDropAlert`, `pendingMatchDeletedAlert`, `pendingSubstituteExpelledAlert` — each `if (pendingXxx != null) StgDialog(...)`, unrelated to any specific screen); (b) it already owns `navState`/`activeTab`, needed for the auto-trigger's `isOnPlayTabRoot` check; (c) it serves both the auto-trigger path (landing on the Play tab) and the replay path (triggered from Profile) without duplicating dialog-rendering logic in two screens or forcing a screen navigation on replay.

7. **Replay entry point** — a new `StgBottomSheetItem` in `ProfileScreen`'s existing settings sheet (alongside Edit/Terms/Logout/Delete), wired through a new `onReplayTutorial: () -> Unit` parameter threaded up to `MainScreen`, which resets an ephemeral (non-persisted) "force-show" trigger — never mutates the persisted `hasSeenPlayTutorial` flag, per spec R4/AC3.

## Affected Repos

| Repo | Central branch | Child branch | Changes |
|---|---|---|---|
| Arzov/arz-org | `stg/42-play-tutorial` | — | Central coordinator only (single empty coordination commit; no other central versioned artifact) |
| stg-app | `stg/42-play-tutorial` | `feat/stg-42-play-tutorial` | All 11 tasks in `tasks.md` — new persistence port/adapter, new controller + test, `MainScreen`/`ProfileScreen` wiring (reusing existing `StgDialog`), new string resources. `StgBottomScrollBar.kt` and `PlayScreen.kt` are **not touched** under the revised text-only design. |

`stg-api` is not touched (confirmed device-local persistence decision).

## Domain Impact

None. No new/modified backend entity, endpoint, or schema. This is a pure app-layer (`app/`, `ui/`, `infra/`) client feature with one new local-only persistence key per device; no `core/` domain entity changes since nothing here is server-synced state.

## Risks

- **Replay vs. "seen" flag confusion** → mitigated by keeping two clearly separate concepts: `hasSeenPlayTutorial` (persisted, device-local, set exactly once after the first auto-run completes/dismisses/is skipped) vs. an ephemeral in-memory "manual replay requested" trigger that never touches persistence (AC3).
- **No Compose UI-test harness in this repo** (confirmed during `STG-52`'s investigation too) → all sequencing/content-mapping logic that needs real automated coverage is extracted into `PlayTutorialController`, testable with plain `kotlin.test`, mirroring the accepted `KickoffResultsController` precedent. The `StgDialog` wiring itself in `MainScreen` is validated manually per the issue's own `V2` bar, consistent with how `KickoffScreen.kt`'s Composable body was handled in `STG-52`.
- **`MainActivity.kt` wiring is easy to forget** (it's a one-line addition, easy to silently omit like any `init(context)` call) → called out explicitly as its own task (T4) rather than folded into the Android adapter task, so fan-in review can verify it directly.
- **Superseded, no longer applicable:** the anchor-coordinate/cross-composable-wiring risk and the KMP cross-platform `onGloballyPositioned` measurement risk from the original coachmark-based design are moot — the text-only `StgDialog` reuse needs no anchor coordinates at all.
