---
name: stg-mongo-data-modeling
description: "Streeling (stg-api) MongoDB data-modeling convention: embedding entity data inside another entity's document for app-level read convenience is fine, but a normalized collection that mirrors the relational model must always exist alongside it, even when that normalized collection has no functional read use case today. Triggers when designing or reviewing a new Mongo collection/aggregate, or when embedding one entity's fields inside another entity's document, in stg-api."
---

# Streeling — MongoDB Data Modeling: Embed for Convenience, Always Keep a Normalized Backup

CEO-approved convention (`fjbarrientosg`), captured as a durable rule rather than a one-off decision. Applies to `stg-api` (repo `Arzov/stg-api`, submoduled at `projects/streeling/stg-api` in this workspace).

## The rule

When modeling data in MongoDB for `stg-api`, it is fine — often correct — to **nest/embed** another entity's data inside a document for app-level convenience or read performance. But whenever that embedding happens, **also maintain a collection that represents the normalized relational model of the same relationship**, keyed by the foreign-key pair. That normalized collection is a durable, standalone source of truth for the relationship — it must exist and be kept correct even if, today, no functional app read path queries it. It is a relational backup, not a functional feature: its value is recoverability, future relational queries, and not having the embedded copy be the *only* record of the relationship.

This is a deliberate, scoped exception to the general "don't duplicate data" instinct — the duplication is intentional, and its cost (multiple writes per mutation, no cross-document transaction) must be made explicit at design time, not discovered as an accident later.

## Reference example already in the codebase: `team_members`

`core/team/Team.kt` embeds membership directly on the aggregate for one-read team access:

```kotlin
data class Team(... ) {
    val members: MutableList<MemberInfo> = mutableListOf()
    data class MemberInfo(val id: Id, var firstName: Name, ..., var role: Role, ...)
}
```

`infra/team/mongo/TeamDocument.kt` persists `members: List<MemberInfoDocument>` inline in the same `teams` document — a full team read (roster, names, avatars, roles) costs one document fetch, no `$lookup`.

Alongside it, `core/team/TeamMember.kt` is a separate, minimal aggregate — `TeamMember(teamId, userId, role)` — persisted by `infra/team/mongo/TeamMemberRepositoryMongo.kt` into its own **`team_members`** collection, with a unique compound index on `(userId, teamId)` plus a single-field index on `teamId` (`ensureIndexes()`). Its port, `core/team/port/TeamMemberWriteRepository.kt`, is **write-only** — `save`, `delete`, `deleteByUserId`. There is no `TeamMemberReadRepository` and no read use case anywhere in `stg-api` that queries `team_members` (verified: `grep -rn "team_members"` across `src/main/kotlin` returns only the one `getCollection<TeamMemberDocument>("team_members")` call site inside `TeamMemberRepositoryMongo` itself). Every membership mutation still writes to it in lockstep with the embedded copy — `CreateTeamService`, `AddMemberService`, `DropMemberService`, `LeaveTeamService`, `SetRoleService`, `AcceptOfferService`, `DeleteAccountService` all call both `teams.update(team)` (embedded `Team.members` write) and `teamMembers.save(...)`/`delete(...)` (normalized `team_members` write) for the same logical change.

`AddMemberService.execute()` (`app/team/AddMemberService.kt`) is the clearest single example — one membership addition performs **three** separate, sequential (non-transactional) writes:

1. `teams.update(team)` — embedded `Team.members` (forward direction: team → its members).
2. `teamMembers.save(TeamMember(teamId, userId, role))` — normalized `team_members` backup (the relational source of truth, functionally unused today).
3. `users.update(userToAdd)` — embedded `User.teams: List<TeamInfo>` (reverse direction: user → their teams, a second, independent denormalized copy of the same relationship, read back by `GetUserTeamsService.execute()` returning `user.teams` directly — never `team_members`).

This is the pattern to replicate: embed in **both** directions you actually read from (team → members, user → teams), and **still** keep the normalized join-table-shaped collection even though, right now, nothing reads it back.

## Contrast: a relationship that stays normalized-only (no embedding)

`core/match/Match.kt` references teams by id only — `val localId: Id`, `val visitId: Id` — and never persists a copy of the team's data on the match document. `Match.localTeam`/`visitTeam: TeamInfo` are `lateinit var`s populated at **read time** via a Mongo `$lookup` (the codebase's general "`$lookup` over N+1" performance pattern — `.ai/skills/tch-cto-playbook/references/engineering-standards.md` → Performance Patterns), never stored. There is no `match_teams`-style backup collection here, and none is needed: nothing is embedded, so there is nothing to back up. The rule in this skill fires only when you choose to embed — a pure foreign-key reference with a read-time `$lookup` is already normalized by construction.

## When to embed

- The joined data is read together with its parent on a hot path, and a `$lookup` on every read would be wasteful (`Team.members` — every team screen needs the roster).
- The embedded collection is bounded (`Team.members` is capped at `MAX_MEMBERS = 30` — unbounded arrays are a red flag for embedding).
- The embedded copy can tolerate being a point-in-time snapshot rather than always-live (e.g. `User.teams: List<TeamInfo>` holds team name/logo/acronym at time of last sync, refreshed on the same write paths that touch membership — not a strict consistency guarantee).

## When a plain foreign-key reference + `$lookup` is enough (no embedding, no backup needed)

- The joined data is read less often than the owning document, or only in specific detail views (`Match.localId`/`visitId` → `Team` via `$lookup`).
- Keeping the reference normalized avoids staleness entirely — no dual-write, no drift between an embedded copy and its source.

## Applying this to future features

A new aggregate is not automatically exempt just because it is new. Check whether it embeds another entity's data for convenience; if it does, add the normalized backup in the same change, not as a follow-up.

- **`#16` (private match result reporting, `core/match/MatchResult.kt`, `plan.md`/`tasks.md` at `projects/streeling/.ai/specs/stg-16-private-match-results/`) is the negative/control case, not an example of the backup rule firing.** `MatchResult.TeamReport.reportedBy: Id` is a plain foreign-key reference to the reporting captain — no user data (name, avatar, etc.) is embedded inside `MatchResult`. Because nothing is embedded there, `MatchResult` itself needs no additional normalized-backup collection; it already **is** the normalized source of truth for match-result data, one document per `matchId`, keyed by the `Match` foreign key. If a later change to `#16`'s design ever embeds, say, a snapshot of each captain's display name directly inside `TeamReport` for a read-time convenience, that change must add or reuse a normalized backup for that specific embedded relationship at the same time — it does not get to skip this rule just because `MatchResult` is a new aggregate.
- **General checklist for a new/changed aggregate:** (1) does this document embed another entity's fields for read convenience? (2) if yes, does a normalized collection keyed by the same foreign-key pair already exist (e.g. `team_members` for team↔user)? (3) if not, create one in the same change — write-only is acceptable if there is no current read need, mirroring `TeamMemberWriteRepository`; (4) update every write path that touches the embedded copy to also write the normalized collection in the same operation, accepting sequential (non-transactional) writes as this codebase already does elsewhere — do not block on adding Mongo multi-document transactions to satisfy this rule.
