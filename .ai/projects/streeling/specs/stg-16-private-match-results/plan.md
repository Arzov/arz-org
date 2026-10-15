# Plan — Private match result reporting and validation

Slug: `stg-16-private-match-results` · Central: `Arzov/arz-org#16` (child of `#46`) · Status: in-progress

> This execution delta incorporates the human-approved shared-captain rule recorded in `issuecomment-5111341622` and the recovery findings verified before product replay. The canonical child branches contain only their kickoff commits. Preserved local implementation is evidence, not approved code: only work mapped by this plan and `tasks.md` may be replayed or reimplemented.

## Approach

> **Correction (2026-07-29):** the persistence design below was rewritten to match the architecture actually shipped and merged to `stg-api`/`dev` (PR #18, commits `f66ceca` embedding + `4cd3278` simplification, both CEO-decided). It replaces an earlier description — separate `match_results` aggregate, versioned optimistic-concurrency compare-and-set, and a full audit trail — that had been superseded by the shipped code but was left standing in this file after the central-repo reconciliation (`Arzov/arz-org#78`). R1–R9, the acceptance criteria, and the shared-captain domain design below remain unchanged and still describe the shipped behavior.

`MatchResult` is embedded as the `result` field of the `matches` collection's own document (`MatchDocument.result: MatchResultDocument?`) — there is no separate `match_results` collection, no own `_id`, and the parent match's `_id` is its only identity. It owns the two team reports, lifecycle state, and one-shot prompt markers. There is no audit trail and no persistence `version`/optimistic-concurrency field. `Match` remains read-only input for participant IDs, schedule, and acceptance status.

The Streeling Mongo modeling skill classifies this as a normalized control case: `TeamReport.reportedBy` is an `Id` foreign key and embeds no user fields, so no additional backup collection is required.

### Server-derived reporting mode

`ReportMatchResultService` loads the match and both participating teams, then derives authorization from the authenticated caller:

1. captain of neither team → `NotAuthorizedException`;
2. captain of exactly one team → ordinary distinct-captain path for that server-derived side;
3. captain of both teams (`localTeam.captainId == visitTeam.captainId == callerId`) → shared-captain path.

`ReportMatchResultRequest` remains `{matchId, localScore, visitScore}`. No team ID, side, shared-captain flag, or other client-selected authority is accepted.

### Domain transitions (no audit trail)

`MatchResult` exposes two explicit transition methods rather than an ambiguous local-first branch:

- `applyDistinctCaptainReport(teamId, match, report)` resolves `teamId` against `match.localId`/`match.visitId` and updates only that side while state is non-terminal (`TeamNotInMatchException` otherwise). One side produces `PARTIALLY_REPORTED`; both sides produce a resolved terminal outcome — `LOCAL_WIN`, `VISIT_WIN`, or `DRAW` on an exact score-tuple match, `DISCREPANT_UNRESOLVED` otherwise. Pending resubmission overwrites only that side.
- `applySharedCaptainReport(report)` requires `NOT_REPORTED`, writes the identical `report` (same score tuple, `reportedBy`, `reportedAt`) to both `localReport` and `visitReport`, and resolves directly to the same terminal outcome (`LOCAL_WIN`/`VISIT_WIN`/`DRAW`; equal scores can never produce `DISCREPANT_UNRESOLVED` here since both reports are the same object). It never emits `PARTIALLY_REPORTED`.

There is no audit trail (R8 discontinued 2026-07-29) — no `AuditEntry`, no `beforeState`/`afterState` record, no action log. Every terminal retry throws `MatchResultAlreadyFinalizedException`; no correction or idempotent terminal rewrite is introduced.

### Persistence: embedded document, unconditional upsert (no CAS)

There is no persistence `version` field and no compare-and-set. `MatchResultRepository.upsert(matchResult)` writes the whole embedded result unconditionally: `MatchResultRepositoryMongo` runs a plain `updateOne(Filters.eq("_id", matchId), Updates.set("result", encodedDocument))` against the `matches` collection. `findByMatchId` reads the parent match document and decodes its `result` sub-document (`null` if absent). No `findOneAndReplace`, no filter on an expected version, no duplicate-key/insert path — the parent `matches` document always exists already (a match is created before any result can exist), so every write is a targeted update, never an insert.

Application services (`ReportMatchResultService`) load the current aggregate with `findByMatchId` (or start a fresh `MatchResult(matchId = ...)` if none exists yet), apply the pure transition to it in memory once, and call `upsert` a single time — there is no retry loop. `upsert` returning `false` (zero matched documents) means the parent match itself no longer exists, and the service surfaces `MatchNotFoundException`; it is never treated as write contention. This is a deliberate simplification (2026-07-29, CEO-decided): the design accepts the residual race where two concurrent distinct-captain submissions can read-modify-write past each other and one report can be overwritten, rather than the earlier described versioned retry loop.

The shared-captain method prepares both reports and the resolved terminal state on one in-memory copy before the single `upsert` call; Mongo stores that complete transition atomically in one document write because it is one `updateOne`.

### One-shot prompt marker

`localPromptedAt`/`visitPromptedAt` are unchanged by the simplification (R4 stays intact). `MarkResultPromptedService` derives the caller's side(s) from both teams:

- distinct captain → mark only that side (`PromptTarget.LOCAL`/`VISIT`);
- shared captain → mark both sides (`PromptTarget.BOTH`) to the same timestamp, representing one `(match, captain)` prompt.

`MatchResultRepository.markPrompted(matchId, target, promptedAt)` issues a direct `updateOne` with `$set` on the dotted path (`result.localPromptedAt`/`result.visitPromptedAt`) against the `matches` collection. Mongo's dotted-path `$set` creates the `result` sub-document itself if it does not yet exist — no separate insert step, no version field to increment, no CAS. As with `upsert`, a `matchedCount` of zero means the parent match itself vanished and is surfaced as `MatchNotFoundException`. Prompt-query filtering (`isLatestResultPromptCandidate`) treats a shared captain as already prompted or reported when either shared marker/report has been recorded, so no second prompt is produced.

### Prompt candidate and app contract

The existing server query remains single-candidate and within the approved closure window: accepted match, `schedule + 1h <= now < schedule + 25h`, most recent schedule, no fallback to an older match. The route filters memberships to captain-held teams and derives whether the caller is captain of one or both participating teams.

The response remains one nullable match-level prompt. The app stores one `PendingResultPrompt?`, displays one score-tuple form, marks once, and submits once. There is no team/side selector and no queue. Team/color DTO expansion and the prior T36/T38–T40 refinements are outside this plan.

### Privacy response matrix

`GetMatchResultService` is the only HTTP-facing result read and applies the canonical R5 matrix:

| State | Raw reports returned |
|---|---|
| `NOT_REPORTED` | none |
| `PARTIALLY_REPORTED` | only the authenticated participating captain's own report; counterpart always `null` |
| `LOCAL_WIN` / `VISIT_WIN` / `DRAW` | raw counterpart remains private; a participating captain may receive only their own report and everyone else receives no raw report |
| `DISCREPANT_UNRESOLVED` | both raw reports are public to any authenticated caller by explicit carve-out |

Downstream services consume the validated score from the internal aggregate, not by widening the public HTTP response. Shared-captain identical reports do not create a special privacy exception.

### No correction and retention

All four terminal states (`LOCAL_WIN`, `VISIT_WIN`, `DRAW`, `DISCREPANT_UNRESOLVED`) reject all subsequent writes via `rejectTerminalWrite()`/`MatchResultAlreadyFinalizedException`. There is no audit data to retain (no audit trail is kept). The embedded `result` field has no TTL or purge path and is never included in public responses beyond the R5 privacy matrix above. No migration/backfill is needed: the field is new and unshipped, and there is no separate collection to migrate away from.

## API surface

All routes stay under the authenticated `match` entity:

| Route | Method | Contract |
|---|---|---|
| `/match/report-result` | `POST` | Server derives distinct/shared captain mode; request has no side selector |
| `/match/result/{matchId}` | `GET` | Applies discrepancy-only public raw-report visibility |
| `/match/pending-result-prompts` | `GET` | One nullable candidate, latest-match/24h rule |
| `/match/mark-result-prompted` | `POST` | Server derives one or both marker sides; dotted-path `$set` creates the embedded `result` sub-document if absent |

## Affected repos

| Repo | Branch | Base → target | Planned changes |
|---|---|---|---|
| `Arzov/arz-org` | `stg/16-private-match-results` | `main` → `main` | Approved SDD delta only |
| `Arzov/stg-api` | `feat/stg-16-private-match-results` | `dev` → `dev` | Embedded-result domain model, unconditional-upsert repository, services/routes, privacy, tests |
| `Arzov/stg-app` | `feat/stg-16-private-match-results` | `dev` → `dev` | Match-result client contract and one match-level reporting surface |

The local recovery refs remain preservation evidence only. No recovery commit is replayed unless its exact file is listed in `tasks.md`, its diff matches this delta, and the implementing package verifies it before applying it to the canonical branch.

## Dependency graph

1. **N1 — API domain and persistence foundation:** T1–T7, T12, T16–T17, T20, T22. Establish states, transitions, the embedded unconditional-upsert repository, one-shot marker creation, errors, and persistence tests.
2. **N2 — API behavior and HTTP fan-in:** T8–T11, T13–T15, T18–T19, T21. Depends on N1. Implements server-derived shared captain, privacy matrix, routes, and service tests.
3. **N3 — App contract:** T23–T30B and T34–T35. Depends on the verified N2 HTTP contract. Implements one nullable prompt and no side selector.
4. **N4 — App UI:** T31–T33 plus T31A–T31C. Depends on N3. Implements the shared score form and detail fallback without unapproved visual expansion.
5. **N5 — CTO fan-in:** depends on N1–N4. Verify current heads, AC1–AC10 mapping, V3 commands, privacy searches, no-correction absence, PR linkage, and preservation-scope boundaries.

N1 and N2 are serialized because they overlap the `MatchResult` contract. App work starts only after the API DTO/route shape is verified. Shared fan-in files and `tasks.md` remain CTO-owned.

## Validation

**V3 before review:** `stg-api` runs `./gradlew test`; `stg-app` runs `./gradlew :composeApp:testDebugUnitTest` and the approved platform compilation check. Required behavioral evidence includes the shared-captain direct transition to `LOCAL_WIN`/`VISIT_WIN`/`DRAW`, terminal retry rejection, distinct-side single-upsert behavior, prompt-marker persistence, no second shared prompt, and the discrepancy-only public privacy matrix.

Neither repository currently has automated line/branch/function coverage tooling. Until separately added, AC9 uses an explicit AC→test mapping and truthful test counts rather than an invented percentage.

## Risks and mitigations

1. **Concurrent distinct-captain writes:** persistence is a plain unconditional `upsert` (no version/CAS check), so two overlapping distinct-captain submissions can read-modify-write past each other and the loser's report can be silently overwritten. → Accepted as a deliberate trade-off of the 2026-07-29 simplification (CEO-decided); not mitigated by a retry loop.
2. **Parent match disappearance:** `upsert`/`markPrompted` are targeted `updateOne`s keyed on `_id` against the already-existing `matches` document, not inserts. → A zero-`matchedCount` result means the parent match itself vanished and is surfaced as `MatchNotFoundException`, not treated as write contention.
3. **Shared-captain partial legacy state:** the approved direct path is `NOT_REPORTED` only. → No migration exists because the feature is unshipped; reject an unexpected partial shared-captain state rather than inventing a correction.
4. **Privacy regression:** treating every terminal state alike leaks agreed raw submissions. → State-specific response tests require `counterpartReport=null` for `LOCAL_WIN`/`VISIT_WIN`/`DRAW` and public reports only for `DISCREPANT_UNRESOLVED`.
5. **Recovery-scope contamination:** preserved local commits include unapproved DTO/UI refinements. → Replay by exact task/file review only; no whole-branch merge or cherry-pick package.
6. **Prompt marker loss:** a zero-match update can re-show the modal. → Dotted-path `$set` on `result.localPromptedAt`/`visitPromptedAt` creates the `result` sub-document if absent, plus a persistence test covering the missing-sub-document case.

## Decisions incorporated

- Shared captain: one server-derived submission, identical report/actor/time written to both sides, direct terminal outcome (`LOCAL_WIN`/`VISIT_WIN`/`DRAW`), no audit entry.
- Distinct captains: existing private independent submissions remain unchanged.
- Privacy: raw counterpart remains private through `LOCAL_WIN`/`VISIT_WIN`/`DRAW`; only `DISCREPANT_UNRESOLVED` exposes both reports publicly.
- Persistence (2026-07-29 simplification, CEO-decided): `MatchResult` is embedded as `matches.result`, no separate collection; the repository does a plain unconditional `upsert`/`markPrompted`, no version/CAS field, no audit trail.
- Prompt: `localPromptedAt`/`visitPromptedAt` markers are set directly via dotted-path `$set`, which creates the `result` sub-document if absent; shared captain receives one prompt only.
- Scope: no client side selector, no correction path, no T36/T38–T40 team/color or visual refinements.
