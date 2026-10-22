# Specification — Streeling V3 Screen-by-Screen Delivery

Slug: `stg-v3-screen-by-screen`
Central work: `Arzov/arz-org#272`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CEO | approved |
| §3 Evidence | CEO | approved |
| §4 Work Packages | CEO | in-progress |

## 1. Intent — WHAT/WHY

### Problem

Streeling needs an incremental V3 mobile visual and interaction update while retaining its chat-first product behavior.

### Decision Filter

Entertain: yes · Connect: yes · Transcend: no

### Reference Baseline

| Artifact | Supplied location | Version / snapshot |
|---|---|---|
| HTML mockup | `/Users/franco.barrientos/Library/CloudStorage/GoogleDrive-franco.barrientos@arzov.com/Unidades compartidas/arzov-dev/projects/streeling/tch/streeling-mockup.html` | 30 screens · exported 2026-10-14 · SHA-256 `95bc617188cb055b29747a49877dcbb24313f5356b838d06c626b5dc9385605c` |
| Design system | `/Users/franco.barrientos/Library/CloudStorage/GoogleDrive-franco.barrientos@arzov.com/Unidades compartidas/arzov-dev/projects/streeling/tch/streeling-design-system.html` | v1.1 · exported 2026-10-15 · SHA-256 `8d6d55db1957dd08fc06c811d677f9758800ff88ef4626a7eef68c35b2ab1afa` |

### Requirements

- R1: Treat the reference baseline as the visual and interaction source for V3 planning.
- R2: Deliver one approved screen slice at a time.
- R3: Preserve chat-first navigation, existing product rules, and API behavior unless an approved V3 decision changes them.
- R4: Reuse or extend existing shared UI primitives before duplicating screen-local styling.
- R5: Render app-authored interface copy in uppercase, including headings, labels, buttons, placeholders, helper/error messages, and footer text. Preserve the original case of user-entered input and user-authored comments/content; apply casing only at presentation boundaries, never to stored values or API payloads.
- R6: Action-button typography uses Montserrat ExtraBold. Terms exit modal: destructive confirmation uses the danger color; text-only Cancel uses Title and dismisses without logging out.
- R7: Email registration displays 1/3 → 2/3 → 3/3; social registration displays Required Attributes 1/2 → Terms 2/2. Carry the explicit registration origin to Terms; restored sessions, ordinary login without a known registration origin, and read-only Terms show no fabricated registration progress.
- R8: Preserve auth logic; add versioned contracts beside unversioned routes. Teams have no V3 location; approved persisted state names are `progression`, `statistics`, `reputation`. Venue coordinates are independent of mutable zones.
- R9: Future intentions are matches with `PENDING`, local team and null visitor. Challenge assigns visitor and transitions the same match to accepted without automatic schedule; consumes the challenger's pending intention. Any member may publish/challenge, and teams may publish again after matching. Explicit pending-data cleanup and temporal-policy approval precede those later packages.
- R10: V3 is a clean naming break across persistence, domain, API wire and app; no legacy alias survives. Statistics: `matchRecord` becomes `statistics` with `gamesPlayed`, `gamesWon`, `gamesDrawn`, `gamesLost` (team adds `rankingPoints`). Reputation: `feedbackReputation` becomes `reputation` with `voteCount` and `avgStars` (no `starTotal`; the average is maintained incrementally). Progression: `unspentSkillPoints` becomes `sp` (`expectedUnspentSkillPoints` becomes `expectedSp`). Player skills use lowercase keys (`pace`, `shooting`, `passing`, `dribbling`, `defending`, `physical`, `goalkeeping`) in Mongo and on the wire, and each skill is `{stat, votes}` under `progression.skills`; skill votes (formerly `skillEndorsements`) live there and `skillEndorsements`/`PlayerSkillEndorsementResponse` are removed. Team captaincy is the `CAPTAIN` entry of `members[].roles`; no `captainId` field is persisted. Skill identifiers in feedback and allocation requests are lowercase and parsed case-insensitively. Old clients are blocked by a forced update, so legacy creation of old shapes is not supported.
- R11: Play zones are H3 resolution 7 cells (about 5 km² each) restricted to Chilean territory and stored in a `zones` collection; the H3 address is the zone's `cell` data and never its identity. Every id in new collections is a UUID; no id is composed from a source, a cell or other values. A zone is created on first use and is derived from coordinates, never edited. Zones of the Región Metropolitana are pre-named from OpenStreetMap commune boundaries (`commune` and a `number`, shown as `Ñuñoa · Z3`) through a bundled catalogue with fixed UUIDs seeded insert-only at startup; zones elsewhere have no name. Zones are chosen only inside game modes (Individual and Friendly), not as a team preference; phase 2 delivers resolution and listing (`/v3/zones/*`) only. Stadiums (collection `stadiums`, the concept teams will later conquer) are separate from zones and reference them by `zoneId`. The optional stadium catalogue is built from OpenStreetMap (ODbL, attribution kept in `source`) for named soccer/futsal places of the Región Metropolitana, with a fixed UUID per stadium in the bundled JSON, loaded by an idempotent insert-only startup seed; nothing is scraped from or stored from Google, and the app links to Google Maps through a derived `mapsUrl`.
- R12 (assumption-based, from `MPublicarEquipo`/`MPublicarCuando`/`MPublicado`): a match intention is a `matches` document with status `PENDING`, the publishing team as `localId`, no `visitId`, and `gameMode` as the format (`V5`, `V7`, `V11`). It also carries `zoneId` (a stored play zone), optional candidate `stadiumIds` (up to 5, all inside that zone), 1 to 3 distinct candidate `days` (local dates in America/Santiago, from today up to 20 days ahead, whose window has not ended) and one tentative window `from`/`to` in whole hours (`from` 8–23, `to` from+1–24) shared by all days. The mockup lets users pick 4 days; the plan caps it at 3, kept as one constant. Any member of the team may publish, cancel and list; a team has at most one open intention at a time: publishing again replaces the team's open (unchallenged) intention, so the app always walks the publish screens instead of jumping to the published card (user decision, 2026-10-20). `expireAt` is the end of the last candidate window; reads ignore expired intentions (the `expireAt` index is not a TTL index, so physical cleanup of expired intentions is a separate, explicitly approved step). Intentions never appear in the legacy request, next-match, near-match or history reads. Challenge, discovery and notifications belong to the next phases.
- R13 (assumption-based, from `MRivalZonas`/`MBuscarRival`): rival discovery lists the open intentions of other teams. Zone discovery returns, for the zones around a point, how many teams are searching in each; rival discovery returns the intentions of one zone filtered by optional days, one hour window (both ends or none), and format, each with the days and window that coincide with the filter, ordered by distance without filters and by number of coinciding days with them. A team never sees intentions of teams its caller belongs to, nor of a different gender classification (kept from the legacy challenge rule). A challenge by any member of the challenging team atomically gives the intention its visitor and turns the same match (same UUID, so the same chat) into an accepted match; it never sets `schedule`: the day, hour window and first candidate stadium that coincide are stored as a tentative proposal until the captains confirm them in a later phase. Challenging consumes the challenger's own open intention, notifies both teams like a created match, and loses cleanly (409) if another team took the intention first.

### Done When

- [ ] AC1: Every selected V3 screen has a mockup reference, application path, interaction scope, and validation evidence.
- [ ] AC2: Each completed slice preserves its applicable existing flow.
- [ ] AC3: Shared visual primitives follow the supplied design-system baseline.
- [ ] AC4: Android and iOS validation evidence is available for every implemented executable slice.

### Not Included

- API, data-model, authentication, chat, or product-rule changes unless separately planned and approved.
- Deployment, release, publication, or store submission.

## 2. Delivery Plan — HOW

### Approach

1. Inventory mockup screens and map each to its current `stg-app` flow.
2. Establish or extend shared V3 primitives in the existing theme and shared component layer.
3. Implement one path-disjoint screen slice at a time.
4. Validate the slice against its mockup and current user-flow contract before selecting the next slice.

### Approved First Slice

Update the shared visual foundation and replace Start's legacy composition with `MStart`: combined logo, embedded player artwork, rounded purple diamond, static season/headline, green-to-lime login CTA, horizontal provider buttons, and left-aligned registration/version footer. Preserve authentication callbacks, provider availability, cancellation, and error handling. Start CTAs use Montserrat as specified by `MStart`; supporting text uses Barlow.

### Initial Mapping

| Mockup group | Current application area | Planning status |
|---|---|---|
| Access | `ui/auth/screen/*`, `ui/user/screen/TermsAndConditionsScreen.kt` | mapped |
| Main navigation | `ui/shared/screen/MainScreen.kt`, `ui/shared/components/*`, `ui/shared/styles/*` | mapped |
| Play and match creation | `ui/play/screen/*`, `ui/play/components/*` | mapped |
| Teams | `ui/team/screen/*`, `ui/team/components/*` | mapped |
| Chats and match information | `ui/match/screen/*`, `ui/team/screen/TeamChatScreen.kt` | mapped |
| Requests | `ui/requests/screen/RequestsScreen.kt` | mapped |
| Profile | `ui/user/screen/*`, `ui/visitor/screen/VisitorProfileScreen.kt` | mapped |

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Planning specification | `.ai/projects/streeling/specs/stg-272-v3-screen-by-screen/spec.md` | central route |
| Mobile implementation | `Arzov/stg-app` | child route · planning gate required |
| Mockup and design system | `arzov-dev` shared Drive paths above | read-only reference |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| Mockup-flow ambiguity | Confirm the selected slice before implementation. |
| Shared `MainScreen` navigation state | Do not alter state, callbacks, return targets, or API calls in visual-only slices. |
| Android/iOS parity | Agent executes applicable tests/builds; rendered visual comparison remains required. |
| Reference revision | Rehash both supplied files before beginning each new slice. |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1 | Reviewed screen-to-flow inventory | this specification | V1 |
| E2 | AC2 | Focused behavior tests plus flow review | CEO-frozen test paths | V2 |
| E3 | AC3 | Mockup/design-system visual comparison | supplied HTML baseline | V1 |
| E4 | AC4 | Android and iOS test/build output with named executor | `stg-app/README.md` | V3 |

### Technology Tests

Executable applicability: yes

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | pending slice contract | pending CEO test selection | pending selected slice | network and service seams remain mocked/faked |
| TT2 | characterization | `composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/shared/styles/StreelingTextStylesTest.kt` | Start body and CTA mappings are not Barlow | none |
| TT3 | regression | `composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/shared/styles/StgDesignSystemTokensTest.kt` | V3 neutral palette tokens are absent | none |

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | CEO | none | Complete 30-screen inventory and select first slice | planning only |
| W2 | CEO | W1 | Freeze visual and behavior acceptance plus test paths | done |
| W3 | CEO | W2 | Apply approved V3 foundation in `Arzov/stg-app` | in progress |
| W4 | CEO | W3 | Fan-in against E1–E4 and select next slice | serialized |

## Start Slice Evidence — 2026-10-17

| Executor / command | Observed result |
|---|---|
| Worker · native `grep`, `jq`, `base64 -D` | Extracted `MStart` and its actual embedded player/logo assets without executing HTML scripts. |
| Worker · `xmllint --noout` on changed fallback/Spanish/English strings | Passed. |
| CEO · `./gradlew :composeApp:testDebugUnitTest :composeApp:assembleDebug --console=plain --warning-mode=none` | APK assembled; 529 tests completed, 3 failures: attendance test initialization, post-match feedback validation, position-chip alpha. These tests were not changed; baseline reproduction remains pending. |
| CEO · `./gradlew :composeApp:testDebugUnitTest --tests '*StreelingTextStylesTest' --tests '*StgDesignSystemTokensTest' --tests '*SystemNavigationInsetContractTest' --tests '*LoginScreenTest' --tests '*SocialSignInCancellationTest' :composeApp:assembleDebug --console=plain` | BUILD SUCCESSFUL; relevant style, inset, authentication cancellation, and login contracts passed. |
| CEO · `./gradlew :composeApp:iosSimulatorArm64Test` | Main/test Kotlin compiled; test linkage blocked by non-Unit test return in unchanged `SetMatchAttendanceServiceTest.kt:59`. |
| CEO · `git diff --check` | Passed. |

- Source contract updates replace obsolete Start logo/typewriter assertions with the approved V3 asset and safe-inset declarations; assertions do not prove rendered fidelity.
- Decorative player mask approximates the HTML's feathered SVG mask; responsive content positions adapt to system insets and text size rather than matching every absolute HTML coordinate.
- Visual/device/accessibility comparison pending; `V3 unverified`. Coverage not configured or measured. Compiler output includes warnings in unchanged areas.
- Commit/push, deployment, and release: NOT PERFORMED.

### Start Button Feedback

| Contract | Implementation / evidence |
|---|---|
| Mockup press | Scale `0.98`, brightness `0.94`, CSS ease `120ms`; login/social purple halo, social purple `1dp` border, emphasis transition `150ms`. |
| Focus / hover | Focus emphasizes without shrinking; hover brightness `1.06`; press takes precedence; release/cancellation returns to current interaction state. |
| CEO test-first | `StartButtonFeedbackTest.kt` authored before production helper; initial focused Gradle invocation failed compilation with unresolved `startButtonFeedback` references (not an observed assertion failure). |
| CEO validation | `./gradlew :composeApp:testDebugUnitTest --tests '*StartButtonFeedbackTest' --tests '*SocialSignInCancellationTest' :composeApp:assembleDebug --console=plain --quiet -Pkotlin.suppressWarnings=true` passed; `git diff --check` passed. |
| Limits | Tests cover target-state policy, not rendered glow/animation fidelity. Device comparison pending; earlier full-suite/iOS blockers remain. |

## Login Slice

| Concern | Contract / result |
|---|---|
| Approval | Human requested Login implementation after Start; reference `MLogin`, excluding prototype-only view controls. |
| Files | `ui/auth/screen/LoginScreen.kt`, `LoginV3Visuals.kt`, minimal enabled/loading support in `StartV3Visuals.kt`, localized Login resources in fallback/Spanish/English XML. |
| Visual scope | Purple diamond background, welcome badge, 30sp/33sp Montserrat title, Barlow supporting text, focus border/icon/glow transitions, password visibility, bottom CTA with press feedback; recovery text has no ripple. |
| Preserved | Submit coroutine, trimmed-email/original-password input, local email validation, service call, delays, success callback, API error handling. |
| Worker evidence | Full `MLogin` source inspection; XML parsing and diff checks passed. CEO added timed back and focus feedback during fan-in. |
| CEO command | `./gradlew :composeApp:testDebugUnitTest --tests '*StartButtonFeedbackTest' --tests '*LoginScreenTest' --tests '*SocialSignInCancellationTest' --tests '*StreelingTextStylesTest' :composeApp:assembleDebug :composeApp:compileKotlinIosSimulatorArm64 --console=plain --quiet -Pkotlin.suppressWarnings=true` |
| Result | Exit 0; focused Android tests, Android APK and iOS simulator main compilation passed. Existing unrelated compiler warnings remain. |
| Limits | Visual/keyboard/accessibility device comparison pending; existing full-suite failures and iOS test-linkage blocker not repaired in this slice; `V3 unverified`. No claim that token tests exercise actual login submission. |

## Remaining Authentication Slice

Human scope: remaining authentication screens through Terms, excluding Inicio. Delivery used three concurrent path-disjoint worker packages after CEO-authored shared visual primitives; CEO owns integration and validation.

| Screen / reference | Delivery |
|---|---|
| ForgotPasswordScreen / `MRecuperar` | Recovery step 1/2, V3 title/badge/field and CTA; existing email validation/service retained. |
| ResetPasswordScreen / `MRestablecer` | Recovery step 2/2, code entry, new password, actual resend state; callback/service unchanged. |
| RegisterScreen / `MRegistro` | Step 1/3, two-column names, segmented gender, birthday, username, email/password; existing validations and account-link flow retained. |
| ValidateEmailScreen / `MVerificar` | Step 2/3, code input/error styling, original-case user email, real resend state and callback. |
| RequiredAttributesScreen | Registration visual adaptation for the existing social profile-completion fields; no fabricated stage or changed service. |
| TermsAndConditionsScreen / `MTerminos` | Step 3/3 only in onboarding, real legal text/date, scrollable Surface card, consent and disabled CTA, existing logout confirmation; read-only mode preserved. |

| Shared paths relative to `composeApp/src/commonMain` | Concern |
|---|---|
| `kotlin/com/arzov/streeling/ui/auth/screen/AuthV3Scaffold.kt` | Shared safe-inset/IME/scroll shell, step header, badge and title. |
| `kotlin/com/arzov/streeling/ui/auth/screen/LoginV3Visuals.kt` | Existing field generalized through optional keyboard, icon and modifier arguments; default Login behavior retained. |
| `kotlin/com/arzov/streeling/ui/auth/screen/RegistrationV3Visuals.kt` | Declarative gender/birthday presentation, existing value-selection/formatting callbacks. |
| `kotlin/com/arzov/streeling/ui/shared/components/StgOtpInputField.kt` | 56dp V3 slots, Montserrat 22sp, purple focused border/glow, neutral normal border; original sanitization, cursor and paste behavior retained. |
| `kotlin/com/arzov/streeling/ui/user/screen/TermsV3Visuals.kt` | Terms polygon/radial backdrop and consent artwork. |
| `composeResources/values{,-es,-en}/auth{_v3,_recovery_v3,_registration_v3,_terms_v3}.xml` | Localized app-owned presentation strings; existing legal resource unchanged. |

### Validation

| Executor / command | Result |
|---|---|
| Workers · native mockup extraction, `xmllint --noout`, scoped `git diff --check` | Passed for assigned resources/paths; no provider script executed. |
| CEO · `./gradlew :composeApp:testDebugUnitTest --tests '*StartButtonFeedbackTest' --tests '*LoginScreenTest' --tests '*SocialSignInCancellationTest' --tests '*StreelingTextStylesTest' --tests '*BirthDateValidatorTest' --tests '*GenderOptionTest' --tests '*RefreshSessionServiceTest' :composeApp:assembleDebug :composeApp:compileKotlinIosSimulatorArm64 --console=plain --quiet -Pkotlin.suppressWarnings=true` | Exit 0; focused tests, Android APK, and iOS main compilation passed. |
| CEO · `./gradlew :composeApp:testDebugUnitTest --console=plain --quiet -Pkotlin.suppressWarnings=true` | 534 tests completed, 3 failed; attendance initialization/non-Unit return, feedback `STARS_REQUIRED` mismatch, position-chip alpha precision. Same failure identities as prior slice; no clean baseline claim. |
| CEO · `git diff --check`, `git diff --exit-code --` for `App.kt`, `ui/play`, `MainScreen.kt` | Passed; Inicio/navigation files unchanged. |
| CEO · `xmllint --noout` on new fallback auth XML files | Passed; workers also parsed their Spanish/English variants. |

- Not executed for this slice: live integrated auth/API flows, rendered device comparison, accessibility, full iOS test rerun (known test-linkage blocker remains); `V3 unverified`.
- No mockup-only legal paragraphs, update dates, OTP codes, remaining attempts, or fake countdown state introduced. Actual cooldown remains 30 seconds rather than the HTML's illustrative 45 seconds.
- Remaining visual deviations: birthday focus treatment and retained resend/link/modal primitives need rendered comparison; no exact pixel-parity claim.
- Changes remain local. Commit/push, merge, deployment and release: NOT PERFORMED.

### Registration-Origin Progress Correction

| Concern | Evidence |
|---|---|
| Human clarification | Distinct email and Google/Apple registration progress; no Inicio redesign. |
| Implementation | `ui/auth/RegistrationFlow.kt`; `App.kt` carries optional origin through the existing authenticated profile/age gate to Terms; Required Attributes shows 1/2; Terms derives 2/2 or 3/3. Read-only/unknown-origin Terms hides progress. No service, token, gate-order, or MainScreen implementation changes. |
| Test-first | CEO authored `RegistrationFlowTest.kt` before enum; first focused command failed compilation with unresolved `RegistrationFlow`, not an assertion failure. |
| CEO validation | `./gradlew :composeApp:testDebugUnitTest --tests '*RegistrationFlowTest' --tests '*SocialSignInCancellationTest' --tests '*SystemNavigationInsetContractTest' :composeApp:assembleDebug --console=plain --quiet -Pkotlin.suppressWarnings=true` and `git diff --check` passed. |
| Limits | Counter tests prove totals; navigation propagation reviewed statically, not by live provider sign-up. iOS not rerun for this correction; earlier full-suite blockers remain. |

## Authorized Commit Checkpoint — 2026-10-18

| Concern | Receipt |
|---|---|
| Human authorization | Commit the changes delivered so far; no push, merge, acceptance, or closure. |
| App commit | `Arzov/stg-app@0703146d0aa4ee3b7b859b8d8661e510e42058ea` · `feat(auth): implement V3 authentication screens and design tokens` · 49 reviewed source/test/resource files; clean task worktree afterward. |
| CEO pre-commit validation | `./gradlew :composeApp:testDebugUnitTest --tests '*RegistrationFlowTest' --tests '*StartButtonFeedbackTest' --tests '*LoginScreenTest' --tests '*SocialSignInCancellationTest' --tests '*SystemNavigationInsetContractTest' --tests '*StreelingTextStylesTest' --tests '*StgDesignSystemTokensTest' --tests '*BirthDateValidatorTest' --tests '*GenderOptionTest' --tests '*RefreshSessionServiceTest' :composeApp:assembleDebug --console=plain --quiet -Pkotlin.suppressWarnings=true` · exit 0. |
| Static review | Intended/staged diffs, recent history, corporate author/committer identities and remotes verified; `git diff --cached --check` passed after removing one upstream license trailing space without changing its wording. |
| Excluded | Ignored `.env`, generated build output, unrelated worktrees, API repository, and Inicio implementation. |
| Residual risk | Earlier full-suite failures, iOS test-linkage blocker, and rendered/live-flow evidence gaps remain; `V3 unverified`. |
| External actions | Push, merge, deployment and release: NOT PERFORMED. Earlier no-commit statements above are historical slice snapshots, superseded by this checkpoint. |

## Home Slice — 2026-10-18

| Concern | Contract / delivery |
|---|---|
| Human request | Continue with Inicio using `MInicio`; existing STG-272 routes retained. |
| Boundary | Home content, Home-local header and timeline presentation; no backend mutation or global tab reorganization. Current lower navigation retained as a disclosed assumption, not a claim of full prototype parity. |
| Header / hero | Real profile/avatar/level, Requests indicator from `tabBadges.requests`, original username casing; V3 polygon, greeting and heading. Requests callback synchronizes tab and navigation state. |
| Main CTA | Actual embedded stadium/shard artwork; reveals existing Individual/Desafío cards without changing eligibility. Tutorial activation keeps both anchors available. |
| Quick cards | Ranking preview uses up to three actual current-page entries sorted by real rank; explicit loading/error/empty states. Preview opens existing paginated section. Jugar hoy opens existing Individual flow without a fabricated nearby count. |
| Timeline | V3 day chips and match cards, original selection/date/pagination/refresh behavior and undated slot; match-to-chat and independent team-profile callbacks retained. |
| Package execution | Read-only planning worker; two concurrent production workers with non-overlapping Home/timeline paths; CEO wrote tests, wired MainScreen and serialized integration. |

### Paths

All app paths below are relative to `composeApp/src/`.

| Path | Change |
|---|---|
| `commonMain/kotlin/com/arzov/streeling/ui/play/screen/PlayScreen.kt` | Home composition, optional Requests/tutorial parameters, local mode/ranking visibility. |
| `commonMain/kotlin/com/arzov/streeling/ui/play/screen/HomeV3Presentation.kt` | Real-rank preview and tutorial visibility policy. |
| `commonMain/kotlin/com/arzov/streeling/ui/play/screen/HomeV3Visuals.kt` | Background, header, CTA, quick cards and interaction presentation. |
| `commonMain/kotlin/com/arzov/streeling/ui/play/components/MatchTimeline.kt` | Local visual wiring; date/selection/load-more behavior unchanged. |
| `commonMain/kotlin/com/arzov/streeling/ui/play/components/HomeTimelineV3Visuals.kt` | Day picker and match/team visuals. |
| `commonMain/kotlin/com/arzov/streeling/ui/shared/screen/MainScreen.kt` | Six-line Requests badge/navigation and tutorial wiring only. |
| `commonMain/composeResources/values{,-es,-en}/home_v3.xml` | Localized Home interface copy. |
| `commonMain/composeResources/drawable/home_v3_{logo,shards,stadium}.webp` | Actual embedded reference assets. |
| `commonTest/kotlin/com/arzov/streeling/ui/play/screen/HomeV3PresentationTest.kt` | CEO-authored tests; frozen before production delegation. |

### Evidence and Limitations

| Executor / command | Observed result |
|---|---|
| CEO · `shasum -a 256` on both supplied HTML references | Both hashes still match the reference baseline. |
| CEO · focused Home test before production | Compilation failed on unresolved `homeRankingPreview` / `homeModesVisible`; not an observed assertion failure. |
| Workers · native `grep`/`jq` source extraction and `base64` asset extraction | Full `MInicio` inspected; embedded scripts not executed; assets identified as WebP. |
| Workers · `git diff --check`, new-file whitespace checks and `xmllint --noout` for all Home locales | Passed. |
| CEO · `./gradlew :composeApp:testDebugUnitTest --tests '*HomeV3PresentationTest' --tests '*PlayTutorialControllerTest' --tests '*TeamRankingsSectionTest' --tests '*MainNavStateTest' --tests '*SystemNavigationInsetContractTest' :composeApp:assembleDebug :composeApp:compileKotlinIosSimulatorArm64 --console=plain --quiet -Pkotlin.suppressWarnings=true` | Exit 0: focused tests, Android APK and iOS simulator main compilation passed. |
| CEO · `./gradlew :composeApp:testDebugUnitTest --console=plain --quiet -Pkotlin.suppressWarnings=true` | 539 tests completed, 3 failed: `SetMatchAttendanceServiceTest`, `PostMatchFeedbackFormTest`, `PositionChipColorsTest`; same failure identities as previous slices. |
| CEO · `git diff --check` and MainScreen diff review | Passed; no global-tab or API changes. |

- Exact nearby total is unavailable in Home and absent from the paginated API response; no illustrative `3` rendered. Requests has a Boolean notification indicator, not an invented numeric count.
- Venue/commune text unavailable from coordinate-only match location; no invented address. Match cards are taller than 68dp to retain team-logo/profile targets of at least 48dp.
- Global mockup tabs, separate mode/ranking destinations, and full visual-parity/device/accessibility review remain outside this bounded implementation. No claim of live refresh/navigation integration from unit tests.
- Full iOS tests not rerun due to the known attendance test-linkage blocker; compiler output retains warnings elsewhere. `V3 unverified`.
- This Home slice remains uncommitted; prior auth commits retained. Push, merge, deployment, release: NOT PERFORMED.

### Home Review Corrections

| Request | Change / evidence |
|---|---|
| Empty selected day | Replace legacy info message with the reference's dashed Line box, uppercase `SIN PARTIDOS ESTE DÍA` and green no-ripple `CREAR UNO`; undated slot uses `SIN PARTIDOS`. Link opens the existing mode selector, preserving eligibility. |
| Upcoming heading | Explicit Montserrat ExtraBold `15sp`, `0.6sp` tracking, Title color, uppercase; no shared subtitle-token change. |
| CEO validation | `./gradlew :composeApp:testDebugUnitTest --tests '*HomeV3PresentationTest' --tests '*PlayTutorialControllerTest' :composeApp:assembleDebug --console=plain --quiet -Pkotlin.suppressWarnings=true`, `git diff --check`, and `xmllint --noout` for all three `home_v3.xml` locales passed. Rendered comparison remains pending. |
| Requests press | Home-local Requests border animates Line → Tertiary on press/focus and returns on release; shared interaction source drives border and glow. |
| Initials and level | Shared avatar/logo fallback uses explicit Montserrat ExtraBold with `FontStyle.Normal`; Home profile level is centered in a fixed 18dp Background circle over the 38dp avatar corner, not a variable-width pill. |
| CEO header validation | `./gradlew :composeApp:testDebugUnitTest --tests '*HomeV3PresentationTest' --tests '*StgFallbackVisualResolverTest' --tests '*StreelingTextStylesTest' :composeApp:assembleDebug --console=plain --quiet -Pkotlin.suppressWarnings=true` and `git diff --check` passed. Rendered/device confirmation pending. |

## Functional V3 — First Implementation Cut

| Gate | Approved boundary |
|---|---|
| Human start | Start phased API/app implementation; first cut is versioned route foundation plus location-free team create/update/read. |
| Central route | Existing central worktree and PR #273; existing dirty Home/spec changes preserved. |
| App route | Existing worktree and PR Arzov/stg-app#47; existing auth commit and dirty Home changes preserved. |
| API route | `/Users/franco.barrientos/Documents/Arzov/stg-api/.ai/.worktrees/STG-272-streeling-v3-screen-by-screen`; `feat/stg-272-streeling-v3-screen-by-screen` from `38ea0fad079c60ef44476d8d8e52e302b00058ff`; kickoff `8e986a4c446a6d5526c9df4e791c4f53104336fe`; open non-draft PR https://github.com/Arzov/stg-api/pull/52 → `dev`, non-closing central reference. |
| Acceptance | New V3 team create/update needs no coordinates; no synthetic (0,0); real legacy locations remain decodable; member/captain, limits, alias validation and logo operations retained. V3 team detail uses progression/statistics/reputation. |
| Compatibility | Legacy route registration and required legacy create request remain. No fabricated legacy location: unsupported location-dependent legacy reads of V3-only teams must fail explicitly rather than invent data. Full mixed-client semantic compatibility remains an explicit rollout limitation. |
| Auth / route scope | Same services/handlers for V3 auth aliases; bootstrap exclusions work for V3 app aliases. No new pending/challenge/patch business behavior in this cut. |
| Migrations | Prepare reviewed commands/impact procedure only; no database startup, field removal, pending deletion, cloud mutation or PRD execution. Bulk nested-state conversion belongs to a later tested cut. |
| Mobile | Team create/edit no GPS/maps; team adapter uses V3 team routes and tolerates missing team location; stop implicit team-coordinate fallback. Logo storage remains existing validated flow. |
| Evidence | CEO-authored API tests before production: CreateTeamServiceTest additions, LocationFreeTeamDocumentTest, TeamV3RequestTest, ApiVersionRoutesTest. Initial command exposed both missing new symbols and pre-existing test-fixture compilation drift; no passing/expected-assertion Red claim. |
| Parallelism | Independent API namespace files, API team/domain files, mobile files and mechanical API test-fixture repair; frozen test contracts and shared builds/fan-in remain CEO-owned/serialized. |

### First-Cut Fan-In — 2026-10-19

| Repository / paths | Actual implementation |
|---|---|
| API · `ui/shared/web/{ApiVersionRoutes,RoutingPlugin,AppVersionGatePlugin,AppMaintenancePlugin}.kt` | Shared route registration mounts app/user/auth/team/offer/visitor/opinions under legacy and `/v3`; same services; startup/index initialization and match/WS/mock-storage registration remain once. Prefix-aware bootstrap exclusions; missing-version behavior unchanged. |
| API · `core/team/Team.kt`, `app/team/{CreateTeamService,GetVisitorTeamProfileService,SearchTeamService,SearchUserService}.kt`, `infra/team/mongo/TeamDocument.kt` | Optional legacy coordinate bridge; coordinate-free creation and creator projection; native BSON omits absent location; real legacy coordinates preserved. V3 recruitment uses authenticated caller coordinates rather than team coordinates. |
| API · `ui/team/web/{TeamDtos,TeamRoutes}.kt`, scoped `ui/match/web/MatchRoutes.kt` correction | V3 create/update/detail/my/visitor transport without location; team detail uses progression/statistics/reputation. Legacy location-dependent reads/search fail explicitly with 409 `TEAM_REQUIRES_V3` for V3-only data, not invented coordinates. |
| App · `app/team/{CreateTeamService,UpdateTeamService,port/TeamRepository}.kt`, `infra/team/web/{TeamWebRepository,TeamWithMetaDtos}.kt`, nullable team models | Services send identity-only V3 create/update requests; team CRUD/metadata/logo adapters use `/v3/team`; old DTO field aliases still decode. Transitional old repository overloads retained for existing doubles; production uses coordinate-free overloads. |
| App · `ui/team/screen/{CreateTeamScreen,EditTeamScreen,SearchUserScreen}.kt`, `ui/shared/screen/MainScreen.kt` | Create/edit no longer request GPS or render map/location inputs; recruitment distance uses actual caller location. Existing dirty Home changes preserved. |
| App · `core/visitor/VisitorProfile.kt`, `infra/visitor/web/VisitorProfileWebRepository.kt`, `infra/match/web/MatchDtos.kt`, `ui/play/screen/KickoffScreen.kt`, `ui/match/screen/MatchDetailScreen.kt` | Nullable team-coordinate propagation; visitor reads V3 aliases; no zero fallback; legacy distance hidden when either point unknown; actual match location no longer falls back to team location. |
| API · `README.md` | Reviewed impact-preview and separately authorized native Mongo `$unset` procedure for `teams.location` and active `users.teams[].location`; not a startup migration and not executed. |

### Test Contracts and Prerequisite Repair

| Owner / paths | Evidence |
|---|---|
| CEO · API `CreateTeamServiceTest.kt`, `LocationFreeTeamDocumentTest.kt`, `TeamV3RequestTest.kt`, `ApiVersionRoutesTest.kt` | Authored before production; initial run failed compilation on missing new symbols and pre-existing fixtures, not an observed assertion failure. Subsequent tests verify creator/captain, absence of fake coordinates, real legacy coordinates, native BSON omission, DTOs and version-prefix boundaries. |
| CEO · API `VisitorTeamProfileRoutesTest.kt` | V3 and legacy retain JWT requirement; authenticated location-free visitor returns statistics/reputation without location; legacy returns controlled conflict. |
| Worker · 34 pre-existing API test files; CEO · two frozen CreateTeamService fake signatures | Synchronized stale gender parameters/storage helper arguments and missing near-match dependency. Subsequent seven failures traced to missing user/gender fixture setup in AcceptCover/SendMatch tests; repaired fixture data without changing expected assertions or production auth logic. |
| CEO · App `TeamV3WireContractTest.kt` | Authored before mobile production; initial compilation failed on new DTO symbols. Tests decode new groups and absent location, and serialize coordinate-free requests. |
| CEO · App `TeamV3RepositoryTest.kt`, test-only `ktor-client-mock` dependency in version catalog/module | Injected Ktor MockEngine observes actual service→adapter requests, `/v3/team` URLs, bearer propagation, exact original name, coordinate-free bodies and null coordinates in created summary. No real network/DB called. |

### Agent-Executed Validation

| Executor / exact command | Result |
|---|---|
| CEO · API `./gradlew test --tests '*ApiVersionRoutesTest' --tests '*CreateTeamServiceTest' --tests '*LocationFreeTeamDocumentTest' --tests '*TeamV3RequestTest' --tests '*VisitorTeamProfileRoutesTest' --console=plain --quiet` | Passed after fan-in; includes native BSON and in-memory Ktor routing tests, not live Mongo. |
| CEO · API `./gradlew test --console=plain --quiet` | Latest run: 637 tests completed, 1 failure in unchanged own-feedback response contract (`MatchOwnFeedbackRoutesTest`, unexpected serialized null `userId`). Initial suite could not compile before prerequisite fixture repair. |
| CEO · App `./gradlew :composeApp:testDebugUnitTest --tests '*TeamV3WireContractTest' --tests '*TeamV3RepositoryTest' :composeApp:assembleDebug --console=plain -Pkotlin.suppressWarnings=true` | BUILD SUCCESSFUL. Earlier quiet attempt timed out at 120 seconds with no result; retried at 240-second limit and completed in 15 seconds. |
| CEO · App `./gradlew :composeApp:testDebugUnitTest --console=plain --quiet -Pkotlin.suppressWarnings=true` | 542 tests completed, 3 failures: unchanged attendance initialization, feedback validation, position-chip alpha precision. |
| CEO · App `./gradlew :composeApp:compileKotlinIosSimulatorArm64 --console=plain --quiet -Pkotlin.suppressWarnings=true` | Exit 0; production iOS simulator compilation passed, with existing warnings. Not a linked/running iOS app or passing full native test suite. |
| CEO · `git diff --check` in API/app | Passed. |
| CEO · path-scoped `git diff --exit-code` for API user/auth services/domain/UserRoutes/AuthPlugin and app auth/user/HttpClientConfig | Passed; authentication implementation unchanged. |
| Fresh worker · bounded read-only integration review | No actionable P1/P2 source findings; not an independent test execution or commit-diff audit. |
| CEO · ignored LOC configuration copy to API worktree and `cmp -s` | Existing primary API `.env` copied without printing content; exact-match receipt; ignored and uncommitted. No service started. |

### Remaining Work and Explicit Limits

- First-cut implementation is local and uncommitted, apart from the authorized pushed empty API kickoff. API PR #52 currently contains that kickoff only; app/central PRs retained. No merge or closure.
- No database mutation, migration execution, server startup, real mobile/API round-trip, provider sign-up, or deployment. `V3 unverified`; coverage not configured/measured.
- Existing logo upload/edit remains available; a logo picker/upload orchestration inside initial team creation is not implemented in this cut.
- Mongo progression/statistics/reputation restructuring is not implemented; new team wire names do not claim migrated storage or V3 user schema completion.
- Physical legacy location removal must wait for preview/backup, exact authorization and legacy-consumer cutover. New teams omit location already. Old clients encountering location-free data receive an explicit conflict; preserving URLs is not full mixed-client compatibility.
- Intentions, pending-match cleanup, zones/venues, new challenge/scheduling/patch logic and notifications remain later vertical slices. Temporal-policy ambiguity remains outside this cut.

## Team Creation / Logo Slice — 2026-10-19

| Gate | Bounded contract |
|---|---|
| Human continuation | Continue implementation while following the mockup in app. Close the remaining team-creation/logo gap before geography. |
| Visual reference | `MCrearEquipo`, current My Teams entry variant: purple backplate/badge, 30sp Montserrat ExtraBold two-line heading, Barlow fields, acronym preview, green→lime CTA with press and disabled tokens. Exclude prototype flow toggles and fictitious Friendly navigation. |
| Product addition | Gallery logo selection with existing square-JPEG preprocessing and API upload/save validation; optional initial logo preserves existing create contract. App copy uppercase, original user input casing unchanged. |
| Recovery contract | Create once per live flow; remember persisted team before logo upload. A failed/cancelled logo upload retries against the same ID; concurrent submissions serialize; completed submissions return cached result. Identity inputs lock after persistence; leaving after partial success returns the real created team. Process-death/unknown network commit recovery is not claimed. |
| API boundary | Existing JWT/login logic and legacy logo routes unchanged. V3 logo URL/save/delete require a current captain/admin, preventing authenticated outsiders from mutating another team's logo. MIME/size validation unchanged. |
| CEO tests frozen before production | App `app/team/CreateTeamFlowTest.kt`; API `app/team/TeamLogoAccessPolicyTest.kt`. Initial focused commands fail compilation on missing production symbols; initial API fixture role typo corrected from MEMBER to actual PLAYER before freeze. No assertion-failure Red claim. |
| Execution DAG | Parallel app flow helper, app visual files, API V3 logo policy/routes. CEO owns MainScreen dependency wiring, tests and serialized shared build/fan-in. |
| Not authorized | Database mutation/migration, scraping, cloud/service startup, auth changes, product commit/push/merge, or deployment. Existing routes and dirty Home/first-cut source preserved. |

### Team Creation / Logo Fan-In — 2026-10-19

| Paths | Delivered behavior |
|---|---|
| App · `app/team/CreateTeamFlow.kt`, `ui/team/screen/{CreateTeamScreen,CreateTeamV3Visuals}.kt`, localized `team_creation_v3.xml` | Real `MCrearEquipo` layout without GPS/map; optional image picker/preview using existing cross-platform picker and JPEG preprocessing. Create→upload/save is serialized; creation identity persists before upload; failed/cancelled upload retains the same team for retry; changed identity is blocked; no input/payload case conversion. |
| App · `ui/shared/screen/MainScreen.kt` | Creates a flow per team repository/logo service and routes the created persisted summary into existing store/Teams navigation. |
| API · `app/team/TeamLogoAccessPolicy.kt`, `ui/team/web/TeamRoutes.kt` | V3 logo signed-upload, save and delete require a current captain/admin before the service/storage call; member/outsider/former-admin receive existing 403 contract. Legacy endpoint behavior remains unchanged. |
| Tests | CEO authored app `CreateTeamFlowTest.kt` with create-once, logo upload, failure/cancel retry, identity lock, optional-logo completion and concurrency cases. CEO authored API `TeamLogoAccessPolicyTest.kt` for captain/admin/current-membership policy. |

| Executor / command | Result |
|---|---|
| CEO · app focused `./gradlew :composeApp:testDebugUnitTest --tests '*CreateTeamFlowTest' --tests '*TeamV3RepositoryTest' --tests '*TeamV3WireContractTest' :composeApp:assembleDebug --console=plain --quiet -Pkotlin.suppressWarnings=true` | Passed. |
| CEO · API focused `./gradlew test --tests '*TeamLogoAccessPolicyTest' --tests '*ApiVersionRoutesTest' --tests '*CreateTeamServiceTest' --tests '*LocationFreeTeamDocumentTest' --tests '*TeamV3RequestTest' --tests '*VisitorTeamProfileRoutesTest' --console=plain --quiet` | Passed. |
| CEO · app full `./gradlew :composeApp:testDebugUnitTest --console=plain --quiet -Pkotlin.suppressWarnings=true` | 550 tests completed, 3 existing failures: attendance initialization, feedback validation, position-chip alpha. |
| CEO · API full `./gradlew test --console=plain --quiet` | 640 tests completed, 1 existing own-feedback response serialization failure. |
| CEO · static | App/API `git diff --check` passed; team-creation resources parsed through `xmllint --noout`. |

- Initial logo is optional in this cut because the existing validated signed-upload/save contract requires a persisted team ID. The app prevents duplicate creation when a selected-logo upload fails and offers retry; API-level required-logo finalization/process-death recovery is a separate contract, not claimed.
- Full app iOS compile was not rerun after this UI slice because the full Android test command stopped on pre-existing failures; earlier first-cut iOS main compilation remains evidence only. Rendered device comparison and real GCS/API LOC round trip remain unverified; `V3 unverified`.
- Team flow and V3 logo policy are local/uncommitted. No migration, API startup, actual provider upload, push, merge or deployment: NOT PERFORMED.

## Full Mockup Implementation — Running Adjustment List (2026-10-20)

User direction: always follow the mockup; discuss fixes and adjustments at the end. Every existing app feature the mockup does not show must keep existing, restyled to V3 and reachable (user, 2026-10-20). Items recorded during implementation:

| Area | Item | Kind |
|---|---|---|
| Publish | Publishing again replaces the team's open intention; the app always walks the publish screens | Decision applied |
| Rival search | Real zone hexes instead of the mockup's fixed grid; team picker meta uses `@nick · ★` | Deviation |
| Rival search | "Ver partido y chat" opens the match chat by id; not verified against the API legacy chat endpoint | Risk |
| Match details API | Proposal edits notify both teams (reused live-patch push), not only the other team | Deviation |
| Match details API | Legacy `/match/update-match` can still change `schedule` on V3 matches until legacy routes retire | Risk |
| Team area | Share sends text and link; the card is not rendered as an image; two copy lines adjusted | Deviation |
| Team area | Leave-team confirmation sheet; "Crear equipo" disabled at 5 teams; extra empty/error states | Deviation |
| Team area | Set role, remove member, transfer captain and delete logo became unreachable in the team-area rewrite | To restore (feature rule) |
| Requests | Incoming/outgoing direct match requests (accept, reject, cancel) lost their entry point with the Solicitudes rewrite | To restore (feature rule) |
| Home | Direct challenge flow (Kickoff: search a team and send a match request) lost its Home entry in the Home slice | To restore (feature rule) |
| Team area | Edit Team stays on the legacy-styled screen (no V3 mockup) | Open |
| Team area | `OfferWebRepository.rejectOffer/cancelOffer` swallow errors | Defect to fix |
| Team area | Share link domain `streeling.app/@nick` unconfirmed | Open |
| Chat | Bottom-bar Chat badge has no unread count (boolean only) | API gap |
| Home | Tutorial copy still mentions "Individual / Desafío" | Open |

## Individual Patch Slice — In Progress (2026-10-20)

| Field | Contract |
|---|---|
| References | `MParcheZonas` → `MBuscarParche` |
| Existing behavior | Keep the legacy nearby-match query and `accept-cover` flow; no existing Individual entry point is removed. |
| V3 selection | Load nearby V3 zones, default to the resolved home zone, allow only loaded zones, and use the selected zone center as the legacy nearby-query center until the API exposes an exact zone-filtered patches endpoint. |
| Time | Limit the existing nearby-match day filter to today through six days ahead. |
| Test contract | `composeApp/src/commonTest/kotlin/com/arzov/streeling/app/match/IndividualPatchFlowTest.kt` freezes default zone/day, loaded-zone validation, selected-center lookup, and seven-day selection. |
| Current delivery | `IndividualPatchFlow.kt` and `IndividualPatchZones.kt` deliver the V3 zone picker; `MainNavState.IndividualPatch` connects `Modo parche` to it. The selected zone center flows into the retained nearby-match query before `LegendScreen` renders the existing results/join behavior. |
| Paths | App: `app/match/{IndividualPatchFlow,SubstituteViewModel}.kt`, `ui/intention/screen/IndividualPatchScreen.kt`, `ui/play/screen/LegendScreen.kt`, `ui/shared/{MainNavState,MainNavTransition}.kt`, `ui/shared/screen/MainScreen.kt`, and localized `individual_patch_v3.xml` resources. |
| Remaining | Replace the legacy results rendering (`LegendScreen`) with `MBuscarParche` styling; retain pagination, expiration, map, team profile and `accept-cover` behavior. |
| Validation | `xmllint --noout` for the three added resource files and static `git diff --check` passed. Repository README reserves Gradle execution for a human; `V2 unverified` and `V3 unverified`. |

### Individual Two-Step Revision — 2026-10-20

This revision supersedes the radius-backed Individual implementation above. Human requested day/time/zone in step 1, real filtered zone badges, editable filters in step 2, join confirmation and consistent Back transitions.

| Acceptance | Delivery / source |
|---|---|
| Header | `IndividualPatchRoute` owns one remembered flow; scaffold displays 1/2 and 2/2. |
| Step 1 | Actual shared Home `StgDayChip`; whole-hour from/to; H3 map; real eligible match counts refreshed with day/hour filters. |
| Step 2 | Editable day, hour and zone controls; exact-zone results; paginated reads; explicit load/error/empty states. |
| Confirm join | Modal before POST; duplicate-submit guard; error/retry; cancel never joins. |
| Back | Modal dismissal precedes step-back; step 2 returns to step 1 without resetting filters; step 1 exits. Shared handler covers header and Android system Back. iOS uses the header/modal, not an invented OS Back button or verified swipe gesture. |
| Transitions | Local forward/back horizontal transitions; changing filters cancels previous keyed requests and resets paging; failed-page retry cannot skip a page. |

| API route | Contract |
|---|---|
| `GET /v3/parches/zones` | Stored zones and actual `matchCount`; day and `[fromHour,toHour)` in America/Santiago; read-only match discovery, no substitute creation. |
| `GET /v3/parches/matches` | Same eligibility/filter as badges, exact `zoneId`, eligibility before pagination, stable schedule/ID ordering. |
| `POST /v3/parches/{id}/join` | Revalidate current caller/teams and free capacity; guarded atomic `parcheIds`/`goingIds` insertion plus version increment. |

| Eligibility / limit | Decision / evidence |
|---|---|
| Active parche match | Accepted V3 plan, unexpired, actual schedule and proposal consistent, start more than 1 hour and at most 24 hours away, `slotsOpen`, positive free capacity. Existing slot policy retained. |
| Caller | Neither participating team membership nor already joined; current team gender compatibility retained. |
| Temporal filter | Actual scheduled start, not tentative intention windows; start included, upper hour excluded; 24 means local midnight at the end of the selected day. |
| Counts | Matches, never sum of free slots; loading/errors do not fabricate zeros. |
| Mutation boundary | No notification spam, migration, database startup, deployment, merge or closure. |

### Paths and Test Provenance

| Repository | Paths / authorship |
|---|---|
| App | `app/match/IndividualPatchFlow.kt`; new `core/match/Parche.kt`, `app/match/port/ParcheRepository.kt`, `infra/match/web/Parche{Wire,WebRepository}.kt`; both `ui/intention/screen/IndividualPatch*Screen.kt`; localized `individual_patch_v3.xml`; CEO-owned MainScreen/navigation wiring and platform `FlowBackHandler`. |
| API | `core/matchplan/ParcheFilter.kt`, `core/matchplan/port/ParcheRepository.kt`, `app/matchplan/ParcheService.kt`, `infra/matchplan/mongo/ParcheRepositoryMongo.kt`, `ui/matchplan/web/Parche{Dtos,Routes}.kt`, V3/JWT wiring in RoutingPlugin. |
| Test-first | CEO authored additional `IndividualPatchFlowTest.kt` contracts and API `ParcheFilterTest.kt` before this revision's production implementation. No assertion-failure Red run claimed. |
| Characterization | CEO subsequently added `ParcheWebRepositoryTest.kt` (mock HTTP) and `ParcheServiceTest.kt` (in-memory boundaries); verifies filter propagation, counts/list consistency, separate join POST, duplicate join and losing capacity race. |
| Review truth | API/app workers implemented disjoint packages; CEO performed wiring, compiler repair and validation. No independent human review or real integration claimed. |

### Agent-Executed Validation

Earlier conversation incorrectly treated stale child README human-only wording as a universal agent prohibition. Current canonical agent-execution instructions apply; CEO executed the following commands in the existing authorized task worktrees without changing runtime policy.

| Executor / exact command | Observed result |
|---|---|
| CEO · app `./gradlew :composeApp:testDebugUnitTest --tests '*IndividualPatchFlowTest' :composeApp:compileKotlinIosSimulatorArm64 --console=plain --quiet -Pkotlin.suppressWarnings=true` | Initial compile failed on duplicate `hourLabel`; renamed Individual helper; retry exit 0 with warnings. |
| CEO · app `./gradlew :composeApp:testDebugUnitTest --tests '*IndividualPatchFlowTest' --tests '*ParcheWebRepositoryTest' --console=plain --quiet -Pkotlin.suppressWarnings=true` | Exit 0. |
| CEO · app `./gradlew :composeApp:testDebugUnitTest --tests '*IndividualPatchFlowTest' --tests '*ParcheWebRepositoryTest' --tests '*MainNavStateTest' :composeApp:compileKotlinIosSimulatorArm64 --console=plain --quiet -Pkotlin.suppressWarnings=true` | Exit 0; Android production/test compile, focused tests and iOS simulator production compilation pass. Compiler warnings remain. |
| CEO · API `./gradlew test --tests '*ParcheFilterTest' --console=plain --quiet` then `./gradlew test --tests '*Parche*Test' --console=plain --quiet` | Both exit 0; JVM production/test compilation and focused tests pass. |
| CEO · app `./gradlew :composeApp:testDebugUnitTest --console=plain --quiet -Pkotlin.suppressWarnings=true` | First 795-test run: 4 failures including changed location-divergence set. Restored original set without altering tests. Latest run: 795 tests, 3 failures: existing attendance test signature, feedback `STARS_REQUIRED`, position-chip precision. |
| CEO · API `./gradlew test --console=plain --quiet` | 918 tests, 1 failure: existing MatchOwnFeedbackRoutesTest null `userId` serialization. |
| Workers / CEO · `xmllint --noout` on three Individual resource files; `git diff --check` | Passed; workers additionally checked new-file whitespace. |

### Residual Risks and Follow-Up

- Real Mongo concurrency, end-to-end app/API/device interaction, rendered transitions and visual/accessibility comparison remain unverified. No real database execution; no coverage percentage. `V3 unverified`.
- Current V3 discovery intentionally excludes legacy `subCount` matches; legacy Individual entry remains available through its old code, not silently converted to new schema.
- Joining persists canonical `parcheIds`; legacy match list/chat readers still primarily recognize `substitutes`. Carry V3 participation through those readers during the match/chat block before claiming the full post-join match/chat experience is integrated.
- Match capacity/duplicate joins are guarded atomically; roster/gender reads are not transactionally coupled to the match write. No claim of cross-document membership-race elimination.
- Source changes remain local/uncommitted. Commit, push, migration, deployment, release and closure: NOT PERFORMED.

### Authorized Accumulated Delivery Checkpoint

| Concern | Receipt |
|---|---|
| Human authorization | Commit and push accumulated STG-272 changes in existing API, app and central branches; no merge, deployment or closure. |
| API commit | `36b2ae556777d69228faa21e5937c7e060c0f85a` · `feat(v3): add team, rival and Individual match contracts` · 97 reviewed README/source/test paths. |
| App commit | `2517831ff5992b9b39e4de9fee80cbe915054f94` · `feat(v3): add team, rival and two-step Individual screens` · 113 reviewed source/resource/test paths. |
| Scope | Includes inherited local team/rival/request/match-plan foundations as well as Individual delivery; not a claim that every V3 screen or post-join flow is complete. |
| Preflight | CEO verified corporate author/committer identities, Git history, staged path manifests, whitespace, existing PR head/base identities; bounded read-only workers reviewed scope/hygiene. No suspected credential pattern detected; not an exhaustive secret-free guarantee. |
| Excluded | App `.kotlin/` generated log retained locally; ignored LOC configuration and generated build output not staged. |
| Validation | Earlier observed compiler and focused/full-suite evidence above applies; no executable change after validation. API README heading normalized to English. Existing 3 app and 1 API full-suite failures remain. |
| Routes | Branch `feat/stg-272-streeling-v3-screen-by-screen`; API PR #52, app PR #47, completing central PR #273; all target `dev` and remain open. Push authorization includes these exact existing routes; operator verifies remote HEAD receipts afterward. |
| Limits | Earlier uncommitted statements are historical snapshots superseded by this checkpoint. Real Mongo/device integration unverified; migration, merge, release and deployment: NOT PERFORMED. |
