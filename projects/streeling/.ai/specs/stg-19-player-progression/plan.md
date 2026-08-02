# Plan — Player RPG Progression

Status: approved · Owner: CTO · Date: 2026-07-31

Central child: `Arzov/arz-org#19` (initiative `Arzov/arz-org#47`)

## Planning Decision

Implement player progression in `Arzov/stg-api` and `Arzov/stg-app` with split activation. Migrated player defaults, private self-profile progression, and stale-safe skill allocation are available now. Match-result XP and ledger writes remain separately fail-closed. The API owns the level formula, `nextLevelXp`, privacy, allocation concurrency, result finalization, the immutable per-match ledger, and the future Mongo award transaction. The app consumes the authenticated user's progression contract, displays the API-provided threshold, and never computes the level formula.

This plan activates only the already-migrated private profile/default and skill-allocation surfaces. It does not activate result XP, ledger creation, deployment, release, database mutation, or historical reconstruction. `#43` must extend the same transaction with team awards before a separate match-award cutover is approved.

## Current-State Findings

- `ReportMatchResultService` reads the match, both teams, and the embedded result, then performs an unconditional result replacement through `MatchResultRepositoryMongo`. It has no Mongo session, ledger, or progression update.
- Terminal consensus is represented by `LOCAL_WIN`, `VISIT_WIN`, or `DRAW`. Partial, discrepant, missing, and shared-captain-ineligible paths already remain non-terminal or rejected.
- Match documents embed `result` and store substitute user IDs in `matches.substitutes`; current team membership is available from each team's `members` list. No participant snapshot is needed or permitted.
- Users are read through `UserDocument`/`UserRepositoryMongo`; missing progression fields can be defaulted and backfilled without historical award reconstruction.
- `DatabasePlugin` retains only `MongoDatabase`, so a transaction adapter needs access to the owning `MongoClient` for sessions.
- The authenticated `GET /user` response is already the private profile boundary. The app's `UserProfile`, `UserWebRepository`, and `ProfileScreen` are the matching client path.
- `ProfileScreen` currently renders disabled placeholder level/skills. It has six placeholder skills and must be replaced by the seven authoritative skills.
- LOC Mongo runs standalone. Transactions require a one-node replica set plus a replica-set-aware local URI.
- API and app permanent `dev` bases were verified at intake as `8d9d003c4d437c889249a1e7ea6966788610ac4a` and `a03d89cf7ba1d41d9b9709e1e0886b6be35e1a66`; work start must re-fetch and re-verify them.
- The current API head `4b96ec7a93ae8241653ff6f7e2ef230370490ee4` couples profile visibility and allocation to the same hard-disabled boolean used by result XP, so valid self-allocation returns `PROGRESSION_NOT_ENABLED` while match awards are disabled.
- The current app head `607be844748bf9342af2bf788a03be24354ed32f` hides the whole progression card and blocks allocation when that coupled boolean is false. Its domain model also recalculates `100 + 5 × (level - 1)` instead of trusting `nextLevelXp` from the API.
- Existing fallback, Spanish, and English resources already contain the exact XP-value and level-cap keys required by the approved split; no resource edit is planned unless static verification finds a missing key.

## Frozen Contracts

### Player state

- Direct user fields: `level`, `xp`, `unspentSkillPoints`, and `skills`.
- Defaults for existing and new users: level `1`, XP `0`, unspent SP `50`, and every skill at `1`.
- Skills: `PACE`, `SHOOTING`, `PASSING`, `DRIBBLING`, `DEFENDING`, `PHYSICAL`, `GOALKEEPING`; range `1..99`.
- Level range: `1..100`; XP to next level is `100 + 5 × (level - 1)`.
- XP carries across levels. Each gained level grants exactly `3` SP. At level 100 XP is fixed at `0` and further XP is discarded.
- Allocation is permanent in v1: positive increments only, no decrease, no respec, no overspend, no value over 99.

### Match awards

- Player XP: win `100`, draw `60`, loss `30`; a substitute receives neutral `60`.
- Recipients are resolved once, inside the award transaction, from current local/visit members and `matches.substitutes`.
- A user on both current rosters receives no XP or SP and no ledger entry, even if also listed as a substitute.
- A user on exactly one current roster keeps that side when duplicated in substitutes. Remaining substitute IDs are deduplicated as `SUBSTITUTE`.
- User-award participation is `LOCAL`, `VISIT`, or `SUBSTITUTE`; outcome is `WIN`, `DRAW`, `LOSS`, or `NEUTRAL`.
- Partial, discrepant, unreported, pre-cutover, and shared-captain-ineligible results grant nothing.

### Immutable ledger

Collection `match_xp_awards` stores exactly one immutable document per awarded match:

```text
_id = matchId
matchId
userAwards[] = { userId, participation, outcome, xp }
teamAwards[] = []              # reserved for #43
createdAt
updatedAt                      # equal to createdAt and never changed
```

There is no schema version, payload hash, TTL, update path, participant snapshot, or `matches.result.progressionAppliedAt` field. Unique `_id=matchId` is the idempotency boundary.

### Private API contract

`GET /user` adds only the authenticated user's progression:

```text
progressionEnabled: Boolean
progression: {
  level: Int
  xp: Int
  nextLevelXp: Int?            # null at level 100
  unspentSkillPoints: Int
  skills: { PACE..GOALKEEPING: Int }
}
```

For this split, `progressionEnabled` describes migrated profile/allocation availability only and is `true` after the startup defaults migration succeeds. It is not the match-award cutover state. `nextLevelXp` is derived exclusively by the API from `100 + 5 × (level - 1)` and is `null` at level 100.

Authenticated `POST /user/allocate-skill-points` accepts:

```text
expectedUnspentSkillPoints: Int
expectedSkills: { <every increment key>: current Int }
increments: { <one or more skills>: positive Int }
```

The key sets of `expectedSkills` and `increments` must be identical. The API validates positivity, range, and total spend, then performs one conditional Mongo update matching `_id`, expected unspent SP, and every expected skill. A stale, repeated, ambiguous, or concurrently losing request returns a coded conflict and requires profile refresh; it never spends twice. The success response returns the complete current progression object. No endpoint exposes another user's progression.

## Activation and Cutover Strategy

- Profile/default and allocation availability is established by successful startup migration and route wiring. It is independent of `PLAYER_PROGRESSION_CUTOVER_AT`, #43, and match-result award activation.
- `GET /user` returns the authenticated user's migrated progression with `progressionEnabled=true` and API-derived `nextLevelXp`; `POST /user/allocate-skill-points` accepts valid expected-value allocation while match awards remain disabled.
- Match-result XP has a separate hard-disabled runtime path in this slice. Result reporting continues through the non-progression path, creates no ledger, updates no XP/SP, and leaves `teamAwards` empty.
- `PLAYER_PROGRESSION_CUTOVER_AT` is reserved exclusively for the later match-award cutover. Missing/blank remains fail-closed for result XP and must not disable profile/default or allocation surfaces.
- A future match qualifies only when its first transition to terminal consensus occurs at or after the separately approved cutover instant. Existing terminal results are never replayed or scanned.
- #43 must add direct team updates and non-empty `teamAwards` to the same transaction before any human-approved result-XP cutover. No LOC, DEV, or PRD cutover is performed here.

## Transaction Architecture

1. `ReportMatchResultService` retains authorization, closure checks, and domain state transition decisions.
2. A `MatchResultUnitOfWork` core port exposes a session-scoped transaction context without leaking Mongo types.
3. `MatchResultUnitOfWorkMongo` starts a Mongo session and transaction, then re-reads the match, embedded result, current teams/members, substitutes, and affected users in that session.
4. The service applies the report to the session snapshot. Non-terminal results update only `matches.result` in the transaction and create no ledger.
5. On the first eligible terminal transition, the service resolves and deduplicates awards, calculates each user's resulting level/XP/SP, inserts the immutable ledger, updates every affected user, and finalizes `matches.result` in the same transaction.
6. Mongo transient-transaction retries re-run the whole callback from fresh session reads. A competing winner either observes the terminal result or collides on `_id=matchId`; neither path can duplicate XP.
7. Any ledger insert, user update, or result write failure aborts the whole transaction. There is no partial result finalization or partial progression.
8. #43 extends this unit of work with team state and non-empty `teamAwards`; it must not introduce a second transaction or ledger.

## Migration

- `UserDocument` supplies decode defaults for missing progression fields so reads are safe during rollout.
- An idempotent startup migration updates only users missing progression fields, assigning the approved defaults. It does not touch users already carrying progression and does not inspect results or create ledger documents.
- The migration runs before routes accept traffic and reports counts only; it never logs user data.
- New-user construction uses the same domain defaults, so email and provider registration converge on one model.
- Rollback before activation is code/config rollback with the setting absent. After activation, rollback or correction requires separately planned data handling; no reverse migration is authorized here.

## LOC Replica Set

- `docker-compose.yml` starts Mongo with `--replSet rs0 --bind_ip_all` and a health check that idempotently initializes `rs0` for the local host.
- `.env.example`, `README.md`, and `docs/environment.md` use/document a replica-set-aware local URI with `replicaSet=rs0` and `directConnection=true`.
- This is LOC-only Docker configuration. It creates no CI/infrastructure environment and changes no DEV/PRD database.

## Affected Repositories and Routes

| Repo | Source → target | Branch | Planned responsibility |
|---|---|---|---|
| `Arzov/arz-org` | `main` → `main` | `stg/19-player-progression` | Final coordinator; central PR carries `work:final` and closes #19 only after participating PRs merge. |
| `Arzov/stg-api` | `dev` → `dev` | `feat/stg-19-player-progression` | Domain rules, migration, transaction/ledger, allocation API, LOC replica set, API V3. |
| `Arzov/stg-app` | `dev` → `dev` | `feat/stg-19-player-progression` | Private profile contract, allocation flow, seven-skill UI, localization/accessibility, app V3. |

Child PRs cite `Arzov/arz-org#19` without a closing keyword and never carry `work:final`. No route changes a submodule pointer.

## Implementation Dependency Graph

```text
A  API player domain + user document defaults + idempotent migration + LOC replica set
B  App progression domain + private DTO mapping + profile/allocation UI (frozen API contract)
│
├─ C  API transaction unit of work + immutable ledger + result integration   depends on A
├─ D  API atomic allocation service/route                                    depends on A
│
├─ F  API split profile/allocation availability from result-XP activation     depends on A+D
├─ G  App always-visible profile/allocation and API-threshold consumption      depends on B
│
└─ H  V1 static split-activation fan-in                                        depends on F+G
```

Nodes A-D are implemented at the recorded heads. F and G are ready, independent, and repository-disjoint, so they execute in parallel. H and central checklist reconciliation remain CTO-owned fan-in. Deferred tests and V3 evidence are not part of this production-only slice.

## Approved Split-Activation Slice — V1

- API production changes are limited to allocation service/route/wiring and profile DTO mapping needed to make migrated self-progression available while retaining the hard-disabled result-XP path.
- App production changes are limited to profile mapping, always-visible card/allocation flow, exact `xp / nextLevelXp` and cap rendering, and removal of client formula calculation.
- Existing resource files may change only if an exact referenced key is missing. Test files, build configuration, Docker, Mongo, database state, and generated artifacts are forbidden.
- Required static evidence is targeted source/resource inspection plus `git diff --check`. Gradle, compile, tests, lint, coverage, API/app execution, Docker, and Mongo are explicitly deferred by the approved V1 boundary.

## Validation Strategy — V3 Before Merge

### API

- Domain tests: defaults, seven skills, XP curve boundaries, multi-level carry, +3 SP per level, level-100 discard, allocation bounds, recipient precedence, dual-roster exclusion, substitute neutrality, and award amounts.
- Migration tests: missing-field backfill, partial legacy documents, idempotent rerun, no overwrite, no result/ledger scan.
- Transaction integration tests on a replica set: first consensus, partial/discrepant/ineligible/pre-cutover no-award paths, concurrent captains, repeated submissions, duplicate ledger identity, injected failure rollback, current-membership/substitute resolution, and same-transaction result/ledger/user state.
- Route/security tests: authenticated self-only response, disabled gate, allocation success, stale/retry conflict, invalid key sets/increments/ranges, and no sensitive-field expansion.
- `./gradlew clean test` plus changed-code line/branch/function coverage reports at or above 95%, compiler warnings review, and `git diff --check`.

### App

- Domain/service tests: response mapping, level-100 display, exact seven-skill order, allocation draft validation, stale conflict refresh behavior, loading/error/disabled states, and no optimistic double spend.
- UI/static contract checks: localized fallback/Spanish/English keys, accessibility labels, private self-profile placement, and removal of placeholder data.
- Android and iOS-compilable shared code verification with the repository's full available verification tasks, changed-code line/branch/function coverage at or above 95%, compiler warnings review, and `git diff --check`.

### Fan-in

- Search for forbidden `progressionAppliedAt`, `participantSnapshot`, ledger update/TTL/schema/hash fields, public player ranking routes, respec/decay, and any non-empty `teamAwards` implementation before #43.
- Verify API/app DTO equality, branch/PR linkage, no gitlink change, no deployment mutation, and no progression activation in shared configuration.

## Adversarial Review

Assessment: ⚠️ Risky but controlled. Proceed with the explicit surface split and keep result XP hard-disabled.

- **HIGH — concurrent report finalization can lose or duplicate work.** Mitigation: session re-read, transaction retry, immutable unique ledger, and concurrency integration tests.
- **HIGH — activating #19 alone would make #43 unable to atomically add team awards for already-finalized matches.** Mitigation: fail-closed absent cutover and a hard deployment gate until #43 extends the same transaction.
- **HIGH — reusing one availability boolean can accidentally enable result XP or keep allocation disabled.** Mitigation: name and wire profile/allocation availability separately from result-XP activation; statically verify both call paths.
- **HIGH — standalone LOC Mongo would produce false confidence or transaction failures.** Mitigation: one-node replica set and V3 transaction tests.
- **MEDIUM — current roster changes near result submission affect recipients.** This is intentional: current membership is read once inside the transaction and the awarded IDs are retained only in the ledger.
- **MEDIUM — broad `UserDocument` replacement could overwrite concurrent progression.** Mitigation: progression writes use dedicated conditional `$set`/`$inc` paths; unrelated profile updates must preserve progression fields through document mapping.
- **MEDIUM — stale allocation retries can spend twice.** Mitigation: exact expected values and one conditional update; no optimistic local mutation before success.
- **MEDIUM — a client-side threshold formula can drift from the API.** Mitigation: app accepts and renders `nextLevelXp` as wire data and validates only generic range/cap invariants.
- **LOW — old clients ignore additive profile fields.** Additive JSON is compatible; activation remains disabled until the coordinated release/cutover gate.

## Out of Scope

Team progression/activation (#43), rankings (#20), seasons, decay, respec, public player rankings, feedback coupling, matchmaking effects, historical XP reconstruction, corrections, deployment, release promotion, database mutation, and submodule-pointer changes.
