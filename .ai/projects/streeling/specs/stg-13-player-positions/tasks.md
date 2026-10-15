# Tasks — Player positions (5v5, 7v7, 11v11)

Slug: `stg-13-player-positions` · Central: `Arzov/arz-org#13` · Validation level: **V3** (all tasks)

> Rewritten after the 2026-07-23 spec update: position is a format-independent, unordered, capped-at-3 `Set<Position>` — no `GameMode`, no map, no per-format anything. Wire values are English ASCII enum constants (human-confirmed). See plan.md for the collection-type/endpoint-design investigation (`teams`/`authProviders` precedent → add-one/remove-one, never full-set-replace).

Legend: `[BE]` = repo `stg-api`, branch `feat/stg-13-player-positions` (base/target `dev`); `[FE]` = repo `stg-app`, branch `feat/stg-13-player-positions` (base/target `dev`). Paths are relative to each repo's root.

## BE — `stg-api`

### T1 — CREATE `src/main/kotlin/com/arzov/streeling/core/user/vo/Position.kt`
New enum, shape of `Gender.kt`: `InvalidPositionException(message) : IllegalArgumentException(message), CodedException` with `code = ErrorCode.VALIDATION_INVALID_POSITION`; `enum class Position(private val value: String)` with the 10 entries below (`from(value)` companion factory, `toString()`, `operator fun invoke()`); companion also holds `const val MAX_SELECTED = 3` — the single source of truth for the cap (deliberately not duplicated per-caller the way `MAX_TEAMS` currently is — see plan.md).

| Constant | `value` | R1 Spanish name (FE display only) |
|---|---|---|
| `GOALKEEPER` | `"GOALKEEPER"` | Portero |
| `RIGHT_BACK` | `"RIGHT_BACK"` | Lateral Derecho |
| `LEFT_BACK` | `"LEFT_BACK"` | Lateral Izquierdo |
| `CENTER_BACK` | `"CENTER_BACK"` | Defensor Central |
| `DEFENSIVE_MIDFIELDER` | `"DEFENSIVE_MIDFIELDER"` | Mediocentro Defensivo |
| `MIDFIELDER` | `"MIDFIELDER"` | Mediocentro |
| `ATTACKING_MIDFIELDER` | `"ATTACKING_MIDFIELDER"` | Mediapunta |
| `RIGHT_WINGER` | `"RIGHT_WINGER"` | Extremo Derecho |
| `LEFT_WINGER` | `"LEFT_WINGER"` | Extremo Izquierdo |
| `CENTER_FORWARD` | `"CENTER_FORWARD"` | Delantero Centro |

Depends on: none. Wire-value naming confirmed — no longer pending sign-off.

### T2 — MODIFY `src/main/kotlin/com/arzov/streeling/core/shared/dto/ErrorCode.kt`
Add `VALIDATION_INVALID_POSITION` to the `// ─── Validation ───` block (after `VALIDATION_INVALID_GENDER`), and `USER_MAX_POSITIONS_REACHED` to the `// ─── User ───` block (after `USER_MAX_TEAMS_REACHED`).
Depends on: none (T1/T3 reference these constants — land together).

### T3 — MODIFY `src/main/kotlin/com/arzov/streeling/app/shared/UserExceptions.kt`
Add `class MaxPositionsReachedException : DomainException(ErrorCode.USER_MAX_POSITIONS_REACHED, "Max positions reached")`, next to the existing `MaxTeamsReachedException` in this file. This file (not `core/user/exception/`) is where the actually-wired user exceptions live — confirmed by grep: every route/service that catches a `User*Exception` imports from `app.shared`, not `core.user.exception` (whose `MaxTeamsReachedException` is dead code, unreferenced by any caller).
Depends on: T2.

### T4 — MODIFY `src/main/kotlin/com/arzov/streeling/core/user/User.kt`
Add `import com.arzov.streeling.core.user.vo.Position`. Add a new mutable-collection field alongside `teams`: `val positions: MutableSet<Position> = mutableSetOf()`. No constructor-arg change — initialized in the class body, exactly like `teams`, so no existing `User(...)` call site (tests, `RegisterUserService`, `SignInWithProviderService`, …) needs to change.
Depends on: T1.

### T5 — MODIFY `src/main/kotlin/com/arzov/streeling/infra/user/mongo/UserDocument.kt`
Add `val positions: List<String> = emptyList()` to `UserDocument` — mirrors the existing `authProviders: List<String>` persistence shape exactly, and is the R4 migration mechanism (additive default; a legacy document with no `positions` key decodes to `emptyList()`, never a guessed value). In `fromDomain`, add `positions = user.positions.map { it() }`. In `toDomain`, add `user.positions.addAll(positions.map { Position.from(it) })` after constructing `user` (mirrors `user.teams.addAll(teams.map { it.toDomain() })`). Import `com.arzov.streeling.core.user.vo.Position`.
Depends on: T1, T4.

### T6 — CREATE `src/main/kotlin/com/arzov/streeling/app/user/AddPositionService.kt`
Mirrors `CreateTeamService`'s cap-check shape: constructor `(private val users: UserRepository)`; `data class Input(val userId: Id, val position: Position)`; `suspend fun execute(input: Input)` — `findById` (throw `UserNotFoundException` if null); if `input.position !in user.positions && user.positions.size >= Position.MAX_SELECTED` throw `MaxPositionsReachedException()` (R3/AC3: the 4th distinct position is rejected, not truncated — re-adding an already-selected position is a harmless idempotent no-op, matching `Set.add` semantics); `user.positions.add(input.position)`; `users.update(user)`.
Depends on: T1, T3, T4.

### T7 — CREATE `src/main/kotlin/com/arzov/streeling/app/user/RemovePositionService.kt`
Mirrors `LeaveTeamService`'s shape (simplified — no cascade): constructor `(private val users: UserRepository)`; `data class Input(val userId: Id, val position: Position)`; `suspend fun execute(input: Input)` — `findById` (throw `UserNotFoundException` if null), `user.positions.remove(input.position)`, `users.update(user)`. Removing the only remaining position naturally reaches the zero-selected state (R3) — no separate clear/unset endpoint needed.
Depends on: T1, T4.

### T8 — MODIFY `src/main/kotlin/com/arzov/streeling/ui/user/web/UserDtos.kt`
Add `positions: Set<String> = emptySet()` to `GetUserResponse` (R3: full read of the user's selected positions). Add `AddPositionRequest(val position: String)` with `fun toDomain(userId: Id) = AddPositionService.Input(userId, Position.from(position))` (throws `InvalidPositionException` on bad input — never a silent default, per R4's invariant) and `RemovePositionRequest(val position: String)` with the equivalent `toDomain(userId)`. Add `AddPositionResponse(val message: String = "Position added successfully.")` and `RemovePositionResponse(val message: String = "Position removed successfully.")`.
Depends on: T1, T6, T7.

### T9 — MODIFY `src/main/kotlin/com/arzov/streeling/ui/user/web/UserRoutes.kt`
1. In the existing `get { ... }` handler (`GET /user`), add `positions = user.positions.map { it() }.toSet()` to the `GetUserResponse(...)` call.
2. Add `put("/add-position") { ... }` inside `route("/user") { ... }`: receive `AddPositionRequest`, resolve `userId` from the JWT principal exactly like `/update-user` does, call `addPositionService.execute(req.toDomain(Id.fromString(userId)))`, respond `200 OK` with `AddPositionResponse()`. Catch `UserNotFoundException` → `404`; `MaxPositionsReachedException` → `400` (mirrors `TeamRoutes`' `MaxTeamsReachedException` → `BadRequest`, not `OfferRoutes`' inconsistent `Conflict` — picking one existing precedent deliberately, not replicating the split); `InvalidPositionException` → `400` with `ErrorResponse(e.message, e.code)`.
3. Add `delete("/remove-position") { ... }`: receive `RemovePositionRequest` (a body on `DELETE` — precedented by `delete("/leave-team")`'s `LeaveTeamRequest`), same `userId` resolution, call `removePositionService.execute(...)`, respond `200 OK` with `RemovePositionResponse()`. Catch `UserNotFoundException` → `404`; `InvalidPositionException` → `400`.
4. Add `addPositionService: AddPositionService` and `removePositionService: RemovePositionService` to the `fun Route.userRoutes(...)` parameter list.
Depends on: T6, T7, T8.

### T10 — MODIFY `src/main/kotlin/com/arzov/streeling/ui/shared/web/RoutingPlugin.kt`
Add `import com.arzov.streeling.app.user.AddPositionService` and `import com.arzov.streeling.app.user.RemovePositionService`. Instantiate `val addPositionService = AddPositionService(userRepo)` and `val removePositionService = RemovePositionService(userRepo)` next to `updateUserService`. Pass both into the `userRoutes(...)` call.
Depends on: T6, T7, T9.

### T11 — CREATE `src/test/kotlin/com/arzov/streeling/core/user/vo/PositionTest.kt`
R1/R5 coverage: all 10 `Position.entries` round-trip through `Position.from(it.toString())`; `Position.from("INVALID")` throws `InvalidPositionException` with `code == ErrorCode.VALIDATION_INVALID_POSITION`; `Position.MAX_SELECTED == 3`.
Depends on: T1, T2.

### T12 — CREATE `src/test/kotlin/com/arzov/streeling/app/user/AddPositionServiceTest.kt`
R2/R3/R5 coverage, structured like `UpdateUserServiceTest.kt` (fake `UserRepository`): (a) adding 3 distinct positions succeeds and `user.positions` holds exactly those 3, in any order (asserted via set equality, not list/index — R2's "unordered, no priority"); (b) adding a 4th *distinct* position throws `MaxPositionsReachedException` and leaves the existing 3 unchanged (no partial mutation) — the AC3 "rejected, not silently truncated" assertion; (c) re-adding an already-selected position (at the 3-position cap) succeeds as a no-op, not a `MaxPositionsReachedException` (confirms the cap check is about distinct new elements, not call count); (d) `UserNotFoundException` path (no repository `update` call made).
Depends on: T6.

### T13 — CREATE `src/test/kotlin/com/arzov/streeling/app/user/RemovePositionServiceTest.kt`
R3/R5 coverage: removing a user's only selected position leaves `user.positions.isEmpty()` (the zero-selected state, reached without any dedicated "clear" code path); removing a position the user never had is a no-op (no exception); `UserNotFoundException` path.
Depends on: T7.

### T14 — CREATE `src/test/kotlin/com/arzov/streeling/infra/user/mongo/UserDocumentPositionsTest.kt`
R4/AC4 coverage — the migration invariant check: decode a `UserDocument`-shaped object with no `positions` key present → assert `.positions == emptyList<String>()` and `.toDomain().positions.isEmpty()` (never a guessed/fabricated entry). Also assert a populated `positions` list round-trips through `fromDomain`/`toDomain` unchanged, order-independent (`Set` semantics).
Depends on: T1, T5.

## FE — `stg-app`

### T15 — MODIFY `composeApp/src/commonMain/composeResources/values/strings.xml`
Add 10 new `common_position_*` keys (Spanish — this file is the brand-language fallback): `common_position_goalkeeper` = "Portero", `common_position_right_back` = "Lateral Derecho", `common_position_left_back` = "Lateral Izquierdo", `common_position_center_back` = "Defensor Central", `common_position_defensive_midfielder` = "Mediocentro Defensivo", `common_position_midfielder` = "Mediocentro", `common_position_attacking_midfielder` = "Mediapunta", `common_position_right_winger` = "Extremo Derecho", `common_position_left_winger` = "Extremo Izquierdo", `common_position_center_forward` = "Delantero Centro". Also add `common_label_position` = "Posiciones" (section heading, mirrors `register_label_gender`) and `common_helper_max_positions` = "Máximo 3 posiciones" (helper/error text shown when a 4th chip is rejected). No format-related key — format dropped out of this feature entirely.
Depends on: none.

### T16 — MODIFY `composeApp/src/commonMain/composeResources/values-es/strings.xml`
Identical 12 keys/values as T15 (explicit Spanish qualifier duplicates the fallback, per existing convention — `register_label_gender` is duplicated the same way).
Depends on: none.

### T17 — MODIFY `composeApp/src/commonMain/composeResources/values-en/strings.xml`
Same 12 keys, English translations: `common_position_goalkeeper` = "Goalkeeper", `common_position_right_back` = "Right-back", `common_position_left_back` = "Left-back", `common_position_center_back` = "Center-back", `common_position_defensive_midfielder` = "Defensive midfielder", `common_position_midfielder` = "Midfielder", `common_position_attacking_midfielder` = "Attacking midfielder", `common_position_right_winger` = "Right winger", `common_position_left_winger` = "Left winger", `common_position_center_forward` = "Center-forward", `common_label_position` = "Positions", `common_helper_max_positions` = "Maximum 3 positions".
Depends on: none.

### T18 — CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/user/PositionOption.kt`
`enum class PositionOption(val apiValue: String, val labelRes: StringResource)` — 10 entries, `apiValue` matching BE T1's wire values exactly (`GOALKEEPER`, `RIGHT_BACK`, …), `labelRes` pointing at the `Res.string.common_position_*` keys from T15–T17. Unlike `GenderOption.kt` (hardcoded English `label: String`), this uses a real `StringResource` resolved via `stringResource(...)` at render time — matches the i18n convention the spec asked to mirror, without perpetuating `GenderOption`'s existing gap.
Depends on: T15, T16, T17 (needs the generated `Res.string.*` symbols to exist).

### T19 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/user/UserProfile.kt`
Add `val positions: Set<String> = emptySet()` — the FE domain model's full read of the user's selected positions (R3).
Depends on: none.

### T20 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/user/port/UserRepository.kt`
Add `suspend fun addPosition(token: String, position: String): Result<Unit>` and `suspend fun removePosition(token: String, position: String): Result<Unit>` to the `UserRepository` interface, grouped with the other "----- User profile -----" methods.
Depends on: none.

### T21 — CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/user/AddPositionService.kt`
Mirrors `UpdateUserService.kt`'s FE shape: constructor `(private val userRepo: UserRepository)`; `data class Input(val token: String, val position: String)`; `suspend fun execute(input: Input)` calling `userRepo.addPosition(input.token, input.position).getOrThrow()`.
Depends on: T20.

### T22 — CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/user/RemovePositionService.kt`
Same shape as T21: `suspend fun execute(input: Input)` calling `userRepo.removePosition(input.token, input.position).getOrThrow()`.
Depends on: T20.

### T23 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/user/web/UserWebRepository.kt`
1. Add `positions: Set<String> = emptySet()` to the private `GetUserResponse` DTO and map it into `UserProfile(...)` inside `getUser()`.
2. Add private `@Serializable` DTOs `AddPositionRequest(val position: String)` and `RemovePositionRequest(val position: String)`.
3. Implement `override suspend fun addPosition(token: String, position: String): Result<Unit> = runCatching { ... }` — `PUT /user/add-position`, `bearerAuth(token)`, JSON body `AddPositionRequest(position)`, throw `NetworkException(errorMessage(response))` on non-`200` (a `400` from the server's cap rejection surfaces as this exception — the FE catches it as a normal API error, see T26).
4. Implement `override suspend fun removePosition(token: String, position: String): Result<Unit> = runCatching { ... }` — `httpClient.client.delete("/user/remove-position") { ... setBody(RemovePositionRequest(position)) }`, same error handling.
Depends on: T20.

### T24 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/shared/screen/MainScreen.kt`
Add `val addPositionService = remember(userRepo) { AddPositionService(userRepo) }` and `val removePositionService = remember(userRepo) { RemovePositionService(userRepo) }` next to `updateUserService`. Pass both into the existing `ProfileScreen(...)` call.
Depends on: T21, T22.

### T25 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/user/screen/ProfileScreen.kt`
Add `addPositionService: AddPositionService` and `removePositionService: RemovePositionService` to `ProfileScreen`'s parameter list; forward both into the `EditProfileScreen(...)` call inside the `ProfileDestination.EditProfile` branch.
Depends on: T24.

### T26 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/user/screen/EditProfileScreen.kt`
Add a new "Position" section below the existing gender chip row: (a) `addPositionService: AddPositionService`, `removePositionService: RemovePositionService`, and `positions: Set<String>` params (current profile's selected positions, from `UserProfile.positions`); (b) section heading `stringResource(Res.string.common_label_position)`; (c) a wrapping grid of `PositionOption.entries` as `StgOptionChip`s, **multi-select** — a chip's `selected` state is `option.apiValue in selectedPositions` (local `var selectedPositions by remember { mutableStateOf(positions) }`); (d) tapping a chip toggles it: if already selected, call `removePositionService.execute(...)` in `scope.launch { }` and remove locally on success; if not selected, call `addPositionService.execute(...)` and add locally on success — each call has its own loading/error handling (`StgApiError` + `ErrorCodeTranslator`, same pattern as the rest of the screen), and a failed call (e.g. the server's `400 USER_MAX_POSITIONS_REACHED` on a 4th distinct pick) leaves local `selectedPositions` unchanged (no optimistic-update rollback needed since the local state is only updated *after* a successful response) — this is what makes AC3's "rejected, not silently truncated" visible to the user, via the existing error-banner pattern, rather than a client-only chip-disable. No format tabs — that whole sub-UI from the per-format design is dropped.
Depends on: T18, T19, T21, T22, T25.

### T27 — CREATE `composeApp/src/commonTest/kotlin/com/arzov/streeling/core/user/PositionOptionTest.kt`
R1/R5 coverage: assert `PositionOption.entries.size == 10`; assert every `apiValue` is unique and matches the BE T1 wire-value table exactly (hardcoded expected list in the test, so a future accidental rename on either side breaks a test instead of silently drifting).
Depends on: T18.

### T28 — CREATE `composeApp/src/commonTest/kotlin/com/arzov/streeling/app/user/AddPositionServiceTest.kt`
R2/R5 coverage, structured like `DeleteAccountServiceTest.kt` (fake `UserRepository`): `execute()` calls `userRepo.addPosition(token, position)` with the exact input values and propagates a repository failure via `getOrThrow()` (the cap-rejection path — mirrors `UpdateUserService`'s error-propagation contract; the cap enforcement itself is a BE concern, this test only proves the FE service is a thin, faithful pass-through).
Depends on: T21.

### T29 — CREATE `composeApp/src/commonTest/kotlin/com/arzov/streeling/app/user/RemovePositionServiceTest.kt`
Same shape as T28 for `removePosition(token, position)`.
Depends on: T22.

## Summary

| # | Repo | Kind | Path |
|---|---|---|---|
| T1 | BE | CREATE | `core/user/vo/Position.kt` |
| T2 | BE | MODIFY | `core/shared/dto/ErrorCode.kt` |
| T3 | BE | MODIFY | `app/shared/UserExceptions.kt` |
| T4 | BE | MODIFY | `core/user/User.kt` |
| T5 | BE | MODIFY | `infra/user/mongo/UserDocument.kt` |
| T6 | BE | CREATE | `app/user/AddPositionService.kt` |
| T7 | BE | CREATE | `app/user/RemovePositionService.kt` |
| T8 | BE | MODIFY | `ui/user/web/UserDtos.kt` |
| T9 | BE | MODIFY | `ui/user/web/UserRoutes.kt` |
| T10 | BE | MODIFY | `ui/shared/web/RoutingPlugin.kt` |
| T11 | BE | CREATE | `src/test/.../core/user/vo/PositionTest.kt` |
| T12 | BE | CREATE | `src/test/.../app/user/AddPositionServiceTest.kt` |
| T13 | BE | CREATE | `src/test/.../app/user/RemovePositionServiceTest.kt` |
| T14 | BE | CREATE | `src/test/.../infra/user/mongo/UserDocumentPositionsTest.kt` |
| T15 | FE | MODIFY | `composeResources/values/strings.xml` |
| T16 | FE | MODIFY | `composeResources/values-es/strings.xml` |
| T17 | FE | MODIFY | `composeResources/values-en/strings.xml` |
| T18 | FE | CREATE | `core/user/PositionOption.kt` |
| T19 | FE | MODIFY | `core/user/UserProfile.kt` |
| T20 | FE | MODIFY | `app/user/port/UserRepository.kt` |
| T21 | FE | CREATE | `app/user/AddPositionService.kt` |
| T22 | FE | CREATE | `app/user/RemovePositionService.kt` |
| T23 | FE | MODIFY | `infra/user/web/UserWebRepository.kt` |
| T24 | FE | MODIFY | `ui/shared/screen/MainScreen.kt` |
| T25 | FE | MODIFY | `ui/user/screen/ProfileScreen.kt` |
| T26 | FE | MODIFY | `ui/user/screen/EditProfileScreen.kt` |
| T27 | FE | CREATE | `commonTest/.../core/user/PositionOptionTest.kt` |
| T28 | FE | CREATE | `commonTest/.../app/user/AddPositionServiceTest.kt` |
| T29 | FE | CREATE | `commonTest/.../app/user/RemovePositionServiceTest.kt` |

29 tasks (14 BE, 15 FE). No `DELETE`-kind tasks — this is purely additive, matching R4. (The `DELETE` *HTTP method* on `/user/remove-position`, T9/T23, is unrelated — it removes one set element per request, not a file/feature.)
