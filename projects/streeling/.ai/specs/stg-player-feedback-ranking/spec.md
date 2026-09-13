# Specification — Player Feedback and Reputation

Slug: `stg-player-feedback-ranking`
Central work: `Arzov/arz-org#200`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CEO | approved |
| §3 Evidence | CEO | approved |
| §4 Work Packages | CEO | in-progress |

## 1. Intent — WHAT/WHY

### Problem

Post-match feedback currently describes teams but cannot recognize individual participants. Players need a simple way to rate selected teammates, opponents, or substitutes and endorse demonstrated skills, while profiles need an aggregate reputation and paginated opinions without exposing match-private data.

### Decision Filter

Entertain: yes — recognizing memorable individual play enriches the post-match experience.
Connect: yes — peer feedback strengthens relationships among match participants.
Transcend: assumption-based — durable player reputation may improve long-term trust.

### Requirements

- R1: Extend the existing post-match wizard with an optional player-feedback step after optional team feedback; only the final action submits feedback.
- R2: If neither teams nor players are rated, show `Skip feedback`, close without an API mutation, and keep feedback available later.
- R3: If any team or player is rated, submit the complete immutable ballot once; a different second submission is forbidden and an identical retry is idempotent.
- R4: Preserve backward compatibility: older apps may continue submitting team-only ballots, and historical targets without a type remain team targets.
- R5: Store typed `TEAM` and `USER` targets in the existing `match_votes` document keyed by match and voter; do not create a new feedback collection.
- R6: Allow the voter to select any subset of authorized non-self participants across teammates, opponents, and substitutes.
- R7: Each selected user target requires 1–5 stars and may include optional skill endorsements and an optional bounded comment.
- R8: Skill endorsements are binary votes over the existing player-skill taxonomy and never alter progression skill values.
- R9: Show aggregate player stars, vote count, skill endorsement counts, and paginated player opinions on owner and visitor profiles, matching team-opinion interaction patterns.
- R10: Emit privacy-safe silent player-reputation invalidations after successful persistence so visible/cached profiles refresh reactively.
- R11: MVP selection and a global player leaderboard are excluded.

### Done When

- [ ] AC1: Eligible participants can complete result, optional team feedback, optional player feedback, and one final feedback submission without an intermediate feedback write.
- [ ] AC2: Empty feedback closes locally through `Skip feedback` and remains available from History.
- [ ] AC3: The API accepts old team-only clients, classifies historical untyped targets as `TEAM`, and stores new typed team/user targets in `match_votes`.
- [ ] AC4: The API rejects outsiders, self-ratings, duplicate targets/skills, invalid stars/comments, unauthorized targets, and changed repeat submissions.
- [ ] AC5: One transaction inserts the ballot and updates all affected team/player aggregates without partial writes; exact retries are idempotent.
- [ ] AC6: Player endorsements increment counts independently from 1–99 progression skills.
- [ ] AC7: Owner and visitor player profiles show average stars, count, ordered skill endorsements, and five-opinion cursor pages with author, stars, skills, comment, and friendly timestamp.
- [ ] AC8: Player opinions never expose match IDs, participation evidence, prompt metadata, or unrelated private fields.
- [ ] AC9: A successful player rating emits a silent privacy-safe invalidation; delivery failure never rolls back feedback.
- [ ] AC10: API and app tests cover compatibility, wizard flow, validation, persistence, aggregation, privacy, pagination, i18n, accessibility, and invalidation.

### Not Included

- MVP voting.
- Global or seasonal player leaderboards.
- Editing or deleting a submitted ballot.
- Free-form moderation/reporting workflows.
- A new feedback collection.
- Deployment, publication, or release work.

## 2. Delivery Plan — HOW

### Approach

Evolve the existing feedback aggregate additively. New targets carry `type = TEAM|USER`; legacy targets with `teamId` and no type decode as `TEAM`. The app holds both steps as one draft and calls the existing submission boundary once. API validation normalizes the complete ballot before one transaction inserts the immutable `match_votes` document and updates team and user aggregates. User targets reuse the current participant-resolution rules and include only foreign-key IDs plus scalar vote data.

The player profile exposes aggregate reputation and a safe opinion projection. Opinion pages use five items, an opaque cursor, and total count. A silent invalidation contains no voter, match, stars, skills, or comment.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Durable specification | `projects/streeling/.ai/specs/stg-player-feedback-ranking/spec.md` | `stg/200/player-feedback-ranking` |
| API and tests | `Arzov/stg-api` | `feat/stg-200-player-feedback-ranking` |
| App and tests | `Arzov/stg-app` | `feat/stg-200-player-feedback-ranking` |
| Deployment/release | None | Not authorized |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| Existing clients send untyped team-only payloads | Keep additive DTO defaults and legacy TEAM inference; freeze compatibility tests. |
| Current rosters may drift after a match | Resolve authorized candidates server-side using the existing feedback participation contract; record target participation evidence in the immutable ballot. |
| Mixed targets can weaken validation | Use explicit target type and fail-closed type-specific normalization. |
| Aggregate updates span several users/teams | Reuse bounded Mongo transaction/retry patterns and test no partial writes. |
| Raw player opinions can leak match context | Return a narrow profile projection and add negative privacy tests. |
| Immediate visible notifications could identify a voter | Emit silent invalidation only, with no vote details. |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC3–AC6 | API domain/service/repository/transaction tests | `stg-api/src/test/kotlin/com/arzov/streeling/{core,app,infra}` | V2/V3 human-run per README |
| E2 | AC3–AC5, AC8 | API route/DTO/privacy tests | `stg-api/src/test/kotlin/com/arzov/streeling/ui` | V2/V3 human-run per README |
| E3 | AC1–AC2, AC7, AC10 | App wizard/repository/presentation tests | `stg-app/composeApp/src/commonTest` | V2/V3 human-run per README |
| E4 | AC9 | API/app notification mapping tests | API/app notification test paths | V2/V3 human-run per README |
| E5 | AC10 | Static resource and schema review | i18n files, Mongo index declarations | V1 |

### Technology Tests

Executable applicability: yes

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | acceptance/regression | API mixed-target domain and submission tests | Typed users, compatibility, and immutable combined ballots unsupported | Fake repositories and transaction boundary |
| TT2 | acceptance/regression | API Mongo document/index/unit-of-work tests | Mixed target persistence and atomic aggregates unsupported | In-memory/fake Mongo boundaries where applicable |
| TT3 | acceptance/regression | API user opinion/profile/notification tests | Aggregate projection, privacy, pagination, and invalidation unsupported | Fake users, notifications, and route operations |
| TT4 | acceptance/regression | App wizard state/navigation tests | Optional two-step feedback and final-only submission unsupported | Pure presentation state |
| TT5 | acceptance/regression | App DTO/repository/profile presentation tests | User targets, endorsements, opinions, and reactive refresh unsupported | Fake HTTP and notification boundaries |

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | CEO | none | Freeze API and app executable contracts before production changes | Test paths only; no production implementation |
| W2 | org-worker or CEO | W1 | Mixed-target API domain, persistence, transaction, migration compatibility, indexes, aggregates, opinions, profiles, and silent invalidation | `stg-api`; production may not alter frozen tests |
| W3 | org-worker or CEO | W1 | Two-step draft wizard, final-only submission, participant selection, stars/skills/comments, History, player profiles/opinions, i18n, and invalidation | `stg-app`; production may not alter frozen tests |
| W4 | CEO | W2, W3 | Fan-in, static review, evidence reconciliation, submodule pointers, and PR linkage | Central integration only |
