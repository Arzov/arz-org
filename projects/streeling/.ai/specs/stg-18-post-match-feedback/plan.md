# Plan — Post-Match Player Feedback

Status: in-progress · Owner: CTO · Date: 2026-08-02 · Reopened correction

Central child: `Arzov/arz-org#18` (child of `Arzov/arz-org#46`)

## Approach

STG-18 replaces the mutable legacy vote scaffold with a private, immutable feedback submission while retaining the MongoDB collection name `match_votes`. The API remains the source of truth for timing, participation, targets, idempotency, and privacy. The app consumes only server-derived action/state metadata and never receives another participant's raw feedback.

The existing result flow stays independent. A new post-match prompt contract composes an optional result section with an optional feedback section for one match; it does not merge their writes. The existing result-reporting endpoints and consensus state machine remain unchanged. The app extends the existing bottom-sheet surface into a section-based modal whose reducer preserves unsent input, locks a successful section, and retries only failed work.

## Affected Repositories

| Repo | Source / target | Branch | Changes |
|---|---|---|---|
| `Arzov/arz-org` | `main` → `main` | `stg/18-remove-feedback-prompt-receipts` | Preserve the approved CEO spec and commit the CTO correction replan/evidence only; no gitlink changes. |
| `Arzov/stg-api` | `dev` → `dev` | `fix/stg-18-remove-feedback-prompt-receipts` | Remove feedback prompt-receipt domain, ports, Mongo persistence/indexes, prompt suppression, and account cleanup; drop the exact legacy collection at startup. |
| `Arzov/stg-app` | read-only | no branch | The combined mark endpoint and existing request/response shape remain wire-compatible. |

## Frozen API Contract

All routes are authenticated and entity-owned under `/match/*`.

### Submission

- `POST /match/submit-feedback`
- Request: `{ matchId, targets: [{ teamId, stars, tags, comment }] }`.
- `stars` is an integer `1..5`; `tags` contains zero to five unique enum values; `comment` is trimmed and at most 500 Unicode code points; a severe tag requires a nonblank comment.
- Targets are normalized in deterministic `teamId` order and tags are normalized in enum-name order. Exact-retry idempotency compares the normalized stored targets directly; no payload hash is stored or compared.
- First valid write creates one immutable document and returns `201` with `{ state: "SUBMITTED", idempotent: false }`.
- An exact normalized retry returns `200` with `{ state: "SUBMITTED", idempotent: true }`; a different retry returns `409` with `MATCH_FEEDBACK_ALREADY_SUBMITTED`.
- The response never echoes stars, tags, comments, or author identity.

### Prompt

- `GET /match/pending-post-match-prompt` returns `null` or one most-recent eligible match with match/team display metadata, `canReportResult`, and feedback metadata `{ state, targets, ineligibilityReason }`.
- `POST /match/mark-post-match-prompted` retains `{ matchId }` for wire compatibility and marks only an eligible result action through the existing result repository. It stores no feedback marker.
- Feedback remains pending at app entry and in History until `match_votes` contains the user's submission; dismissing an unsubmitted feedback prompt does not suppress a later app-entry prompt.
- Existing result routes (`report-result`, `result/{matchId}`, `pending-result-prompts`, and `mark-result-prompted`) and result semantics remain available and unchanged.

### History

- `/match/history` adds only `feedbackState`, `feedbackTargets`, and `feedbackIneligibilityReason`.
- `feedbackState` is exactly `AVAILABLE`, `SUBMITTED`, or `INELIGIBLE`.
- A dual-roster viewer receives `INELIGIBLE` plus `DUAL_ROSTER_MEMBERSHIP`; outsiders and roster/substitute overlap never receive an actionable target.
- No ordinary authenticated response exposes raw feedback or author identity.

### Stable feedback tags

Positive: `RESPECTFUL_CONDUCT`, `FAIR_PLAY`, `PUNCTUAL`, `RELIABLE_ATTENDANCE`, `GOOD_COMMUNICATION`, `WELL_ORGANIZED`, `SAFE_PLAY`.

Negative: `POOR_CONDUCT`, `NO_SHOW`, `LATE_ARRIVAL`, `LAST_MINUTE_CANCELLATION`, `POOR_COMMUNICATION`, `UNSAFE_PLAY`.

Severe: `ABUSIVE_LANGUAGE`, `DISCRIMINATION_OR_HARASSMENT`, `CHEATING_OR_SCORE_MANIPULATION`.

## Domain and Authorization

Feedback eligibility requires `status=ACCEPTED` and (`schedule + 1h <= now` OR `expireAt <= now`), reusing the exact STG-16/STG-17 closure arithmetic but never checking result existence, state, or consensus.

Matches persist no copied participant roster or evidence object. Every feedback-state, submission, prompt, and History evaluation loads the current local and visit team memberships. Substitute participation is read only from `matches.substitutes`. Membership changes therefore intentionally alter later eligibility; STG-18 retains no historical roster proof.

Participation resolves fail-closed in this order:

1. Membership in both local and visit rosters → `DUAL_ROSTER`, no feedback target.
2. Roster membership plus substitute membership → invalid overlap, no feedback target and direct submission rejection.
3. Local roster only → visit team is the sole target.
4. Visit roster only → local team is the sole target.
5. Substitute only → both teams are required atomically.
6. Otherwise → outsider rejection.

`AcceptCoverService` must load both participating teams and reject any current roster member or existing match substitute before changing `matches.substitutes`; it stores no copied evidence. Result-reporting authorization remains untouched.

## MongoDB Schema and Migration

`match_votes` stores one immutable document per `(matchId,userId)`:

```text
_id: "<matchId>_<userId>"
matchId, userId
participation: LOCAL | VISIT | SUBSTITUTE
targets: [{ teamId, stars, tags[], comment }]
createdAt, updatedAt
```

The complete two-target substitute payload is one MongoDB document and one insert, so it is atomic. `createdAt` and `updatedAt` are equal on insert and never change because there is no edit path. Duplicate-key handling validates the stored document and compares its normalized `targets` directly with the normalized retry to distinguish exact idempotency from conflict. `schemaVersion`, `payloadHash`, and the participation evidence object are not persisted in new submissions.

Startup migration is idempotent and ordered. For `matches`, one bounded `updateMany` selects documents where the exact top-level `participantSnapshot` field exists and applies only `$unset: { participantSnapshot: "" }`; repeated runs match nothing and no other match field is mutated. The existing `match_votes` migration remains unchanged in outcome: inspect every document before mutation; discard only recognized pre-STG-18 per-target records; transform validated interim STG-18 records to the simplified scalar-participation shape; accept valid current records as no-ops; and fail closed on unknown or ambiguous shapes. Existing index behavior, including the ordinary non-TTL `expireAt` index and feedback indexes, remains unchanged.

During feedback schema initialization, the API lists existing collection names and drops only the exact legacy `match_feedback_prompt_receipts` collection when present. An absent collection is a no-op, unrelated collections are untouched, and no production code obtains or indexes a typed receipt collection afterward, so startup never recreates it. Account deletion removes authored `match_votes` submissions only; match history remains retained.

## App Modal State Machine

One `PostMatchModalState` owns independent `result` and `feedback` section states: `HIDDEN`, `EDITING`, `SUBMITTING`, `SUCCEEDED`, or `FAILED`. Each section owns its own draft and error code.

- Result success locks only result controls; feedback input remains intact and actionable.
- Feedback success locks only feedback controls; result input remains intact and actionable.
- A failed section preserves its draft and can retry independently.
- The modal dismisses only by user action or when every visible section succeeds; dismissing the app-entry prompt does not remove the History action.
- The existing resume check fetches the composed server prompt and calls the retained mark endpoint before showing it. That call may mark an eligible result action but never suppresses feedback.
- History opens the same modal with only applicable sections. Dual-roster History renders the localized informational message and no feedback action.

The feedback form starts with no selected stars/tags, renders one target for a regular participant and two required target cards for a substitute, exposes accessible labels/content descriptions, counts Unicode code points, and localizes all copy in fallback Spanish, explicit Spanish, and English resources.

## Privacy and Logging

- Remove the legacy `/match/vote-match` and `/match/match-votes` routes and corresponding app raw-read client surface.
- Do not log request bodies, free comments, tags, stars, payload hashes, or author/target combinations.
- Technical errors use stable codes; the app maps codes to localized resources.
- No public/team-visible reader, aggregate rating, target notification, moderation action, sanction, reward, rank, score, or TTL is introduced.

## Dependency Graph

```text
A0 frozen wire/domain contract
├── A1 API domain + ports + snapshot model
│   ├── A2 API persistence + destructive legacy-data migration + indexes
│   └── A3 API eligibility/submission/prompt/history services
│       └── A4 API routes + wiring + privacy/account cleanup
└── B1 app domain + DTO/client contract
    └── B2 modal reducer + shared UI + History/MainScreen integration + i18n

A2 + A3 + A4 + B2
└── F1 cross-repository V3 fan-in and acceptance mapping

A4 + approved 2026-07-30 schema replan
└── A5 API `match_votes` simplification + focused V1 static evidence

Approved 2026-07-31 reopen/replan + clean branch topology
└── A6 API participant-snapshot removal + exact-field migration + focused V1 static evidence

Approved 2026-08-02 reopen/replan + clean branch topology
└── A7 API feedback prompt-receipt removal + exact-collection drop + focused V1 static evidence
```

`A1`–`A6` and `B1`–`B2` are historical completed nodes. The reopened correction is serialized as `A7` because its domain, Mongo, services, and wiring paths overlap. `A7` starts only after the new central/API draft topology and committed replan exist. The app remains read-only because the existing combined mark route stays wire-compatible. The CTO alone owns `tasks.md`, cross-repository fan-in, Git/GitHub, and Issue evidence.

## Risks and Mitigations

- **HIGH — destructive legacy cleanup:** selector or index misidentification could delete trusted data → classify all documents before mutation, delete only recognized target-less per-target legacy records, transform only validated interim target documents, and fail startup on unknown shapes or index conflicts.
- **HIGH — accepted eligibility drift:** current membership can differ from played membership → accept this product tradeoff explicitly; test join/leave effects, dual roster, substitute overlap, and outsider fail-closed paths.
- **HIGH — concurrent duplicate submission:** check-then-insert can race → deterministic ID plus unique compound index; after duplicate key, validate and compare normalized stored targets directly.
- **MEDIUM — prompt/result coupling:** a shared UI could accidentally make writes dependent → separate endpoints, services, reducer states, drafts, and retry actions.
- **MEDIUM — overbroad startup deletion:** a migration could affect unrelated data → compare against the exact legacy collection name and drop only that collection when present.
- **MEDIUM — repeated feedback prompts:** without a dismissal receipt, pending feedback may reappear after every app entry → this is the approved behavior until `match_votes` submission; result prompt markers stay unchanged.
- **MEDIUM — privacy regression:** old routes or DTOs could expose raw feedback → delete raw readers, assert response shapes, and targeted-search for legacy route/DTO symbols.
- **MEDIUM — Unicode validation mismatch:** UTF-16 length differs from code points → one shared code-point rule in API domain and mirrored app presentation tests; API remains authoritative.
- **LOW — future policy misuse:** legacy fallback evidence is weaker → persist evidence source and prohibit automated consequences in contract and tests.

## V3 Verification Plan

API: domain validation, taxonomy/severe-comment rules, eligibility timing independent of result, current-roster/substitute/dual/overlap matrix, cover-overlap prevention, atomic substitute targets, exact retry/different retry race behavior, exact-field match migration, existing feedback migration/index idempotency, exact legacy receipt-collection drop, History privacy, legacy route removal, account deletion, route status/error codes, full build/test/lint, and clean ≥95% line/branch/function coverage for changed executable code.

App: DTO/client contracts, no raw reader, reducer transition matrix, independent partial-failure retries, one/two-target forms, History states and dual-roster message, app-entry one-shot behavior, localized resources/accessibility, full KMP build/test/lint, and clean ≥95% line/branch/function coverage for changed executable code.

Fan-in: targeted searches across spec/plan/tasks and both repository diffs for every approved edge case; verify no public/raw feedback surface, automated consequence, TTL, result-semantic change, legacy import, gitlink change, deployment, or unrelated mutation.

## Approved Schema Replan — 2026-07-30

The human approved replacing the interim schema-v1/hash design with the simplified `match_votes` shape above. The app and public API wire contracts do not change, so `Arzov/stg-app` is not modified. This delta uses V1 static validation only by explicit instruction: update focused tests as executable specifications, run targeted searches and `git diff --check`, and do not run Gradle, tests, builds, compilation, lint, coverage, API, Docker, or MongoDB. Residual compile/runtime/migration risk remains open until separately authorized executable validation.


## Approved Participant-Snapshot Removal Replan — 2026-07-31

The human reopened STG-18 at P1 with Target Date 2026-07-31 and authorized immediate work. The correction removes the Match snapshot field/type/codec/capture/read paths and obsolete snapshot-vs-legacy evidence labeling; current team membership always supplies regular participation while `matches.substitutes` supplies substitute participation. `AcceptCoverService` checks current rosters before appending a substitute. `MatchRepositoryMongo.ensureIndexes()` performs the exact idempotent startup `$unset` before normal index initialization. The `match_votes` stored shape, result behavior, wire DTOs, and app remain unchanged.

This correction is V1 static only by explicit instruction. Focused tests are authored or updated as executable specifications but are not run. Required checks are production/test negative searches and `git diff --check`; Gradle, tests, build, compile, lint, coverage, API/app execution, Docker, MongoDB, and direct database mutation are prohibited. Residual compile/runtime/serialization/migration risk remains for human review.

## Approved Feedback Prompt-Receipt Removal Replan — 2026-08-02

The human reopened STG-18 at P1 with Target Date 2026-07-31 and authorized immediate work. This correction deletes the feedback prompt-receipt model, read/write port methods, Mongo document/repository/index/cleanup behavior, and receipt-based pending suppression. Feedback availability is suppressed only by an existing `match_votes` submission. The retained combined mark endpoint continues to mark eligible result prompts only, preserving the app wire contract and every existing result marker/semantic.

`MatchFeedbackRepositoryMongo.initializeSchema()` lists collection names and drops only the exact legacy `match_feedback_prompt_receipts` collection when it exists. Repeated startup after the first drop is a no-op and no production path can recreate the collection. No test file changes are permitted in this correction. Validation is V1 static only: inspect changed production paths, targeted negative searches, route/wire compatibility review, and `git diff --check`. Gradle, tests, build, compile, lint, coverage, API/app execution, Docker, MongoDB, and direct database mutation are prohibited. Existing tests are intentionally left stale where removed interfaces/models were referenced; compile/runtime/migration/regression risk remains disclosed for later separately authorized validation.
