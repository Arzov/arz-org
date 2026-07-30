# Plan — Post-Match Player Feedback

Status: approved · Owner: CTO · Date: 2026-07-30

Central child: `Arzov/arz-org#18` (child of `Arzov/arz-org#46`)

## Approach

STG-18 replaces the mutable legacy vote scaffold with a private, immutable feedback submission while retaining the MongoDB collection name `match_votes`. The API remains the source of truth for timing, participation, targets, idempotency, and privacy. The app consumes only server-derived action/state metadata and never receives another participant's raw feedback.

The existing result flow stays independent. A new post-match prompt contract composes an optional result section with an optional feedback section for one match; it does not merge their writes. The existing result-reporting endpoints and consensus state machine remain unchanged. The app extends the existing bottom-sheet surface into a section-based modal whose reducer preserves unsent input, locks a successful section, and retries only failed work.

## Affected Repositories

| Repo | Source / target | Branch | Changes |
|---|---|---|---|
| `Arzov/arz-org` | `main` → `main` | `stg/18-post-match-feedback` | Final coordinator and committed SDD context only; no gitlink changes. |
| `Arzov/stg-api` | `dev` → `dev` | `feat/stg-18-post-match-feedback` | Feedback domain, immutable persistence, migration/indexes, authorization, prompt/history metadata, privacy, account cleanup, and V3 tests. |
| `Arzov/stg-app` | `dev` → `dev` | `feat/stg-18-post-match-feedback` | Feedback contract/client, shared modal state machine/UI, History actions/ineligibility, localization/accessibility, and V3 tests. |

## Frozen API Contract

All routes are authenticated and entity-owned under `/match/*`.

### Submission

- `POST /match/submit-feedback`
- Request: `{ matchId, targets: [{ teamId, stars, tags, comment }] }`.
- `stars` is an integer `1..5`; `tags` contains zero to five unique enum values; `comment` is trimmed and at most 500 Unicode code points; a severe tag requires a nonblank comment.
- Targets are normalized in deterministic `teamId` order; tags are normalized in enum-name order; the canonical normalized payload is SHA-256 hashed.
- First valid write creates one immutable document and returns `201` with `{ state: "SUBMITTED", idempotent: false }`.
- An exact normalized retry returns `200` with `{ state: "SUBMITTED", idempotent: true }`; a different retry returns `409` with `MATCH_FEEDBACK_ALREADY_SUBMITTED`.
- The response never echoes stars, tags, comments, author identity, or the payload hash.

### Prompt

- `GET /match/pending-post-match-prompt` returns `null` or one most-recent eligible match with match/team display metadata, `canReportResult`, and feedback metadata `{ state, targets, ineligibilityReason }`.
- `POST /match/mark-post-match-prompted` accepts `{ matchId }` and marks only the still-valid sections included by the server-derived prompt. Result prompt markers continue through the existing result repository; feedback one-shot receipts use private persistence keyed by `(matchId,userId)`.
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

New accepted matches persist `participantSnapshot` with local and visit roster IDs, capture time, and evidence version. Substitute IDs are appended to that evidence when a cover is accepted. Historical matches without a snapshot resolve current roster membership only as `LEGACY_CURRENT_ROSTER`; that evidence is permitted for STG-18 submission but explicitly cannot support future automatic sanctions or rewards.

Participation resolves fail-closed in this order:

1. Membership in both local and visit rosters → `DUAL_ROSTER`, no feedback target.
2. Roster membership plus substitute membership → invalid overlap, no feedback target and direct submission rejection.
3. Local roster only → visit team is the sole target.
4. Visit roster only → local team is the sole target.
5. Substitute only → both teams are required atomically.
6. Otherwise → outsider rejection.

`AcceptCoverService` must load both participating teams and reject any roster member before changing substitute state. Result-reporting authorization remains untouched.

## MongoDB Schema and Migration

`match_votes` stores one schema-versioned document per `(matchId,userId)`:

```text
_id: "<matchId>_<userId>"
schemaVersion: 1
matchId, userId, payloadHash, submittedAt
participation: { kind, evidenceSource, localRosterMember, visitRosterMember, substitute }
targets: [{ teamId, stars, tags[], comment }]
```

The complete two-target substitute payload is one MongoDB document and one insert, so it is atomic. There is no update path after insertion. Duplicate-key handling reads the existing hash to distinguish exact idempotent retry from conflicting payload.

Startup migration is idempotent and ordered: inspect indexes; delete legacy records whose `schemaVersion` is absent or not `1` (approved discard, never import); drop only identified incompatible legacy vote indexes; create named indexes for unique `(matchId,userId)`, `userId`, `targets.teamId + submittedAt`, and prompt-receipt uniqueness. No TTL index is created. Unknown conflicting index definitions fail startup rather than being overwritten silently.

Feedback prompt receipts are private and contain only deterministic identity, `matchId`, `userId`, and `promptedAt`; account deletion removes both authored `match_votes` documents and these receipts. Match history itself is retained.

## App Modal State Machine

One `PostMatchModalState` owns independent `result` and `feedback` section states: `HIDDEN`, `EDITING`, `SUBMITTING`, `SUCCEEDED`, or `FAILED`. Each section owns its own draft and error code.

- Result success locks only result controls; feedback input remains intact and actionable.
- Feedback success locks only feedback controls; result input remains intact and actionable.
- A failed section preserves its draft and can retry independently.
- The modal dismisses only by user action or when every visible section succeeds; dismissing the app-entry prompt does not remove the History action.
- The existing one-shot resume check fetches/marks the composed server prompt before showing it.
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
```

`A1` and `B1` are independently ready after branch topology exists because the wire contract above is frozen and their repositories/paths do not overlap. `A2` and `A3` may then run in parallel after `A1` when their exact files remain path-disjoint. `B2` follows `B1`. `A4` serializes API shared wiring/routes. The CTO alone owns `tasks.md`, cross-repository fan-in, Git/GitHub, and Issue evidence.

## Risks and Mitigations

- **HIGH — destructive legacy cleanup:** selector or index misidentification could delete trusted data → delete only non-v1 records under the explicitly approved legacy discard, use named/index-shape checks, idempotency tests, and startup failure on unknown conflicts.
- **HIGH — authorization drift:** current membership can differ from played membership → prefer accepted-match snapshots; label legacy fallback; test dual-roster and overlap fail-closed paths.
- **HIGH — concurrent duplicate submission:** check-then-insert can race → deterministic ID plus unique compound index; classify duplicate key by canonical hash.
- **MEDIUM — prompt/result coupling:** a shared UI could accidentally make writes dependent → separate endpoints, services, reducer states, drafts, and retry actions.
- **MEDIUM — privacy regression:** old routes or DTOs could expose raw feedback → delete raw readers, assert response shapes, and targeted-search for legacy route/DTO symbols.
- **MEDIUM — Unicode validation mismatch:** UTF-16 length differs from code points → one shared code-point rule in API domain and mirrored app presentation tests; API remains authoritative.
- **LOW — future policy misuse:** legacy fallback evidence is weaker → persist evidence source and prohibit automated consequences in contract and tests.

## V3 Verification Plan

API: domain validation, taxonomy/severe-comment rules, eligibility timing independent of result, participant/dual/overlap matrix, snapshot and legacy fallback, cover-overlap prevention, atomic substitute targets, exact retry/different retry race behavior, migration/index idempotency, prompt receipts, History privacy, legacy route removal, account deletion, route status/error codes, full build/test/lint, and clean ≥95% line/branch/function coverage for changed executable code.

App: DTO/client contracts, no raw reader, reducer transition matrix, independent partial-failure retries, one/two-target forms, History states and dual-roster message, app-entry one-shot behavior, localized resources/accessibility, full KMP build/test/lint, and clean ≥95% line/branch/function coverage for changed executable code.

Fan-in: targeted searches across spec/plan/tasks and both repository diffs for every approved edge case; verify no public/raw feedback surface, automated consequence, TTL, result-semantic change, legacy import, gitlink change, deployment, or unrelated mutation.
