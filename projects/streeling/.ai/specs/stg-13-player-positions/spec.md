# Spec — Player positions (5v5, 7v7, 11v11)

Slug: `stg-13-player-positions` · Status: approved · Date: 2026-07-23

Central work: `Arzov/arz-org#13` (direct child of `Arzov/arz-org#45`)

## Problem

Streeling has no product-approved positional taxonomy for players. "Playing position" ("posición de juego") needs to exist as a user-profile attribute — up to 3 positions a user can play, independent of match format — so match composition and team-identity features can represent and validate it consistently. Today neither `stg-api` nor `stg-app` model position at all.

## Decision Filter (≥2/3 required)

Inherited from parent initiative `#45` (Entertain ✅ · Connect ✅ · Transcend ✅), unchanged for this child: Entertain ✅ (accurate role representation on a player's profile) · Connect ✅ (position shapes how teammates read each other's role in team/match composition) · Transcend ✅ (foundational attribute future match/formation features build on).

## Requirements

- R1: One **fixed, format-independent** positional taxonomy, modeled on classic 11-a-side football, used uniformly across 5v5, 7v7, and 11v11 — no per-format subset or restriction of legal values (human-confirmed by `fjbarrientosg`, 2026-07-23, superseding an earlier per-format-taxonomy draft). Canonical list (10 positions, Spanish/brand language, mirroring the `values`/`values-es` i18n convention used elsewhere in `stg-app`):
  1. Portero
  2. Lateral Derecho
  3. Lateral Izquierdo
  4. Defensor Central
  5. Mediocentro Defensivo
  6. Mediocentro
  7. Mediapunta
  8. Extremo Derecho
  9. Extremo Izquierdo
  10. Delantero Centro
- R2: Position is a **single, format-independent user-profile attribute**: a user marks between 0 and 3 positions from the fixed R1 list, with no relation to any match format (5v5/7v7/11v11) and no ordering/priority among the selected positions — an unordered set, not a ranked list, capped at 3 (human-confirmed by `fjbarrientosg`, 2026-07-23, superseding the earlier per-format `Map<GameMode, Position>` draft).
- R3: Storage/API and UX contracts represent the following states consistently: zero positions selected (never set / cleared), 1-3 valid R1 values, and rejection of a 4th selection (the cap is enforced, not silently truncated or silently ignored).
- R4: Existing user/profile data gets an approved, reversible migration and compatibility strategy — new attribute, no prior position data exists, so migration is additive-only (defaults to an empty set); invariant checks confirm no user is silently defaulted to a fabricated position.
- R5: Tests cover the R1 taxonomy (all 10 values), the R2 cap-of-3/unordered-set behavior, the R3 zero-selected state and 4th-selection rejection, and the R4 migration path.

## Acceptance Criteria

- [ ] AC1: The 10-position taxonomy in R1 is stored as a shared enum/reference list consumed identically by `stg-api` and `stg-app` — no format dimension anywhere in the model.
- [ ] AC2: A user profile holds an unordered set of 0-3 positions from the R1 list; no position carries priority/rank over another.
- [ ] AC3: API and UX both distinguish "no positions selected" from an invalid/out-of-range value, and a request/action that would select a 4th position is rejected, not silently truncated.
- [ ] AC4: Migration for existing users is additive-only (defaults to an empty set), reversible, and leaves all existing profile data unchanged; an invariant check confirms no user acquires a fabricated position value.
- [ ] AC5: Test coverage includes all 10 R1 values, the 0-3 cap and unordered-set behavior (R2), the zero-selected state and 4th-selection rejection (R3), and the migration path (R4).
- [ ] AC6: `V3` evidence passes and `fjbarrientosg` explicitly accepts the feature (per central Issue `#13`).

## Out of Scope

- Football-rule validation beyond the fixed R1 list (no formation logic, no on-court slot count/legality checks).
- Match-result reporting/validation logic (owned by the match-lifecycle initiative, per `#45`).
- The single captain role (sibling child `Arzov/arz-org#14` under `#45`) — not this spec.
- Any roster/match change unrelated to the profile position attribute itself.
