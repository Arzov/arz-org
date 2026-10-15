# Plan — Team Rankings

Status: planning gate complete — supersedes the plan dated 2026-08-05 09:xx (the first pass, whose implementation shipped as `stg-api#29`/`stg-app#27`/`arz-org#138`, all closed unmerged after the CEO's spec amendment). This plan is a rewrite from scratch, not a patch, matching the amended spec's R2/R3/R6/R7 (single ranking, W/D/L/points fields, embedded on `PlayScreen`). Amended same day, second pass (spec R5/R6 second amendment): adds a `totalPages` count to the pagination response and a `level` display column — both additive to this rewrite, not a further rewrite; see the two new subsections under Frozen Contracts and the updated App contract below. Work start (branch creation, `tch-developer` dispatch) requires a separate explicit CEO authorization, not granted by this plan · Owner: CTO · Date: 2026-08-05 (rewrite, amended same day)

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
- **No `countDocuments()` precedent anywhere in `stg-api`** (confirmed by search — no existing repository method counts a collection today). `findRankings`'s total-page count (R5, second amendment) is the first use of this idiom; it reuses the *exact same* `teamRankingEligibilityFilter()` internal function the list query already builds (see Frozen Contracts below), so it queries against the identical shape the new `idx_team_ranking` partial index already covers (`partialFilterExpression: { matchesPlayed: { $gte: 3 } }` matches the count filter verbatim) — no second index, no full collection scan.
- **`Team.progression.level` (`core/team/TeamProgression.kt`) already exists** — confirmed unchanged since `#43`; no curve/engine work needed. `TeamDtos.kt`'s `TeamProgressionResponse.fromDomain()` maps `level`+`xp`+`nextLevelXp` together as a nested object, which is *not* reused for the ranking response (see Frozen Contracts below) — R6's second amendment adds only `level` back, `xp`/`nextLevelXp` stay excluded, so the ranking's domain/DTO types carry a bare `level: Int`, never a `TeamProgression`/`TeamProgressionResponse` value, which structurally forecloses the exact xp/nextLevelXp-reappears regression the Adversarial Review already flags below.
- `TeamRoutes.kt` — all `/team/*` routes sit inside one `authenticate("jwt") { route("/team") { ... } }` block; `GET /team/rankings` fits directly alongside `get-team`/`search-user`, zero new auth plumbing (R4).
- App side — `PlayScreen.kt` (on `dev`, confirmed clean of any first-pass artifact — `onTeamRankingsClick`, `team_rankings_entry_link`, etc. only ever existed on the deleted branch) renders exactly two `PlayModeCard`s (Legend, Kickoff) in a `Row`, then a `StgSubTitle` + `MatchTimeline` for "next matches", inside one outer `Column(Modifier.verticalScroll(scrollState))`. `MainNavState.kt`/`MainScreen.kt` have no rankings-related state; nothing to revert there — the first pass's `MainNavState.TeamRankings` never merged.
- App side — `strings.xml` (all three locale files) already has `team_stats_label_matches_played`/`_matches_won`/`_matches_drawn`/`_matches_lost`/`_ranking_points`/`_level` (used today by `TeamProfileScreen.kt`'s per-team stats grid, `#43`) — `team_stats_label_level` confirmed present verbatim. These are the exact labels the new embedded table's column headers need, level included — reused verbatim, no new W/D/L/Points/Level i18n keys required. Only the table's own title, empty/error copy, the "next page" action label, the "página X de Y" pattern string, and the AC5 cutover notice are new keys.
- App side — `StgInfiniteScrollEffect` (`ui/shared/components/StgInfiniteScrollList.kt`) exists and is used by `MatchesScreen`/`HistoryScreen`/`RequestsScreen`/`SearchUserScreen`/`KickoffScreen`/`LegendScreen` — but every one of those hosts it as their **own screen's root-level** `LazyColumn`/`LazyRow`. Embedding the ranking table inside `PlayScreen`'s existing `Column(Modifier.verticalScroll(...))` means a nested `LazyColumn` would compete with the outer scroll container — a known Compose nested-scroll hazard this component is the first to actually hit (no existing embedded-list-inside-a-scrolling-screen precedent in this codebase). See Frozen Contracts for the resolution (explicit "next page" trigger, not infinite scroll, superseding this plan's original "load more" wording — see the App contract's pagination-model note below) and Adversarial Review for the risk this avoids.
- `TeamSummary.kt` (`core/team/`, from unrelated `#133`) is still not reused for ranking entries, for the same reason as the first pass: it carries unrelated optional fields (`feedbackReputation`) and no W/D/L/points shape; a purpose-built `TeamRankingEntry` stays decoupled from `#133`.

## Frozen Contracts

### Endpoint (new, additive) — R2/R4/R5/R6

```text
GET /team/rankings?size={1..50, default 20}&cursor={opaque, optional}
Auth: required (existing "jwt" authenticate block)

Sort (R2): rankingPoints DESC, matchesPlayed DESC, createdAt ASC, _id ASC
Eligibility (R1, amended 2026-08-05): none — every team is eligible; `rankingPoints = 0`
  and `matchesPlayed = 0` for teams that have not played yet, deterministically
  tie-broken per R2

200 → TeamRankingsResponse { entries: [TeamRankingEntryResponse], nextCursor: String?, totalPages: Int }
  TeamRankingEntryResponse {
    rank: Int                                        # absolute rank (R5), 1-based, server-computed
    id, name, nickname, acronym, logoUrl: String?     # identity/display only (R6)
    matchesPlayed, matchesWon, matchesDrawn, matchesLost, rankingPoints: Int   # R6 flat field list,
      # values sourced the same way TeamMatchRecordResponse.fromDomain() already computes them from
      # TeamMatchRecord — no second field-mapping definition, just not re-exposed through that nested
      # DTO type (flat here, matching R6's literal field list and keeping the app-side model flat with
      # no unwrapping step; TeamResponse.matchRecord's *nested* shape stays exactly as-is, unaffected)
    level: Int                                       # R6 second amendment — informational only, does
      # NOT affect sort order (R2 still sorts by rankingPoints/matchesPlayed only). Sourced directly
      # from team.progression.level as a bare Int — deliberately NOT TeamProgressionResponse.fromDomain()
      # (that type also carries xp/nextLevelXp, which stay excluded per R6). Keeping the domain/DTO
      # field a bare Int rather than a nested TeamProgression/TeamProgressionResponse value structurally
      # forecloses the xp/nextLevelXp-reappears regression the Adversarial Review already flags below.
  }
  # totalPages: Int — R5 second amendment, ceil(eligibleTeamCount / size), computed via a separate
  # lightweight countDocuments() against the same teamRankingEligibilityFilter() the list query already
  # uses (see "Total-page count design" below). 0 when there are zero eligible teams. Returned on every
  # page's response (not only page 1) — see design rationale below for why this is computed unconditionally
  # rather than only once.
  # No xp/nextLevelXp (still excluded per R6), no feedbackReputation/location/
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
  AND _id > I)`, combined via `$and` with `teamRankingEligibilityFilter()` (after the R1 amendment of
  2026-08-05 this is a no-op match-all BsonDocument — preserved structurally so `findRankings`'s query
  shape and `countEligibleRankingTeams`'s count continue to flow through exactly one filter definition).
- The seek/list query itself still never runs `countDocuments()`/a full scan — that statement is
  unchanged. The *separate* lightweight count added by R5's second amendment (next subsection) is a
  different, independent query, not folded into the seek filter or the cursor payload.

### Total-page count design (new, additive) — R5 second amendment

**Design decision: `totalPages` is a field on the same `TeamRankingsResponse`, not a separate
endpoint.** Two options were weighed:

1. A second endpoint/field returning just the eligible-team count, called once by the app and cached
   client-side. Rejected: adds a second round-trip and a second piece of client state to keep in sync
   with `size` (the count endpoint would still need to know `size` to turn a raw count into a page
   count, so it isn't actually simpler), for a query cheap enough that batching it into the existing
   response has no material cost (see below).
2. **Chosen: `totalPages: Int` returned inline on every `GET /team/rankings` response**, alongside
   `entries`/`nextCursor`. One round-trip gets the app everything it needs to render "page X of Y" +
   a "next" control on every load. Computed unconditionally on every page request (not only page 1)
   for implementation simplicity — no special-casing "first page vs. subsequent pages" in the route —
   and because the count is cheap enough that recomputing it per request is an acceptable, not a
   corner-cutting, trade-off (below).

**Why the recompute-per-request cost is acceptable:** the count query is
`collection.countDocuments(teamRankingEligibilityFilter())` — the *exact same* filter shape
as the list query. Originally this matched `idx_team_ranking`'s
`partialFilterExpression: { matchesPlayed: { $gte: 3 } }` verbatim so Mongo could satisfy
the count from the partial index alone. After the R1 amendment of 2026-08-05 the
eligibility filter is a no-op match-all (every team is in scope) and the index loses its
`partialFilterExpression` (becomes a full compound index over the entire collection);
the count still flows through `idx_team_ranking` because MongoDB satisfies
`countDocuments({})` against the leading compound-key shape without a collection scan —
exactly the same "single index serves both queries" reasoning, applied to a full index
instead of a partial one. `teamRankingEligibilityFilter()` remains a single `internal`
function (the count call and the list-query call both invoke it) so there is exactly one
definition-point to keep in sync, not two.

**Math:** `totalPages = if (eligibleCount == 0L) 0 else ceil(eligibleCount / size.toDouble()).toInt()`
— integer ceiling division, computed in the route/service layer (`B`, where `size` is already parsed
and bounds-checked), not in the repository (which only knows the raw count, not the caller's page
size). `size` here is the same request parameter already governing `findRankings`'s `limit` — the two
queries always agree on page size because they read the one parsed value once per request.

**No `currentPage` field.** Only `totalPages` is server-reported; the app already sequentially drives
its own "next page" clicks (R5: "only sequential next-page navigation," no arbitrary jump), so it can
track its own 1-based page counter locally (starts at 1, increments by 1 on every successful "next"
call) without the server needing to echo it back. This keeps the response shape minimal and avoids a
redundant source of truth for a value the client already knows by construction. See the App contract
below for where that counter lives.

### Mongo index (new, replaces the first pass's two) — supports R2 without a full collection scan

```text
idx_team_ranking: { rankingPoints: -1, matchesPlayed: -1, createdAt: 1, _id: 1 }
```

One full compound index, not two — the amended spec has one sort tuple. Originally this was a
partial index with `partialFilterExpression: { matchesPlayed: { $gte: 3 } }`, mirroring the
eligibility filter for index-coverage parity (the first pass's rationale: ineligible teams, the
majority at any point in time, are never indexed). The R1 amendment of 2026-08-05 removes the
eligibility threshold and the partial expression together — with no minimum-matches floor, every
team is in scope, so the partial filter would have to match the whole collection anyway, and the
cleanest expression is a full compound index over the entire `teams` collection. Added via
`TeamRepositoryMongo.ensureIndexes()` — one more `collection.createIndex(...)` call, same idiom as
the existing `geo2dsphere` line. No index-diffing machinery in this commit (brand-new index, nothing
to migrate away from — the previous version's partial-filter index never reached a deployed
environment, so there is no live index to drop or rename as part of this work; runtime index drift
on a long-lived dev DB is an accepted, separately-tracked consideration). This one index serves
**two** query shapes (unchanged since the first version of this plan for the list query; for the
count): the paginated `find` (full sort/seek chain) and the `totalPages` `countDocuments()`
(filter-only, no sort) — both flow through `teamRankingEligibilityFilter()` (now a no-op match-all)
and are answered by `idx_team_ranking` without a second index or a full collection scan.

### App contract (additive) — R7

```text
core/team/TeamRankingEntry.kt              # new read-only domain model, flat, mirrors the API DTO 1:1
                                             # (now including a bare `level: Int`, R6 second amendment)
app/team/GetTeamRankingsService.kt         # new app service: cursor + size -> page + nextCursor + totalPages
infra/team/web/TeamRankingsWebRepository.kt (new sibling file, same reasoning the first pass used:
                                             # keeps TeamWebRepository's existing scope undisturbed)
ui/play/components/TeamRankingsSection.kt  # new embedded component (NOT a screen) — see below
```

**Embedding, not navigation (R7).** `TeamRankingsSection` is a `@Composable` rendered directly inside
`PlayScreen`'s existing `Column(Modifier.verticalScroll(scrollState))`, placed as its own titled
subsection (mirroring the existing `StgSubTitle` + content pattern already used for "next matches"),
positioned after the Legend/Kickoff `PlayModeCard` row — exact ordering relative to "next matches" is
an implementation-time UI decision, not a planning decision. `PlayScreen.kt` gains new parameters for
this section's state (`rankingEntries: List<TeamRankingEntry>` — **current page only**, see the
pagination-model note below; `rankingIsLoading: Boolean`; `rankingHasMore: Boolean`; `rankingCurrentPage:
Int`; `rankingTotalPages: Int`; `onNextRankingsPage: () -> Unit`; `rankingError: String?`), following
the naming/shape convention its existing `matchesIsLoading`/`matchesHasMore`/`onLoadMoreMatches`
parameters already use for the "next matches" section, adapted where the pagination model itself
differs (see below) — same call-site pattern, one more state group.
**No `MainNavState` entry, no new screen, no navigation callback, no third `PlayModeCard`.** The
call site that already owns match-pagination state (wherever `PlayScreen`'s `matchesIsLoading` etc.
are currently produced — verified at implementation time, not assumed here) gains the ranking
service call and its pagination state the same way, passed down as new `PlayScreen` parameters,
including a local 1-based `rankingCurrentPage` counter (starts at 1, incremented on every successful
`onNextRankingsPage` call — see "No `currentPage` field" in the Total-page count design section above
for why this lives client-side, not on the API response).

**Pagination trigger and model: explicit "next page" (replace, not append), not infinite scroll
(R5/AC4, second amendment).** The first version of this plan (still correct on the underlying
mechanics) chose an explicit trigger over `StgInfiniteScrollEffect`/`LazyColumn` because
`StgInfiniteScrollEffect` requires a `LazyListState` from a `LazyColumn`/`LazyRow` as its scroll
trigger source, and nesting a nested-scrolling `LazyColumn` inside `PlayScreen`'s existing outer
`Column(Modifier.verticalScroll(...))` is a genuine Compose nested-scroll hazard with no existing
precedent in this codebase to follow safely — that constraint, and its resolution (a plain non-lazy
`Column`, no `LazyColumn`), are unchanged.

What changes with R5's second amendment: the button's semantics move from **"load more" (cumulative
append — each tap grows the visible list by one more page's worth of rows)** to **"next page"
(replace — each tap swaps the visible bounded set of rows for the next page's rows)**. This is the
more natural pairing with a server-reported `totalPages` and a "página X de Y" label: in an
appending list, "page X of Y" is ambiguous (X could mean "pages loaded so far" while the screen shows
X pages' worth of rows at once); in a replace model, "page X of Y" unambiguously describes exactly
the rows on screen. `TeamRankingsSection` therefore renders **only the current page's** rows (≤
`size`, e.g. 20) in the same plain non-lazy `Column` as before, plus a "página X of Y" label sourced
from `rankingCurrentPage`/`rankingTotalPages`, plus a "next" button/row shown when `rankingHasMore` is
true (still derived from `nextCursor != null`, same signal as before — its meaning as "is there a
next page" is unchanged, only what happens on tap changes), calling `onNextRankingsPage`. This still
fully satisfies R5's "bounded keyset pagination" and AC4's "pagination" state without introducing
infinite-scroll-inside-a-scrolling-screen risk — same mitigation as before — and additionally keeps
the component's rendered row count constant across an arbitrarily long pagination session (a page
of ≤20 rows, never a growing list), a secondary robustness improvement over the discarded "load more"
model called out in the updated Adversarial Review below. No "previous" control is added — R5 only
requires sequential forward navigation, and the underlying keyset cursor is forward-only by design
(unchanged from the first version of this plan).

Column labels reuse the existing `team_stats_label_matches_played`/`_matches_won`/`_matches_drawn`/
`_matches_lost`/`_ranking_points`/**`_level`** string keys (`#43`, already used by
`TeamProfileScreen` — `team_stats_label_level` already exists verbatim) — no new W/D/L/Points/Level
i18n keys. New keys: section title, empty state, error state, "next page" action label (replacing the
previously-planned "load more" label), the "página X de Y" pattern string, and AC5's cutover-history
notice, in all three locale files (`values`/`values-es`/`values-en`).

## Migration

None. No new fields on `Team`/`TeamDocument` — every field the ranking query reads already exists and
is already backfilled by `#43`'s `TeamStateMigrationMongo`. The only new persistent artifact is the
one Mongo index above, created idempotently at startup. No prior deployed index to drop or rename —
the first pass's two indexes never reached DEV/PRD.

## Affected Repositories and Routes

| Repo | Source → target | Branch | Planned responsibility |
|---|---|---|---|
| `Arzov/arz-org` | `main` → `main` | `stg/20-team-rankings` (recreated, same name, at next work start) | Coordinator; central PR carries `work:final` and closes `#20` only after participating PRs merge. |
| `Arzov/stg-api` | `dev` → `dev` | `feat/stg-20-team-rankings` (recreated, same name) | `GET /team/rankings` route (no `type` param), ranking domain/query (repository method, cursor codec, single sort tuple, `level` field, `totalPages` count), one new partial Mongo index (serves both the list and count queries), API `V3`. |
| `Arzov/stg-app` | `dev` → `dev` | `feat/stg-20-team-rankings` (recreated, same name) | `TeamRankingEntry` domain model (incl. `level`), `GetTeamRankingsService` (incl. `totalPages`), `TeamRankingsWebRepository`, `TeamRankingsSection` (embedded component, "página X de Y" + next-page pagination, states), `PlayScreen` wiring, localization, app `V3`. |

Child PRs cite `Arzov/arz-org#20` without a closing keyword and never carry `work:final`. No route
changes a submodule pointer. No branch is created by this planning pass — only at approved work start.

## Implementation Dependency Graph

```text
A  API ranking query: repository port method + Mongo implementation (single sort tuple,
   eligibility filter, cursor codec, `level` field, eligible-count method for `totalPages`,
   ONE new partial index serving both the list and the count query)                        — stg-api
│
├─ B  API route (GET /team/rankings, no `type` param) + DTOs (TeamRankingEntryResponse
│     incl. `level` / TeamRankingsResponse incl. `totalPages`), size/cursor validation,
│     totalPages ceiling-division math, 400 responses,   depends on A                       — stg-api
│
└─ C  App TeamRankingEntry model (incl. `level`) + GetTeamRankingsService (incl.
      `totalPages` pass-through) + TeamRankingsWebRepository,
      matching B's frozen flat DTO shape exactly,   depends on B (contract)                 — stg-app
      │
      D  App TeamRankingsSection (embedded, "página X de Y" + next-page pagination —
         replace, not append — loading/empty/error, AC5 cutover copy), PlayScreen wiring
         (incl. rankingCurrentPage/rankingTotalPages/onNextRankingsPage), localization
         (es/en),   depends on C                                                            — stg-app
│
E  V1 static + V3 fan-in (index usage incl. count-query index reuse, ordering/tie/cursor
   correctness, totalPages ceiling-division correctness, R6 privacy allowlist — including
   confirming level IS present and xp/nextLevelXp are ABSENT, no LazyColumn nested inside
   PlayScreen's verticalScroll Column, API/app contract parity, changed-code coverage)
   depends on B, D                                                                          — CTO
```

`A` is the only cross-node blocker, same as the first pass. `B` and `C`/`D` are repository-disjoint
once `A`'s port signature and `B`'s DTO shape are frozen. `E` is CTO-owned fan-in.

## Validation Strategy — V3 Before Merge

### API

- Domain/query tests: no eligibility boundary — every team is admitted regardless of `matchesPlayed`
  (an explicit 0-vs-1 `matchesPlayed` contrast, both admitted, demonstrates that zero-play teams
  appear in the ranking with `rankingPoints = 0` and `matchesPlayed = 0`), the single sort
  tuple's full tie-break chain (identical rankingPoints+matchesPlayed → createdAt, then identical
  createdAt → `_id`), cursor round-trip (encode → decode → re-derive identical seek filter),
  malformed-cursor rejection (bad base64, bad JSON, missing field — no cross-type case anymore),
  `size` boundary (`0`, `1`, `50`, `51`, non-numeric); `level` value in `TeamRankingEntry` matches
  `team.progression.level` for a fixture team.
- Eligible-count/`totalPages` tests: `countEligibleRankingTeams()` returns the total team count
  in the collection (post-R1-amendment — no eligibility partition, the method name is preserved for
  interface stability only); ceiling-division math at exact-multiple boundaries (e.g. 20 teams in
  the collection at size 20 → `totalPages = 1`, not 2; 21 teams at size 20 → `totalPages = 2`) and
  the empty-collection case (`totalPages = 0`).
- Index test: confirm `idx_team_ranking` exists after `ensureIndexes()` (named only — no
  `partialFilterExpression` on `IndexOptions` per the R1 amendment of 2026-08-05); every team
  in a mixed fixture (zero-play + partial + active) is returned by both the list query and the
  count query.
- Route tests: `GET /team/rankings` requires authentication (401), returns only R6-approved fields
  (extend `SensitiveFieldsNotExposedTest` the same way `#43`'s E4 did — **explicitly assert `level` IS
  present and `xp`/`nextLevelXp` are ABSENT**, not just that roster/captain/location/feedback are
  absent, since `xp`/`nextLevelXp` were present in the first pass's response and must not silently
  survive), `rank` is contiguous and 1-based across a multi-page walk, `totalPages` present and
  correct on every page's response (not only page 1); the empty-result shape (`entries: []`,
  `nextCursor: null`, `totalPages: 0`) is now exercised against an empty `teams` collection —
  formerly the post-fixture "no team has matchesPlayed >= 3" case, now equivalent semantics with
  different fixture meaning (the R1 amendment of 2026-08-05 dropped the eligibility floor).
- `./gradlew test` (per `stg-api/README.md`); manual changed-code coverage bar ≥95% (no automated
  coverage tool configured, same convention `#43`'s H2 used).

### App

- Domain/mapping tests: `TeamRankingEntry` deserializes the frozen API contract exactly (flat,
  includes `level`, no xp/nextLevelXp); pagination state machine (`hasMore`/`onNextRankingsPage`/
  cursor carry-forward/`rankingCurrentPage` increment/`rankingTotalPages` pass-through) is correct
  across a multi-page walk, including that `rankingEntries` holds only the current page's rows (no
  accumulation across "next" calls — the replace, not append, model).
- UI/static contract checks: loading/empty/error/pagination states (AC4) all reachable from
  `TeamRankingsSection`; confirm it renders inside `PlayScreen`'s existing `Column` (no new screen, no
  `MainNavState` entry, no third `PlayModeCard`); confirm no `LazyColumn`/`LazyRow` is introduced for
  this section; confirm the `level` column renders and "página X de Y" reflects `rankingCurrentPage`/
  `rankingTotalPages`; localized/Spanish/English strings for the section title, next-page action,
  empty/error copy, AC5 cutover notice; accessibility labels present; no roster/feedback/private-user
  data ever rendered.
- `./gradlew :composeApp:testDebugUnitTest` and `./gradlew :composeApp:iosSimulatorArm64Test` (per
  `stg-app/README.md`); same manual changed-code coverage bar.

### Fan-in

- Search for: any reintroduced cutover flag; any response field outside R6's exact allowlist
  (explicitly confirm `level` IS present and `xp`/`nextLevelXp` are absent — regression risk from the
  first pass); any third `PlayModeCard` or new `MainNavState` entry on `PlayScreen`/`MainScreen`; any
  `skip`/`limit` pagination substituted for the keyset cursor; any second/duplicate eligibility-filter
  definition for the count query instead of reusing `teamRankingEligibilityFilter()`; any incorrect
  `totalPages` ceiling-division math; any `LazyColumn` nested inside `PlayScreen`'s outer
  `verticalScroll` `Column`; any reintroduced cumulative "load more" append behavior instead of the
  page-replace model; confirm API/app DTO equality and no gitlink/deployment mutation.

## Adversarial Review

Assessment: Low-to-moderate risk — pure read-side feature, no transaction/ledger surface, structurally
*simpler* than the first pass (one sort tuple, one index, no navigation surface), but the app-side
embedding introduces one genuinely new hazard the first pass never had to face.

- **MEDIUM — nesting a paginated list inside `PlayScreen`'s existing scrolling `Column` is a new
  pattern in this codebase (no prior embedded-list-inside-a-scrolling-screen precedent).** A naively
  nested `LazyColumn` risks nested-scroll conflicts (double-scroll, gesture stealing, or a crash from
  unbounded-height `LazyColumn` inside `verticalScroll`). Mitigation: this plan's Frozen Contract
  resolves it by design — a bounded non-lazy `Column` of rows plus an explicit "next page" trigger
  (page-replace, not accumulating append — R5's second amendment further reduces this risk by keeping
  the rendered row count constant at ≤`size` across an arbitrarily long pagination session, rather than
  letting the non-lazy `Column` grow unbounded the way the discarded "load more" append model would
  have), not `StgInfiniteScrollEffect`/`LazyColumn`. V3 fan-in explicitly searches for a reintroduced
  `LazyColumn` in this component.
- **MEDIUM — first keyset-cursor implementation in `stg-api` (unchanged risk from the first pass,
  now re-scoped to one tuple instead of two).** A subtly wrong seek-filter chain silently drops or
  duplicates teams across pages. Mitigation: the 4-field tie-break chain is fully specified in Frozen
  Contracts; V3 requires a full multi-page walk asserting contiguous rank with no gap/duplicate, plus
  a degenerate-tie fixture (several teams sharing identical rankingPoints/matchesPlayed/createdAt,
  differing only by `_id`).
- **LOW — regression risk that `xp`/`nextLevelXp` silently reappear on the response (now alongside a
  correctly-present `level`),** since the first pass's `TeamRankingEntryResponse` had all three and a
  careless re-implementation could copy that shape by habit — or could reuse
  `TeamProgressionResponse.fromDomain()` wholesale now that *a* progression field (`level`) is back in
  scope. Mitigation: the domain/DTO `level` field is deliberately a bare `Int`, never a
  `TeamProgression`/`TeamProgressionResponse` value (see Frozen Contracts), so there is no nested
  object carrying `xp`/`nextLevelXp` anywhere in the ranking pipeline to accidentally re-expose;
  `SensitiveFieldsNotExposedTest`'s extension additionally asserts `level` present and `xp`/
  `nextLevelXp` absent explicitly, called out by name in the Validation Strategy above.
- **LOW — partial-index / query-filter match requirement — REMOVED by the R1 amendment of
  2026-08-05.** With no eligibility threshold, the index is a full compound index over the entire
  `teams` collection and the query filter is a no-op match-all — there is no `partialFilterExpression`
  on either side of this invariant to keep in sync. The single-function `teamRankingEligibilityFilter()`
  definition-point is retained so `findRankings`'s query shape and `countEligibleRankingTeams`'s
  count continue to flow through exactly one source of truth; `idx_team_ranking` still serves both
  query shapes (the list `find` and the totalPages `count`). Documented here so the prior risk
  doesn't reappear if a future rescope re-introduces a partial filter.
- **LOW — reusing `TeamMatchRecordResponse`'s field values (via the same domain read
  `TeamMatchRecordResponse.fromDomain()` already performs) without reusing its nested DTO type**
  keeps `TeamRankingEntryResponse` a flat, distinct response shape — R6's allowlist can never
  accidentally widen if `TeamResponse`/`TeamMatchRecordResponse` gains a field later, since the
  ranking route builds its own flat fields explicitly rather than embedding the nested type.
- **LOW — recomputing `totalPages` via `countDocuments()` on every page request (not just page 1)
  adds one extra query per request compared to a design that only computed it once.** Mitigation: the
  count filter matches `idx_team_ranking`'s `partialFilterExpression` verbatim, so Mongo can typically
  satisfy it from the index alone without a full scan or document fetch (same index-covered-count
  reasoning as any other partial-index count); this plan accepts the small, bounded per-request cost
  in exchange for a simpler route (no first-page-only special case) — documented as a deliberate
  trade-off in "Total-page count design" above, not an oversight.

## Out of Scope

Player rankings, seasons, resets, public/unauthenticated rankings, feedback-based ranking, rewards,
sanctions, level *affecting sort order* (informational column only, per the amended spec's R2/R6 — see
Frozen Contracts), `xp`/`nextLevelXp` display within the ranking table (remains team-profile-only,
`#43`), arbitrary-page-jump navigation (only sequential next-page, per R5's second amendment),
deployment, release promotion, and removing the `match_xp_awards` ledger (tracked separately, per the
amended spec's Out of Scope).
