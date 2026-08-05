# Plan — Team Rankings

Status: planning gate complete — spec R1-R7/AC1-AC6 already fully decided by the CEO (2026-07-31), no open product decision remains; this plan proposes the engineering design (endpoint shape, cursor encoding, index design, app placement) needed to execute it. Work start (branch creation, `tch-developer` dispatch) requires a separate explicit CEO authorization, not granted by this plan · Owner: CTO · Date: 2026-08-05

Central child: `Arzov/arz-org#20` (initiative `Arzov/arz-org#47`) · Direct predecessor: `#43` (CLOSED/merged)

## Planning Decision

Build team rankings as **pure read-side consumers** of the state `#43` already ships on `Team`/`TeamDocument` — `progression.level`, `progression.xp`, `matchRecord.matchesPlayed`, and `createdAt`. No new write path, no new collection, no new ledger, and no new cutover flag (the `MATCH_RESULT_PROGRESSION_ENABLED` flag was fully retired earlier this session — progression/match-record writes are unconditional since deploy; this plan must not reintroduce any activation gate). "Post-cutover validated match" (R1) requires no new field: `matchesPlayed` only ever increments on a captain-coincident, awardable match result (`#43`'s R2/R6 gate) and only from `#43`'s deploy forward (no historical backfill, confirmed by the CEO 2026-08-04) — it already *is* the exact "post-cutover validated matches" count R1/R2/R3/R6 need.

One new endpoint (`GET /team/rankings`) parameterized by a `type` selector (`progression` | `activity`) serves both R2 and R3 tabs — not two endpoints — since eligibility filter, pagination mechanics, cursor shape, and response DTO are otherwise identical; only the Mongo sort tuple and its backing index differ per type. This mirrors the codebase's existing preference for one parameterized route over near-duplicate routes (e.g. `search`/`searchNearby` stay separate because their filter semantics genuinely differ; rankings' two "modes" differ only in sort order, which is a query concern, not a route concern).

Keyset ("seek") pagination replaces the codebase's usual `skip`/`limit` idiom (used today by `search`, `searchNearby`, `get-team-messages`) specifically because R5 requires **stable ties across pages** at collection sizes where `skip` visibly drifts under concurrent writes — this is the first keyset-cursor endpoint in `stg-api`; nothing existing is reused for the cursor mechanics themselves, only the existing compound-index precedent (`OfferRepositoryMongo`, `MatchFeedbackRepositoryMongo`) for the *index* side.

## Current-State Findings

- `Arzov/stg-api` — `TeamMatchRecord.kt`/`TeamProgression.kt` (`core/team/`) already carry exactly `matchesPlayed`/`matchesWon`/`matchesDrawn`/`matchesLost`/`rankingPoints` and `level`/`xp`/`xpRequiredForNextLevel()`. `Team.kt` already carries `createdAt: Instant` and `id: Id`. `TeamDocument.kt` already persists all of these as flat, decode-safe fields (`level`, `xp`, `matchesPlayed`, `rankingPoints`, etc., `createdAt`).
- **R2/R3 do not use `matchesWon`/`matchesDrawn`/`matchesLost`/`rankingPoints` at all.** Both sort tuples (R2: level, xp, matches, createdAt, id; R3: matches, level, xp, createdAt, id) and R6's field allowlist (rank, identity/display, level, XP, next-level XP, validated matches) are silent on win/draw/loss breakdown and ranking points. `TeamMatchRecord.kt`'s own doc comment ("`#20` will consume `matchesPlayed`/`matchesWon`/`matchesDrawn`/`matchesLost`/`rankingPoints` once built") is therefore only partially accurate — confirmed against the approved spec text, not a gap in this investigation. `rankingPoints`/W-D-L breakdown remain used only by `TeamProfileScreen`'s existing per-team display (`#43`), not by ranking sort or the ranking response. No spec ambiguity here — R2/R3/R6 are explicit and were approved 2026-07-31; flagged for CEO visibility only, not as an open decision.
- `TeamRepositoryMongo.kt` — existing `ensureIndexes()` only creates a `geo2dsphere("location")` index; called from `RoutingPlugin.kt` alongside every other repo's `ensureIndexes()` at startup (same wiring point this plan reuses). No cursor/keyset pagination precedent anywhere in `stg-api`; every existing list endpoint (`search`, `searchNearby`, `get-team-messages`, `search-user`) uses unbounded `page`/`size` with silent `toIntOrNull() ?: default` (no upper-bound enforcement) — R5's "enforce size bounds ... reject malformed cursors" (AC3) is a stricter contract than any existing route and must not be weakened to match old precedent.
- `TeamRoutes.kt` — all `/team/*` routes sit inside one `authenticate("jwt") { route("/team") { ... } }` block; `GET /team/rankings` fits directly alongside `get-team`/`search-user` with zero new auth plumbing (R4's "authenticated-only" is free).
- `TeamDtos.kt` — `TeamProgressionResponse.fromDomain()` is the exact `level`/`xp`/`nextLevelXp` mapping the ranking entry needs; reused as-is rather than re-derived.
- App side — `PlayScreen.kt` renders exactly two `PlayModeCard`s (Legend, Kickoff) side by side under "Play"; R7 explicitly forbids a third `PlayModeCard` (rankings is "a secondary entry ... not a third play mode"). `MainScreen.kt` is a hand-rolled `MainNavState` sealed-state machine (not Compose Navigation) — `Screen.Kickoff`/`Screen.Legend` are dispatched from a top-level `when`, wired from `PlayScreen`'s `onLegendClick`/`onKickoffClick` callbacks; a `MainNavState.TeamRankings` entry plus a new `onTeamRankingsClick` callback is the direct, precedent-following extension point.
- App side — `TeamSummary.kt` (`core/team/`) is the existing "safe subset of `Team`" app-side shape (`id`/`name`/`nickname`/`acronym`/`logoUrl` + optional `feedbackReputation`, from unrelated/unplanned `#133`). It is **not** reused for ranking entries as-is: it carries no `level`/`xp`/`validatedMatches`/`rank`, and reusing it would either bolt unrelated optional fields onto a ranking-specific shape or force `#133`'s undecided contract into this plan. A new, purpose-built `TeamRankingEntry` domain model is cleaner and keeps `#20` fully decoupled from `#133` (still `state:todo`, no plan).
- Existing repo-wide index precedent: simple unconditional `collection.createIndex(...)` calls inside `ensureIndexes()` (`TeamRepositoryMongo`, `OfferRepositoryMongo`, etc.) — idempotent, no diffing needed for a first-time index add. `MatchFeedbackRepositoryMongo`'s add/remove index-diffing machinery exists only because that collection's indexes have changed shape across multiple past features; not needed here since these are brand-new indexes with no prior shape to migrate away from.

## Frozen Contracts

### Endpoint (new, additive) — R2/R3/R4/R5/R6

```text
GET /team/rankings?type={progression|activity}&size={1..50, default 20}&cursor={opaque, optional}
Auth: required (existing "jwt" authenticate block)

type=progression (R2 sort): level DESC, xp DESC, matchesPlayed DESC, createdAt ASC, _id ASC
type=activity    (R3 sort): matchesPlayed DESC, level DESC, xp DESC, createdAt ASC, _id ASC
Eligibility (R1, both types): matchesPlayed >= 3

200 → TeamRankingsResponse { entries: [TeamRankingEntryResponse], nextCursor: String? }
  TeamRankingEntryResponse {
    rank: Int                 # absolute rank (R5), 1-based, computed server-side
    id, name, nickname, acronym, logoUrl: String?   # identity/display only (R6)
    level: Int, xp: Int, nextLevelXp: Int?            # TeamProgressionResponse shape, reused
    validatedMatches: Int                             # = matchRecord.matchesPlayed
  }
  # No matchesWon/matchesDrawn/matchesLost/rankingPoints/feedbackReputation/location/
  # captainId/members/roster/feedback content ever appears (R6).

400 → missing/invalid `type`; `size` non-numeric, <= 0, or > 50 (bound enforced, not silently
      clamped — AC3 "enforce size bounds" is read as reject-on-violation, not clamp-on-violation,
      since it is listed as a distinct failure mode alongside "reject malformed cursors"); `cursor`
      that fails to decode, fails shape validation, or was minted for the other `type`.
401 → unauthenticated (existing JWT middleware behavior, unchanged).
```

### Cursor design (new engineering pattern, no product-facing shape) — R5

Opaque, server-defined, base64-encoded JSON, never a raw page number:

```text
{ "type": "progression"|"activity", "rank": Int,
  "level": Int, "xp": Int, "matchesPlayed": Int, "createdAtEpochMs": Long, "id": String }
```

- `rank` is the absolute rank of the **last entry already returned**; the next page's first entry is `rank + 1`. This avoids a `countDocuments()`/full-scan per page — rank is carried forward token-to-token, not recomputed from scratch. Page 1 (no cursor) starts at `rank = 1`.
- The keyset ("seek") filter re-derives the standard multi-field inequality chain from the cursor's stored tuple, matching the requested `type`'s sort tuple exactly (e.g. for `progression`: `level < L OR (level = L AND xp < X) OR (level = L AND xp = X AND matchesPlayed < M) OR (level = L AND xp = X AND matchesPlayed = M AND createdAt > C) OR (... AND createdAt = C AND _id > I)`), combined via `$and` with the `matchesPlayed >= 3` eligibility filter.
- A cursor whose embedded `type` does not match the request's `type` is rejected as malformed (400) — prevents silently mixing progression/activity pagination state.
- Decode/shape/type validation happens once, in one shared decoder used by both `type`s — not duplicated per tab.

### Mongo indexes (new) — supports both R2 and R3 without a full collection scan

```text
idx_team_ranking_progression: { level: -1, xp: -1, matchesPlayed: -1, createdAt: 1, _id: 1 }
  partialFilterExpression: { matchesPlayed: { $gte: 3 } }
idx_team_ranking_activity:    { matchesPlayed: -1, level: -1, xp: -1, createdAt: 1, _id: 1 }
  partialFilterExpression: { matchesPlayed: { $gte: 3 } }
```

Partial (not full-collection) indexes deliberately exclude ineligible teams (< 3 validated matches) from the index entirely — every early-stage team (the large majority at any point in time) is never indexed for ranking, keeping both indexes small regardless of total team count. The application query's eligibility filter (`matchesPlayed >= 3`) is written to match the partial filter expression exactly, so Mongo can use the partial index for every ranking query, not just a subset.

Added via `TeamRepositoryMongo.ensureIndexes()` (two more `collection.createIndex(...)` calls, same idiom as the existing `geo2dsphere` line) — no index-diffing machinery needed (brand-new indexes, no prior shape to reconcile).

### App contract (additive) — R7

```text
core/team/TeamRankingEntry.kt          # new read-only domain model, mirrors the API DTO 1:1
app/team/GetTeamRankingsService.kt     # new app service: type + cursor + size -> page + nextCursor
infra/team/web/TeamRankingsWebRepository.kt (or a method added to the existing team web repo)
ui/play/screen/TeamRankingsScreen.kt   # new screen: Progression / Validated Matches tabs,
                                        # infinite-scroll pagination (same "hasMore"/"loadMore"
                                        # pattern MatchTimeline/KickoffScreen already use),
                                        # loading/empty/error states, cutover-copy notice (AC5)
```

`PlayScreen.kt` gains one new secondary entry point (a text link/small button, not a third
`PlayModeCard`) placed below the existing Legend/Kickoff row — exact visual treatment is an
implementation-time UI decision, not a planning decision; the constraint is R7's "secondary
entry... not a third play mode," which is unambiguous. `MainScreen.kt` gains `MainNavState.TeamRankings`
and one new `when` branch dispatching `TeamRankingsScreen(...)`, following the existing
`MainNavState.Legend`/`MainNavState.Kickoff` precedent exactly (including inclusion in the two
`listOf(... MainNavState.Legend, MainNavState.Kickoff ...)` guard lists at `MainScreen.kt:534`/`553`
if their purpose — currently gating dialog/patch-flow suppression — applies equally to a
non-transactional rankings screen; verified at implementation time, not assumed here).

## Migration

No document migration. No new fields on `Team`/`TeamDocument` — every field the ranking query reads
already exists and is already backfilled by `#43`'s `TeamStateMigrationMongo`. The only new persistent
artifact is the two Mongo indexes above, created idempotently at startup exactly like every other
`ensureIndexes()` call in the codebase.

## Affected Repositories and Routes

| Repo | Source → target | Branch | Planned responsibility |
|---|---|---|---|
| `Arzov/arz-org` | `main` → `main` | `stg/20-team-rankings` | Coordinator; central PR carries `work:final` and closes `#20` only after participating PRs merge. |
| `Arzov/stg-api` | `dev` → `dev` | `feat/stg-20-team-rankings` | `GET /team/rankings` route, ranking domain/query (repository method, cursor codec, two-tuple sort), two new partial Mongo indexes, API `V3`. |
| `Arzov/stg-app` | `dev` → `dev` | `feat/stg-20-team-rankings` | `TeamRankingEntry` domain model, `GetTeamRankingsService`, `TeamRankingsWebRepository`, `TeamRankingsScreen` (tabs, pagination, states), `PlayScreen`/`MainScreen` wiring, localization, app `V3`. |

Child PRs cite `Arzov/arz-org#20` without a closing keyword and never carry `work:final`. No route changes a submodule pointer. No branch is created by this planning pass — only at approved work start.

## Implementation Dependency Graph

```text
A  API ranking query: repository port method + Mongo implementation (two-tuple sort,
   eligibility filter, cursor codec, two new partial indexes)
│
├─ B  API route (GET /team/rankings) + DTOs (TeamRankingEntryResponse/TeamRankingsResponse),   depends on A
│     size/cursor/type validation and 400 responses
│
└─ C  App TeamRankingEntry model + GetTeamRankingsService + TeamRankingsWebRepository,          depends on B (contract)
      matching B's frozen DTO shape exactly
      │
      D  App TeamRankingsScreen (tabs, pagination, loading/empty/error, AC5 cutover copy),      depends on C
         PlayScreen secondary entry, MainScreen wiring, localization (es/en)
│
E  V1 static + V3 fan-in (index usage, ordering/tie/cursor correctness, privacy field           depends on B, D
   allowlist, API/app contract parity, changed-code coverage)
```

`A` is the only cross-node blocker. `B` and `C`/`D` are otherwise repository-disjoint and can be
reviewed independently once `A`'s port method signature and `B`'s DTO shape are frozen. `E` is
CTO-owned fan-in.

## Validation Strategy — V3 Before Merge

### API

- Domain/query tests: eligibility boundary (exactly 2 vs exactly 3 `matchesPlayed`), both sort tuples' full tie-break chain (identical level+xp+matches → createdAt, then identical createdAt → `_id`), cursor round-trip (encode → decode → re-derive identical seek filter), cursor type-mismatch rejection, malformed-cursor rejection (bad base64, bad JSON, missing field), `size` boundary (`0`, `1`, `50`, `51`, non-numeric) all correctly accepted/rejected per the Frozen Contract.
- Index tests/verification: confirm both partial indexes exist after `ensureIndexes()` (mirrors existing `geo2dsphere` index-presence coverage in `TeamRepositoryMongoTest`, if one exists, or a new equivalent) and that an eligible/ineligible mixed fixture set returns only eligible teams without a full collection scan assumption baked into the test (i.e., assert output correctness, not `explain()` internals, unless the repo already has an `explain()`-based test precedent to follow).
- Route tests: `GET /team/rankings` requires authentication (401 unauthenticated), returns only the R6-approved fields (no `matchesWon`/`matchesDrawn`/`matchesLost`/`rankingPoints`/`feedbackReputation`/location/captainId/members/roster ever appears — extend `SensitiveFieldsNotExposedTest` the same way `#43`'s `E4` did), `rank` is contiguous and 1-based across a multi-page walk for both `type`s, empty-result shape when zero teams are eligible.
- `./gradlew test` (per `stg-api/README.md`); this repository configures no automated coverage tool, so ≥95% changed-code coverage (AC6) is a manual diff-review bar, not a tool-reported number — same convention `#43`'s `H2` used.

### App

- Domain/mapping tests: `TeamRankingEntry` deserializes the frozen API contract exactly; pagination state machine (`hasMore`/`loadMore`/cursor carry-forward) mirrors `MatchTimeline`'s/`KickoffScreen`'s existing tested pattern; tab switching resets pagination state per tab without leaking one tab's cursor into the other.
- UI/static contract checks: loading/empty/error/pagination/tab-switching/navigation states (AC4) all reachable; localized fallback/Spanish/English strings for rankings title, both tab labels, cutover-history copy (AC5), empty/error copy; accessibility labels present; confirm no roster/feedback/private-user data is ever rendered (R6/R8-equivalent privacy bar).
- `./gradlew :composeApp:testDebugUnitTest` and `./gradlew :composeApp:iosSimulatorArm64Test` (per `stg-app/README.md`); same manual changed-code coverage bar as the API side (README states no automated coverage tool is configured).

### Fan-in

- Search for: any reintroduced `MATCH_RESULT_PROGRESSION_ENABLED` (or any new) cutover flag anywhere in this feature's diff; any response field outside R6's exact allowlist; any third `PlayModeCard` on `PlayScreen`; any `skip`/`limit`-based pagination smuggled in instead of the keyset cursor; any cross-`type` cursor reuse; confirm API/app DTO equality and no gitlink/deployment mutation.

## Adversarial Review

Assessment: Low-to-moderate risk — pure read-side feature, no transaction/ledger surface, but the first keyset-cursor pagination in the codebase and two new compound indexes are genuinely new patterns that deserve scrutiny.

- **MEDIUM — first keyset-cursor implementation in `stg-api`; a subtly wrong seek-filter chain silently drops or duplicates teams across pages instead of failing loudly.** Mitigation: the multi-field tie-break chain is fully specified in this plan's Frozen Contracts (not left to implementation-time judgment), and V3 explicitly requires a full multi-page walk asserting contiguous rank with no gap/duplicate, plus an explicit degenerate-tie fixture (several teams sharing identical level/xp/matches/createdAt, differing only by `_id`).
- **MEDIUM — "live rather than snapshot-consistent" (R4) means a team's rank can visibly shift between two page requests if its state changes mid-scroll.** This is an explicit, approved product decision (R4), not an implementation gap — flagged here only so V3 does not mistakenly try to "fix" it with snapshot semantics that would contradict the spec.
- **LOW — partial-index query filter must match the partial filter expression exactly (`matchesPlayed: {$gte: 3}`) or Mongo silently falls back to a collection scan.** Mitigation: both the query eligibility filter and the index's `partialFilterExpression` are specified identically in this plan; V3 should assert correctness on a larger eligible+ineligible fixture set rather than assume the optimizer's choice.
- **LOW — reusing `TeamProgressionResponse`'s exact `level`/`xp`/`nextLevelXp` shape (rather than redefining it) keeps ranking entries consistent with `GET /team/get-team`,** but the ranking entry DTO must stay a distinct type (`TeamRankingEntryResponse`, not `TeamResponse`) so R6's field allowlist can never accidentally widen if `TeamResponse` gains a field later — the two response shapes must not be unified even though they overlap.
- **LOW — `#133` (unplanned, `state:todo`) also touches team display fields (`feedbackReputation` on list-style team payloads).** This plan deliberately does not add `feedbackReputation` to the ranking entry (R6 excludes it) and does not reuse `#133`'s app-side `TeamSummary` shape — no coupling between the two Issues; if `#133` is planned later, it does not need to revisit this plan.

## Out of Scope

Player rankings, seasons, resets, public/unauthenticated rankings, feedback-based ranking, rewards, sanctions, `matchesWon`/`matchesDrawn`/`matchesLost`/`rankingPoints` exposure on the ranking response, deployment, and release promotion.
