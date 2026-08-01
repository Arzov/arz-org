# Spec — Team Rankings

Slug: `stg-20-team-rankings` · Status: approved · Date: 2026-07-31

Central work: `Arzov/arz-org#20` (child of `Arzov/arz-org#47`)

## Problem

Streeling users need authenticated, deterministic team rankings derived from the trusted progression produced by #19 and #43, without exposing rosters, feedback, or private player data.

## Decision Filter (≥2/3 required)

Entertain: ✅ · Connect: ✅ · Transcend: ✅

## Requirements

- **R1 — Dependency and eligibility.** Rankings require #43 and include teams with at least three post-cutover validated matches.
- **R2 — Progression ranking.** Sort by level descending, XP descending, validated matches descending, creation time ascending, then team ID ascending.
- **R3 — Activity ranking.** Sort by validated matches descending, level descending, XP descending, creation time ascending, then team ID ascending.
- **R4 — Scope.** Rankings are all-time since progression cutover, authenticated-only, live rather than snapshot-consistent, and have no seasonal reset in v1.
- **R5 — Pagination.** Provide bounded keyset pagination with opaque cursors, default size 20 and maximum 50, deterministic tie-breakers, and absolute rank in each entry.
- **R6 — Privacy.** Return only rank, team identity/display fields, level, XP, next-level XP, and validated matches. Do not expose roster, captain, location, feedback, comments, or user identities.
- **R7 — App placement.** Add a secondary Team Rankings entry under Play, not a third play mode, with separate Progression and Validated Matches tabs.

## Acceptance Criteria

- [ ] AC1: Teams below three validated matches are absent; eligible teams appear in deterministic order for each ranking.
- [ ] AC2: Ties remain stable across pages through the complete sort tuple and opaque cursor.
- [ ] AC3: Responses require authentication, enforce size bounds, reject malformed cursors, and expose only approved fields.
- [ ] AC4: App supports loading, empty, error, pagination, tab switching, navigation, and localized/accessibility states.
- [ ] AC5: Ranking copy clearly states that history begins at progression cutover.
- [ ] AC6: V3 evidence covers indexes, ordering, ties, cursor behavior, privacy, API/app contracts, and ≥95% changed-code coverage.

## Out of Scope

- Player rankings, seasons, resets, public unauthenticated rankings, feedback-based ranking, rewards, sanctions, deployment, or release promotion.
