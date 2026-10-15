# Specification — Team Profile Opinions

Slug: `stg-197-team-profile-feedback`
Central work: `Arzov/arz-org#197`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CEO | approved |
| §3 Evidence | CEO | approved |
| §4 Work Packages | CEO | in-progress |

## 1. Intent — WHAT/WHY

### Problem

Team profiles expose only aggregate feedback reputation. Users cannot understand why a team has its rating or see the individual opinions that produced it. This weakens trust when choosing teams and reduces the social connection created by match feedback.

### Decision Filter

Entertain: yes — feedback makes team discovery more expressive.
Connect: yes — opinions explain interactions between teams and players.
Transcend: assumption-based — a transparent reputation history may improve long-term community trust.

### Requirements

- R1: Add an `Opinions` section below the team members section in the team profile.
- R2: Show the existing average feedback stars and vote count, separate from ranking points.
- R3: Render five stars with full, partial, and empty visual states derived from the average.
- R4: Show submitted team opinions as cards with uppercase author identity, awarded stars, optional comment, a friendly local date-and-time timestamp, and existing feedback tags.
- R5: Load opinions for both owner and visitor team profiles without exposing match identifiers, participation evidence, prompt-only records, or unrelated private data.
- R6: Paginate opinions in fixed pages of five, newest first, with explicit previous/next navigation and an always-visible current/total page label.
- R7: Localize all user-facing strings and accessibility descriptions in the existing base, Spanish, and English resource files.
- R8: Preserve the existing feedback submission and aggregate reputation contracts.

### Done When

- [ ] AC1: An authenticated team-profile viewer sees the localized Opinions section below the roster.
- [ ] AC2: The section shows the average, vote count, and five-star visualization; no-vote teams show five empty stars and the localized empty state.
- [ ] AC3: Each visible opinion shows the resolved author in uppercase, stars, optional comment, a friendly local date-and-time timestamp, and tags without leaking match or participation data.
- [ ] AC4: Exactly five opinions are requested/rendered per page when more than five exist; previous/next navigation preserves ordering and page state, and the label always displays current/total pages (for example, `1/3`).
- [ ] AC5: Owner and visitor profile flows use the same presentation contract and handle loading, error, refresh, and empty states.
- [ ] AC6: API and app tests cover authorization, filtering, pagination, empty data, author resolution, star rendering, and i18n contracts.

### Not Included

- Writing, editing, deleting, reporting, or moderating opinions.
- Changing how users become eligible to submit feedback.
- Changing aggregate reputation calculation or ranking points.
- Infrastructure, deployment, publication, or store release work.
- New database collection; the existing `match_votes` collection remains the source of submitted feedback.

## 2. Delivery Plan — HOW

### Approach

Extend the existing feedback read boundary with a team-scoped, authenticated query. Project each submitted `match_votes` target into a team opinion and resolve authors in a bounded batch. Reuse the existing `(targets.teamId, createdAt)` index and aggregate reputation fields. Add a paginated app repository call and a shared profile section. Use cursor-backed API pagination with a fixed app page size of five and an app-side cursor history for previous/next navigation.

The API must exclude prompt-only records and return only safe public author fields. The app must render fractional star fill without changing the persisted average.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Durable specification | `projects/streeling/.ai/specs/stg-197-team-profile-feedback/spec.md` | `stg/197/team-profile-feedback` |
| Backend API and tests | `Arzov/stg-api` | `feat/stg-197-team-profile-feedback` |
| Mobile app and tests/i18n | `Arzov/stg-app` | `feat/stg-197-team-profile-feedback` |
| Infrastructure | None | No branch |
| Deployment/publication | None | Not authorized |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| Existing feedback read port is intentionally private | Add a separate authorized team-scoped read contract; retain own-submission semantics unchanged. |
| One Mongo document can target two teams | Flatten only the matching target and retain the submission author/timestamp. |
| Author lookup can create N+1 queries | Batch user IDs and test the repository/service boundary with fakes. |
| Public feedback may expose sensitive data | Return only public profile fields; omit match ID, participation, and prompt metadata. |
| Cursor pagination complicates previous navigation | Keep a bounded cursor stack in the app and reset it on team/refresh changes. |
| Existing README marks validation commands human-run | Add tests first but report repository test/build commands as not executed by the agent. |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1–AC4 | API unit/route tests | `stg-api/src/test/kotlin/.../team` and `.../match` | V2/V3 human-run per repository README |
| E2 | AC2, AC5, AC6 | App unit/component/contract tests | `stg-app/composeApp/src/commonTest` and `src/androidUnitTest` | V2/V3 human-run per repository README |
| E3 | AC2, AC6 | Static i18n key parity review | `composeResources/values*/strings.xml` | V1 |
| E4 | AC3–AC4 | Mongo query/index review | `MatchFeedbackRepositoryMongo` and index tests | V1/V2 human-run |

### Technology Tests

Executable applicability: yes

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | acceptance/regression | API feedback query/service tests | No team-scoped opinion result or unsafe fields | Fake feedback and user repositories |
| TT2 | acceptance/regression | API route tests | Unauthorized, malformed, empty, and paginated requests fail or respond incorrectly | Ktor test application; in-memory fakes |
| TT3 | acceptance/regression | App repository/presentation tests | Opinion DTO, pagination, and owner/visitor state are not represented | Fake HTTP client/repository |
| TT4 | characterization | App star component/presentation tests | Fractional, empty, and accessibility star states are wrong | Pure in-memory presentation inputs |

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | CEO | none | Freeze API/app test contracts before production changes | CEO-owned planning/test contract |
| W2 | org-worker or CEO | W1 | API domain/read port, Mongo query, service, DTOs, route wiring, and API tests in `Arzov/stg-api` | Exact backend branch; no deployment or migration outside additive index/query work |
| W3 | org-worker or CEO | W1 | App models, repository, pagination state, star component, i18n, profile integration, and app tests in `Arzov/stg-app` | Exact app branch; no release/store action |
| W4 | CEO | W2, W3 | Fan-in, static review, test evidence reconciliation, and PR linkage | CEO-only integration/review |
