# Plan — Team Rankings

Status: planning gate complete — supersedes the plan dated 2026-08-05 09:xx (the first pass, whose implementation shipped as `stg-api#29`/`stg-app#27`/`arz-org#138`, all closed unmerged after the CEO's spec amendment). This plan is a rewrite from scratch, not a patch, matching the amended spec's R2/R3/R6/R7 (single ranking, W/D/L/points fields, embedded on `PlayScreen`). Work start (branch creation, `tch-developer` dispatch) requires a separate explicit CEO authorization, not granted by this plan · Owner: CTO · Date: 2026-08-05 (rewrite)

Central child: `Arzov/arz-org#20` (initiative `Arzov/arz-org#47`) · Direct predecessor: `#43` (CLOSED/merged)

## Why This Plan Replaces The Previous One

The CEO reviewed the first implementation and substantially rescoped the spec (`spec.md`, amended 2026-08-05): the Progression/Activity two-tab design becomes **one** table sorted by `rankingPoints`/`matchesPlayed` (football W/D/L scoring, `#43`'s R6/`TeamMatchRecord`), the response drops `level`/`xp`/`nextLevelXp` in favor of `matchesPlayed`/`matchesWon`/`matchesDrawn`/`matchesLost`/`rankingPoints`, and the app surface moves from a separate screen with secondary navigation to a component embedded directly inside `PlayScreen`. This is not a delta on the old design — the `type` selector, the two-tuple sort/index pair, and the entire `TeamRankingsScreen`/`MainNavState.TeamRankings` navigation surface disappear. The three draft PRs from the first pass were closed without merge (see the closing comments on `stg-api#29`, `stg-app#27`, `arz-org#138`), and their three temporary branches were deleted (nothing had merged, so no history was lost); fresh branches of the same names will be created only at the next authorized work-start dispatch.

## Planning Decision

Build team rankings as **pure read-side consumers** of the state `#43` already ships on `Team`/`TeamDocument`/`TeamMatchRecord` — `matchRecord.rankingPoints`, `matchRecord.matchesPlayed/Won/Drawn/Lost`, and `createdAt`. No new write path, no new collection, no new ledger, no cutover flag. "Post-cutover validated match" (R1) still needs no new field: `matchesPlayed` only increments on a captain-coincident, awardable match result (`#43`'s gate), from `#43`'s deploy forward — it already is R1's eligibility count.

**One** endpoint, **one** sort tuple, **one** partial index — the amended spec removes the `type` selector entirely, so there is no longer a parameterization question to resolve; `GET /team/rankings` is a plain keyset-paginated list, structurally simpler than the first pass, not a variant of it.

Keyset ("seek") pagination is unchanged from the first pass — R5's "stable ties across pages" still requires it over the codebase's usual `skip`/`limit` idiom. The mechanism (opaque base64-JSON cursor, `rank` carried token-to-token, multi-field seek-filter chain) is the one genuinely reusable piece of engineering from the first pass; only its field list shrinks (drops `type`/`level`/`xp`, gains `rankingPoints`).

## Current-State Findings

- `Arzov/stg-api` — `TeamMatchRecord.kt` (`core/team/`) already carries exactly `matchesPlayed`/`matchesWon`/`matchesDrawn`/`matchesLost`/`rankingPoints`, computed award-only via `recordMatch()` (win=+3, draw=+1, loss=+0), confirmed unchanged since `#43`. `Team.kt` already carries `createdAt: Instant` and `id: Id`. `TeamDocument.kt` already persists all of these as flat, decode-safe fields.
- **`TeamDtos.kt` already has `TeamMatchRecordResponse` with `TeamMatchRecordResponse.fromDomain()`** — the exact field set R6 now asks for (`matchesPlayed`/`matchesWon`/`matchesDrawn`/`matchesLost`/`rankingPoints`), already used by `TeamResponse.matchRecord` on `GET /team/get-team`. This is the direct analog of the first pass's `TeamProgressionResponse.fromDomain()` reuse, just for the new field set instead of the old one. The ranking route computes its response fields from the same domain values `fromDomain()` reads, without introducing a second field-mapping definition (see Frozen Contracts for the flat-vs-nested decision).
- First-pass artifacts confirmed present on the now-deleted `feat/stg-20-team-rankings` branch (read via `git show` before branch deletion, not reused as-is): `TeamRankingCursor.kt` (base64-JSON codec, decode/encode, typed rejection exceptions), `TeamRankingEntry.kt` (domain), `teamRankingEligibilityFilter()`/`teamRankingSortSpec()`/`teamRankingSeekFilter()`/`teamRankingQueryFilter()`/`teamRankingIndexSpecs` (all `internal` in `TeamRepositoryMongo.kt`), `TeamRepository.findRankings()` port default-`emptyList()` idiom, `TeamDtos.kt`'s `TeamRankingEntryResponse`/`TeamRankingsResponse`, and `TeamRoutes.kt`'s `teamRankingsRoute()` extracted-function idiom (mirrors `MatchRoutes.kt`'s `matchFeedbackRoutes` split). All of this is the correct *shape* to re-implement — cursor codec, seek-filter chain construction, partial-index idiom, rank-carry-forward math, route-split idiom — just re-keyed to one sort tuple instead of two and one field set instead of two. None of it is imported or copy-pasted forward (the old commits are gone with the branch); Node A rebuilds it fresh against this plan's Frozen Contracts.
- `TeamRepositoryMongo.kt` — `ensureIndexes()` today (on `dev`) creates only the pre-existing `geo2dsphere("location")` index; still the sole precedent to extend, exactly as before. No cursor/keyset pagination precedent anywhere else in `stg-api`; every existing list endpoint (`search`, `searchNearby`, `get-team-messages`, `search-user`) still uses unbounded `page`/`size`.
- `TeamRoutes.kt` — all `/team/*` routes sit inside one `authenticate("jwt") { route("/team") { ... } }` block; `GET /team/rankings` fits directly alongside `get-team`/`search-user`, zero new auth plumbing (R4).
- App side — `PlayScreen.kt` (on `dev`, confirmed clean of any first-pass artifact — `onTeamRankingsClick`, `team_rankings_entry_link`, etc. only ever existed on the deleted branch) renders exactly two `PlayModeCard`s (Legend, Kickoff) in a `Row`, then a `StgSubTitle` + `MatchTimeline` for "next matches", inside one outer `Column(Modifier.verticalScroll(scrollState))`. `MainNavState.kt`/`MainScreen.kt` have no rankings-related state; nothing to revert there — the first pass's `MainNavState.TeamRankings` never merged.
- App side — `strings.xml` (all three locale files) already has `team_stats_label_matches_played`/`_matches_won`/`_matches_drawn`/`_matches_lost`/`_ranking_points` (used today by `TeamProfileScreen.kt`'s per-team stats grid, `#43`). These are the exact labels the new embedded table's column headers need — reused verbatim, no new W/D/L/Points i18n keys required. Only the table's own title, empty/error copy, "load more" action, and the AC5 cutover notice are new keys.
- App side — `StgInfiniteScrollEffect` (`ui/shared/components/StgInfiniteScrollList.kt`) exists and is used by `MatchesScreen`/`HistoryScreen`/`RequestsScreen`/`SearchUserScreen`/`KickoffScreen`/`LegendScreen` — but every one of those hosts it as their **own screen's root-level** `LazyColumn`/`LazyRow`. Embedding the ranking table inside `PlayScreen`'s existing `Column(Modifier.verticalScroll(...))` means a nested `LazyColumn` would compete with the outer scroll container — a known Compose nested-scroll hazard this component is the first to actually hit (no existing embedded-list-inside-a-scrolling-screen precedent in this codebase). See Frozen Contracts for the resolution (explicit "load more" trigger, not infinite scroll) and Adversarial Review for the risk this avoids.
- `TeamSummary.kt` (`core/team/`, from unrelated `#133`) is still not reused for ranking entries, for the same reason as the first pass: it carries unrelated optional fields (`feedbackReputation`) and no W/D/L/points shape; a purpose-built `TeamRankingEntry` stays decoupled from `#133`.

## Frozen Contracts

### Endpoint (new, additive) — R2/R4/R5/R6

```text
GET /team/rankings?size={1..50, default 20}&cursor={opaque, optional}
Auth: required (existing "jwt" authenticate block)

Sort (R2): rankingPoints DESC, matchesPlayed DESC, createdAt ASC, _id ASC
Eligibility (R1): matchesPlayed >= 3

200 → TeamRankingsResponse { entries: [TeamRankingEntryResponse], nextCursor: String? }
  TeamRankingEntryResponse {
    rank: Int                                        # absolute rank (R5), 1-based, server-computed
    id, name, nickname, acronym, logoUrl: String?     # identity/display only (R6)
    matchesPlayed, matchesWon, matchesDrawn, matchesLost, rankingPoints: Int   # R6 flat field list,
      # values sourced the same way TeamMatchRecordResponse.fromDomain() already computes them from
      # TeamMatchRecord — no second field-mapping definition, just not re-exposed through that nested
      # DTO type (flat here, matching R6's literal field list and keeping the app-side model flat with
      # no unwrapping step; TeamResponse.matchRecord's *nested* shape stays exactly as-is, unaffected)
  }
  # No level/xp/nextLevelXp (removed by the amendment — R6), no feedbackReputation/location/
  # captainId/members/roster/feedback content (unchanged privacy bar).

400 → `size` non-numeric, <= 0, or > 50 (bound enforced, reject-on-violation not clamp, unchanged
      from the first pass's reading of AC3); `cursor` that fails to decode or fails shape validation.
      No `type` parameter exists, so there is no "invalid type" case and no cross-type cursor
      rejection case (both removed with the tabs).
401 → unauthenticated (existing JWT middleware behavior, unchanged).
```

### Cursor design (rebuilt, no product-facing shape) — R5

Opaque, server-defined, base64-encoded JSON, never a raw page number:

```text
{ "rank": Int, "rankingPoints": Int, "matchesPlayed": Int, "createdAtEpochMs": Long, "id": String }
```

- No `type` field — the first pass's cross-type mismatch rejection is removed entirely; there is only
  ever one ranking, so "malformed" (bad base64, bad JSON, missing field) is the sole rejection case.
- `rank` is the absolute rank of the last entry already returned; the next page starts at `rank + 1`
  (page 1, no cursor, starts at `rank = 1`) — same token-to-token carry-forward as the first pass, no
  `countDocuments()`/full-scan per page.
- The seek filter re-derives the standard 4-field inequality chain from the cursor's stored tuple:
  `rankingPoints < RP OR (rankingPoints = RP AND matchesPlayed < MP) OR (rankingPoints = RP AND
  matchesPlayed = MP AND createdAt > C) OR (rankingPoints = RP AND matchesPlayed = MP AND createdAt = C
  AND _id > I)`, combined via `$and` with the `matchesPlayed >= 3` eligibility filter.

### Mongo index (new, replaces the first pass's two) — supports R2 without a full collection scan

```text
idx_team_ranking: { rankingPoints: -1, matchesPlayed: -1, createdAt: 1, _id: 1 }
  partialFilterExpression: { matchesPlayed: { $gte: 3 } }
```

One partial index, not two — the amended spec has one sort tuple. Same partial-index rationale as
the first pass (ineligible teams, the majority at any point in time, are never indexed). Added via
`TeamRepositoryMongo.ensureIndexes()` — one more `collection.createIndex(...)` call, same idiom as the
existing `geo2dsphere` line. No index-diffing machinery (brand-new index, nothing to migrate away
from — the first pass's two indexes never reached a deployed environment, so there is no live index
to drop/rename).

### App contract (additive) — R7

```text
core/team/TeamRankingEntry.kt              # new read-only domain model, flat, mirrors the API DTO 1:1
app/team/GetTeamRankingsService.kt         # new app service: cursor + size -> page + nextCursor
infra/team/web/TeamRankingsWebRepository.kt (new sibling file, same reasoning the first pass used:
                                             # keeps TeamWebRepository's existing scope undisturbed)
ui/play/components/TeamRankingsSection.kt  # new embedded component (NOT a screen) — see below
```

**Embedding, not navigation (R7).** `TeamRankingsSection` is a `@Composable` rendered directly inside
`PlayScreen`'s existing `Column(Modifier.verticalScroll(scrollState))`, placed as its own titled
subsection (mirroring the existing `StgSubTitle` + content pattern already used for "next matches"),
positioned after the Legend/Kickoff `PlayModeCard` row — exact ordering relative to "next matches" is
an implementation-time UI decision, not a planning decision. `PlayScreen.kt` gains new parameters for
this section's state (`rankingEntries: List<TeamRankingEntry>`, `rankingIsLoading: Boolean`,
`rankingHasMore: Boolean`, `onLoadMoreRankings: () -> Unit`, `rankingError: String?`), following the
exact naming/shape convention its existing `matchesIsLoading`/`matchesHasMore`/`onLoadMoreMatches`
parameters already use for the "next matches" section — same call-site pattern, one more state group.
**No `MainNavState` entry, no new screen, no navigation callback, no third `PlayModeCard`.** The
call site that already owns match-pagination state (wherever `PlayScreen`'s `matchesIsLoading` etc.
are currently produced — verified at implementation time, not assumed here) gains the ranking
service call and its pagination state the same way, passed down as new `PlayScreen` parameters.

**Pagination trigger: explicit "load more", not infinite scroll (R5/AC4).** `StgInfiniteScrollEffect`
requires a `LazyListState` from a `LazyColumn`/`LazyRow` as the scroll trigger source; every existing
user of it hosts that `LazyColumn` as its own screen's scroll root. Nesting a nested-scrolling
`LazyColumn` inside `PlayScreen`'s existing outer `Column(Modifier.verticalScroll(...))` is a genuine
Compose nested-scroll hazard with no existing precedent in this codebase to follow safely. `Team
RankingsSection` therefore renders its (bounded, page-size-20-at-a-time) rows in a plain non-lazy
`Column` and appends a "load more" row/button when `rankingHasMore` is true, calling
`onLoadMoreRankings` on tap — fully satisfies R5's "bounded keyset pagination" and AC4's "pagination"
state without introducing infinite-scroll-inside-a-scrolling-screen risk. This is a genuine design
change from the first pass's (now-discarded) `TeamRankingsScreen`, which safely used infinite scroll
because it was the screen's own root list, not nested inside another scrolling container.

Column labels reuse the existing `team_stats_label_matches_played`/`_matches_won`/`_matches_drawn`/
`_matches_lost`/`_ranking_points` string keys (`#43`, already used by `TeamProfileScreen`) — no new
W/D/L/Points i18n keys. New keys: section title, empty state, error state, "load more" label, and
AC5's cutover-history notice, in all three locale files (`values`/`values-es`/`values-en`).

## Migration

None. No new fields on `Team`/`TeamDocument` — every field the ranking query reads already exists and
is already backfilled by `#43`'s `TeamStateMigrationMongo`. The only new persistent artifact is the
one Mongo index above, created idempotently at startup. No prior deployed index to drop or rename —
the first pass's two indexes never reached DEV/PRD.

## Affected Repositories and Routes

| Repo | Source → target | Branch | Planned responsibility |
|---|---|---|---|
| `Arzov/arz-org` | `main` → `main` | `stg/20-team-rankings` (recreated, same name, at next work start) | Coordinator; central PR carries `work:final` and closes `#20` only after participating PRs merge. |
| `Arzov/stg-api` | `dev` → `dev` | `feat/stg-20-team-rankings` (recreated, same name) | `GET /team/rankings` route (no `type` param), ranking domain/query (repository method, cursor codec, single sort tuple), one new partial Mongo index, API `V3`. |
| `Arzov/stg-app` | `dev` → `dev` | `feat/stg-20-team-rankings` (recreated, same name) | `TeamRankingEntry` domain model, `GetTeamRankingsService`, `TeamRankingsWebRepository`, `TeamRankingsSection` (embedded component, load-more pagination, states), `PlayScreen` wiring, localization, app `V3`. |

Child PRs cite `Arzov/arz-org#20` without a closing keyword and never carry `work:final`. No route
changes a submodule pointer. No branch is created by this planning pass — only at approved work start.

## Implementation Dependency Graph

```text
A  API ranking query: repository port method + Mongo implementation (single sort tuple,
   eligibility filter, cursor codec, ONE new partial index)                                — stg-api
│
├─ B  API route (GET /team/rankings, no `type` param) + DTOs (TeamRankingEntryResponse/
│     TeamRankingsResponse), size/cursor validation, 400 responses,   depends on A          — stg-api
│
└─ C  App TeamRankingEntry model + GetTeamRankingsService + TeamRankingsWebRepository,
      matching B's frozen flat DTO shape exactly,   depends on B (contract)                 — stg-app
      │
      D  App TeamRankingsSection (embedded, load-more pagination, loading/empty/error,
         AC5 cutover copy), PlayScreen wiring, localization (es/en),   depends on C          — stg-app
│
E  V1 static + V3 fan-in (index usage, ordering/tie/cursor correctness, R6 privacy
   allowlist — including confirming level/xp/nextLevelXp are ABSENT, no LazyColumn
   nested inside PlayScreen's verticalScroll Column, API/app contract parity,
   changed-code coverage)                            depends on B, D                        — CTO
```

`A` is the only cross-node blocker, same as the first pass. `B` and `C`/`D` are repository-disjoint
once `A`'s port signature and `B`'s DTO shape are frozen. `E` is CTO-owned fan-in.

## Validation Strategy — V3 Before Merge

### API

- Domain/query tests: eligibility boundary (exactly 2 vs exactly 3 `matchesPlayed`), the single sort
  tuple's full tie-break chain (identical rankingPoints+matchesPlayed → createdAt, then identical
  createdAt → `_id`), cursor round-trip (encode → decode → re-derive identical seek filter),
  malformed-cursor rejection (bad base64, bad JSON, missing field — no cross-type case anymore),
  `size` boundary (`0`, `1`, `50`, `51`, non-numeric).
- Index test: confirm `idx_team_ranking` exists after `ensureIndexes()`; eligible/ineligible mixed
  fixture returns only eligible teams.
- Route tests: `GET /team/rankings` requires authentication (401), returns only R6-approved fields
  (extend `SensitiveFieldsNotExposedTest` the same way `#43`'s E4 did — **explicitly assert
  `level`/`xp`/`nextLevelXp` are ABSENT**, not just that roster/captain/location/feedback are absent,
  since those three fields were present in the first pass's response and must not silently survive),
  `rank` is contiguous and 1-based across a multi-page walk, empty-result shape when zero teams are
  eligible.
- `./gradlew test` (per `stg-api/README.md`); manual changed-code coverage bar ≥95% (no automated
  coverage tool configured, same convention `#43`'s H2 used).

### App

- Domain/mapping tests: `TeamRankingEntry` deserializes the frozen API contract exactly (flat, no
  level/xp); pagination state machine (`hasMore`/`loadMore`/cursor carry-forward) is correct across a
  multi-page walk.
- UI/static contract checks: loading/empty/error/pagination states (AC4) all reachable from
  `TeamRankingsSection`; confirm it renders inside `PlayScreen`'s existing `Column` (no new screen, no
  `MainNavState` entry, no third `PlayModeCard`); confirm no `LazyColumn`/`LazyRow` is introduced for
  this section (the load-more decision above); localized/Spanish/English strings for the section
  title, load-more action, empty/error copy, AC5 cutover notice; accessibility labels present; no
  roster/feedback/private-user data ever rendered.
- `./gradlew :composeApp:testDebugUnitTest` and `./gradlew :composeApp:iosSimulatorArm64Test` (per
  `stg-app/README.md`); same manual changed-code coverage bar.

### Fan-in

- Search for: any reintroduced cutover flag; any response field outside R6's exact allowlist
  (explicitly confirm `level`/`xp`/`nextLevelXp` absent — regression risk from the first pass); any
  third `PlayModeCard` or new `MainNavState` entry on `PlayScreen`/`MainScreen`; any `skip`/`limit`
  pagination substituted for the keyset cursor; any `LazyColumn` nested inside `PlayScreen`'s outer
  `verticalScroll` `Column`; confirm API/app DTO equality and no gitlink/deployment mutation.

## Adversarial Review

Assessment: Low-to-moderate risk — pure read-side feature, no transaction/ledger surface, structurally
*simpler* than the first pass (one sort tuple, one index, no navigation surface), but the app-side
embedding introduces one genuinely new hazard the first pass never had to face.

- **MEDIUM — nesting a paginated list inside `PlayScreen`'s existing scrolling `Column` is a new
  pattern in this codebase (no prior embedded-list-inside-a-scrolling-screen precedent).** A naively
  nested `LazyColumn` risks nested-scroll conflicts (double-scroll, gesture stealing, or a crash from
  unbounded-height `LazyColumn` inside `verticalScroll`). Mitigation: this plan's Frozen Contract
  resolves it by design — a bounded non-lazy `Column` of rows plus an explicit "load more" trigger,
  not `StgInfiniteScrollEffect`/`LazyColumn`. V3 fan-in explicitly searches for a reintroduced
  `LazyColumn` in this component.
- **MEDIUM — first keyset-cursor implementation in `stg-api` (unchanged risk from the first pass,
  now re-scoped to one tuple instead of two).** A subtly wrong seek-filter chain silently drops or
  duplicates teams across pages. Mitigation: the 4-field tie-break chain is fully specified in Frozen
  Contracts; V3 requires a full multi-page walk asserting contiguous rank with no gap/duplicate, plus
  a degenerate-tie fixture (several teams sharing identical rankingPoints/matchesPlayed/createdAt,
  differing only by `_id`).
- **LOW — regression risk that `level`/`xp`/`nextLevelXp` silently reappear on the response,** since
  the first pass's `TeamRankingEntryResponse` had them and a careless re-implementation could copy
  that shape by habit. Mitigation: `SensitiveFieldsNotExposedTest`'s extension explicitly asserts
  their absence (not just roster/captain/location), called out by name in the Validation Strategy
  above, not left implicit in "R6-approved fields only."
- **LOW — partial-index query filter must match `partialFilterExpression` exactly
  (`matchesPlayed: {$gte: 3}`) or Mongo silently falls back to a collection scan.** Same mitigation as
  the first pass: both the query filter and the index spec are defined identically in Frozen
  Contracts; V3 asserts correctness on a mixed eligible/ineligible fixture.
- **LOW — reusing `TeamMatchRecordResponse`'s field values (via the same domain read
  `TeamMatchRecordResponse.fromDomain()` already performs) without reusing its nested DTO type**
  keeps `TeamRankingEntryResponse` a flat, distinct response shape — R6's allowlist can never
  accidentally widen if `TeamResponse`/`TeamMatchRecordResponse` gains a field later, since the
  ranking route builds its own flat fields explicitly rather than embedding the nested type.

## Out of Scope

Player rankings, seasons, resets, public/unauthenticated rankings, feedback-based ranking, rewards,
sanctions, level/XP display within the ranking table (remains team-profile-only, `#43`), deployment,
release promotion, and removing the `match_xp_awards` ledger (tracked separately, per the amended
spec's Out of Scope).
