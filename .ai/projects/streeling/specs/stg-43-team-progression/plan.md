# Plan — Team RPG Progression

Status: planning gate complete — both R5/R7 open decisions confirmed by CEO 2026-08-04; work start (branch creation, `tch-developer` dispatch) requires a separate explicit CEO authorization, not granted by this confirmation · Owner: CTO · Date: 2026-08-04

Central child: `Arzov/arz-org#43` (initiative `Arzov/arz-org#47`) · Direct predecessor: `#19` (CLOSED/`state:done`)

**Supersedes the prior `plan.md`/`tasks.md` in full** — the CEO substantially rewrote `spec.md` (R1/R5 team curve is now independent of #19's player curve; R2 is explicitly captain-coincidence gated; R3/R6 add a full win/draw/loss + ranking-points record; R7 adds cumulative feedback-star reputation; R9 confirms single build/deploy-time flag activation, no env-var/date cutover). This plan is written fresh against that spec, not patched.

## Planning Decision

Extend the exact transaction, unit of work, and immutable `match_xp_awards` ledger `#19` already shipped for the award/write path (R1, R4) — never a second progression engine, a second ledger, or a second cutover switch for match-derived state. `MatchXpAward.teamAwards` and `MatchXpAwardDocument.teamAwards` already exist as reserved empty fields; this feature fills them. `Team` gains three new, single-responsibility, direct-state value objects — `TeamProgression` (level/xp, R1/R5), `TeamMatchRecord` (matchesPlayed/Won/Drawn/Lost + rankingPoints, R3/R6), `TeamFeedbackReputation` (feedbackVoteCount/feedbackAverageStars, R3/R7) — mirroring how `#19` added `progression` to `User`. The team level curve (R5) is a **new, independent, deliberately steeper** linear curve, extracted into the same shared `LevelCurve` engine `PlayerProgression` uses, but parameterized differently — R1's "do not create a second progression engine" is satisfied by sharing the *engine* (carry/cap/level-bound math), while R5's "not #19's curve, deliberately slower" is satisfied by giving the team curve its own base/increment constants (Approach below).

This plan produces API + app changes only. It does **not** flip `MATCH_RESULT_PROGRESSION_ENABLED`, deploy, or reconstruct historical match results — activation remains a separate, explicit, joint human decision after `#43` merges (R9).

## Current-State Findings

- `Arzov/stg-api` head `0442ca0` (`STG-129` test-compilation repairs only, no production change since `#19`'s merge `75b0c9d`). `Arzov/stg-app` head `cb1112b`.
- **R1/R5 — level curve.** `PlayerProgression.xpRequiredAt(level) = BASE_LEVEL_XP(100) + LEVEL_XP_INCREMENT(5) × (level - MIN_LEVEL)`, private to the class (`core/user/PlayerProgression.kt`). No shared curve engine exists yet — must be extracted.
- **R2 — captain-coincidence mechanism (STG-19/STG-16, already shipped, to be reused verbatim, not reinvented):**
  - `deriveResultReportingSide()` (`core/match/matchResultEligibility.kt`) authorizes only a caller who `isCaptain` of exactly one side (local xor visit) — this **is** the "captains of both teams" actor constraint from R2.
  - `MatchResult.applyDistinctCaptainReport()` → `resolveState()` (`core/match/MatchResult.kt`) computes the outcome **only once both sides have independently reported**, and **only if their score tuples match**: `local.localScore == visit.localScore && local.visitScore == visit.visitScore` → `LOCAL_WIN`/`VISIT_WIN`/`DRAW`; any mismatch → `DISCREPANT_UNRESOLVED` (terminal, but explicitly excluded from awarding). This mismatch/match check **is** R2's "coincident (matching) results" test — already built, nothing new to invent.
  - `ReportMatchResultService.executeTransactionally()` gates awarding with `shouldAward = !wasTerminal && candidate.state in AWARDABLE_RESULT_STATES && progressionEligibleAt(reportedAt)`, where `AWARDABLE_RESULT_STATES = {LOCAL_WIN, VISIT_WIN, DRAW}` — the exact same gate must drive team awards; historical (`wasTerminal` already true before this call), partial (`PARTIALLY_REPORTED`, not in the state set), and discrepant (`DISCREPANT_UNRESOLVED`, not in the state set) results already grant nothing today for players, and will grant nothing for teams by construction, with zero new logic.
  - `MatchXpAwardDocument.fromDomain()` still hard-blocks with `require(award.teamAwards.isEmpty())` — the literal code-level guard to remove.
- **R3/R6 — match record.** No `matchesPlayed`/`matchesWon`/`matchesDrawn`/`matchesLost`/`rankingPoints` exist anywhere on `Team`/`TeamDocument`/`TeamResponse` today. `MatchXpAward.TeamAward(teamId, outcome, xp)` already carries `outcome: Outcome` (`WIN`/`DRAW`/`LOSS`/`NEUTRAL`) — team outcomes are only ever `WIN`/`DRAW`/`LOSS` (never `NEUTRAL`, that value exists only for substitute *player* awards), so the match-record increment can be derived directly from the same `TeamAward.outcome` R2 already produces — no separate outcome computation needed.
- **R3/R7 — feedback-star reputation source field, confirmed (not a blocker).** `MatchFeedbackTarget.stars: Int` (`core/match/MatchFeedback.kt`, validated `1..5`) is the real, existing star field. Each `MatchFeedbackSubmission` carries 1–2 `targets`, each scoped to a `teamId` (`core/match/MatchFeedback.kt` → `MatchFeedbackParticipation.targetTeamIds()`); submissions persist immutably in the `match_votes` collection (`infra/match/mongo/MatchFeedbackRepositoryMongo.kt`), which **already carries an index built for exactly this aggregation**: `MATCH_FEEDBACK_TEAM_CREATED_INDEX = { targets.teamId: 1, createdAt: 1 }`. R7's source is therefore `MatchFeedbackTarget.stars`, grouped by `targets[].teamId`, across all `match_votes` documents.
- **R3/R7 — a look-alike mechanism already exists, unwired, and should be retired rather than duplicated.** `Team.Statistics(games: GameCount, averageVote: AverageVote, totalVotes: TotalVotes)` (`core/team/Team.kt`) and `Team.addVoteStatistics(newVote: Int)` already implement the *exact* running-average math R7 needs (`newAvg = (oldAvg × oldCount + newVote) / (oldCount + 1)`), and `TeamResponse.statistics`/app-side `TeamStatistics` already expose `games`/`averageVote`/`totalVotes` over the wire. **Confirmed by repo-wide grep: `addVoteStatistics`/`updateStatistics` have zero callers anywhere in `stg-api` — every team's `statistics` is permanently `{games: 0, averageVote: 0.0, totalVotes: 0}` in production today**, and `TeamProfileScreen.kt` on the app side never renders `statistics` at all. This is dead, always-zero scaffolding — not live data to preserve. Recommendation: **retire** `Team.Statistics`/`GameCount`/`AverageVote`/`TotalVotes`/`StatisticsResponse`/app-side `TeamStatistics`, and **replace** them with R3's literal vocabulary (`TeamMatchRecord` for the `games`-shaped counter, `TeamFeedbackReputation` for the `averageVote`/`totalVotes`-shaped counter) rather than running two parallel "team rating" concepts side by side (DRY / no-duplicated-code).
- `MatchResultUnitOfWork.Scope` (`core/match/port/MatchResultUnitOfWork.kt`) exposes `findTeam(teamId): Team?` but no team-state write method. `MatchResultUnitOfWorkMongo` (`infra/match/mongo/MatchResultUnitOfWorkMongo.kt`) reads teams via a **raw** `MongoCollection<TeamDocument>` field (`teams`) it opens itself — **not** via `TeamRepositoryMongo` — unlike `users`, which is an injected `UserRepositoryMongo` whose own session-scoped `updateProgression()` is reused directly. `UserRepositoryMongo.updateProgression()`'s pattern (`scopedUserProgressionUpdate(progression): Bson` free function + `collection.updateOne(session, Filters.eq("_id", id()), update).matchedCount == 1L`) is the exact conditional-update shape to replicate for teams, but as a **new free function** operating on the existing raw `teams` collection inside `MatchResultUnitOfWorkMongo` — no `TeamRepositoryMongo` refactor needed for the R2/R4 award path.
- `SubmitMatchFeedbackService` (`app/match/SubmitMatchFeedbackService.kt`) has **no unit-of-work / transaction** at all today — it calls `feedbackWriteRepository.insertSubmission()` directly and returns `INSERTED`/`IDEMPOTENT`/`CONFLICT` (`infra/match/mongo/MatchFeedbackRepositoryMongo.kt` → `insertSubmissionOrClassify`). This is architecturally separate from the R2/R4 match-result transaction — R4's atomic-transaction requirement is scoped explicitly to "result finalization, user awards, team awards, win/draw/loss + ranking-points update, and direct state updates" and does **not** mention feedback.
- `Team` (`core/team/Team.kt`) is a `data class`; `TeamDocument` (`infra/team/mongo/TeamDocument.kt`) has a decode-safe nullable `captainId` precedent (legacy documents read fine without the new field). `TeamRepository` port (`core/team/port/TeamRepository.kt`) already shows the precedent for adding a new abstract port method alongside existing ones (`updateMemberPositions`/`setCaptainId` use default no-op bodies specifically so unrelated `FakeTeamRepository` test doubles keep compiling — the same trade-off applies to any new port method added here).
- `TeamRoutes.kt:181` builds `TeamResponse` including `statistics = StatisticsResponse(...)` from `team.statistics`; `SensitiveFieldsNotExposedTest.kt:79` hardcodes the same shape and must be updated together with the response contract change.
- App-side `Team` (`stg-app/composeApp/.../core/team/Team.kt`) has `statistics: TeamStatistics` (mirrors the API's dead struct exactly) and no progression/match-record/reputation fields. `TeamWebRepository.kt` (`infra/team/web/TeamWebRepository.kt:77,196,229`) is the `TeamDetailResponse` → domain `Team` mapping site. `PlayerProgression.kt` (`core/user/PlayerProgression.kt`, from `#19`) is the read-only display-mapping pattern (`level`, `xp`, `nextLevelXp` nullable at cap) for a new `core/team/TeamProgression.kt`; `TeamProfileScreen.kt` currently renders **no** statistics/progression at all — zero UI regression risk from retiring the dead struct.
- `docker-compose.yml`/replica-set/`.env.example` LOC transaction infrastructure from `#19` is already in place; `#43`'s R2/R4 path reuses `MatchResultUnitOfWorkMongo`'s session/transaction/retry machinery unmodified in shape.
- `#20` (team rankings/leaderboard) remains explicitly out of scope (spec's Out of Scope) — `#43` only produces the counters it would consume.

## R5 — Team Level Curve: Proposed Constant and Justification

**Proposal: `TeamLevelCurve = LevelCurve(baseXp = 500, incrementXp = 25)`**, i.e. `xpRequiredAt(level) = 500 + 25 × (level - 1)`, same `1..100` level range and level-100 discard-cap rule as the player curve — a **5× steeper** version of the same linear family (`PlayerLevelCurve = LevelCurve(baseXp = 100, incrementXp = 5)`), extracted into one shared, parameterized `core/shared/LevelCurve.kt` used by both.

Justification:
- **Same family, harder pace, one engine (R1 + R5 together).** Both curves are `base + increment × (level - 1)`; only the two constants differ. This satisfies R1's "do not create a second progression engine" (the carry/cap/level-bound math is identical, extracted once) while satisfying R5's explicit "team curve must not be #19's player curve reused unmodified."
- **Award economics justify "harder."** A team receives exactly **one** award stream per match (`100`/`50`/`20` XP, R2), while a match simultaneously feeds **N** separate player XP streams (one per roster member, `100`/`60`/`30` R2-unrelated player constants). If the team curve were numerically identical to the player curve, a team would level at roughly the *same* pace as a single one of its own players despite representing the combined achievement of the whole roster across a season — clearly undervaluing the team unit. A 5× steeper requirement makes team level meaningfully harder to reach than any one player's level, appropriate for a "whole-team, whole-season" progression track.
- **Magnitude sanity-check.** Level 1→2 costs 500 XP = 5 wins minimum (vs. a player's 1 win for their first level). Cumulative XP to reach level 100 is `Σ_{L=1}^{99}(500 + 25×(L-1)) = 170,775`, exactly 5× the player curve's `34,155` cumulative total — a genuinely multi-season commitment (best case ~342 wins, worst case ~1,708 losses across a team's competitive lifetime), not attainable in weeks the way a single active player can climb.
- **Round, auditable numbers.** `500`/`25` are simple multiples of the player curve's `100`/`5`, keeping both curves easy to reason about, test (boundary/carry/cap), and extract into the same generic engine rather than a bespoke non-linear formula.

This is a CTO planning proposal per R5's mandate ("the exact constant is a CTO planning decision, proposed and confirmed before `plan.md` is finalized"). **CONFIRMED by the CEO on 2026-08-04** — see *Open Decisions* below (now closed as confirmed).

## Frozen Contracts

### Team state (new) — three single-responsibility value objects on `Team`

```text
Team.progression: TeamProgression            # R1/R5
  level: Int (1..100), xp: Int
  curve: base 500, increment 25 (see R5 above); XP carries across levels within one award;
  at level 100, xp fixed at 0, further XP discarded
  no skills, no unspent skill points, no allocation endpoint — award-only

Team.matchRecord: TeamMatchRecord             # R3/R6
  matchesPlayed: Int, matchesWon: Int, matchesDrawn: Int, matchesLost: Int, rankingPoints: Int
  defaults: all 0
  incremented exactly once per R2-qualifying match: matchesPlayed += 1,
  the outcome-specific bucket += 1, rankingPoints += 3 (win) / 1 (draw) / 0 (loss)

Team.feedbackReputation: TeamFeedbackReputation  # R3/R7
  feedbackVoteCount: Int, feedbackAverageStars: Double?
  defaults: feedbackVoteCount 0, feedbackAverageStars null/undefined until first vote
  recordVote(stars): running average, never resets, sourced from MatchFeedbackTarget.stars
```

`Team.Statistics`/`GameCount`/`AverageVote`/`TotalVotes`/`addVoteStatistics`/`updateStatistics`/`StatisticsResponse` (API) and `TeamStatistics` (app) are **retired and replaced**, not kept alongside the new fields (see Current-State Findings — confirmed dead, zero production writers, zero UI consumers).

### Team awards (extends the existing immutable ledger, does not replace it) — R2/R6

- A match qualifies for team progression **only** when both captains' independently submitted reports resolve to a matching (coincident) score tuple — i.e., `candidate.state ∈ {LOCAL_WIN, VISIT_WIN, DRAW}` per the existing `MatchResult.resolveState()`/`AWARDABLE_RESULT_STATES` gate (see Current-State Findings). Historical (already terminal), partial (`PARTIALLY_REPORTED`), and discrepant (`DISCREPANT_UNRESOLVED`) results grant nothing — zero new eligibility logic, 100% reused gate.
- Both teams receive a `TeamAward` and both `matchesPlayed` increment by exactly `1`, once per qualifying match.
- Amounts: winner `100`, loser `20`, draw `50`/`50` — separate constants from the player path (`100`/`60`/`30`/`60`); only the transaction/ledger mechanism and the terminal-state gate are shared.
- `rankingPoints`: win `+3`, draw `+1`, loss `+0`, football scoring, running sum, never reset — derived from the same `TeamAward.outcome` R2 produces.

### Immutable ledger (no new collection, no schema version) — R4

`match_xp_awards` gains populated `teamAwards[]` (currently always `[]`):

```text
_id = matchId
matchId
userAwards[] = { userId, participation, outcome, xp }   # unchanged shape
teamAwards[]  = { teamId, outcome, xp }                   # NOW POPULATED — outcome ∈ {WIN, LOSS, DRAW}
createdAt / updatedAt                                     # unchanged; still equal, never updated
```

No schema version, no payload hash, no TTL, no update path, no participant snapshot — same invariants `#19` established.

### Team profile API contract (additive) — R8

`GET /team/{id}` (`TeamResponse`) drops `statistics` (retired) and adds:

```text
progression: { level: Int, xp: Int, nextLevelXp: Int? }              # null at level 100
matchRecord: { matchesPlayed: Int, matchesWon: Int, matchesDrawn: Int, matchesLost: Int, rankingPoints: Int }
feedbackReputation: { feedbackVoteCount: Int, feedbackAverageStars: Double? }  # null until first vote
```

No skills, no SP, no per-member breakdown, no feedback content/roster/private user data (R8). No other route gains these fields.

### Feedback-star reputation write path — R7 (structurally separate from R2/R4's transaction)

- Source: `MatchFeedbackTarget.stars` (1..5), one entry per `targets[]` element of a persisted `MatchFeedbackSubmission`.
- On `SubmitMatchFeedbackService.execute()`, **only** when `feedbackWriteRepository.insertSubmission()` returns `INSERTED`: for each of the submission's 1–2 `targets`, call a new `TeamRepository.applyFeedbackVote(teamId, stars): Boolean`, updating that team's `feedbackVoteCount`/`feedbackAverageStars` with the same running-average formula `Team.addVoteStatistics` already proved (`(oldAvg × oldCount + stars) / (oldCount + 1)`).
- `IDEMPOTENT` (duplicate resubmission with identical targets) and `CONFLICT` (rejected before persistence) never trigger a reputation update — no double counting.
- **Not** wrapped in a new Mongo transaction alongside the submission insert (see Adversarial Review — this is a deliberate, bounded, documented trade-off, not an oversight).
- **No historical backfill.** Every team starts at `feedbackVoteCount = 0`/`feedbackAverageStars = null` and accumulates only from `#43`'s deploy forward — consistent with R3's stated defaults and the spec's Out of Scope "historical recomputation" exclusion, even though real pre-existing `match_votes` data exists. **CONFIRMED by the CEO on 2026-08-04** — see *Open Decisions* below (now closed as confirmed).
- **Not gated by `MATCH_RESULT_PROGRESSION_ENABLED`.** Feedback submission is already a live, ungated flow; gating its aggregate write behind the match-award flag would require inventing conditional logic inside a code path R9's flag was never designed to touch. See *Activation Strategy* below.

## Transaction Architecture (extends, does not fork) — R2/R4

1. `MatchResultUnitOfWork.Scope` gains `suspend fun updateTeamState(teamId: Id, progression: TeamProgression, matchRecord: TeamMatchRecord): Boolean` — **one** combined conditional update per team (not two), since R4 requires progression and match-record to land together as part of the same "direct state update."
2. `MatchResultUnitOfWorkMongo.SessionScope.updateTeamState()` implements it via a new `scopedTeamStateUpdate(progression, matchRecord): Bson` free function (same pattern as the existing `scopedUserProgressionUpdate`), applied against the **existing raw** `teams: MongoCollection<TeamDocument>` field already opened in `MatchResultUnitOfWorkMongo` — no `TeamRepositoryMongo` refactor, no new collection, no new session.
3. `MatchXpAward.create()` gains `localTeamId`/`visitTeamId` parameters (both already resolved as `match.localId`/`match.visitId` in `ReportMatchResultService`) and returns non-empty `teamAwards` using new team-specific `TEAM_WIN_XP=100`/`TEAM_DRAW_XP=50`/`TEAM_LOSS_XP=20` constants over the same `TERMINAL_CONSENSUS_STATES` guard already used for player awards.
4. `ReportMatchResultService.applyAward()` extends the existing single awarding block: after the existing per-user `updateUserProgression` loop, resolve both teams' current `TeamProgression`/`TeamMatchRecord` (already fetched as `localTeam`/`visitTeam` locals), apply `TeamProgression.gainXp(teamAward.xp)` and `TeamMatchRecord.recordMatch(teamAward.outcome)`, and call `updateTeamState` for each team inside the same transaction. Any failure aborts the whole transaction exactly as today.
5. `MatchXpAwardDocument.fromDomain()` drops the `require(award.teamAwards.isEmpty())` guard and maps `teamAwards` the same way `userAwards` is already mapped.
6. No second `MongoCollection`, no second session, no second retry loop for the award path — the existing `MatchResultUnitOfWorkMongo.execute()` transient-transaction retry and commit-retry logic is reused unmodified; only `SessionScope` gains one new method and the existing `teams` collection gains one more write per award.

## Migration

- `TeamDocument` gains decode-safe defaults for all 8 new flat fields (`level=1`, `xp=0`, `matchesPlayed=0`, `matchesWon=0`, `matchesDrawn=0`, `matchesLost=0`, `rankingPoints=0`, `feedbackVoteCount=0`, `feedbackAverageStars=null`) and **drops** `statistics`/`StatisticsDocument`. Kotlinx serialization decode of legacy documents still carrying the old `statistics` sub-document must be verified lenient (unknown-field-tolerant) — covered by an explicit new decode test rather than assumed.
- A new idempotent startup `TeamStateMigrationMongo` (modeled 1:1 on `#19`'s `UserProgressionMigrationMongo`), wired next to the existing player migration call in `RoutingPlugin.kt`, backfills only teams missing the new fields with the defaults above. It does **not** scan `match_xp_awards`/`match_votes` history — no reconstruction, matching R9's precedent and the Out-of-Scope exclusion (see R7's *no historical backfill* decision above).
- Rollback before activation is code/config rollback (no cutover flag ever flips in this feature). No reverse migration is authorized here, matching `#19`'s policy.

## Activation Strategy — R9 (single flag, no second lever)

R9 confirms activation is one build/deploy-time flag flip (`MATCH_RESULT_PROGRESSION_ENABLED`, unchanged constant name/mechanism from `#19`) — no environment variable, no time-based cutover. This plan keeps exactly that one lever and does **not** add a second:

- **Match-derived state (progression, match record, ranking points):** already gated end-to-end — `executeTransactionally()` (and therefore the new team-award/match-record write) only runs when `progressionEnabled` is `true`. Flipping the single existing constant activates player XP, team XP, team match record, and ranking points **jointly by construction**, exactly satisfying AC7.
- **Feedback-star reputation:** intentionally **not** gated by the same constant (see Frozen Contracts above) — feedback submission is a pre-existing, already-live, ungated flow; gating its new aggregate write would require inventing a second conditional in an unrelated code path, which is closer to a second lever than R9 intends. The write side accumulates immediately on `#43`'s deploy; the read side (`GET /team/{id}` progression/matchRecord/feedbackReputation block) is additive JSON, unconditionally returned once `#43` deploys — match-derived fields read as honest all-zero/level-1 pre-flip (not a leak, just "hasn't played under the new system yet"), and feedback-derived fields show real, live, accumulating data immediately (desirable, since feedback itself was never gated).

**Open decisions — CONFIRMED by the CEO on 2026-08-04** (both narrower than R9's own activation question; the CEO confirmed the CTO's proposed defaults without changes; both are now closed, not open):

1. **R5 constant — CONFIRMED.** `base=500, increment=25` (5× the player curve, `500 + 25 × (level − 1)`), exactly as proposed above. No further constant change is authorized without a new planning decision reopening this item.
2. **R7 historical backfill — CONFIRMED.** No backfill: every team starts at 0 votes and accumulates `feedbackVoteCount`/`feedbackAverageStars` only from `#43`'s deploy forward, consistent with the spec's Out-of-Scope "historical recomputation" exclusion. Option A (backfilling from pre-existing `match_votes` at migration time) is explicitly declined and remains out of scope unless a future planning decision reopens it.

Both frozen contracts above (R5's `LevelCurve(baseXp = 500, incrementXp = 25)` and R7's "no historical backfill" write path) are final as written in this plan — this confirmation changes no other section. **Work start (branch creation, `tch-developer` dispatch) remains a separate, explicit CEO authorization, not granted by this planning-gate closure.**

## Affected Repositories and Routes

| Repo | Source → target | Branch | Planned responsibility |
|---|---|---|---|
| `Arzov/arz-org` | `main` → `main` | `stg/43-team-progression` | Coordinator; central PR carries `work:final` and closes `#43` only after participating PRs merge. |
| `Arzov/stg-api` | `dev` → `dev` | `feat/stg-43-team-progression` | Domain (`TeamProgression`/`TeamMatchRecord`/`TeamFeedbackReputation`, shared curve extraction, `MatchXpAward` team resolution, feedback-vote wiring), migration, transaction/ledger extension, team-profile route/DTO, API `V3`. |
| `Arzov/stg-app` | `dev` → `dev` | `feat/stg-43-team-progression` | Team progression/match-record/reputation domain mapping, `TeamProfileScreen` display, localization, app `V3`. |

Child PRs cite `Arzov/arz-org#43` without a closing keyword and never carry `work:final`. No route changes a submodule pointer. No branch is created by this planning pass — only at approved work start.

## Implementation Dependency Graph

```text
S  API shared LevelCurve engine (core/shared) + PlayerProgression refactor to reuse it
│
A  API Team domain: TeamProgression/TeamMatchRecord/TeamFeedbackReputation,          depends on S
   Team/TeamDocument field replacement (retire Statistics), migration
B  App Team domain: mirrors A (progression/matchRecord/reputation, retire            independent
   TeamStatistics), Team model fields
│
├─ C  API MatchXpAward team-award resolution + ledger guard removal                  depends on A
├─ D  API MatchResultUnitOfWork/Mongo updateTeamState + ReportMatchResultService     depends on A, C
├─ E  API team-profile DTO/route (GET /team/{id}), retire StatisticsResponse         depends on A
├─ F  API feedback-vote wiring: TeamRepository.applyFeedbackVote,                    depends on A
│     TeamRepositoryMongo impl, SubmitMatchFeedbackService integration
│
├─ G  App team-profile DTO mapping + TeamProfileScreen progression/                  depends on B, E (contract)
│     match-record/reputation UI. CTO fan-in correction (2026-08-04, see tasks.md
│     B4/B5 divergence note): G now also finishes the `Team.kt`/`TeamStatistics`
│     migration Node B could not safely complete in isolation (its only real
│     caller, `TeamWebRepository.kt`, is itself a G file) — G depends on B for the
│     new value-object *types* as before, and additionally now owns retiring
│     `Team.statistics`/`TeamStatistics` in the same commit as its own wiring.
│
└─ H  V1 static + V3 fan-in (transaction integration, formulas, DTO parity,          depends on D, E, F, G
      feedback-vote consistency, curve constants)
```

`S`, `A`, and `B` are the only cross-node blockers; `E`, `F` are repository-internal-disjoint and can run in parallel with `C`/`D` once `A` lands. `G` needs `E`'s frozen DTO contract but not `C`/`D`/`F`'s internals. `H` is CTO-owned fan-in.

## Validation Strategy — V3 Before Merge

### API

- Domain tests: shared `LevelCurve` boundary/carry/cap reused correctly by both curves at their own constants (no drift in `PlayerProgression`'s existing numeric output after extraction); `TeamProgression` defaults/curve/carry/cap at `base=500,increment=25`; `TeamMatchRecord` defaults and per-outcome increments (`matchesPlayed`/`Won`/`Drawn`/`Lost`/`rankingPoints`); `TeamFeedbackReputation` running-average math including the first-vote transition from `null` to a real average; 100/50/20 team amount correctness per outcome.
- Migration tests: missing-field backfill for all 8 new fields, idempotent rerun, no overwrite, no `statistics` sub-document left behind, no match/feedback history scan (mirrors `UserProgressionMigrationMongoTest`).
- Transaction integration tests on the existing LOC replica set: first coincident consensus awards both teams' progression + match record + ranking points atomically alongside user awards; partial/discrepant/ineligible/pre-cutover results grant nothing to teams either; concurrent/repeated submissions cannot double-award a team; injected failure rolls back user, team-progression, and team-match-record writes together (no partial finalization split across any of them).
- Feedback tests: `applyFeedbackVote` fires exactly once per target on `INSERTED`, never on `IDEMPOTENT`/`CONFLICT`; substitute submissions (2 targets) increment both teams; roster submissions (1 target) increment only the opposing team; running average matches the formula for a multi-vote sequence.
- Route tests: `GET /team/{id}` returns `progression`/`matchRecord`/`feedbackReputation`, `nextLevelXp` null at level 100, `feedbackAverageStars` null at zero votes, no `statistics`/skills/SP field ever appears for a team, no sensitive/private data added (`SensitiveFieldsNotExposedTest` extended, not just adjusted).
- `./gradlew clean test` plus changed-code line/branch/function coverage at or above 95%, compiler warnings review, `git diff --check` — same bar `#19` used.

### App

- Domain/mapping tests: `TeamDetailResponse` → domain mapping for the three new blocks, level-100 display, undefined-average display at zero votes, no allocation UI ever rendered for a team.
- UI/static contract checks: localized fallback/Spanish/English keys for team level/XP/match-record/reputation display, accessibility labels, confirmation that no feedback content/roster/private data is newly exposed (R8).
- Full available shared/Android/iOS-compilable verification, changed-code coverage at or above 95%, compiler warnings review, `git diff --check`.

### Fan-in

- Search for: any reintroduced player-XP amount or player-curve-constant reuse on the team path; any new cutover flag beyond the single existing constant; any historical-recompute code (match or feedback); any skills/SP field on `Team`/`TeamDocument`/`TeamResponse`; any lingering `Team.Statistics`/`GameCount`/`AverageVote`/`TotalVotes`/`StatisticsResponse`/app `TeamStatistics` reference; confirm `MATCH_RESULT_PROGRESSION_ENABLED` remains `false` through merge.
- Verify API/app DTO equality, branch/PR linkage, no gitlink change, no deployment mutation.

## Adversarial Review

Assessment: ⚠️ Risky but controlled — comparable shape to `#19`, now with a second, deliberately-not-transactional write path (feedback reputation) added alongside the extended award transaction.

- **HIGH — extending the shared curve engine could silently change player-progression behavior.** `PlayerProgression.xpRequiredAt` is currently private; extraction into a shared, parameterized `LevelCurve` must not change its numeric output for any existing level. Mitigation: extraction is a pure refactor step (`S`) with its own before/after equivalence tests, done and verified before any team-specific logic is added — same discipline the prior plan already established for this exact risk.
- **HIGH — adding a second progression + match-record write inside the same award transaction increases the write set touched per commit/retry cycle.** A transient-transaction retry now re-runs 1 result write + up to N user writes + 2 team-state writes + 1 ledger insert. Mitigation: no new retry logic introduced — the existing bounded `MAX_TRANSACTION_ATTEMPTS`/`MAX_COMMIT_ATTEMPTS` already tolerates an arbitrary write set; integration tests must explicitly cover the enlarged write set under injected failure.
- **MEDIUM — feedback-vote aggregation is deliberately non-transactional with the immutable submission insert.** A crash between `insertSubmission` (succeeds) and `applyFeedbackVote` (never runs) leaves `feedbackVoteCount`/`feedbackAverageStars` transiently understated — never overstated, and never permanently wrong, because `match_votes.targets[].stars` remains the complete, immutable source of truth and a future idempotent reconciliation job can always recompute the exact correct cumulative value. Explicitly not mitigated with a new second transactional engine in this plan (would violate R1's "no second progression engine" spirit applied to a new surface) — flagged as an accepted, bounded, monitorable risk rather than a gap to silently ignore.
- **MEDIUM — removing the `require(award.teamAwards.isEmpty())` guard removes a fail-closed safety net `#19` deliberately installed.** Mitigation: the guard is replaced, not deleted-and-forgotten — `MatchXpAward.create()` itself becomes the single source of non-empty `teamAwards`, and fan-in must confirm no other call site can construct one with team data before activation.
- **MEDIUM — retiring `Team.Statistics`/`GameCount`/`AverageVote`/`TotalVotes` is a public-API-shape change (`TeamResponse.statistics` disappears).** Confirmed safe because the field is always-zero/never-written/never-rendered today (see Current-State Findings), but fan-in must re-verify that claim against the actual merged diff (not just this investigation) before treating it as low-risk, and `SensitiveFieldsNotExposedTest`/app-side DTO tests must be updated in the same PR, not left stale.
- **LOW — additive `TeamResponse.progression`/`matchRecord`/`feedbackReputation` fields are backward compatible;** old app clients ignore them until the app-side change ships, same additive-JSON reasoning `#19` used for `UserDtos`.

## Out of Scope

Team skills/SP, seasons, decay, historical recomputation (match or feedback), the official ranking/leaderboard feature (`#20`) itself, any new/second cutover flag or env-var wiring, deployment, release promotion, and activation before `#19` and `#43` are both complete and jointly approved.
