# Specification — Public Visitor Profiles

Slug: `stg-132-visit-profiles`
Central work: `Arzov/arz-org#132` (parent), `Arzov/arz-org#134` (implementation child)
Priority: `P2` · Target Date: none

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CTO | replanned — Search User scope amendment awaiting work start |
| §3 Evidence | CTO | done — fresh V3 output observed after #148 reconciliation |
| §4 Work Packages | CTO | done — human review and closure route pending |

## 1. Intent — WHAT/WHY

### Problem

Public match and request surfaces identify people and opponent teams but do not offer a privacy-bounded way to inspect their football identities. Visitors need attributable, limited user and team profiles without exposing account data or entering private Team or Team Chat surfaces.

### Decision Filter

Entertain: yes · Connect: yes · Transcend: no

### Approved Requirements

- R1: A user visitor profile exposes only avatar, username, positions, and the defined progression summary.
- R2: A team visitor profile exposes only team identity/logo, exact team location, roster identity/avatar/positions, member roles, captain, match record, the defined progression summary, and reputation.
- R3: Every displayed user or team progression summary is exactly `level`, `xp`, and `nextLevelXp`; it excludes `unspentSkillPoints` and the mutable skill-allocation map.
- R4: User visitor responses and UI exclude email, birth date, exact location, terms acceptance, unspent points, skills, names, gender, credentials, tokens, and every field not in R1 or R3. Team visitor responses and UI exclude every field not in R2 or R3.
- R5: Visitor access is limited to Kickoff, Legend, Requests, Match Detail for a user who participates in that match, and Search User opened from the current user's Team Profile. Match Detail is an approved participant context, not a public screen: only a rival-team logo may open the read-only visitor team profile. In the approved Search User context, only a search-result user avatar may open the read-only visitor user profile. The precise call sites are revalidated at implementation start.
- R6: Teams, Team Chat, and Match Chat remain excluded private user/team surfaces. Reaction avatars and typing-indicator avatars remain excluded from this work. Search User is otherwise excluded outside the R5 entry.
- R7: Tapping the current user's own entity or a team owned by the current user redirects to the existing owner profile/team screen; it does not open a visitor profile.
- R8: A missing or deleted visitor entity renders an unavailable state and performs no automatic retry.

### Done When

- [ ] AC1: Every approved entry point can open the matching user or team visitor profile for a non-owner entity, including a rival-team logo in the participant's Match Detail and a user avatar in Search User opened from the current user's Team Profile.
- [ ] AC2: Each profile displays precisely its allowlisted fields and defined progression summary.
- [ ] AC3: API serialization and app mapping cannot expose excluded fields.
- [ ] AC4: Own user/team taps use the existing owner destination.
- [ ] AC5: Missing/deleted users or teams display unavailable once, without automatic retry.
- [ ] AC6: Private and explicitly excluded surfaces remain unchanged.
- [ ] AC7: Fresh full human V3 output covers both repositories.

### Not Included

- Editing a profile, inviting/adding members, data migrations, schema changes, analytics, reactions, typing indicators, Teams, Team Chat, Match Chat, other Search User behavior, retries/polling, or a new permission model.
- Any data outside R1–R4, including user exact location or hidden progression allocation state.

## 2. Delivery Plan — HOW

### Approach and API/App Boundary

1. Add distinct authenticated reads under `/user/*` and `/team/*`; proposed paths are `/user/get-visitor-profile?userId={id}` and `/team/get-visitor-profile?teamId={id}`. Confirm route grammar before coding; do not widen owner responses or reuse `/team/get-team`.
2. Model explicit user visitor API/app contracts containing only transport `id`, `username`, `avatarUrl`, `positions`, and `progression(level, xp, nextLevelXp)`.
3. Model explicit team visitor API/app contracts containing only transport `id`, team identity/logo, exact location, roster member `id`, `username`, `avatarUrl`, `positions`, `role`, `isCaptain`, team `progression(level, xp, nextLevelXp)`, match record, and reputation. Roster members never reuse `MemberResponse`.
4. Dedicated user/team application services read existing ports and map field-by-field. Missing/deleted entities return the existing structured not-found contract or a context-coded equivalent; never return a partial profile.
5. Dedicated app repositories and read-only visitor states map only these contracts. Before fetching, callers compare the tapped user/team ID with current owner IDs and redirect to existing owner destinations on equality.
6. Wire only revalidated Kickoff, Legend, Requests, participant Match Detail, and the Search User screen opened by the current user's Team Profile. In Match Detail, compute the rival from the current user's team membership in the loaded local/visit teams and make only that rival logo tappable. In Search User, pass an avatar-only callback from the sole `MainNavState.TeamProfile` → `MainNavState.SearchUser` route; preserve the Add button and all other result-row behavior. Do not wire Match Chat, Teams, Team Chat, reactions, typing, or any other Search User origin.
7. Not-found/deleted state renders unavailable once; no retry, polling, refresh, owner-response fallback, or broader endpoint fallback.

### Current Investigation Findings

| Finding | Evidence | Planning consequence |
|---|---|---|
| Owner `GetUserResponse` exposes private fields and progression allocation. | `stg-api/src/main/kotlin/com/arzov/streeling/ui/user/web/UserDtos.kt` | Separate user visitor DTO required. |
| Owner `TeamResponse` and `MemberResponse` expose member names and gender. | `stg-api/src/main/kotlin/com/arzov/streeling/ui/team/web/TeamDtos.kt` | Separate team and roster visitor DTOs required. |
| Existing `/team/get-team` maps the owner response and is authenticated. | `stg-api/src/main/kotlin/com/arzov/streeling/ui/team/web/TeamRoutes.kt` | Dedicated team visitor route required; no owner-response reuse. |
| Existing `GetUserService` and `GetTeamService` read by ID and signal not-found. | `stg-api/src/main/kotlin/com/arzov/streeling/app/user/GetUserService.kt`, `app/team/GetTeamService.kt` | Reuse read ports; add visitor projection services. |
| App owner `ProfileScreen`, `TeamProfileScreen`, and `MainScreen` already own destination state. | `stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/user/screen/ProfileScreen.kt`, `ui/team/screen/TeamProfileScreen.kt`, `ui/shared/screen/MainScreen.kt` | Add isolated visitor destinations; redirect owners to these existing screens. |
| `TeamWebRepository` maps owner-only team DTOs containing excluded roster fields. | `stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/team/web/TeamWebRepository.kt` | Dedicated visitor DTO/model mapper required. |
| Match Detail renders both teams through `StgMatchVersus`; `currentUserId` and full local/visit teams are already present. | `stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/match/screen/MatchDetailScreen.kt:196-211`, `307-325`, `423-438` | Derive the rival from team membership; add an optional rival-logo callback without changing private chat surfaces. |
| Search User has one current caller: Team Profile's `onAddPlayer`; its result avatar is a `StgUserAvatar` without an `onClick` callback. | `stg-app/composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/shared/screen/MainScreen.kt:1353,1468-1506`; `ui/team/screen/SearchUserScreen.kt:288-315,338-388` | Add a callback only through this caller and the avatar; do not make the result row or Add button a visitor entry point. |
| App and API READMEs designate validation commands as human-run. | `stg-app/README.md`, `stg-api/README.md` | V3 needs fresh human output; agents must not execute those commands. |

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| API behavior, DTO, route, tests | `Arzov/stg-api` | Future approved `feat/134-visit-profiles`, base/target verified at work start |
| App behavior, navigation, UI, tests | `Arzov/stg-app` | Future approved `feat/134-visit-profiles`, base/target verified at work start |
| This planning record | `projects/streeling/.ai/specs/stg-132-visit-profiles/spec.md` | Local planning artifact only; no branch created by this plan |
| GitHub lifecycle, PR, merge, deploy | GitHub/providers | Not authorized by this specification or planning request |

### Dependency DAG

`W1 API Red tests → W2 API Green implementation → W3 app Red tests → W3b Search User Red amendment → W4 corrective app Green implementation → W5 V3 evidence and CTO fan-in`.

W1, W3, and W3b are CTO-owned test-contract nodes. W2 and W4 freeze their respective test paths. No node may start until human work-start approval and its predecessor evidence exist.

### Risks and Decisions

| Risk | Severity | Mitigation/evidence |
|---|---|---|
| User or roster private fields leak through owner DTO reuse or app mapping | HIGH | Separate DTO/model pairs; serialized negative-field tests for user and roster contracts. |
| Exact team location is accidentally removed or user location leaks | HIGH | Positive team-location assertion and negative user-location assertion. |
| Match Detail exposes own or both team logos, or enables non-participants | HIGH | Derive exactly one rival from loaded local/visit membership; no callback for no rival or an ambiguous membership. |
| Self-tap or team ownership has no common navigation abstraction | MEDIUM | Characterize current `MainScreen` destinations before implementation; reuse, do not duplicate owner screens. |
| Deleted entity causes refresh loops | MEDIUM | State test proves one unavailable transition and no retry invocation. |
| Search User wiring expands a private team-management flow or changes invitations | HIGH | A named Team-Profile Search User entry-point contract permits the avatar only; W4 freezes search query, pagination, row, and Add-button behavior. |
| Mocked tests do not prove live Mongo/network serialization | MEDIUM | V3 proves repository suites only; real provider integration remains unproven unless separately authorized. |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1–AC3 | API user/team allowlist, projection, route, and not-found tests with fakes | Proposed API tests below | V3 |
| E2 | AC1–AC6 | App user/team mapping, navigation, unavailable, and exclusion tests with fakes | Proposed app tests below | V3 |
| E3 | AC7 | Fresh human full-suite outputs | `stg-api: ./gradlew test`; `stg-app: ./gradlew :composeApp:testDebugUnitTest` and `./gradlew :composeApp:iosSimulatorArm64Test` | V3 |
| E4 | Planning artifact correctness | CTO static review of this spec against approved §1 and frozen contracts | this file | V0 |

### Technology Tests — CTO-owned, before production

Executable applicability: yes. Proposed paths are credible from the validated repository structure and must be rechecked at work start.

| Test ID | Type | CTO-owned test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | API user privacy | `stg-api/src/test/kotlin/com/arzov/streeling/ui/user/web/VisitorProfileResponseTest.kt` | User visitor DTO/serialization does not exist; exact allowlist and excluded-field rejection. | Kotlin serialization only. |
| TT2 | API team privacy | `stg-api/src/test/kotlin/com/arzov/streeling/ui/team/web/VisitorTeamProfileResponseTest.kt` | Team/roster visitor DTOs do not exist; exact team allowlist, exact location, and roster exclusions. | Kotlin serialization only. |
| TT3 | API user regression | `stg-api/src/test/kotlin/com/arzov/streeling/app/user/GetVisitorProfileServiceTest.kt` | User visitor service does not exist; found/deleted projection. | In-memory fake `UserReadRepository`; no Mongo/network/storage. |
| TT4 | API team regression | `stg-api/src/test/kotlin/com/arzov/streeling/app/team/GetVisitorTeamProfileServiceTest.kt` | Team visitor service does not exist; found/deleted projection and roster role/captain. | In-memory fake `TeamReadRepository`; no Mongo/network/storage. |
| TT5 | API user route | `stg-api/src/test/kotlin/com/arzov/streeling/ui/user/web/VisitorProfileRoutesTest.kt` | User visitor route does not exist; auth, response, and coded not-found. | Ktor test application plus in-memory user fake; no Mongo/network. |
| TT6 | API team route | `stg-api/src/test/kotlin/com/arzov/streeling/ui/team/web/VisitorTeamProfileRoutesTest.kt` | Team visitor route does not exist; auth, response, and coded not-found. | Ktor test application plus in-memory team fake; no Mongo/network. |
| TT7 | App mapping regression | `stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/infra/visitor/web/VisitorProfileDtoTest.kt` | Visitor DTO/model mappers do not exist; user, team, and roster exclusions. | Static JSON/mapper fixtures; no network. |
| TT8 | App behavior | `stg-app/composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/visitor/screen/VisitorProfilePresentationTest.kt` | Existing visitor states lack the named Team-Profile Search User avatar entry; user/team allowlists, owner redirects, one-load available/unavailable terminal states, no retry, participant Match Detail rival-team entry, and Search User avatar-only entry are enforced. | Fake visitor repositories and deterministic state; no network/device/clock. |

Red strategy: CTO authored TT1–TT8 before the original production work. The R5 scope amendment requires CTO to extend TT8 in W3b and capture fresh Red evidence before the revised W4 production work. Production packages may make the smallest Green change only and may not edit these paths. Any test-contract defect stops implementation and returns to CTO Planning.

## 4. Work Packages — STEPS

### W1 — API Test Contract (CTO)

| Envelope field | Package |
|---|---|
| 1. Repository and working directory | `Arzov/stg-api`, repository root verified at work start. |
| 2. Task IDs and objective | `#134`; author TT1–TT6 Red API contract for approved user and team visitor reads. |
| 3. Allowed writes | Only TT1–TT6 paths above, adjusted only for validated test-root conventions. |
| 4. Forbidden writes | Production paths, app repo, specs, Git/GitHub state, services, secrets, infrastructure. |
| 5. Dependencies | Human work-start approval; none otherwise. |
| 6. Frozen contracts | §1 R1–R8; separate user/team DTOs; exact team location; roster identity/avatar/positions/role/captain only; public-only scope; owner redirect; unavailable/no retry; test-first rule. |
| 7. Acceptance criteria | Tests specify user/team allowlists, roster exclusions, exact team location, auth/not-found behavior, fake boundaries, and Red output when executable. |
| 8. Validation level | V3 planned; README prohibits agent execution, so Red is human evidence only. |
| 9. Expected evidence | Exact files, observed Red command/output, fake description, and blockers. |
| 10. Exact mutation boundary | Local test files only; no commit/push/branch/PR/GitHub/provider mutation. |

### W2 — API Production (tch-developer)

| Envelope field | Package |
|---|---|
| 1. Repository and working directory | `Arzov/stg-api`, repository root verified at work start. |
| 2. Task IDs and objective | `#134`; implement the smallest API Green change satisfying TT1–TT6. |
| 3. Allowed writes | `src/main/kotlin/com/arzov/streeling/app/user/GetVisitorProfileService.kt`; `src/main/kotlin/com/arzov/streeling/app/team/GetVisitorTeamProfileService.kt`; `src/main/kotlin/com/arzov/streeling/ui/user/web/UserDtos.kt`; `src/main/kotlin/com/arzov/streeling/ui/team/web/TeamDtos.kt`; `src/main/kotlin/com/arzov/streeling/ui/user/web/UserRoutes.kt`; `src/main/kotlin/com/arzov/streeling/ui/team/web/TeamRoutes.kt`; `src/main/kotlin/com/arzov/streeling/ui/shared/web/RoutingPlugin.kt` for service construction and route registration only. |
| 4. Forbidden writes | TT1–TT6 and all CTO-owned test paths; owner DTO field removal; unrelated DTOs; app repo; specs; Git/GitHub state; services; infrastructure; secrets. |
| 5. Dependencies | W1 Red evidence and explicit human work-start approval. |
| 6. Frozen contracts | TT1–TT6; §1 R1–R8; no owner endpoint/DTO reuse; team location permitted; roster excludes user-private fields; no retry. |
| 7. Acceptance criteria | Authenticated dedicated user/team endpoints, explicit field projection, structured not-found, all API tests Green, no dead code/duplication. |
| 8. Validation level | V3; human `./gradlew test` output required per README. |
| 9. Expected evidence | Exact changes, command/output supplied by human, static review, skipped checks, blockers. |
| 10. Exact mutation boundary | Approved API production paths only; no commit/push/branch/PR/GitHub/provider mutation unless a later approved envelope explicitly adds it. |

### W3 — App Test Contract (CTO)

| Envelope field | Package |
|---|---|
| 1. Repository and working directory | `Arzov/stg-app`, repository root verified at work start. |
| 2. Task IDs and objective | `#134`; author TT7–TT8 Red contract for user/team mapping, owner routing, unavailable state, and no retry. |
| 3. Allowed writes | Only TT7–TT8 paths above, adjusted only for validated test-root conventions. |
| 4. Forbidden writes | Production paths, API repo, specs, Git/GitHub state, services, secrets, infrastructure. |
| 5. Dependencies | W2 API Green evidence and human work-start approval. |
| 6. Frozen contracts | §1 R1–R8; API response contract proven by W2; exact team location; roster privacy; no private-screen expansion. |
| 7. Acceptance criteria | Tests make user/team permitted fields, owner redirects, unavailable one-shot behavior, and excluded-surface invariants executable. |
| 8. Validation level | V3 planned; initial Red output required evidence. |
| 9. Expected evidence | Exact files, observed Red output, fake boundary description, and blockers. |
| 10. Exact mutation boundary | Local test files only; no commit/push/branch/PR/GitHub/provider mutation. |

### W3b — Search User Test-Contract Amendment (CTO)

| Envelope field | Package |
|---|---|
| 1. Repository and working directory | `Arzov/stg-app`, repository root verified at work start. |
| 2. Task IDs and objective | `#134`; extend TT8 with the approved R5 Search User entry-point contract before corrective production work. |
| 3. Allowed writes | Only `composeApp/src/commonTest/kotlin/com/arzov/streeling/ui/visitor/screen/VisitorProfilePresentationTest.kt`. |
| 4. Forbidden writes | All production paths; TT7; API repo; specs; Git/GitHub state; services; secrets; infrastructure. |
| 5. Dependencies | Explicit new human work-start approval for the R5 scope amendment; W2 API Green and existing W3 evidence. |
| 6. Frozen contracts | §1 R1–R8; Search User is allowed only from the current user's Team Profile and only for result avatars; all other Search User behavior and all excluded private surfaces remain unchanged; fake-only test boundary. |
| 7. Acceptance criteria | TT8 requires `SearchUserFromCurrentUserTeamProfile` in the permitted entry-point set, preserves assertions that Teams, Team Chat, reactions, typing, and unconfirmed Search User are excluded, and produces observed Red evidence before W4. |
| 8. Validation level | V3 planned; run the applicable README test command when permitted and report its observed result. |
| 9. Expected evidence | Exact test diff, command/output, deterministic fake boundary description, and blockers. |
| 10. Exact mutation boundary | Local TT8 only; no commit/push/branch/PR/GitHub/provider mutation. |

**W3b evidence (2026-08-10):** CTO added the named entry assertion in TT8. Agent-run `./gradlew :composeApp:testDebugUnitTest --tests 'com.arzov.streeling.ui.visitor.screen.VisitorProfilePresentationTest'` is Red at `VisitorProfilePresentationTest.kt:48` because `SearchUserFromCurrentUserTeamProfile` is absent from production; no network, device, clock, database, or other external boundary is exercised.

### W4 — App Production (tch-developer)

| Envelope field | Package |
|---|---|
| 1. Repository and working directory | `Arzov/stg-app`, repository root verified at work start. |
| 2. Task IDs and objective | `#134`; after W3b, implement the smallest corrective Green change: localize the existing visitor labels and make only a Search User result avatar, reached from the current user's Team Profile, open the existing user visitor destination. |
| 3. Allowed writes | `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/visitor/screen/VisitorProfilePresentation.kt`; `ui/visitor/screen/VisitorProfileScreen.kt`; `ui/shared/screen/MainScreen.kt`; `ui/team/screen/SearchUserScreen.kt`; `composeApp/src/commonMain/composeResources/values/strings.xml`; `composeApp/src/commonMain/composeResources/values-es/strings.xml`; `composeApp/src/commonMain/composeResources/values-en/strings.xml`. |
| 4. Forbidden writes | TT7–TT8; all API paths; `ui/team/screen/TeamsScreen.kt`; `ui/team/screen/TeamChatScreen.kt`; `ui/match/screen/MatchChatScreen.kt`; `ui/play/**`; `ui/requests/**`; `ui/match/screen/MatchDetailScreen.kt`; reaction resolver; typing indicator; Search User search/query/pagination/result-row/Add-button behavior; specs; Git/GitHub state; services; secrets; infrastructure. |
| 5. Dependencies | W3b Red evidence, W2 API Green evidence, and explicit new human work-start approval for the R5 scope amendment. |
| 6. Frozen contracts | TT7–TT8 including the W3b amendment; API allowlists; exact team location; roster privacy; all already implemented public entries; Search User only through the existing Team Profile `onAddPlayer` route and only via a result avatar; existing owner destinations; unavailable without retry. |
| 7. Acceptance criteria | Existing read-only visitor UI retains owner redirects and one-load `Available` or `Unavailable` terminal state with no automatic retry; only the authorized Search User avatar navigates using `VisitorProfilePresentation.userDestination`; self avatar redirects to owner profile; Add button and non-avatar result area retain existing behavior; localized `visitor_state_loading`, `visitor_state_unavailable`, `visitor_label_level`, `visitor_value_max`, and `visitor_label_captain` keys exist in the three compose-resource files; tests Green; no dead code/duplication. |
| 8. Validation level | V3; human Android and iOS test outputs required per README. |
| 9. Expected evidence | Exact changes, navigation inventory receipt, fresh human command outputs, static review, skipped checks, blockers. |
| 10. Exact mutation boundary | Approved app production paths only; no commit/push/branch/PR/GitHub/provider mutation unless a later approved envelope explicitly adds it. |

### W5 — V3 Evidence and CTO Fan-in (CTO)

| Envelope field | Package |
|---|---|
| 1. Repository and working directory | `Arzov/stg-api` and `Arzov/stg-app`. |
| 2. Task IDs and objective | `#134`; reconcile W1–W4 and W3b evidence and evaluate V3. |
| 3. Allowed writes | None until separately authorized for evidence record updates. |
| 4. Forbidden writes | All source/test/spec/Git/GitHub/provider changes. |
| 5. Dependencies | W2, W3b, and W4 evidence plus fresh human V3 outputs. |
| 6. Frozen contracts | Entire approved §1 and CTO test contract. |
| 7. Acceptance criteria | Every AC maps to passing evidence; missing output remains unverified; recommend human review only. |
| 8. Validation level | V3. |
| 9. Expected evidence | Commands actually run by the human, output/result, exact changed paths, residual risks, and review recommendation. |
| 10. Exact mutation boundary | Read-only fan-in; no lifecycle, merge, deploy, or publication action. |

## Planning Status

W1/W2 API is committed at `b90ff09cdf4c4dda13c20964057538efbb83ff3f`. W3 TT7–TT8 is committed at `2cc010224ba24911523a4fdcfd2417b96c7c223e`; TT8 locally adds one-load available-state evidence. Existing app production is committed at `392cc3bcd57e981b82283f9dcac38555cf0f7e64`. W3b Red evidence was observed on 2026-08-10 and committed/pushed TT8-only at `f61ec3ea09f20d3af20be6757d7ca3afffffd5e3`. Corrective W4 added the approved Search User avatar route and visitor compose-resource work. The former `TeamRankingsSectionTest` Android/iOS failure is addressed by #148 and revalidated below. No merge, deployment, publication, or Issue closure is authorized by this specification record.

**W5 evidence (2026-08-10):** #148 merged its test-only repair to `stg-app/dev` at `cf9281eb811b0ee0f8da264166f900bc7fd2d522`. #134 reconciled it without conflicts in pushed merge commit `16db55f6b20fdbd90d54ac0da136e966310ceacd`. Agent-run fresh V3 commands passed: `stg-api ./gradlew test`; `stg-app ./gradlew :composeApp:testDebugUnitTest`; and `stg-app ./gradlew :composeApp:iosSimulatorArm64Test`. App output contains existing Kotlin deprecation/BetaInterop warnings, but no test failures. Coverage is not configured. #134 is ready for human review; no merge, closure, deployment, or publication is authorized by this evidence.
