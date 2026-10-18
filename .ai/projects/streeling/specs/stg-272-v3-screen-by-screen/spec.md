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
