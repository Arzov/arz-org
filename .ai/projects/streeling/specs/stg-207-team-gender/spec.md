# Specification — Derive Team Gender from Roster

Slug: `stg-207-team-gender`
Central work: `Arzov/arz-org#207`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CEO | approved |
| §3 Evidence | CEO | approved |
| §4 Work Packages | CEO | approved |

## 1. Intent — WHAT/WHY

### Problem

Challenges need a durable team-level gender classification derived from the current roster, rather than a manually selected team setting.

### Decision Filter

Entertain: yes · Connect: yes · Transcend: no

### Requirements

- R1: Persist `gender` on every team as one of `MALE`, `FEMALE`, or `MIXED`.
- R2: Derive team gender from all current roster members: all male is `MALE`; all female is `FEMALE`; both is `MIXED`.
- R3: Set the derived value when a team is created and recalculate it before every persisted team update caused by member addition, member removal, or member departure.
- R3a: A profile update synchronizes the user’s embedded `firstName`, `lastName`, and `gender` member snapshot across every team containing that user, then recalculates and persists each affected team’s gender atomically.
- R4: A team with no members is deleted, not persisted; no empty-team classification exists.
- R5: Existing member genders remain binary `MALE` or `FEMALE`. Non-binary or other member values are out of scope until separately designed.
- R6: This work does not expose team gender in challenge or other API responses. A later planned task decides the presentation and authorization contract.
- R7: On API startup, idempotently scan non-empty historical team rosters and persist their derived `gender`. The backfill may change only that field, skips malformed or empty rosters, and never deletes a team.

### Done When

- [ ] AC1: A new team persists as `MALE` or `FEMALE` according to its creator.
- [ ] AC2: Adding a member recomputes and persists `MIXED` when both member genders exist.
- [ ] AC3: Removing or leaving recomputes and persists the remaining single-gender classification.
- [ ] AC4: Team document round trips the persisted gender without changing roster behavior.
- [ ] AC5: No response DTO, route, or challenge display contract changes.
- [ ] AC6: Startup backfill corrects a missing or stale gender for valid non-empty historical rosters and is a no-op on repeat execution.
- [ ] AC7: A successful profile gender update synchronizes all affected team member snapshots and their derived team gender; rejected profile updates cause no team mutation.

### Not Included

- Non-binary or missing member gender support.
- Exposing team gender in challenge, search, profile, or any client response.
- Changing team deletion semantics for an empty roster.

## 2. Delivery Plan — HOW

### Approach

Add a domain `TeamGender` value with a single roster-derived calculation. Store it in `Team` and `TeamDocument`. Invoke the calculation at creation and immediately before the existing repository update after add, drop, and leave mutations. On a profile update, use a Mongo update pipeline to replace only the matching embedded member’s profile snapshot and derive the affected team gender from that post-update roster atomically. At startup, use raw BSON documents to conditionally set only `gender` for valid non-empty historical rosters; the filter includes the scanned roster to avoid overwriting a concurrent roster update. The existing empty-team deletion path remains unchanged.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Technical specification | `projects/streeling/.ai/specs/stg-207-team-gender/spec.md` | central `stg/207-team-gender` |
| Backend behavior and tests | `Arzov/stg-api` | `feat/stg-207-team-gender` |
| Startup Mongo backfill | `teams` collection | explicitly authorized by the human; no agent-run production startup |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| Existing documents lack the new field | Keep a read-time compatible default and conditionally backfill valid non-empty rosters at startup. |
| Startup encounters malformed/empty historical roster data | Skip it, record counts, and do not alter or delete the document. |
| Concurrent roster update overlaps startup | Update only when the stored roster still matches the scanned roster; otherwise leave it for the next startup or normal roster update. |
| Profile update overlaps roster change | Use one document-local Mongo update pipeline so the member snapshot and team gender derive from the same post-update roster. |
| Empty roster reaches a calculation | Prevent persistence by retaining the existing deletion path; make the domain calculation fail fast if invoked without members. |
| A future member gender category is introduced | Return to Planning and extend the value contract before accepting it in roster data. |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1–AC3 | Unit/service behavior tests with in-memory repositories | `stg-api/src/test/kotlin/**/team/` | V3 |
| E2 | AC4 | Mongo document mapping test | `stg-api/src/test/kotlin/**/infra/team/mongo/TeamDocumentTest.kt` | V3 |
| E3 | AC5 | Static diff and response-contract review | child PR #45 | V1 |
| E4 | AC6 | Pure BSON migration tests and startup-hook static review | `TeamGenderMigrationMongoTest.kt`, `RoutingPlugin.kt` | V3/V1 |
| E5 | AC7 | Update-user service fake repository test and Mongo update-pipeline static review | `UpdateUserServiceTest.kt`, `TeamRepositoryMongo.kt` | V3/V1 |

### Technology Tests

Executable applicability: yes

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | acceptance | `core/team/TeamGenderTest.kt` | No `TeamGender` calculation or persisted field exists. | none |
| TT2 | regression | `app/team/CreateTeamServiceTest.kt`, `AddMemberServiceTest.kt`, `DropMemberServiceTest.kt`, `LeaveTeamServiceTest.kt` | Persisted teams retain stale/default gender after roster mutation. | Team, user, membership, device, match, and notification repositories/notifiers |
| TT3 | mapping | `infra/team/mongo/TeamDocumentTest.kt` | Team document cannot map the new team gender. | BSON codec only |
| TT4 | migration | `infra/team/mongo/TeamGenderMigrationMongoTest.kt` | No raw BSON derivation/backfill exists. | raw BSON documents; no live MongoDB |
| TT5 | regression | `app/user/UpdateUserServiceTest.kt` | Profile updates do not request team snapshot synchronization. | User and team repository fakes |

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | org-worker | none | Read-only code-path investigation | returned V1 evidence |
| W2 | CEO | W1 | This approved specification and frozen test contract | central route |
| W3 | CEO | W2 | Red behavior/mapping tests | child route; test paths frozen before production |
| W4 | CEO or org-worker | W3 | Minimal domain, service, and Mongo implementation | child route; excludes frozen test paths |
| W5 | CEO | W4 | V3 validation and PR fan-in | central and child routes |
| W6 | CEO or org-worker | W5 | Authorized startup backfill after CEO-authored migration test | child route; no live database execution |
