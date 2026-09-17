# Specification — Derive Team Gender from Roster

Slug: `stg-team-gender`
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
- R4: A team with no members is deleted, not persisted; no empty-team classification exists.
- R5: Existing member genders remain binary `MALE` or `FEMALE`. Non-binary or other member values are out of scope until separately designed.
- R6: This work does not expose team gender in challenge or other API responses. A later planned task decides the presentation and authorization contract.

### Done When

- [ ] AC1: A new team persists as `MALE` or `FEMALE` according to its creator.
- [ ] AC2: Adding a member recomputes and persists `MIXED` when both member genders exist.
- [ ] AC3: Removing or leaving recomputes and persists the remaining single-gender classification.
- [ ] AC4: Team document round trips the persisted gender without changing roster behavior.
- [ ] AC5: No response DTO, route, or challenge display contract changes.

### Not Included

- Non-binary or missing member gender support.
- Backfilling historical team documents.
- Exposing team gender in challenge, search, profile, or any client response.
- Changing team deletion semantics for an empty roster.

## 2. Delivery Plan — HOW

### Approach

Add a domain `TeamGender` value with a single roster-derived calculation. Store it in `Team` and `TeamDocument`. Invoke the calculation at creation and immediately before the existing repository update after add, drop, and leave mutations. The existing empty-team deletion path remains unchanged.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Technical specification | `projects/streeling/.ai/specs/stg-team-gender/spec.md` | central `stg/207-team-gender` |
| Backend behavior and tests | `Arzov/stg-api` | `feat/stg-207-team-gender` |
| External actions | none | none |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| Existing documents lack the new field | Keep a read-time compatible default derived from the stored roster; do not backfill in this task. |
| Empty roster reaches a calculation | Prevent persistence by retaining the existing deletion path; make the domain calculation fail fast if invoked without members. |
| A future member gender category is introduced | Return to Planning and extend the value contract before accepting it in roster data. |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1–AC3 | Unit/service behavior tests with in-memory repositories | `stg-api/src/test/kotlin/**/team/` | V3 |
| E2 | AC4 | Mongo document mapping test | `stg-api/src/test/kotlin/**/infra/team/mongo/TeamDocumentTest.kt` | V3 |
| E3 | AC5 | Static diff and response-contract review | child PR #45 | V1 |

### Technology Tests

Executable applicability: yes

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | acceptance | `core/team/TeamGenderTest.kt` | No `TeamGender` calculation or persisted field exists. | none |
| TT2 | regression | `app/team/CreateTeamServiceTest.kt`, `AddMemberServiceTest.kt`, `DropMemberServiceTest.kt`, `LeaveTeamServiceTest.kt` | Persisted teams retain stale/default gender after roster mutation. | Team, user, membership, device, match, and notification repositories/notifiers |
| TT3 | mapping | `infra/team/mongo/TeamDocumentTest.kt` | Team document cannot map the new team gender. | BSON codec only |

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | org-worker | none | Read-only code-path investigation | returned V1 evidence |
| W2 | CEO | W1 | This approved specification and frozen test contract | central route |
| W3 | CEO | W2 | Red behavior/mapping tests | child route; test paths frozen before production |
| W4 | CEO or org-worker | W3 | Minimal domain, service, and Mongo implementation | child route; excludes frozen test paths |
| W5 | CEO | W4 | V3 validation and PR fan-in | central and child routes |
