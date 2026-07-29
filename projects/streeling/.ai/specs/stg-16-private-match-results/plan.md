# Plan — Private match result reporting and validation

Slug: `stg-16-private-match-results` · Central: `Arzov/arz-org#16` (child of `#46`) · Status: in-progress

> This execution delta incorporates the human-approved shared-captain rule recorded in `issuecomment-5111341622` and the recovery findings verified before product replay. The canonical child branches contain only their kickoff commits. Preserved local implementation is evidence, not approved code: only work mapped by this plan and `tasks.md` may be replayed or reimplemented.

## Approach

`MatchResult` remains a separate aggregate and Mongo document, one-to-one with `Match` through `matchId`. It owns the two team reports, lifecycle state, one-shot prompt markers, audit trail, and an optimistic concurrency `version`. `Match` remains read-only input for participant IDs, schedule, and acceptance status.

The Streeling Mongo modeling skill classifies this as a normalized control case: `TeamReport.reportedBy` is an `Id` foreign key and embeds no user fields, so no additional backup collection is required.

### Server-derived reporting mode

`ReportMatchResultService` loads the match and both participating teams, then derives authorization from the authenticated caller:

1. captain of neither team → `NotAuthorizedException`;
2. captain of exactly one team → ordinary distinct-captain path for that server-derived side;
3. captain of both teams (`localTeam.captainId == visitTeam.captainId == callerId`) → shared-captain path.

`ReportMatchResultRequest` remains `{matchId, localScore, visitScore}`. No team ID, side, shared-captain flag, or other client-selected authority is accepted.

### Domain transitions and audit

`MatchResult` exposes two explicit transition methods rather than an ambiguous local-first branch:

- `applyDistinctCaptainReport(side, report, actorId, at)` updates only the authorized side while state is non-terminal. One side produces `PARTIALLY_REPORTED`; both sides produce `CONCORDANT_VALIDATED` on exact tuple equality or `DISCREPANT_UNRESOLVED` otherwise. Pending resubmission overwrites only that side.
- `applySharedCaptainReport(report, actorId, at)` requires `NOT_REPORTED`, writes identical local and visit reports using the same immutable score tuple, actor, and timestamp, and transitions directly to `CONCORDANT_VALIDATED`.

The shared transition appends exactly one audit entry with action `SUBMIT_SHARED_CAPTAIN`, one timestamp, `beforeState=NOT_REPORTED`, and `afterState=CONCORDANT_VALIDATED`. It never emits `PARTIALLY_REPORTED`. Every terminal retry throws `MatchResultAlreadyFinalizedException`; no correction or idempotent terminal rewrite is introduced.

### Optimistic compare-and-set persistence

Blind read→mutate→unconditional full-document replacement is forbidden because concurrent distinct captains can lose one report. `MatchResult`/`MatchResultDocument` therefore carry `version: Long`, starting at zero.

`MatchResultRepository` provides a compare-and-set operation with these semantics:

- existing document: `findOneAndReplace` or equivalent uses filter `{_id: matchId, version: expectedVersion}` and writes `version=expectedVersion+1`;
- missing document: insert the version-one document; duplicate-key contention is a compare-and-set miss, not a terminal failure;
- result: return the stored document on success or `null`/miss on contention.

Application services use a bounded retry loop: load the newest aggregate (or a version-zero empty aggregate), apply the pure transition to a copy, attempt compare-and-set, and on a miss reload and reapply. This preserves both sides under concurrent distinct-captain requests and lets the second successful writer evaluate concordance exactly once. A terminal state observed on retry invokes the no-correction guard.

The shared-captain method prepares both reports, terminal state, and one audit entry before one successful compare-and-set; Mongo stores that complete transition atomically in one document write.

### Durable one-shot prompt marker

Prompt bookkeeping uses the same versioned compare-and-set discipline and must create a missing `match_results` document. `MarkResultPromptedService` derives the caller's side(s) from both teams:

- distinct captain → set only that side's marker;
- shared captain → set local and visit markers to the same timestamp, representing one `(match, captain)` prompt.

The repository inserts an empty result aggregate with the marker(s) when no document exists, or compare-and-set updates the current aggregate and increments `version`. It never uses a non-upserting targeted update that can silently match zero documents. Prompt-query filtering treats a shared captain as already prompted or reported when either shared marker/report has been durably recorded, so no second prompt is produced.

### Prompt candidate and app contract

The existing server query remains single-candidate and within the approved closure window: accepted match, `schedule + 1h <= now < schedule + 25h`, most recent schedule, no fallback to an older match. The route filters memberships to captain-held teams and derives whether the caller is captain of one or both participating teams.

The response remains one nullable match-level prompt. The app stores one `PendingResultPrompt?`, displays one score-tuple form, marks once, and submits once. There is no team/side selector and no queue. Team/color DTO expansion and the prior T36/T38–T40 refinements are outside this plan.

### Privacy response matrix

`GetMatchResultService` is the only HTTP-facing result read and applies the canonical R5 matrix:

| State | Raw reports returned |
|---|---|
| `NOT_REPORTED` | none |
| `PARTIALLY_REPORTED` | only the authenticated participating captain's own report; counterpart always `null` |
| `CONCORDANT_VALIDATED` | raw counterpart remains private; a participating captain may receive only their own report and everyone else receives no raw report |
| `DISCREPANT_UNRESOLVED` | both raw reports are public to any authenticated caller by explicit carve-out |

Downstream services consume the validated score from the internal aggregate, not by widening the public HTTP response. Shared-captain identical reports do not create a special privacy exception.

### No correction and retention

Both terminal states reject all subsequent writes. Audit data remains inside `match_results`, has no TTL or purge path, and is never included in public responses. No migration/backfill is needed because the collection is new and unshipped.

## API surface

All routes stay under the authenticated `match` entity:

| Route | Method | Contract |
|---|---|---|
| `/match/report-result` | `POST` | Server derives distinct/shared captain mode; request has no side selector |
| `/match/result/{matchId}` | `GET` | Applies discrepancy-only public raw-report visibility |
| `/match/pending-result-prompts` | `GET` | One nullable candidate, latest-match/24h rule |
| `/match/mark-result-prompted` | `POST` | Server derives one or both marker sides and persists missing aggregate |

## Affected repos

| Repo | Branch | Base → target | Planned changes |
|---|---|---|---|
| `Arzov/arz-org` | `stg/16-private-match-results` | `main` → `main` | Approved SDD delta only |
| `Arzov/stg-api` | `feat/stg-16-private-match-results` | `dev` → `dev` | Aggregate, versioned CAS repository, services/routes, privacy, tests |
| `Arzov/stg-app` | `feat/stg-16-private-match-results` | `dev` → `dev` | Match-result client contract and one match-level reporting surface |

The local recovery refs remain preservation evidence only. No recovery commit is replayed unless its exact file is listed in `tasks.md`, its diff matches this delta, and the implementing package verifies it before applying it to the canonical branch.

## Dependency graph

1. **N1 — API domain and persistence foundation:** T1–T7, T12, T16–T17, T20, T22. Establish states, transitions, versioned CAS, durable marker creation, errors, and persistence tests.
2. **N2 — API behavior and HTTP fan-in:** T8–T11, T13–T15, T18–T19, T21. Depends on N1. Implements server-derived shared captain, privacy matrix, routes, and service tests.
3. **N3 — App contract:** T23–T30B and T34–T35. Depends on the verified N2 HTTP contract. Implements one nullable prompt and no side selector.
4. **N4 — App UI:** T31–T33 plus T31A–T31C. Depends on N3. Implements the shared score form and detail fallback without unapproved visual expansion.
5. **N5 — CTO fan-in:** depends on N1–N4. Verify current heads, AC1–AC10 mapping, V3 commands, privacy searches, no-correction absence, PR linkage, and preservation-scope boundaries.

N1 and N2 are serialized because they overlap the `MatchResult` contract. App work starts only after the API DTO/route shape is verified. Shared fan-in files and `tasks.md` remain CTO-owned.

## Validation

**V3 before review:** `stg-api` runs `./gradlew test`; `stg-app` runs `./gradlew :composeApp:testDebugUnitTest` and the approved platform compilation check. Required behavioral evidence includes shared-captain direct transition/one audit entry, terminal retry rejection, distinct-side concurrency without lost reports, missing-document prompt durability, no second shared prompt, and the discrepancy-only public privacy matrix.

Neither repository currently has automated line/branch/function coverage tooling. Until separately added, AC9 uses an explicit AC→test mapping and truthful test counts rather than an invented percentage.

## Risks and mitigations

1. **CAS retry correctness:** mutation of a stale in-memory aggregate could duplicate audit entries. → Apply transitions to a fresh copy on every retry and persist only one successful copy.
2. **Missing-document races:** concurrent first reports or prompt/report races can contend on `_id`. → Treat duplicate-key as CAS miss, reload, and preserve marker/report state before retry.
3. **Shared-captain partial legacy state:** the approved direct path is `NOT_REPORTED` only. → No migration exists because the feature is unshipped; reject an unexpected partial shared-captain state rather than inventing a correction.
4. **Privacy regression:** treating every terminal state alike leaks concordant raw submissions. → State-specific response tests require `counterpartReport=null` for concordant results and public reports only for discrepant results.
5. **Recovery-scope contamination:** preserved local commits include unapproved DTO/UI refinements. → Replay by exact task/file review only; no whole-branch merge or cherry-pick package.
6. **Prompt marker loss:** a zero-match update can re-show the modal. → Versioned create-or-CAS marker path plus missing-document persistence test.

## Decisions incorporated

- Shared captain: one server-derived submission, identical reports/actor/time, one audit transition, direct concordant terminal state.
- Distinct captains: existing private independent submissions remain unchanged.
- Privacy: raw counterpart remains private through concordant validation; only discrepant results expose both reports publicly.
- Persistence: versioned compare-and-set with retry replaces blind read→replace.
- Prompt: marker creation is durable on a missing document; shared captain receives one prompt only.
- Scope: no client side selector, no correction path, no T36/T38–T40 team/color or visual refinements.
