# Spec — Remove the `match_xp_awards` Ledger

Slug: `stg-139-remove-xp-award-ledger` · Date: 2026-08-07
Central work: `Arzov/arz-org#139`

| Section | Owner | Status | Gate to leave `draft` |
|---|---|---|---|
| §1 Spec | CEO | approved | Decision filter ≥2/3 recorded |
| §2 Plan | CTO | approved | §1 `approved` and §3 complete |
| §3 Tests | CTO | approved | Every AC in §1 covered by ≥1 row |
| §4 Tasks | CTO / Developer | approved | §2 `approved` |

## 1. Spec — WHAT & WHY (owner: CEO)

### Problem

`match_xp_awards` stores a per-match, per-user and per-team XP award ledger. It is written inside the match-result award transaction and **never read anywhere in production**. The CEO does not want to keep per-user XP detail, so the collection is pure cost: schema surface, transaction work, and a persistence model to maintain.

### Decision Filter (≥2/3 required)

Entertain: ❌ · Connect: ❌ · Transcend: ✅ — internal simplification with no user-facing surface; justified as maintenance rather than by the product filter.

### Requirements

- **R1** — `match_xp_awards` and every piece of logic that writes it are removed from `stg-api`.
- **R2** — XP amounts and award calculation are unchanged. `core/match/MatchXpAward.kt` is retained: it is the calculator, not the ledger record.
- **R3** — double-award prevention is not weakened. The two mechanisms that actually provide it must survive and be named explicitly in code.
- **R4** — the STG-43 concurrency guarantees remain provable by test.

### Recorded exception to `stg-mongo-data-modeling`

`projects/streeling/.ai/skills/stg-mongo-data-modeling/SKILL.md` requires a normalized collection alongside any embedding, kept even when unread. That rule is **not** applied here, by explicit CEO decision (`fjbarrientosg`, 2026-08-06):

> "por ahora quiero eliminar la coleccion ya que si bien es cierto que pedi tener tablas relacionadas para su posterior lectura o modelo relacional, en este caso no es una entidad principal o una relacion de uno a muchos, ya que solo es el resultado del partido y eso genera xp para el equipo y usuarios correspondientes, pero no necesito guardar el detalle a nivel de usuario y cuanta xp gano. por eso por esta vez elimina la coleccion y cualquier logica asociada a ella"

The distinction: the convention governs relationships between **principal entities** (the `team_members` case, team↔user), not the **derived trace of a computation**. A match result generates XP; the per-user breakdown of how much each earned is a computation trace.

**Accepted loss, put to the CEO and knowingly accepted:** `match_xp_awards.userAwards[]` is the only record of which players were on each roster *at award time* and how much XP each received. Rosters churn and `teams.members`/`team_members` are current-state only, so this is unrecoverable. No per-match XP audit, no formula replay or backfill over history, no per-match dispute resolution, no delta computation if an award bug ships.

This is a **scoped exception**, not a precedent for deleting normalized backups of principal-entity relationships.

### Acceptance Criteria

- [ ] **AC1** — `grep -rn "MatchXpAwardDocument\|getCollection.*match_xp_awards" src/main/kotlin` returns zero hits.
- [ ] **AC2** — `MatchXpAwardDocument.kt` and `MatchXpAwardDocumentTest.kt` deleted; `insertAward` removed from the port and the Mongo implementation; the `awards` handle and the `ReportMatchResultService` call site removed.
- [ ] **AC3** — `core/match/MatchXpAward.kt` retained, behavior identical.
- [ ] **AC4** — the dead `wasTerminal` branch removed.
- [ ] **AC5** — a comment on `ReportMatchResultService` and on the `Scope` port names both surviving idempotency mechanisms.
- [ ] **AC6** — both STG-43 concurrency tests retained, retargeted off `rawAwards`, still asserting `matchesPlayed == 1`; all four tests in that file pass.
- [ ] **AC7** — error-code audit for the changed concurrent-loser failure mode, reported not fixed if it pulls in `stg-app`.

### Out of Scope

XP amounts and `MatchXpAward` calculation; any replacement idempotency mechanism; index or TTL work; `MatchResult` consensus rules; ranking (#20); `stg-app` changes unless AC7 finds an unhandled code; new audit or telemetry; agent-performed database mutation.

## 2. Plan — HOW (owner: CTO)

### Approach

The removal is safe because the ledger is not load-bearing. Investigation established:

| Finding | Evidence |
|---|---|
| The ledger is write-only | `MatchResultUnitOfWork.Scope` exposes `insertAward` and no `findAward`; zero reads in `src/main/kotlin` |
| Real guard 1 — domain | `MatchResult.applyDistinctCaptainReport()` calls `rejectTerminalWrite()` first, throwing `MatchResultAlreadyFinalizedException` before the award path. Handles sequential resubmission. |
| Real guard 2 — transaction | STG-16 embedded `MatchResult` into `matches.result`; `findResult` and `saveResult` touch the same `matches._id` document, so concurrent transactions WriteConflict. Handles concurrent submission. |
| The ledger's `_id == matchId` | A third, redundant guard that only turned an already-impossible double-award into a duplicate-key crash |
| `wasTerminal` is dead | It can never be `true` where `shouldAward` is evaluated, because `applyDistinctCaptainReport` throws first |

**Retracted earlier finding:** an initial CTO pass claimed `matches` carries a TTL and that ledger rows outlive their parent. False — `planMatchExpireAtIndex` exists to *detect and drop* a legacy TTL variant and create an ordinary index; `expireAt` is a business field read by `closedMatchFilter`/`historyFilter`, never a deletion trigger. Match documents are permanent. Index and TTL work is therefore out of scope.

### Affected Repos

| Repo | Central branch | Child branch | Changes |
|---|---|---|---|
| `Arzov/arz-org` | `stg/139-remove-xp-award-ledger` | — | This spec |
| `Arzov/stg-api` | `stg/139-remove-xp-award-ledger` | `chore/stg-139-remove-xp-award-ledger` | T1–T7 |

No `stg-app` branch unless AC7 finds an unhandled error code.

### Domain Impact

One collection and one persistence document removed. No route change, no schema change to `matches`/`teams`/`users`, no domain-entity change. `MatchXpAward` remains a pure calculator invoked by `ReportMatchResultService`.

### Risks

- ~~Concurrent-loser failure mode changes from `MongoWriteException` (duplicate key) to `MatchResultAlreadyFinalizedException`~~ → **resolved, see D3.** Audited clean and is a strict improvement: the old path surfaced an untranslated 500, the new one a translated 409. No `stg-app` change needed.
- **The integration harness bypassed both production guards** → discovered at fan-in, resolved by T8. See D2. This was the plan's largest error: `V3` would have gone green on two tests that no longer proved anything.
- Drift exposure: with the ledger gone, nothing is *named* "idempotency". A future refactor moving `result` out of `matches` would silently break guard 2 → AC5's comment is the mitigation.
- Out-of-scope files carry `match_xp_awards` strings: `TeamStateMigrationMongo.kt` comments (historical R7 record) and `TeamStateMigrationMongoTest.kt:52`, whose forbidden-substring check runs over `backfill.path` **values**, not source text. Both stay untouched; AC1's grep is scoped accordingly.

## 3. Tests — PROOF (owner: CTO)

Executable applicability: yes
Feature validation level: `V3`

### Test Matrix

| ID | Covers | Type | Level | Test file |
|---|---|---|---|---|
| TT1 | AC6, R3, R4 | regression | V3 | `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultUnitOfWorkMongoTeamIntegrationTest.kt` — "concurrent submissions of the same qualifying result cannot double-award a team" |
| TT2 | AC6, R3, R4 | regression | V3 | same file — "repeated submission of an already-awarded result cannot double-award a team" |
| TT3 | R2 | regression | V3 | same file — "a qualifying result atomically commits user awards, team progression, and team match record together" |
| TT4 | R2 | regression | V3 | same file — "an injected failure rolls back user, team-progression, and team-match-record writes together" |
| TT5 | AC4, R3 | regression | V2 | `src/test/kotlin/com/arzov/streeling/app/match/ReportMatchResultServiceTest.kt` — "a historical already-terminal result is rejected before any team or player award runs" |

### Expected Outcome

| ID | Expected Red | Evidence source |
|---|---|---|
| TT1 | Without T8, `2 successes` and `matchesPlayed == 2` — the harness had no guard once the ledger insert was removed. With T8, `1 success / 1 failure` and `matchesPlayed == 1`. | human/CI |
| TT2 | Without T8, no exception raised and `matchesPlayed == 2`. With T8, `MatchResultAlreadyFinalizedException` and `matchesPlayed == 1`. | human/CI |
| TT3–TT4 | Compilation failure while `rawAwards`/`MatchXpAwardDocument` references remain after T1 | human/CI |
| TT5 | No Red expected — it already passes and must keep passing; it is the guard-1 regression test | human/CI |

TT1 and TT2 are the two tests D2 revealed were proving nothing after the ledger removal. Their Red above is the observed inversion, not a hypothetical.

### Non-Executable Criteria

- AC1 → `grep -rn "MatchXpAwardDocument\|getCollection.*match_xp_awards" src/main/kotlin` returns empty.
- AC2, AC3, AC4 → diff review against the frozen contracts in §2.
- AC5 → the comment exists and names both mechanisms.
- AC7 → call-graph read of the route mapping and `ErrorCodeTranslator`, reported with file/line citations.

### Human Commands (cited verbatim from `projects/streeling/stg-api/README.md`)

```
docker compose up -d --wait mongo
docker compose ps mongo
```

```
./gradlew test
```

The README states this repository configures no coverage report, so no coverage percentage may be inferred. Without fresh output, `V3 unverified` stands.

## 4. Tasks — STEPS (author: CTO · executor: Developer)

### stg-api

- [x] T1 DELETE `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchXpAwardDocument.kt` — **executed by the CTO**, see *Execution divergences* below
- [x] T2 MODIFY `src/main/kotlin/com/arzov/streeling/core/match/port/MatchResultUnitOfWork.kt` — remove `insertAward` from `Scope` (L22) and the now-unused `MatchXpAward` import (L5); add the idempotency-contract comment
- [x] T3 MODIFY `src/main/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultUnitOfWorkMongo.kt` — remove the `awards` handle (L49) and the `insertAward` override (L125–127); remove the `MatchXpAward` import only — **there was never a `MatchXpAwardDocument` import to remove; it is in the same package**
- [x] T4 MODIFY `src/main/kotlin/com/arzov/streeling/app/match/ReportMatchResultService.kt` — remove `insertAward(award)` (L100); remove `wasTerminal` (L62) and reduce `shouldAward` to the state check (L69); add the idempotency-contract comment; keep the `MatchXpAward` import
- [x] T5 DELETE `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchXpAwardDocumentTest.kt` — **executed by the CTO**, see *Execution divergences* below
- [x] T6 MODIFY `src/test/kotlin/com/arzov/streeling/infra/match/mongo/MatchResultUnitOfWorkMongoTeamIntegrationTest.kt` — remove `rawAwards` (L82) and the ledger assertions; keep all four tests and the `matchesPlayed == 1` assertions. **Corrections to the cited lines:** assertions extended past L107/L115–116/L141/L161 to **L201, L209, L255, L285**; `import kotlin.test.assertNull` became unused and was removed; there was never a `MatchXpAwardDocument` import (same package)
- [x] T7 MODIFY `src/test/kotlin/com/arzov/streeling/app/match/ReportMatchResultServiceTest.kt` — remove `insertedAwards` (L548) and the `insertAward` override (L572–573); rewrite L329–336 and L358–359 to assert on observed effects. **Correction:** `insertedAwards` had three further reads at **L378, L392, L407** that also had to go or the file would not compile
- [x] T8 MODIFY the same integration test — retarget `awardOnce` onto `findResult`/`applySharedCaptainReport`/`saveResult`; add the `reportFor` helper; narrow TT2 to `assertFailsWith<MatchResultAlreadyFinalizedException>`. **Added by the CTO at fan-in**, see *Execution divergences*

### Execution divergences (recorded 2026-08-07)

**D1 — T1/T5 could not be done by the leaf.** `tch-developer` has `Read`/`Grep`/`Glob`/`Edit`/`Write` and no way to remove a path. It correctly refused to simulate a deletion by writing an empty file and reported a blocker. The CTO executed both `git rm`s at fan-in. **Envelope lesson: never assign a DELETE task to this leaf — it structurally cannot perform one.**

**D2 — §2/§3 were wrong about the test harness, and AC6 needed real work.** The plan claimed the two STG-43 concurrency tests survive "nearly unchanged" once `rawAwards` assertions are dropped. False. `awardOnce` drives `unitOfWork.execute { … }` directly and called **neither `findResult` nor `saveResult`**, so the ledger insert was that harness's *only* double-award prevention — the production guards were never in the harness's path at all. With `insertAward` removed, both tests would have inverted:

| Test | Would have become | Cause |
|---|---|---|
| TT1 concurrent | `2 successes`, `matchesPlayed == 2` | Loser's WriteConflict carries `TRANSIENT_TRANSACTION_ERROR`; `execute()`'s retry loop (`MAX_TRANSACTION_ATTEMPTS = 3`) re-runs it to a clean commit |
| TT2 repeated | `assertFailsWith` never throws, `matchesPlayed == 2` | Nothing checked terminal state |

Resolution (T8): `awardOnce` now brackets the award in `findResult` → `applySharedCaptainReport` → `saveResult`, reproducing the production composition. **No new mechanism was introduced** — both guards already existed and are the ones §2 names.

Guard coverage is genuine, not assertion-fitting: guard 2 forces serialization, guard 1 converts the retry into a non-transient failure the retry loop cannot swallow. Neither alone suffices — without guard 2 both transactions commit; without guard 1 the retry succeeds and double-awards. TT2 is asserted on the exact `MatchResultAlreadyFinalizedException` rather than `Exception`, so it cannot pass on an unrelated fault.

The harness reaches guard 1 through `applySharedCaptainReport` while production uses `applyDistinctCaptainReport`. Both are thin public wrappers over the same private `rejectTerminalWrite()`; the shared-report entry point resolves to a terminal state in one call instead of requiring two agreeing captain reports. The guard under test is identical.

**D3 — AC7 came back clean; no `stg-app` branch needed.** `MatchResultAlreadyFinalizedException` → `ErrorCode.MATCH_RESULT_ALREADY_FINALIZED` (`ErrorCode.kt:62`) → `409 Conflict` (`MatchRoutes.kt:486–487` via `respondMatchResultError` at 687–709) → `ErrorCodeTranslator.kt:91` in `stg-app`. Strict improvement: the old duplicate-key `MongoWriteException` fell through `else -> throw exception` at `MatchRoutes.kt:488` and surfaced as an untranslated 500.

This divergence changes **how** AC6 is proven, not what it requires. Scope, exclusions, and all acceptance criteria are unchanged, so it is recorded here rather than returned to planning.

### Post-merge manual step (human-owned, `fjbarrientosg`)

Run **after** the code merge — dropping first would break the running build while `insertAward` still exists. No agent performs it.

```
db.match_xp_awards.drop()
```
