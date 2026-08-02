# Spec — Player RPG Progression

Slug: `stg-19-player-progression` · Status: approved · Date: 2026-07-31

Central work: `Arzov/arz-org#19` (child of `Arzov/arz-org#47`)

## Problem

Streeling users need durable RPG progression that rewards validated participation, supports meaningful skill specialization, and applies each match award exactly once. The feature must remain simple: direct progression fields for fast profile reads plus one immutable per-match XP award document for audit and idempotency, with no participant snapshot and no progression marker embedded in `matches.result`.

## Decision Filter (≥2/3 required)

Entertain: ✅ · Connect: ✅ · Transcend: ✅

## Requirements

- **R1 — Validated trigger.** Player XP is created only when distinct captains first produce `LOCAL_WIN`, `VISIT_WIN`, or `DRAW`. Missing, partial, discrepant, and shared-captain-ineligible results grant nothing.
- **R2 — Awards.** Current local/visit roster members receive `100/60/30` XP for win/draw/loss. A substitute recorded in `matches.substitutes` receives 60 neutral XP because substitutes have no side. A user currently belonging to both teams receives no XP or SP from that match.
- **R3 — No participant snapshot.** Recipients are resolved once at award time from current team membership and `matches.substitutes`; the awarded user IDs are then retained only in the XP ledger. Roster/substitute duplicates are deduplicated, with a single-roster side taking precedence; dual-roster exclusion always wins.
- **R4 — Minimal ledger.** Collection `match_xp_awards` contains one immutable document per match with `_id=matchId`, `matchId`, `userAwards`, reserved `teamAwards`, and equal immutable `createdAt`/`updatedAt`. Each user award contains `userId`, `participation` (`LOCAL`, `VISIT`, or `SUBSTITUTE`), `outcome`, and `xp`. It contains no schema version, payload hash, TTL, or mutable update path.
- **R5 — Exactly-once transaction.** Result finalization, ledger insertion, direct user progression updates, and later team progression updates commit in one Mongo transaction. Unique ledger identity prevents duplicate processing. `matches.result` contains no `progressionAppliedAt` or other progression field.
- **R6 — Direct player state.** Every user stores `level`, current-level `xp`, `unspentSkillPoints`, and seven skills. Existing and new users begin at level 1, XP 0, 50 unspent SP, and every skill at 1.
- **R7 — Level curve.** Level range is `1..100`. XP required from current level to next is `100 + 5 × (level - 1)`, with carry into the next level. At level 100, XP remains 0 and further XP is discarded.
- **R8 — Skills.** Skills are `PACE`, `SHOOTING`, `PASSING`, `DRIBBLING`, `DEFENDING`, `PHYSICAL`, and `GOALKEEPING`. Each ranges `1..99`. Levels 2–100 grant 3 SP each. SP can be saved; allocation is permanent in v1, cannot reduce a persisted skill, cannot exceed available SP, and has no respec.
- **R9 — Skill allocation available before match awards.** Authenticated users can atomically allocate their initial and earned SP using expected current values as soon as player progression defaults are migrated. Skill allocation and profile visibility do not depend on the match-XP cutover or #43. Stale or ambiguous retries fail safely and force profile refresh; no request can spend SP twice.
- **R10 — Profile, formula visibility, and privacy.** The user's profile always shows level, current XP, API-provided `nextLevelXp`, unspent SP, and seven skills after migration. The app displays `xp / nextLevelXp` and never reimplements the level formula. At level 100, `nextLevelXp` is null and the UI shows the cap. Player XP/SP and allocations are private to that user in v1. Skills do not affect results, feedback, matchmaking, XP formulas, or rankings.
- **R11 — Split activation.** Existing users receive default progression values with no historical XP reconstruction and may distribute the initial 50 SP immediately. Match-result XP awards remain fail-closed and disabled until #43 completes the same atomic player-and-team transaction and a separate cutover is approved. Existing terminal results do not grant XP.
- **R12 — Transaction-capable LOC.** Local Mongo must run as a one-node replica set so the same transaction behavior is testable in LOC; DEV/PRD remain replica-set environments. No deployment is authorized by this spec.

## Acceptance Criteria

- [ ] AC1: A first post-cutover consensus result creates exactly one `match_xp_awards` document and applies each eligible user's XP once in the same transaction.
- [ ] AC2: Concurrent or repeated result submissions cannot duplicate ledger documents, XP, levels, or SP.
- [ ] AC3: Local/visit members receive the correct outcome XP; substitutes receive 60; dual-roster users receive zero and have no user-award entry.
- [ ] AC4: Partial, discrepant, unreported, historical pre-cutover, and shared-captain-ineligible results grant nothing.
- [ ] AC5: New and migrated users have level 1, XP 0, 50 unspent SP, and seven skills at 1.
- [ ] AC6: The curve, carry, level-100 cap, and exactly +3 SP per gained level are deterministic at boundaries.
- [ ] AC7: Skill allocation is available independently from match-XP activation, is atomic, bounded, stale-safe, and never decreases persisted skills or overspends SP.
- [ ] AC8: Profile UI renders level, `xp / nextLevelXp`, unspent SP, all seven localized skills, allocation controls, and level-100 state without exposing another user's private allocation or duplicating the XP formula.
- [ ] AC9: No `participantSnapshot`, `progressionAppliedAt`, public player ranking, feedback coupling, respec, decay, or historical recomputation is introduced.
- [ ] AC10: V3 evidence covers transactions, concurrency, migrations, formulas, privacy, API/app contracts, and ≥95% changed-code line/branch/function coverage before human closure.

## Out of Scope

- Team XP activation (#43), rankings (#20), seasons, decay, respec, public player rankings, historical recomputation, corrections, deployment, or release promotion.
