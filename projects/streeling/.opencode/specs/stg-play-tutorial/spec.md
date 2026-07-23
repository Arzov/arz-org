# Spec — First-time tutorial on the Play screen

Slug: `stg-play-tutorial` · Status: approved · Date: 2026-07-23

Central work: `Arzov/arz-org#42` (child of initiative `Arzov/arz-org#44` — "Improve first-time onboarding and in-app tutorial")

## Problem

New users land on the Play screen without any guidance on how the app's two modes work end to end: Individual (find a match, then use the Matches icon to enter its chat) and Desafío (join/create a team via Teams or Requests, challenge a rival team, accept a match request via Requests, then coordinate via the Matches chat). Today there is zero onboarding surface — no tutorial, coachmark, or walkthrough component exists anywhere in `stg-app`. Users must discover the Teams → Requests → Desafío → Requests → Matches chain by trial and error.

## Decision Filter (≥2/3 required)
Entertain: ✅ (removes first-session confusion, gets users into a match faster) · Connect: ✅ (the tutorial's entire Desafío path is literally the team/challenge/request flow that connects users to each other) · Transcend: ✅ (contextual to the initiative's activation signal; a first-time guided flow is a durable onboarding asset, not a one-off)

## Requirements

- R1: A sequential tutorial on the Play screen, exactly 6 ordered steps, each rendered as a **`StgDialog`** (the existing centered-card + scrim modal component — reused as-is, not a new visual overlay/highlight/anchor component). Each step explains its icon/action **in text only** (title + message inside the dialog card); there is no visual highlight, spotlight, arrow, or illustrative icon pointing at the real on-screen Teams/Requests/Matches icons. Steps 1-5 advance via a "Seguir" confirm action; step 6 uses distinct closing copy. No new screens, no changed navigation/data behavior.
- R2: Step order and targets: (1) Play mode selection — Individual vs. Desafío; (2) Individual path → Matches icon; (3) Desafío path → Teams icon and Requests icon (the two ways to join a team); (4) Desafío mode itself (challenge rival teams); (5) Requests icon again (once a request is accepted); (6) Matches icon again (enter the match chat).
- R3: The tutorial auto-triggers exactly once per user, first qualifying visit to the Play screen. The "seen" state persists **locally on the device** (confirmed decision, see below) — it does not call any `stg-api` endpoint and is not tied to the account.
- R4: The user's profile screen exposes an explicit, discoverable control to replay the tutorial at any time. Replay never resets or reinterprets the persisted "seen" flag beyond re-showing the steps.
- R5: Dismissing, skipping, or completing the tutorial makes zero changes to Play/Teams/Requests/Matches product behavior or data. The user retains full normal use of all four screens regardless of tutorial state.
- R6: Tests cover: first-time trigger, non-retrigger on subsequent visits/restarts, manual replay from profile, dismiss/skip, and step-sequence/content-mapping correctness (each step's title/message text matches the icon/action it is supposed to explain) — via a plain, unit-testable sequencing class (no Compose UI-test harness exists in this repo; see Plan → Risks).

## Acceptance Criteria

- [ ] AC1: Given a user who has never seen the tutorial, when they first reach the Play screen, then the 6-step sequence auto-starts in the exact order in R2.
- [ ] AC2: Given a user has already completed/dismissed/skipped the tutorial once, when they revisit the Play screen (including after an app restart), then it does not auto-retrigger.
- [ ] AC3: Given any tutorial state, when the user opens Profile and taps "Replay tutorial," then the 6-step sequence restarts from step 1, regardless of the persisted "seen" flag.
- [ ] AC4: Given the tutorial is showing any step, when the user dismisses or skips it, then the overlay unmounts immediately and Play/Teams/Requests/Matches remain fully usable with no residual state change to those screens.
- [ ] AC5: Each step's `StgDialog` text content (title/message) matches R2 exactly — i.e. step 2's text explains the Matches icon, step 3's text explains both the Teams icon and the Requests icon, step 4's text explains Desafío mode, step 5's text explains the Requests icon again, step 6's text explains the Matches icon again. Verified as a content/copy-mapping check, not a visual on-screen highlight (this design has none).
- [ ] AC6: The persisted "seen" flag lives entirely on-device (Android `SharedPreferences` / iOS `NSUserDefaults`, mirroring the existing `ChatInfoPreferences` pattern) — no `stg-api` schema, endpoint, or `UserProfile` field is introduced.

## Out of Scope

- Any change to the underlying behavior, navigation, or data model of Play, Teams, Requests, or Matches beyond the tutorial dialog sequence itself.
- Any visual highlight/spotlight/arrow/anchor pointing at the real Teams/Requests/Matches icons — explicitly decided against; text-only explanation inside each `StgDialog` step is sufficient (confirmed 2026-07-23, `fjbarrientosg`).
- Exact tutorial copy/localization wording decisions beyond the structural 6-step sequence (copy itself is a human/product call at implementation time).
- Push/reminder notifications about the tutorial.
- Tutorial content for flows not named in R2 (e.g., the chat-behind-header interaction model — explicitly out of scope per the Issue).
- Any `stg-api` change — closed off by the confirmed device-local persistence decision below.

## Architecture decision (resolved 2026-07-23, `fjbarrientosg`)

**"Shown once" persistence is device-local**, mirroring `app/shared/port/ChatInfoPreferences.kt` + `infra/shared/ChatInfoPreferencesStore.kt` (Android `SharedPreferences` via a singleton object + `init(context)` call from `MainActivity.kt`; iOS `NSUserDefaults`) — not an account-level `UserProfile` field. Consequence: this feature is contained entirely in `stg-app`; `stg-api` is untouched; validation stays at `V2` (confirmed, does not escalate to `V3`).

Trade-off accepted for the record: the tutorial can re-trigger after a reinstall or on a second device, since state is per-device, not per-account.
