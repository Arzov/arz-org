# Spec — First-time tutorial on the Play screen

Slug: `stg-42-play-tutorial` · Status: approved · Date: 2026-07-23

Central work: `Arzov/arz-org#42` (child of initiative `Arzov/arz-org#44` — "Improve first-time onboarding and in-app tutorial")

## Problem

New users land on the Play screen without any guidance on how the app's two modes work end to end: Individual (find a match, then use the Matches icon to enter its chat) and Desafío (join/create a team via Teams or Requests, challenge a rival team, accept a match request via Requests, then coordinate via the Matches chat). Today there is zero onboarding surface — no tutorial, coachmark, or walkthrough component exists anywhere in `stg-app`. Users must discover the Teams → Requests → Desafío → Requests → Matches chain by trial and error.

## Decision Filter (≥2/3 required)
Entertain: ✅ (removes first-session confusion, gets users into a match faster) · Connect: ✅ (the tutorial's entire Desafío path is literally the team/challenge/request flow that connects users to each other) · Transcend: ✅ (contextual to the initiative's activation signal; a first-time guided flow is a durable onboarding asset, not a one-off)

## Requirements

- R1: A sequential tutorial on the Play screen, exactly **8** ordered steps (revised from 6 — see Architecture decision 2026-07-23-d), each rendered via `StgTutorialDialog`, positioned near the real on-screen element(s) it explains and marked with a pulsing round primary-color beacon over each of them (1-2 beacons per step). Steps 1-7 advance via a "Seguir"/"Continue" confirm action; step 8 uses the distinct closing copy ("Entendido"/"Got it", already existing). No new screens, no changed navigation/data behavior beyond the Profile→Play jump needed for replay (R4).
- R2 (revised 2026-07-23-d — full content restructure, not a 1:1 renumbering of the prior 6 steps): Step order, targets, and content:
  1. targets=`[MODE_INDIVIDUAL, MODE_CHALLENGE]` — states there are two game modes, **without** yet detailing how either works.
  2. targets=`[MODE_INDIVIDUAL]` — explains Individual mode: the user will find nearby matches that need players, where they can join as a substitute. *(Confirmed by `fjbarrientosg`: the beacon stays on the Individual mode card, by symmetry with step 4's `MODE_CHALLENGE` target — see plan.md decision record 2026-07-23-d.)*
  3. targets=`[MATCHES_ICON]` — once the user joins a match in Individual mode, they can open Matches to chat and coordinate details with the other players.
  4. targets=`[MODE_CHALLENGE]` — explains Desafío/Challenge mode: with a team, the user can challenge nearby rival teams to a match.
  5. targets=`[REQUESTS_ICON]` — here the user can see match requests with other teams.
  6. targets=`[MATCHES_ICON]` — once the rival team accepts the request, the user can open the match chat to coordinate when and where to play.
  7. targets=`[TEAMS_ICON]` — the user can add a team; once created, they can access its chat and invite other users to join.
  8. targets=`[REQUESTS_ICON]` — the user can also see team requests/offers on this screen.
- R3: The tutorial auto-triggers exactly once per user, first qualifying visit to the Play screen. The "seen" state persists **locally on the device** (confirmed decision, unchanged) — it does not call any `stg-api` endpoint and is not tied to the account.
- R4: The user's profile screen exposes an explicit, discoverable control to replay the tutorial at any time. **Replaying first navigates to the Play tab** (so the mode-card anchors for steps 1/2/4 are on screen), **then** starts the sequence from step 1. Replay never resets or reinterprets the persisted "seen" flag beyond re-showing the steps.
- R5: Dismissing, skipping, or completing the tutorial makes zero changes to Play/Teams/Requests/Matches product behavior or data (beyond the Play-tab navigation triggered by replay itself, which is ordinary tab navigation, not a data mutation). The user retains full normal use of all four screens regardless of tutorial state.
- R6: Tests cover: first-time trigger, non-retrigger on subsequent visits/restarts, manual replay from Profile (including the tab jump), dismiss/skip, step-sequence/content-mapping correctness (each step's title/message text and its declared anchor target(s) match the action it is supposed to explain) across all **8** steps, and the copy-exactness checks in R7/R8 — via a plain, unit-testable sequencing class for the non-visual parts (no Compose UI-test harness exists in this repo; see Plan → Risks). The anchor-position/beacon-render/progress-tag wiring itself is validated manually (Compose measurement/render code cannot be unit-tested without a UI-test harness).
- R7: Wherever tutorial copy names a game mode, it must use the **exact** mode label shown on the real mode card tag — `Individual`/`Individual` (ES/EN) and `Desafío`/`Challenge` (ES/EN), matching `play_card_legend_tag` / `play_card_kickoff_tag` verbatim. No paraphrasing or leaving the Spanish word untranslated in the English strings.
- R8 (new, 2026-07-23-d, human-confirmed): No step's **title** may contain the word "ícono"/"icon" in any locale — the word may appear in the **message** body if needed, but never in the title. Applies to all 8 titles, including the 6 that already existed (4 of the 6 prior titles used it and must be reworded regardless of content restructuring).
- R9 (new, 2026-07-23-d, human-confirmed): Each `StgTutorialDialog` displays a progress indicator in its top-right corner, format **exactly `N/T`** (current step / total step count, 1-based — e.g. `3/8`), not a "steps remaining" single number. Rendered via the existing `StgTag` component (see plan.md — no new component).

## Acceptance Criteria

- [ ] AC1: Given a user who has never seen the tutorial, when they first reach the Play screen, then the 8-step sequence auto-starts in the exact order in R2, with each step's beacon(s) anchored to the correct real element(s) and its progress tag showing the correct `N/8`.
- [ ] AC2: Given a user has already completed/dismissed/skipped the tutorial once, when they revisit the Play screen (including after an app restart), then it does not auto-retrigger.
- [ ] AC3: Given any tutorial state, when the user opens Profile and taps "Replay tutorial," then the app first navigates to the Play tab, and the 8-step sequence restarts from step 1 there (progress tag `1/8`), regardless of the persisted "seen" flag.
- [ ] AC4: Given the tutorial is showing any step, when the user dismisses or skips it, then the overlay unmounts immediately and Play/Teams/Requests/Matches remain fully usable with no residual state change to those screens.
- [ ] AC5: Each step's `StgTutorialDialog` text content (title/message) matches R2 exactly, and its beacon(s) render over the correct real on-screen anchor(s) per the R2 mapping. If an anchor's position has not yet been measured when a step first shows (first-frame race), the dialog degrades to an unanchored centered placement rather than mispositioning — never crashes, never points at the wrong element.
- [ ] AC6: The persisted "seen" flag lives entirely on-device (Android `SharedPreferences` / iOS `NSUserDefaults`, mirroring the existing `ChatInfoPreferences` pattern) — no `stg-api` schema, endpoint, or `UserProfile` field is introduced.
- [ ] AC7: Every tutorial string that mentions a game mode reads exactly `Individual` / `Desafío` in Spanish (`values/strings.xml`, `values-es/strings.xml`) and exactly `Individual` / `Challenge` in English (`values-en/strings.xml`) — no residual untranslated `Desafío` inside the English resource file.
- [ ] AC8 (new): None of the 8 step titles, in any of the 3 string resource files, contains "ícono"/"icon" (R8).
- [ ] AC9 (new): The progress tag reads exactly `1/8` through `8/8` as the user advances, in `StgColors.Secondary` background per R9, and disappears with the rest of the dialog on dismiss/skip/complete (no residual state).

## Out of Scope

- Any change to the underlying behavior, navigation, or data model of Play, Teams, Requests, or Matches beyond the tutorial dialog sequence and the Profile→Play replay jump itself.
- Further copy iteration beyond the exact-mode-label rule in R7 and the no-"icon"-in-title rule in R8 — the 8-step copy table in plan.md is **approved as final** by `fjbarrientosg` (2026-07-23-d), not a placeholder.
- Push/reminder notifications about the tutorial.
- Tutorial content for flows not named in R2 (e.g., the chat-behind-header interaction model — explicitly out of scope per the Issue).
- Any `stg-api` change — closed off by the confirmed device-local persistence decision below.
- Any modification to the existing `StgDialog.kt` component — it keeps serving its current centered-modal callers unchanged; the tutorial's anchored variant is the sibling component `StgTutorialDialog`.
- Any modification to `StgTag.kt` — the progress indicator (R9) reuses it exactly as-is (already supports arbitrary `backgroundColor`/`textColor` overrides; no enum/variant addition needed).
- Any modification to `StgBottomScrollBar.kt`'s or `PlayScreen.kt`'s existing public behavior beyond the position-reporting callbacks already added in the prior round — tab selection, badges, and mode-card click/disabled behavior are unchanged; this round touches neither file.

## Architecture decision (resolved 2026-07-23, `fjbarrientosg`)

**"Shown once" persistence is device-local**, mirroring `app/shared/port/ChatInfoPreferences.kt` + `infra/shared/ChatInfoPreferencesStore.kt` (Android `SharedPreferences` via a singleton object + `init(context)` call from `MainActivity.kt`; iOS `NSUserDefaults`) — not an account-level `UserProfile` field. Consequence: this feature is contained entirely in `stg-app`; `stg-api` is untouched; validation stays at `V2` (confirmed, does not escalate to `V3`).

Trade-off accepted for the record: the tutorial can re-trigger after a reinstall or on a second device, since state is per-device, not per-account.

## Architecture decision (resolved 2026-07-23-b, `fjbarrientosg` — supersedes the "text-only, no anchor" decision from the same day)

After reviewing the first implementation (`Arzov/stg-app#14`, draft), the product call reverses the earlier simplification: the tutorial **must** visually point at the real Teams/Requests/Matches icons and mode cards with a pulsing beacon, and the confirm dialog must sit near the anchored element rather than centered on screen. This reopens the anchor-position-measurement and anchored-dialog-component work that the first iteration deliberately dropped. See `plan.md` for the resulting design (anchor model, position bubbling, new `StgTutorialDialog`, new `StgPulseBeacon`, and the Profile→Play replay navigation).

## Architecture decision (resolved 2026-07-23-c, `fjbarrientosg`, human-confirmed — CTO's proposed default was presented, not assumed)

For the two multi-target steps declared in R2 (step 1: both mode cards; step 3: both Teams and Requests icons), the CTO proposed and the human confirmed: **each target gets its own independent, equally-weighted pulsing beacon** — neither mode card, nor Teams vs. Requests, is treated as "the important one" — and **the confirm dialog positions once, near the shared zone of the group** (the mode-card row for step 1, the bottom-nav row for step 3), rather than the dialog favoring a single anchor. The 6-step sequence in R2 is unchanged — this resolves *how* the already-declared dual targets render, not a new step split. See `plan.md`'s decision record 2026-07-23-c.

## Architecture decision (resolved 2026-07-23-d, `fjbarrientosg`, human-confirmed — after reviewing the merged/pending-acceptance tutorial on `feat/stg-42-play-tutorial`)

Content-and-copy round, not an architecture change: (1) a progress indicator (`N/T`, R9) is added to `StgTutorialDialog`, reusing the existing `StgTag` component verbatim (see plan.md — confirmed no new component is needed); (2) the tutorial's content is fully restructured from 6 to 8 steps per the new R2, decoupling "explain Individual mode" and "explain Challenge mode" into their own dedicated steps (2 and 4) rather than bundling mode explanations into the step-1 intro, and splitting the old combined "Teams+Requests" step into two distinct steps (7: Teams — creating/joining a team and its chat; 8: Requests — team requests/offers), which now sit at the *end* of the sequence rather than mid-sequence; (3) no step title may contain "ícono"/"icon" (R8) — this also retroactively fixes 4 of the 6 prior titles that violated a rule that did not exist for them yet.

**Resolved, no longer open:** step 2 (explaining Individual mode) targets `[MODE_INDIVIDUAL]` — the CTO proposed this by analogy with step 4 (which explicitly targets `MODE_CHALLENGE` for the equivalent "explain Challenge mode" step), and `fjbarrientosg` **explicitly confirmed** the beacon stays on the Individual mode card, by symmetry with step 4. The 8-step copy table in plan.md is likewise **approved as final**, with no objections beyond this one target question.
