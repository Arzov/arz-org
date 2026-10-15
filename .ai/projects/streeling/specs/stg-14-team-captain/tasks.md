# Tasks — Single team captain role

Slug: `stg-14-team-captain` · Central: `Arzov/arz-org#14` · Validation level: **V3** (all tasks)

> See plan.md for the structural investigation (`Team.captainId: Id` single field, chosen over a per-member flag) and the array-index-as-join-order tiebreak shared by R5/R7 — none of that is repeated here. **Human decision (2026-07-27, reverses this plan's original recommendation): the migration gap is handled by a tolerant read-time fallback inside `toDomain()`, not a hard throw.** `toDomain()` and the one-off migration service (`BackfillCaptainService`) call the same shared `TeamDocument.resolveCaptainId(members)` helper — one implementation of the R5/R7 resolution rule, not two.

Legend: `[BE]` = repo `stg-api`, branch `feat/stg-14-team-captain` (base/target `dev`); `[FE]` = repo `stg-app`, branch `feat/stg-14-team-captain` (base/target `dev`). Paths are relative to each repo's root.

## BE — `stg-api`

### T1 — MODIFY `src/main/kotlin/com/arzov/streeling/core/shared/dto/ErrorCode.kt`
Add `TEAM_CAPTAIN_TRANSFER_INVALID_TARGET` to the `// ─── Team ───` block (after `TEAM_NAME_REQUIRED`) — R4: transfer target must be an existing member of the same team.
Depends on: none.

### T2 — REMOVED
No longer needed. The original design proposed a `TeamMissingCaptainException` thrown by `toDomain()` on a null `captainId` (hard pre-deploy migration gate). Human decision (2026-07-27) reverses this: `toDomain()` resolves a captain at read time instead of throwing (see T4) — no exception type needed for this path.

### T3 — MODIFY `src/main/kotlin/com/arzov/streeling/core/team/Team.kt`
Add `captainId: Id` as a required constructor parameter (no default — every construction site must supply it explicitly, matching R3's "auto-assigned at creation" and making a forgotten captain a compile error, not a runtime gap). Add `fun isCaptain(userId: Id): Boolean = captainId == userId`. Add `fun isCaptainOrAdmin(userId: Id): Boolean = isCaptain(userId) || members.find { it.id == userId }?.role() == "ADMIN"` (R4's transfer-authorization boundary, reusable). No change to `MemberInfo` — captaincy is not a per-member field (plan.md's structural decision).
Depends on: none.

### T4 — MODIFY `src/main/kotlin/com/arzov/streeling/infra/team/mongo/TeamDocument.kt`
Add `val captainId: String? = null` (nullable at rest — legacy documents predating this feature decode fine, per plan.md). Add a companion-object function `fun resolveCaptainId(members: List<MemberInfoDocument>): String` — pure, deterministic-or-random per R5/R7: the earliest-joined admin (lowest surviving index in `members` with `role == "ADMIN"`) if any admin exists, else `members.random().id`. This is the **single shared implementation** T9's migration service also calls — do not duplicate this logic there. In `fromDomain`, add `captainId = team.captainId()`. In `toDomain()`, replace the direct `Team(...)` construction: resolve `val resolvedCaptainId = captainId ?: resolveCaptainId(members)`, pass `captainId = Id.fromString(resolvedCaptainId)` into the `Team(...)` constructor call (T3) — **never throws**; a document with no `captainId` decodes to a valid `Team` via this fallback (human decision, 2026-07-27, reversing the original throw-based design).
Depends on: T3.

### T5 — MODIFY `src/main/kotlin/com/arzov/streeling/app/team/CreateTeamService.kt`
Pass `captainId = user.id` into the `Team(...)` constructor call (R3 — creator is captain from the start; the same `user.id` already used for the sole initial `MemberInfo`).
Depends on: T3.

### T6 — MODIFY `src/main/kotlin/com/arzov/streeling/app/team/DropMemberService.kt`
After locating the departing member and before persisting, add the captain auto-promotion block (mirrors the existing `wasAdmin`/`hasAnyAdmin` self-heal already in `LeaveTeamService`, applied here for the first time on this service): if `team.captainId == input.userId` (the dropped member was captain), resolve a replacement — the team's admin with the earliest-joined tiebreak (lowest surviving index in `team.members`) if any admin remains among the *post-removal* member list, else `team.members.random()` among the post-removal list (R5) — and reassign `team.captainId` before `teams.update(team)`. If the dropped member wasn't captain, no change.
Depends on: T3.

### T7 — MODIFY `src/main/kotlin/com/arzov/streeling/app/team/LeaveTeamService.kt`
Same captain auto-promotion block as T6, placed alongside the existing `wasAdmin`/`hasAnyAdmin` admin self-heal block (same method, same post-removal member list, same tiebreak rule) — before the `team.members.isEmpty()` early-return (R8: the all-members-left cascade deletes the team regardless of `captainId`, no special handling needed there) and before the final `teams.update(team)` on the non-empty path.
Depends on: T3, T6 (shares the tiebreak helper — land together or extract a small shared private function to avoid duplicating the resolution logic across both services).

### T8 — CREATE `src/main/kotlin/com/arzov/streeling/app/team/TransferCaptainService.kt`
New service, shape of `SetRoleService`: constructor `(private val teams: TeamRepository, private val teamMembers: TeamMemberWriteRepository)` — wait, no `TeamMember` sync needed (plan.md: `team_members` collection never reads captaincy), so constructor is just `(private val teams: TeamRepository)`. `data class Input(val callerId: Id, val teamId: Id, val newCaptainId: Id)`. `suspend fun execute(input: Input)`: `teams.findById(input.teamId) ?: throw TeamNotFoundException()`; `if (!team.isCaptainOrAdmin(input.callerId)) throw NotAuthorizedException()` (R4: current captain OR any admin); `if (team.members.none { it.id == input.newCaptainId }) throw NotAuthorizedException("Transfer target must be an existing team member")` (R4: targets an existing member); `team.captainId = input.newCaptainId`; `teams.update(team)` — single-field reassignment, atomic by construction (no intermediate zero/two-captain state possible).
Depends on: T3.

### T9 — CREATE `src/main/kotlin/com/arzov/streeling/app/team/BackfillCaptainService.kt`
R7 one-off migration. No longer a mandatory pre-deploy gate (human decision, 2026-07-27) — its job is to converge every existing team to a **stable, persisted** `captainId`, closing the residual read-time-fallback-flicker gap plan.md's Risks section describes, on its own schedule rather than blocking deploy. Operates at the **document** level directly (never through `Team.toDomain()`). Needs a new `TeamRepository` method exposed for this purpose: `findDocumentsMissingCaptain(): List<TeamDocument>` (or equivalent raw-document query) and `setCaptainId(teamId: Id, captainId: Id)` (targeted single-field update, not a full `Team.update()` round-trip through the domain layer). For each document missing `captainId`: resolve via **the exact same `TeamDocument.resolveCaptainId(members)` companion function T4 added** — do not reimplement the tiebreak/random-fallback logic here. Write back via the targeted update. `suspend fun execute(): BackfillResult` returning counts (teams scanned, teams updated) for the operational receipt. Exposed via a one-off invocation path (a maintenance route gated the same way other admin-only operations are, or a standalone runnable — CEO/human to confirm invocation mechanism at dispatch time; not a permanently-mounted user-facing endpoint).
Depends on: T3, T4.

### T10 — MODIFY `src/main/kotlin/com/arzov/streeling/core/team/port/TeamRepository.kt`
Add the two methods T9 needs: `suspend fun findDocumentsMissingCaptain(): List<TeamDocument>` (or the equivalent minimal signature the chosen migration approach needs) and `suspend fun setCaptainId(teamId: Id, captainId: Id)`.
Depends on: none (interface-only; T9 depends on this instead).

### T11 — MODIFY `src/main/kotlin/com/arzov/streeling/infra/team/mongo/TeamRepositoryMongo.kt`
Implement T10's two new methods: `findDocumentsMissingCaptain()` — raw Mongo query `Filters.eq("captainId", null)` (or `Filters.exists("captainId", false)` combined, to also catch documents predating the field entirely) against the `TeamDocument` collection, no `toDomain()` call. `setCaptainId(teamId, captainId)` — a targeted `updateOne` setting only the `captainId` field, mirrors the existing `updateMemberAvatar`/`updateMemberPositions` targeted-update style already in this class.
Depends on: T4, T10.

### T12 — MODIFY `src/main/kotlin/com/arzov/streeling/ui/team/web/TeamDtos.kt`
Add `isCaptain: Boolean = false` to `MemberResponse` (computed at mapping time in `TeamRoutes.kt`, T13 — not stored on the domain `MemberInfo`). Add `captainId: String` to `TeamResponse` (top-level convenience field, mirrors `Team.captainId` directly). Add `TransferCaptainRequest(val teamId: String, val userId: String)`.
Depends on: none.

### T13 — MODIFY `src/main/kotlin/com/arzov/streeling/ui/team/web/TeamRoutes.kt`
1. Everywhere a `TeamResponse`/`MemberResponse` is built from a `Team` (the `GET /team/{id}` handler and any other team-read response), compute `isCaptain = member.id == team.captainId` per member and set `TeamResponse.captainId = team.captainId()`.
2. Add `put("/transfer-captain")`: receive `TransferCaptainRequest`, resolve `callerId` from the JWT principal exactly like `/set-role` does, call `transferCaptainService.execute(TransferCaptainService.Input(callerId, Id.fromString(req.teamId), Id.fromString(req.userId)))`, respond `200 OK`. Catch `TeamNotFoundException` → `404`; `NotAuthorizedException` → `403` (mirrors `/set-role`'s existing catch shape).
3. Add `transferCaptainService: TransferCaptainService` to the `fun Route.teamRoutes(...)` parameter list.
Depends on: T8, T12.

### T14 — MODIFY `src/main/kotlin/com/arzov/streeling/ui/shared/web/RoutingPlugin.kt`
Add `import com.arzov.streeling.app.team.TransferCaptainService`. Instantiate `val transferCaptainService = TransferCaptainService(teamRepo)` next to `setRoleService`. Pass into the `teamRoutes(...)` call.
Depends on: T8, T13.

### T15 — CREATE `src/test/kotlin/com/arzov/streeling/core/team/TeamCaptainTest.kt`
R1/R2 coverage on the domain object directly: `isCaptain(userId)` true only for the current `captainId`; `isCaptainOrAdmin` true for the captain, true for any admin, false for a plain non-captain player; a member can be both captain and admin, or captain and a plain player (AC2 — construct both combinations, assert no cross-contamination with `role`).
Depends on: T3.

### T16 — CREATE `src/test/kotlin/com/arzov/streeling/app/team/CreateTeamServiceTest.kt` (confirmed absent — genuinely new file, not an extension)
AC3 coverage: creating a team assigns `team.captainId == creator's id`.
Depends on: T5.

### T17 — CREATE `src/test/kotlin/com/arzov/streeling/app/team/DropMemberServiceTest.kt` (confirmed absent — genuinely new file, not an extension)
AC5 coverage: dropping a non-captain member leaves `captainId` unchanged; dropping the captain with a remaining admin promotes that admin (single-admin case); dropping the captain with multiple remaining admins promotes the earliest-joined one (tiebreak, deterministic — assert against a fixed insertion order, not just "some admin"); dropping the captain with no remaining admin promotes a random remaining member (assert *some* valid member becomes captain, not a specific one, and the invariant — exactly one captain — holds).
Depends on: T6.

### T18 — CREATE `src/test/kotlin/com/arzov/streeling/app/team/LeaveTeamServiceTest.kt` (confirmed absent — genuinely new file, not an extension)
Same AC5 matrix as T17, applied to self-initiated departure; plus R8's cascade case (captain leaves as the last member — team deleted, no exception, no captain-resolution attempted).
Depends on: T7.

### T19 — CREATE `src/test/kotlin/com/arzov/streeling/app/team/TransferCaptainServiceTest.kt`
AC4 coverage: current captain can transfer to another existing member (atomic — before/after state has exactly one captain, never zero or two); an admin who is not captain can also transfer; a plain player who is neither captain nor admin is rejected (`NotAuthorizedException`); transferring to a non-member is rejected; `TeamNotFoundException` path.
Depends on: T8.

### T20 — CREATE `src/test/kotlin/com/arzov/streeling/app/team/BackfillCaptainServiceTest.kt`
AC6 coverage: a fixture set of legacy team documents with no `captainId` — one with a clear single admin (promoted, no tiebreak needed), one with multiple admins (earliest-joined tiebreak, deterministic assertion), one with no admin (random-among-members, assert *some* valid member, not a specific one), one already having a `captainId` (left untouched, not re-resolved — idempotency). Post-run invariant check: zero documents left with a null `captainId` across the fixture set.
Depends on: T9.

### T21 — CREATE `src/test/kotlin/com/arzov/streeling/infra/team/mongo/TeamDocumentCaptainTest.kt`
Migration-safety coverage (mirrors `#13`'s `UserDocumentPositionsTest.kt` pattern), updated for the tolerant-fallback design: decode a `TeamDocument`-shaped BSON object with no `captainId` key present → `toDomain()` **does not throw**, returns a valid `Team` whose `captainId` matches what `resolveCaptainId(members)` would independently compute for that same member list (assert equality against the helper's own output, not a hardcoded id, so the test stays correct if the fixture's admin changes). Also directly unit-test `resolveCaptainId` itself: earliest-joined-admin case (deterministic, assert the exact expected id, not just "some admin"), no-admin random-fallback case (assert *some* valid member id, not a specific one), single-member case. A document with a populated `captainId` round-trips through `fromDomain`/`toDomain` unchanged, `resolveCaptainId` never called in that path.
Depends on: T4.

## FE — `stg-app`

### T22 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/team/Team.kt`
Add `val captainId: String` (mirrors BE's `TeamResponse.captainId`).
Depends on: none.

### T23 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/core/team/TeamMember.kt`
Add `val isCaptain: Boolean = false` and `fun isCaptain() = isCaptain`, mirroring the existing `fun isAdmin() = role == "ADMIN"` shape exactly.
Depends on: none.

### T24 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/team/port/TeamRepository.kt`
Add `suspend fun transferCaptain(token: String, teamId: String, userId: String): Result<Unit>`, grouped alongside `setRole`.
Depends on: none.

### T25 — CREATE `composeApp/src/commonMain/kotlin/com/arzov/streeling/app/team/TransferCaptainService.kt`
Shape of `SetRoleService.kt` (FE): `class TransferCaptainService(private val teamRepo: TeamRepository) { data class Input(val token: String, val teamId: String, val userId: String); suspend fun execute(input: Input): Unit = teamRepo.transferCaptain(input.token, input.teamId, input.userId).getOrThrow() }`.
Depends on: T24.

### T26 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/infra/team/web/TeamWebRepository.kt`
1. Add `isCaptain: Boolean = false` to the private `MemberDto` and map it into `TeamMember(...)`.
2. Add `captainId: String` to the private team-response DTO and map it into `Team(...)`.
3. Add private `@Serializable data class TransferCaptainRequest(val teamId: String, val userId: String)`.
4. Implement `override suspend fun transferCaptain(...): Result<Unit> = runCatching { ... }` — `PUT /team/transfer-captain`, `bearerAuth(token)`, JSON body `TransferCaptainRequest(teamId, userId)`, `403` → `NotAuthorizedException`-equivalent FE exception (mirror whatever `setRole`'s `403` handling already does), else `NetworkException` on other non-`200`.
Depends on: T24.

### T27 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/shared/screen/MainScreen.kt`
Add `val transferCaptainService = remember(teamRepo) { TransferCaptainService(teamRepo) }` next to `setRoleService` (confirm exact existing DI wiring point for `SetRoleService` at implementation time — mirror it precisely). Pass into the relevant team-screen call(s).
Depends on: T25.

### T28 — MODIFY `composeApp/src/commonMain/kotlin/com/arzov/streeling/ui/team/screen/TeamProfileScreen.kt`
Minimal-required scope for this pass (plan.md Risk 4 — deeper UX is a follow-up round): (a) a captain indicator on the roster row for the member where `member.isCaptain()` is true (a small tag/badge, reusing `StgTag` — exact visual treatment is an implementation-time/fast-path decision, not blocking dispatch); (b) a working transfer-captain control reachable only when the current user passes the FE-side equivalent of `isCaptainOrAdmin` (current user's id `== team.captainId` or current user's own `isAdmin()`), calling `transferCaptainService.execute(...)` — the actual UI affordance (menu item, button placement) is an implementation-time decision.
Depends on: T23, T25, T27.

### T29 — CREATE `composeApp/src/commonTest/kotlin/com/arzov/streeling/app/team/TransferCaptainServiceTest.kt`
AC4 coverage, structured like the existing `SetRoleService`-equivalent FE test (fake `TeamRepository`): `execute()` calls `teamRepo.transferCaptain(token, teamId, userId)` with the exact input values and propagates a repository failure via `getOrThrow()` — thin pass-through proof, authorization/invariant enforcement is the BE's job (T19 covers it).
Depends on: T25.

## Summary

| # | Repo | Kind | Path |
|---|---|---|---|
| T1 | BE | MODIFY | `core/shared/dto/ErrorCode.kt` |
| T2 | BE | REMOVED | — (no `TeamMissingCaptainException`; tolerant fallback instead) |
| T3 | BE | MODIFY | `core/team/Team.kt` |
| T4 | BE | MODIFY | `infra/team/mongo/TeamDocument.kt` |
| T5 | BE | MODIFY | `app/team/CreateTeamService.kt` |
| T6 | BE | MODIFY | `app/team/DropMemberService.kt` |
| T7 | BE | MODIFY | `app/team/LeaveTeamService.kt` |
| T8 | BE | CREATE | `app/team/TransferCaptainService.kt` |
| T9 | BE | CREATE | `app/team/BackfillCaptainService.kt` |
| T10 | BE | MODIFY | `core/team/port/TeamRepository.kt` |
| T11 | BE | MODIFY | `infra/team/mongo/TeamRepositoryMongo.kt` |
| T12 | BE | MODIFY | `ui/team/web/TeamDtos.kt` |
| T13 | BE | MODIFY | `ui/team/web/TeamRoutes.kt` |
| T14 | BE | MODIFY | `ui/shared/web/RoutingPlugin.kt` |
| T15 | BE | CREATE | `src/test/.../core/team/TeamCaptainTest.kt` |
| T16 | BE | CREATE | `src/test/.../app/team/CreateTeamServiceTest.kt` |
| T17 | BE | CREATE | `src/test/.../app/team/DropMemberServiceTest.kt` |
| T18 | BE | CREATE | `src/test/.../app/team/LeaveTeamServiceTest.kt` |
| T19 | BE | CREATE | `src/test/.../app/team/TransferCaptainServiceTest.kt` |
| T20 | BE | CREATE | `src/test/.../app/team/BackfillCaptainServiceTest.kt` |
| T21 | BE | CREATE | `src/test/.../infra/team/mongo/TeamDocumentCaptainTest.kt` |
| T22 | FE | MODIFY | `core/team/Team.kt` |
| T23 | FE | MODIFY | `core/team/TeamMember.kt` |
| T24 | FE | MODIFY | `app/team/port/TeamRepository.kt` |
| T25 | FE | CREATE | `app/team/TransferCaptainService.kt` |
| T26 | FE | MODIFY | `infra/team/web/TeamWebRepository.kt` |
| T27 | FE | MODIFY | `ui/shared/screen/MainScreen.kt` |
| T28 | FE | MODIFY | `ui/team/screen/TeamProfileScreen.kt` |
| T29 | FE | CREATE | `commonTest/.../app/team/TransferCaptainServiceTest.kt` |

28 tasks (20 BE, 8 FE — T2 removed per the 2026-07-27 migration-handling decision, numbering otherwise kept stable rather than renumbered, to keep this diff reviewable against the original draft). Confirmed via search: `CreateTeamServiceTest.kt`, `DropMemberServiceTest.kt`, and `LeaveTeamServiceTest.kt` do not exist today (these long-standing services have no dedicated unit test file yet) — T16–T18 are genuinely new files, not extensions of existing ones.
