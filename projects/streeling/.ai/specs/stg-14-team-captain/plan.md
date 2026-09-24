# Plan — Single team captain role

Slug: `stg-14-team-captain` · Central: `Arzov/arz-org#14` (child of `#45`) · Status: approved, ready for dispatch

> All three open structural questions from the first draft are now human-resolved (2026-07-27): `Team.captainId` single field (confirmed), array-index-as-join-order (confirmed), and migration-gap handling — **reversed from this plan's original recommendation**: tolerant read-time resolution, not a hard throw. See "Migration and rollout" below, rewritten to match.

## Approach

Captain is a **new field on the `Team` aggregate, `captainId: Id`** — not a per-member boolean, not a third `Role` value. I investigated both shapes (per the CEO's explicit request) before picking:

### Structural investigation: `Team.captainId` vs. a per-member flag

**Chosen: `Team.captainId: Id` (single field on the aggregate, mutable, non-null in the domain model).**

1. **R1 ("captain is an attribute independent of `Role`, orthogonal dimension")** is reflected more directly by a property *of the team* that references a member, than by adding a third flag alongside `role`/`positions` on every `MemberInfo` entry. `Role` and `positions` are genuinely per-member data; captaincy is a single fact about the team as a whole ("who currently holds this one slot"), which is closer in shape to `Team.id`/`Team.name` than to `MemberInfo.role`.
2. **R2 ("exactly one captain at all times")** is partially guaranteed *by construction* with a single field: it is structurally impossible to represent "two captains" — there is only one slot to hold a value. A per-member boolean scattered across `List<MemberInfo>` has no such guarantee; a bug could set `isCaptain = true` on two entries simultaneously, and the invariant would depend entirely on every write path remembering to clear the old flag first. The "at-least-one" half of R2 still needs active service-layer enforcement either way (same as admin's existing "at-least-one" pattern) — but that's one field to keep valid, not N flags that must sum to exactly 1.
3. **Zero cross-collection denormalization.** I checked whether the separate `team_members` Mongo collection (`TeamMemberWriteRepository`/`TeamMemberRepositoryMongo`, backing `core/team/TeamMember.kt`) would need a captaincy mirror, the way `#13`'s positions needed the `updateMemberAvatar`-style resync pattern for the roster snapshot. It does not: that port is **write-only** (`save`/`delete`/`deleteByUserId`, no query/read method at all) and exists purely to fan out to `userDevices.addTeam/removeTeam` for push-notification device targeting — nothing anywhere reads role or would need to read captain from it. `Team.captainId` lives in exactly one place (`Team`/`TeamDocument`); the response/DTO layer computes `isCaptain = team.captainId == member.id` per member at serialize time, always consistent, no explicit resync call needed anywhere. A per-member flag would have required deciding whether this same collection needed a captain mirror too (it currently mirrors `role`, unused by any reader) — the single-field shape sidesteps that question entirely.

A per-member flag was rejected specifically because it reintroduces the exact denormalization-consistency problem `#13` had to solve with an explicit resync service, for no offsetting benefit — the single-field shape gets R1's orthogonality and R2's at-most-one guarantee for free.

### Migration and rollout — human decision: tolerant fallback, not a hard gate

`TeamDocument.captainId` is **nullable/optional at the persistence layer** (`captainId: String? = null`) so legacy documents predating this feature decode without crashing — the same tolerant-decode principle as this session's `#62` hotfix and `#13`'s `positions: List<String> = emptyList()` default. The domain-layer `Team.captainId: Id` remains non-null (structural decision 2 still depends on this), but **`TeamDocument.toDomain()` no longer throws on a null `captainId`** — human-confirmed 2026-07-27, reversing this plan's original recommendation. Operational safety (no team read should ever hard-crash) outweighs the stronger "migration is a mandatory pre-deploy gate" guarantee. Instead, `toDomain()` **resolves a captain at read time** using the exact same deterministic rule as R5/R7 (team's admin with earliest-joined tiebreak, else random-among-members) and returns a valid `Team` — never a 500, never a fabricated/arbitrary value outside that rule.

This means the resolution logic must be a **single shared, pure function** — not duplicated between `toDomain()`'s inline fallback and the migration script, which was the original R7-migration-only design. See "Migration mechanism" below for where it lives and both call sites.

**Residual risk, explicitly accepted rather than silently dropped:** `toDomain()` is a pure conversion function — it has no repository/persistence access, so its read-time resolution is **not written back** to the document. For the common case (a remaining admin exists), this is stable and harmless: the same admin list always resolves to the same tiebreak winner on every read, so "who is captain" never flickers even though nothing is persisted. For the rare last-resort case (no admin exists at all — a state that should be effectively unreachable under this codebase's own existing invariant, since `CreateTeamService` always assigns the creator `Role.ADMIN` and `LeaveTeamService`'s existing self-heal preserves at-least-one-admin from then on), the random-among-members fallback **could resolve to a different member on each unmigrated read** until either an admin exists again or the migration below persists a stable value. This is a narrow, low-probability gap that matches the spirit of the human's tradeoff (never crash) rather than a silently-ignored correctness bug — flagged here explicitly, and closed by promptly running the migration below rather than treating it as a substitute for one.

### Migration mechanism (R7) — shared resolution helper, two call sites

No migration-script/tool precedent exists anywhere in this codebase (confirmed by search). A single, minimal one-off `BackfillCaptainService` in `app/team/` still runs post-deploy — its role changes from "mandatory pre-deploy gate" to "converges every team to a stable, persisted captain and closes the residual random-fallback-flicker gap above, on the team's/human's own schedule rather than blocking deploy." It operates at the **document** level directly (never through `Team.toDomain()`), reading `TeamDocument`s with a null/missing `captainId`, resolving one, and writing it back via a targeted per-document update. Its own invariant check: zero teams left with a null `captainId` afterward.

**Both `TeamDocument.toDomain()`'s inline fallback and `BackfillCaptainService` call the same pure function** — proposed as `TeamDocument.resolveCaptainId(members: List<MemberInfoDocument>): String`, a companion-object helper co-located with the document shape both consumers already operate on (mirrors the existing `MemberInfoDocument.fromDomain`/`toDomain` companion-function convention). One implementation of the R5/R7 tiebreak rule, not two.

### Tiebreak rule, unified across R5 and R7

No `joinedAt`/timestamp field exists on `MemberInfo` today. But every member-insertion path (`CreateTeamService`, `AddMemberService`, `AcceptOfferService`) only ever `team.members.add(...)` — append-only, never an indexed insert — and every removal path (`DropMemberService`, `LeaveTeamService`) only ever removes, never reorders survivors. **Array position is therefore a reliable implicit join-order** with zero schema change: lowest surviving index = earliest-joined. Since every existing team's creator is always at `members[0]` under this same append-only pattern, R7's "creator-if-derivable" resolves to exactly "index 0" for every currently-existing team — the same helper serves both R5's admin tiebreak and R7's migration rule, one implementation, not two. **Flagged below as an open item**: this relies on an implicit codebase invariant (list order never gets reshuffled) holding forever, not a type-enforced guarantee — the more robust alternative (an explicit `joinedAt: Instant` field on `MemberInfo`) is a real, larger option worth a deliberate choice rather than a default.

### Every write path touching team membership — captain-invariant impact

- **`CreateTeamService`** — construct `Team(..., captainId = user.id)` directly (R3). Trivial: captain = creator = sole initial member, no extra invariant logic.
- **`AddMemberService`** / **`AcceptOfferService`** — adding a player does not touch captaincy. No change beyond leaving `captainId` untouched.
- **`DropMemberService`** — if the admin drops the current captain (`team.captainId == input.userId`), apply R5's auto-promotion (resolve among remaining admins with tiebreak, else random-among-remaining-members) and reassign `team.captainId` before/as part of the removal. New responsibility this service doesn't have today.
- **`LeaveTeamService`** — same new responsibility for self-initiated departure. This service already has the closest existing precedent to model from: its `wasAdmin`/`hasAnyAdmin`/random-promotion block for the admin "at-least-one" self-heal. A parallel `wasCaptain`/promotion block sits directly alongside it. The "last member leaves → team deleted" cascade (R8) needs no special handling: the invariant is moot at zero members, and the team document (with whatever `captainId` it last had) is deleted anyway.
- **`SetRoleService`** — **no change**, by design. R1 makes captaincy independent of `Role`; demoting an admin who happens to be captain must not un-set captaincy. Calling this out explicitly so the absence of a change here isn't mistaken for an oversight during review.
- **New `TransferCaptainService`** — the R4 action itself: authorized for the current captain OR any admin (`Team.isCaptain(userId)` / member's `role() == "ADMIN"`), targets an existing member of the same team, atomic single-field reassignment.

A reusable `Team.isCaptain(userId: Id): Boolean` (and an authorization helper for the transfer boundary) is exposed on the aggregate, mirroring the existing `validateMembersCapacity()`/`validateMemberNotExists()` invariant-method style already on `Team`. This is the reusable check R6 asks for and sibling Issue `#16` will consume later for match-result-submission gating — building the check, not `#16`'s feature itself (Out of Scope).

### Domain Impact

- **`stg-api` — extended:** `core/team/Team.kt` (`captainId: Id` constructor param, `isCaptain(userId)` helper), `infra/team/mongo/TeamDocument.kt` (`captainId: String? = null`; new companion `resolveCaptainId(members)` helper; `toDomain()` calls it as a fallback instead of throwing when `captainId` is null), `app/team/CreateTeamService.kt` (pass `captainId = user.id`), `app/team/DropMemberService.kt` + `app/team/LeaveTeamService.kt` (captain auto-promotion block, mirroring the existing admin self-heal), `ui/team/web/TeamDtos.kt` (`MemberResponse.isCaptain: Boolean`, computed at mapping time — not stored), `ui/team/web/TeamRoutes.kt` (compute `isCaptain` per member in every team-read response; new `put("/transfer-captain")` route), `ui/shared/web/RoutingPlugin.kt` (DI wiring), `core/shared/dto/ErrorCode.kt` (new code for the transfer-target-invalid case only — no "missing captain" error code needed anymore, since that path no longer throws).
- **`stg-api` — new:** `app/team/TransferCaptainService.kt`, `app/team/BackfillCaptainService.kt` (R7 migration, one-off, calls the same `TeamDocument.resolveCaptainId` helper `toDomain()` uses).
- **`stg-app` — extended:** `core/team/Team.kt` (`captainId: String`), `core/team/TeamMember.kt` (`isCaptain: Boolean`, `fun isCaptain() = isCaptain` mirroring `isAdmin()`), `infra/team/web/TeamWebRepository.kt` (`MemberDto.isCaptain`, top-level `captainId` on the team-response mapping), `app/team/port/TeamRepository.kt` (`transferCaptain(token, teamId, userId)`, alongside `setRole`), `ui/team/screen/TeamProfileScreen.kt` (captain indicator on the roster row; transfer-captain affordance for the authorized caller — kept minimal for this pass, see Risks).
- **`stg-app` — new:** `app/team/TransferCaptainService.kt`.

### Affected Repos

| Repo | Branch (central: `stg/14-team-captain`, `Arzov/arz-org`, `main`→`main`) | Base → Target | Changes |
|---|---|---|---|
| `Arzov/arz-org` (central) | `stg/14-team-captain` | `main` → `main` | Carries `spec.md`, `plan.md`, `tasks.md` |
| `stg-api` | `feat/stg-14-team-captain` | `dev` → `dev` | `Team.captainId`, invariant-preservation across every membership write path, migration, routes, tests |
| `stg-app` | `feat/stg-14-team-captain` | `dev` → `dev` | `Team.captainId`/`TeamMember.isCaptain` mirror, `TransferCaptainService`, roster UI captain indicator, tests |

Cross-repository code work: two non-closing child PRs (both referencing `Arzov/arz-org#14`) plus the central coordinator PR (`work:final`, closing reference) — same shape as `#13`.

### Validation Level

**`V3`** — per spec AC8. `stg-api`: `./gradlew test`. `stg-app`: `./gradlew :composeApp:testDebugUnitTest`. Neither repo has coverage tooling configured (carried-over, unchanged fact from `#13`'s plan) — the `≥95%` bar is a manual acceptance-criterion → test mapping, not an automated report.

## Risks

1. **Residual random-fallback flicker (accepted, not a blocker).** `toDomain()`'s read-time resolution is not persisted (it's a pure function with no repository access). For an unmigrated team with no admin at all — a state that should be unreachable under this codebase's existing "at-least-one-admin" self-heal, but not type-guaranteed — the random-among-members fallback could resolve to a different member on different reads until `BackfillCaptainService` persists a stable value. Narrow, low-probability, explicitly accepted as the cost of "no team read ever hard-crashes." Closed by running the migration promptly post-deploy, not by treating the fallback as a permanent substitute for it.
2. **Implicit array-order-as-join-order is an assumption, not a type guarantee.** Confirmed by the human as sufficient (no schema change) — true today (verified across all three insertion sites and both removal sites), but nothing in the type system prevents a future change from reordering `team.members`. Noting this as a standing fact for future maintainers, not an open question anymore.
3. **No coverage tooling in either repo** (same carried-over fact as `#13`).
4. **FE UI scope for the transfer action** is kept intentionally minimal in this pass (a captain indicator + a working transfer control, not a polished flow) — deeper UX (confirmation dialogs, animations, etc.) is a natural fast-path follow-up round after core plumbing lands, mirroring how `#13`'s visual-polish rounds happened after its initial dispatch.
5. **`#16` (match-result submission) is explicitly out of scope** — this plan only builds the reusable `Team.isCaptain(userId)` boundary check `#16` will need; wiring it into an actual match-result endpoint is that Issue's own work.

## Decisions (human-confirmed, 2026-07-27 — no longer open)

- **`Team.captainId: Id` (single field) over a per-member flag** — confirmed, matches this plan's original recommendation.
- **Migration-gap handling: tolerant read-time fallback, not a hard throw** — confirmed, **reverses** this plan's original recommendation (which had proposed `toDomain()` throwing `TeamMissingCaptainException` as a hard pre-deploy migration gate). Rationale: operational safety (no team read should ever hard-crash) outweighs the stronger mandatory-migration guarantee. Implemented as a shared `TeamDocument.resolveCaptainId(members)` helper called from both `toDomain()`'s fallback and `BackfillCaptainService` — one implementation of the R5/R7 rule, not two. See "Migration and rollout" above for the accepted residual-risk tradeoff this implies.
- **Array-index-as-join-order for the R5/R7 tiebreak** — confirmed, matches this plan's original recommendation. No `joinedAt` field added.
