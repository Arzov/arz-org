# Spec — Team RPG Progression

Slug: `stg-43-team-progression` · Status: approved · Date: 2026-07-31

Central work: `Arzov/arz-org#43` (child of `Arzov/arz-org#47`)

## Problem

Streeling teams need simple, durable progression based on validated results. Team awards must extend #19's transaction and per-match ledger so player and team progression are applied together or not at all.

## Decision Filter (≥2/3 required)

Entertain: ✅ · Connect: ✅ · Transcend: ✅

## Requirements

- **R1 — Dependency.** Reuse #19's level curve, transaction boundary, cutover, and immutable `match_xp_awards`; do not create a second progression engine or marker.
- **R2 — Team awards.** Winner receives 100 XP and loser 20 XP; a draw gives each team 50 XP. Both teams increment `validatedMatches` once. Only validated consensus results qualify.
- **R3 — Direct team state.** Teams store level `1..100`, current-level XP, and `validatedMatches`; defaults are level 1, XP 0, matches 0. Teams have no skills or SP.
- **R4 — Atomic ledger.** `teamAwards` in the same immutable match ledger contains `teamId`, `outcome`, and `xp`. Result finalization, user awards, team awards, and all direct state updates commit in one transaction.
- **R5 — Level cap.** Use `100 + 5 × (level - 1)`; at level 100, XP remains 0 and further XP is discarded.
- **R6 — Team UI.** Team profile shows level, XP progress, and validated matches. No feedback, roster, or private user data is exposed through progression.
- **R7 — Activation.** #19 and #43 progression must be activated together after an exact human-approved cutover; existing terminal results are not reconstructed.

## Acceptance Criteria

- [ ] AC1: Each validated result awards both teams exactly once with `100/20` or `50/50` and increments validated matches once.
- [ ] AC2: Player and team awards plus ledger insertion and result finalization are atomic under failure and concurrency.
- [ ] AC3: Team defaults, curve, carry, and level-100 cap are deterministic.
- [ ] AC4: Historical, partial, discrepant, and ineligible results grant no team progression.
- [ ] AC5: Team profile displays only approved progression fields.
- [ ] AC6: V3 evidence covers transaction integration, migration, formulas, API/app contracts, and ≥95% changed-code coverage.

## Out of Scope

- Team skills/SP, seasons, decay, historical recomputation, public activation before #19+#43 are both complete, rankings implementation, deployment, or release promotion.
