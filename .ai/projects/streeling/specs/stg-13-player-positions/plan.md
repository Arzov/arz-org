# Plan — Player positions (5v5, 7v7, 11v11)

Slug: `stg-13-player-positions` · Central: `Arzov/arz-org#13` (child of `#45`) · Status: draft, pending human sign-off before dispatch

> Rewritten after the 2026-07-23 human-confirmed spec update: position is no longer per-format. It is a single, format-independent user-profile attribute — an unordered, capped-at-3 set of positions from the fixed R1 taxonomy. `GameMode` plays no role anywhere in this feature anymore.

## Approach

`Position` is a new 10-value enum on the `user` entity (unchanged from the first pass), but `User.positions` is now a plain **`MutableSet<Position>`** — no map, no `GameMode` key, no per-format dimension. Zero elements = never set (R3's "not selected" state, indistinguishable from "cleared" by design, since there's no history to distinguish them from). 1–3 elements = the user's selected positions, unordered (`Set` has no iteration-order guarantee to rely on, which is the correct fit for R2's "no priority/rank"). A 4th distinct element is rejected server-side with a dedicated exception, never silently dropped or truncated (R3/AC3).

**Wire values are English ASCII enum constants** (`GOALKEEPER`, `RIGHT_BACK`, …), confirmed — mirroring `Gender`'s `MALE`/`FEMALE` exactly. The 10 Spanish names from spec R1 are UI-only localized `stringResource` labels (`values`/`values-es` = brand/fallback Spanish, `values-en` = English), never the wire/storage value. This was the single open risk from the first planning pass; it is now resolved and every task below uses the English constants.

### Collection type and mutation-endpoint design (investigated, not assumed)

I looked for an existing precedent for "bounded, multi-value `User` field" before picking a collection type or endpoint shape, per your instruction. Two exist in `stg-api`, and they agree with each other:

1. **`User.teams: MutableList<TeamInfo>`**, capped at `MAX_TEAMS = 5`. Mutated by two *separate, single-item* operations: `CreateTeamService`/offer-accept *add* one team (`user.teams.add(...)` after `if (user.teams.size >= MAX_TEAMS) throw MaxTeamsReachedException()`), `LeaveTeamService` *removes* one team (`user.teams.removeIf { it.id == input.teamId }`). There is no "replace the whole team list" endpoint anywhere.
2. **`User.authProviders: MutableSet<AuthProvider>`** (unbounded, but structurally the closer match — a `Set` of an enum-backed VO with no cross-entity cascade, exactly like `Position` will be). Mutated the same way: `LinkEmailAccountService`/`SignInWithProviderService` call `user.authProviders.add(input.provider)` — one element at a time, never a full-set replace.

Both precedents independently converge on **add-one / remove-one**, never full-collection-replace. I am following that convention rather than inventing a third pattern: `User.positions: MutableSet<Position> = mutableSetOf()` (structurally == `authProviders`, capped like `teams`), with two endpoints, `PUT /user/add-position` and `DELETE /user/remove-position` (verb/HTTP-method pairing mirrors the existing `DELETE /team/leave-team` vs. additive `PUT` mutations elsewhere in `UserRoutes.kt`). This also directly satisfies the coordinator's note that "removing the last element naturally reaches the zero-selected state via whatever set-positions write endpoint you design" — with add/remove, that fall-through is automatic and requires no special-casing.

The cap constant (`MAX_SELECTED = 3`) lives once, on `Position`'s own companion object — **not** duplicated into the calling service the way `MAX_TEAMS = 5` currently is (duplicated across `User.kt` — dead/unused — and `CreateTeamService.kt`, with `SendOfferService.kt` hardcoding a bare `5`). That existing duplication is pre-existing tech debt, out of scope to fix here, but not worth replicating in new code.

### Domain Impact

- **`stg-api` — new:** `core/user/vo/Position.kt` (10-value enum + `MAX_SELECTED = 3` + `InvalidPositionException`/`ErrorCode.VALIDATION_INVALID_POSITION`, shape of `Gender.kt`), `app/user/AddPositionService.kt`, `app/user/RemovePositionService.kt`.
- **`stg-api` — extended:** `core/user/User.kt` (`positions: MutableSet<Position> = mutableSetOf()`, class-body-initialized like `teams`, **not** a constructor param — avoids touching every existing `User(...)` call site, matching how `teams` itself was introduced), `infra/user/mongo/UserDocument.kt` (`positions: List<String> = emptyList()`, mirrors the existing `authProviders: List<String>` persistence shape exactly), `ui/user/web/UserDtos.kt` + `UserRoutes.kt` (`GET /user` returns the full set; two new routes), `ui/shared/web/RoutingPlugin.kt` (DI wiring), `app/shared/UserExceptions.kt` (new `MaxPositionsReachedException` — landing in this file, not a new per-entity file, because this is where the actually-wired `MaxTeamsReachedException`/`UserNotFoundException`/etc. live; `core/user/exception/` has a parallel, evidently-unused `MaxTeamsReachedException` that no route or service actually imports — confirmed by grep before choosing).
- **`GameMode` is untouched.** The prior plan's cross-entity-import risk (`core/user` importing `core/match/vo/GameMode`) no longer applies — nothing in this feature references `GameMode` anymore.
- **`stg-app` — new:** `core/user/PositionOption.kt` (unchanged from the first pass — still 10 entries with proper `StringResource` labels, still fixes `GenderOption`'s hardcoded-label gap), `app/user/AddPositionService.kt`, `app/user/RemovePositionService.kt`.
- **`stg-app` — extended:** `core/user/UserProfile.kt` (`positions: Set<String> = emptySet()`), `app/user/port/UserRepository.kt` + `infra/user/web/UserWebRepository.kt` (`addPosition()`/`removePosition()` + `GetUserResponse.positions`), `ui/user/screen/EditProfileScreen.kt` (new position section: a wrapping grid of `PositionOption` chips, **multi-select** — toggling an already-selected chip removes it, toggling an unselected one adds it; no format selector anymore since there is no format dimension), `ui/user/screen/ProfileScreen.kt` + `ui/shared/screen/MainScreen.kt` (DI plumbing), 3 `composeResources/values*/strings.xml` files (10 position keys + 1 section-heading key × 3 locale files — no `common_label_format` key needed anymore, since format dropped out of this feature entirely).

### Affected Repos

| Repo | Branch (central: `stg/13-player-positions`, `Arzov/arz-org`, `main`→`main`) | Base → Target | Changes |
|---|---|---|---|
| `Arzov/arz-org` (central) | `stg/13-player-positions` | `main` → `main` | Carries `spec.md`, `plan.md`, `tasks.md` (approved central versioned artifact — no empty coordination commit needed) |
| `stg-api` | `feat/stg-13-player-positions` | `dev` → `dev` | `Position` VO, `User`/`UserDocument` extension, `Add`/`RemovePositionService`, routes, DI, tests |
| `stg-app` | `feat/stg-13-player-positions` | `dev` → `dev` | `PositionOption`, `UserProfile`/`UserRepository`/`UserWebRepository` extension, `Add`/`RemovePositionService`, `EditProfileScreen` UI, i18n strings, tests |

Cross-repository code work: two non-closing child PRs (`stg-api`, `stg-app`, both referencing `Arzov/arz-org#13`) plus the central coordinator PR (`work:final`, closing reference), unchanged from the first pass.

### Validation Level

**`V3`** — unchanged: full verification, per spec AC6 and the Issue's own evidence requirement.

- `stg-api`: `./gradlew test`.
- `stg-app`: `./gradlew :composeApp:testDebugUnitTest`.
- Neither repo has coverage tooling (`jacoco`/`kover`) configured — see Risks (carried over from the first pass, still true).

## Risks

1. ~~Wire-value naming assumption~~ — **resolved.** English ASCII enum constants, human-confirmed. No task depends on an open question here anymore.
2. **No coverage tooling in either repo** (carried over, unchanged). The Issue's `≥95%` bar can't be automatically measured; evidence will be a manual acceptance-criterion → test mapping.
3. **Issue `#13`'s body is now more stale, not less.** It still describes "each supported format has a...taxonomy" (per-format model) — the *first* planning pass already flagged this as needing an update for the fixed-taxonomy R1 change; this second spec revision (dropping the format dimension entirely, capping at 3, unordered set) makes the gap bigger. The Issue's planning record — outcome text, acceptance-criteria bullets, and the `V3`/coverage evidence line — all need rewriting to match this spec before `state:ready`. Not done in this pass (investigate-and-plan only, no GitHub mutation).
4. **No clear/unset endpoint — confirmed unnecessary, not a gap.** Removing the last element via `RemovePositionService` naturally reaches the zero-selected state. This resolves the first pass's Risk 4; no action needed.
5. **`EditProfileScreen` UI scope** (carried over, adjusted): the position section is still scoped to that one existing screen, now a single multi-select chip grid (no format tabs — that whole sub-UI from the first pass is dropped). Still Out of Scope: surfacing position anywhere else (roster, match composition).
6. ~~Cross-entity `GameMode` import~~ — **moot.** `GameMode` is not referenced anywhere in this feature anymore; the risk doesn't exist in the new design.
7. **New risk: optimistic multi-select UI vs. server-side cap rejection.** Because add/remove are two independent network calls (not a single atomic "set replace"), a double-tap or slow network could race two `add-position` calls past the client-side count check. The server-side cap check in `AddPositionService` is the actual enforcement point (AC3) — the FE's disabling of the 4th chip is UX-only, not the correctness boundary. Flagging so this isn't mistaken for a client-side-only guarantee; the BE test (`AddPositionServiceTest`) is the authoritative R3/AC3 evidence, not the FE test.

## Open Questions for Human Sign-off

- None blocking dispatch — the prior pass's Risk 1 (wire-value naming) is resolved by your message, and Risk 4 (clear endpoint) is resolved by your confirmation that add/remove naturally covers it.
- Still flagging, non-blocking: Issue `#13`'s planning record needs a rewrite to match this spec before it can reach `state:ready` (Risk 3) — recommend doing this as the first step once you approve this plan for dispatch.
