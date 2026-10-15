# Spec — Team RPG Progression

Slug: `stg-43-team-progression` · Status: approved · Date: 2026-08-04 · Amended: 2026-08-04 (R1/R9 — cutover flag removed by explicit CEO decision after manual QA)

Central work: `Arzov/arz-org#43` (child of `Arzov/arz-org#47`)

## Problem

Streeling teams need simple, durable progression based on validated results. Team awards must extend #19's transaction and per-match ledger so player and team progression are applied together or not at all. Beyond XP/level, teams also need a football-style win/draw/loss record with ranking points, and an accumulated feedback-star reputation — both foundational to a future official app ranking.

## Decision Filter (≥2/3 required)

Entertain: ✅ · Connect: ✅ · Transcend: ✅

## Requirements

- **R1 — Dependency.** Reuse #19's transaction boundary and immutable `match_xp_awards`; do not create a second progression engine or marker. **No cutover/activation flag of any kind** — player and team progression both apply unconditionally to every match result finalized from deploy forward (amended 2026-08-04, see R9). The level curve itself is team-specific (see R5) — do not reuse #19's player curve unmodified.
- **R2 — Team awards.** A match's captains must submit coincident (matching) results for the match to qualify at all — historical, partial, or discrepant results grant no team progression. Winner receives 100 XP and loser 20 XP; a draw gives each team 50 XP. Both teams increment `matchesPlayed` once per qualifying match.
- **R3 — Direct team state.** Teams store: level `1..100`, current-level XP, `matchesPlayed`, `matchesWon`, `matchesDrawn`, `matchesLost`, `rankingPoints`, and a cumulative feedback-star aggregate (`feedbackVoteCount`, `feedbackAverageStars`). Defaults are level 1, XP 0, all match/points counters 0, and no feedback votes (average undefined until the first vote). Teams have no skills or SP.
- **R4 — Atomic ledger.** `teamAwards` in the same immutable match ledger contains `teamId`, `outcome`, and `xp`. Result finalization, user awards, team awards, the win/draw/loss + ranking-points update, and all direct state updates commit in one transaction.
- **R5 — Team level curve.** The team curve is deliberately slower (harder to level) than #19's player curve; the exact constant is a CTO planning decision, proposed and confirmed before `plan.md` is finalized — not silently reused from #19. At level 100, XP remains 0 and further XP is discarded.
- **R6 — Win/draw/loss ranking points.** Football scoring: a win scores 3 `rankingPoints`, a draw scores 1, a loss scores 0. `rankingPoints` is the running sum across all qualifying matches (R2). Only matches that qualify under R2 count toward `matchesPlayed`/`matchesWon`/`matchesDrawn`/`matchesLost`/`rankingPoints` — this is the foundational counter set for a future official app ranking; the ranking/leaderboard feature itself is out of scope here (see Out of Scope).
- **R7 — Feedback-star reputation.** Team profile accumulates star ratings received via match feedback: total vote count and a cumulative (running, never-reset) average. CTO planning must confirm the exact existing feedback-domain source field(s) this aggregates from before `plan.md` is finalized.
- **R8 — Team UI.** Team profile shows level, XP progress, match record (played/won/drawn/lost), ranking points, and feedback-star reputation (votes + average). No feedback content, roster, or other private user data is exposed through progression.
- **R9 — Activation (amended 2026-08-04).** There is no cutover flag, no `MATCH_RESULT_PROGRESSION_ENABLED`-style constant, no environment variable, and no time-based gate of any kind. Player progression (#19) and team progression (#43) both apply unconditionally, immediately, together, to every match result finalized from this deploy forward — this is a deliberate reversal of the original "single flag flip" design, made after manual QA showed a flag-gated rollout was not what was wanted. Matches already terminal before this deploy are not reconstructed — not because of a flag, but simply because finalization already happened and this code only runs on new result finalizations going forward.

## Acceptance Criteria

- [ ] AC1: Each qualifying (captain-coincident) result awards both teams exactly once with `100/20` or `50/50`, increments `matchesPlayed` once, and updates `matchesWon`/`matchesDrawn`/`matchesLost` and `rankingPoints` (3/1/0) consistently with the outcome.
- [ ] AC2: Player awards, team XP awards, team match-record/ranking-points updates, ledger insertion, and result finalization are atomic under failure and concurrency.
- [ ] AC3: Team defaults, the team-specific curve (distinct and slower than #19's player curve), carry, and level-100 cap are deterministic.
- [ ] AC4: Historical, partial, discrepant, or non-coincident results grant no team progression, no match-record update, and no ranking-points change.
- [ ] AC5: Feedback-star vote count and average update correctly and cumulatively as new feedback arrives; undefined/zero-vote state renders sanely in the UI.
- [ ] AC6: Team profile displays only the approved progression, match-record, ranking-points, and feedback-star fields.
- [ ] AC7 (amended 2026-08-04): No cutover/activation flag exists anywhere in the codebase (`MATCH_RESULT_PROGRESSION_ENABLED` and any equivalent removed entirely); player and team progression apply unconditionally to every match result finalized from deploy forward.
- [ ] AC8: V3 evidence covers transaction integration, migration, formulas (level curve, ranking points, feedback average), API/app contracts, and ≥95% changed-code coverage.

## Out of Scope

- Team skills/SP, seasons, decay, historical recomputation (matches already finalized before this deploy are never reconstructed), the official ranking/leaderboard feature itself (only its underlying per-team counters are in scope), deployment, or release promotion.
