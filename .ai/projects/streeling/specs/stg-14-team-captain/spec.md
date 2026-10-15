# Spec — Single team captain role

Slug: `stg-14-team-captain` · Status: approved · Date: 2026-07-27

Central work: `Arzov/arz-org#14` (direct child of `Arzov/arz-org#45`)

## Problem

Teams have no captain concept today. The only existing role distinction is `admin`/`player` (`core/team/vo/Role.kt`), and even that carries a weak "at-least-one-admin" invariant (`LeaveTeamService` randomly promotes a replacement only when the *last* admin leaves — nothing prevents zero or multiple admins existing simultaneously in the meantime). A team needs exactly one captain, identity distinct from admin/player, to authorize private per-captain match-result submission — the capability sibling Issue `#16` ("Implement private match result reporting and validation") depends on.

## Decision Filter (≥2/3 required)

Inherited from parent initiative `#45` (Entertain ✅ · Connect ✅ · Transcend ✅), unchanged for this child — same inheritance basis as `#13`.

## Requirements

- R1: Captain is a role **attribute independent of the existing `Role` enum** (`ADMIN`/`PLAYER`), not a third enum value — orthogonal dimension. A member may simultaneously be captain and admin, or captain and a plain player (human-confirmed, 2026-07-27, superseding an initially-considered "third enum value" alternative).
- R2: **Exactly one captain per team at all times** after creation — a strictly stronger invariant than the existing admin "at-least-one" pattern. Enforced at creation, transfer, member departure (leave/drop), and any team-deletion cascade path.
- R3: Team creation auto-assigns the creating user as the team's first captain (mirrors the existing default-admin-on-creation pattern).
- R4: Captaincy transfer is authorized for the **current captain OR any team admin** (human-confirmed, 2026-07-27), targets an existing team member, and is atomic — no intermediate state with zero or two captains.
- R5: If the captain departs (leaves, is dropped, or removed via any other path) without a prior transfer, auto-promotion preserves the invariant: promote **the team's admin** (human-confirmed, 2026-07-27); if multiple admins exist, use a deterministic tiebreak (e.g. earliest-joined); if no admin remains, fall back to the same random-among-remaining-members criterion the existing admin self-healing logic already uses (`team.members.random()`) rather than inventing a new fallback rule.
- R6: Captain identity is enforced at every relevant authorization boundary this Issue's scope reaches, in particular private match-result submission (the stated driver for this Issue, consumed by sibling `#16`) — captain-gated actions reject non-captains.
- R7: Existing-team migration assigns exactly one captain to every current team via the same deterministic resolution as R5 (creator-if-derivable, else current admin with tiebreak, else random-among-members), additive/reversible, with an invariant check confirming no team ends up with zero or multiple captains and no fabricated/guessed captain beyond the deterministic rule.
- R8: No dedicated "delete team" action exists today — only the implicit cascade in `LeaveTeamService` when the last member leaves. The captain invariant must hold through every intermediate multi-member-removal state; full-team deletion itself moots the invariant (zero members, zero captains is not a violation).

## Acceptance Criteria

- [ ] AC1: Every team has exactly one captain at all times post-creation and post-migration.
- [ ] AC2: Captain is modeled independently of `Role` — any combination of `{ADMIN|PLAYER} × {captain|not-captain}` is representable.
- [ ] AC3: Creating a team auto-assigns the creator as captain.
- [ ] AC4: Transfer is atomic, authorized only for the current captain or any admin, and targets an existing member of the same team.
- [ ] AC5: A captain leaving/removed without prior transfer triggers R5's deterministic auto-promotion; the invariant holds through the transition (no window with zero captains observable by another request).
- [ ] AC6: Migration assigns exactly one captain to every pre-existing team via R7's deterministic rule; reversible; an invariant check confirms no team is left with zero/multiple captains and no fabricated captain.
- [ ] AC7: Every captain-gated boundary in this Issue's scope (starting with the match-result-submission hook `#16` depends on) rejects a non-captain caller.
- [ ] AC8: `V3` evidence passes and `fjbarrientosg` explicitly accepts the feature (per central Issue `#14`).

## Out of Scope

- The match-result reporting/validation feature itself — owned by sibling Issue `#16`; this spec only lays the captain-role groundwork it depends on.
- A dedicated standalone "delete team" action/endpoint — out of scope unless the existing implicit last-member-leaves cascade requires a change to preserve R2/R8.
- Any change to the player-positions feature (`#13`, already shipped) or the existing `Role` enum's `ADMIN`/`PLAYER` values themselves.
