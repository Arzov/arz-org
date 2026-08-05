# Spec — Team Rankings

Slug: `stg-20-team-rankings` · Status: approved · Date: 2026-07-31 · Amended: 2026-08-05 (R2/R3/R6/R7 rescoped by explicit CEO decision after reviewing the first implementation)

Central work: `Arzov/arz-org#20` (child of `Arzov/arz-org#47`)

## Problem

Streeling users need authenticated, deterministic team rankings derived from the trusted progression produced by #19 and #43, without exposing rosters, feedback, or private player data.

## Decision Filter (≥2/3 required)

Entertain: ✅ · Connect: ✅ · Transcend: ✅

## Requirements

- **R1 — Dependency and eligibility.** Rankings require #43 and include teams with at least three post-cutover validated matches.
- **R2 — Single ranking (amended 2026-08-05).** There is exactly **one** ranking table, not two. Sort by `rankingPoints` (football scoring — win 3/draw 1/loss 0, `#43`'s R6) descending, then `matchesPlayed` descending as the tie-break; then creation time ascending, then team ID ascending as further deterministic tie-breakers (engineering completion of the tie-break chain — the CEO specified the two product-relevant sort keys, these two are added only so stable pagination has a fully deterministic order). No "Progression" vs. "Activity" split, no tabs.
- ~~**R3 — Activity ranking.**~~ Removed 2026-08-05 — folded into R2 (single table).
- **R4 — Scope.** Rankings are all-time since progression cutover, authenticated-only, live rather than snapshot-consistent, and have no seasonal reset in v1.
- **R5 — Pagination.** Provide bounded keyset pagination with opaque cursors, default size 20 and maximum 50, deterministic tie-breakers, and absolute rank in each entry. (Unchanged by the amendment — still one cursor/pagination mechanism, now over the single table instead of two.)
- **R6 — Privacy and display fields (amended 2026-08-05).** Return rank, team identity/display fields, `matchesPlayed`, `matchesWon`, `matchesDrawn`, `matchesLost`, `rankingPoints`. Level/XP/next-level-XP are **no longer part of the ranking response** (they were `#43`'s progression fields; this ranking is scored by W/D/L points, not by level/XP — level/XP remain visible only on the team's own profile screen, `#43`, unchanged). Do not expose roster, captain, location, feedback, comments, or user identities.
- **R7 — App placement (amended 2026-08-05).** The ranking table is embedded **directly on the Play page** — not a separate screen, not a secondary navigation entry, no tabs. It renders as a section of `PlayScreen` itself, alongside (not replacing) the existing Legend/Kickoff cards.

## Acceptance Criteria

- [ ] AC1: Teams below three validated matches are absent; eligible teams appear in deterministic order (rankingPoints desc, matchesPlayed desc, then creation time / id).
- [ ] AC2: Ties remain stable across pages through the complete sort tuple and opaque cursor.
- [ ] AC3: Responses require authentication, enforce size bounds, reject malformed cursors, and expose only the R6-approved fields (rank, identity, matchesPlayed/Won/Drawn/Lost, rankingPoints — no level/XP).
- [ ] AC4 (amended 2026-08-05): the ranking table renders inline on `PlayScreen` with loading, empty, error, and pagination (default page size 20) states, and localized/accessibility states — no separate screen, no tab-switching state (removed with the tabs).
- [ ] AC5: Ranking copy clearly states that history begins at progression cutover.
- [ ] AC6: V3 evidence covers indexes, ordering, ties, cursor behavior, privacy, API/app contracts, and ≥95% changed-code coverage.

## Out of Scope

- Player rankings, seasons, resets, public unauthenticated rankings, feedback-based ranking, rewards, sanctions, deployment, release promotion, and level/XP display within the ranking table itself (remains on the team profile screen only).
- Removing the `match_xp_awards` immutable ledger and redesigning award idempotency without it — explicitly deferred as a separate, later decision (tracked in its own annex Issue), not part of this feature.
