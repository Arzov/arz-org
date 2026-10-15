# Spec — Post-Match Player Feedback

Slug: `stg-18-post-match-feedback` · Status: approved · Date: 2026-07-31 · Reopened to remove feedback prompt receipts

Central work: `Arzov/arz-org#18` (child of `Arzov/arz-org#46`)

## Problem

Streeling participants need a private, structured way to evaluate the teams involved after an accepted match has finished. The existing match-vote scaffold is mutable, under-authorized, exposes raw feedback too broadly, and is not integrated with the post-match bottom modal. STG-18 must collect one durable feedback submission per participant and match without making feedback depend on captain result consensus or creating public ratings, automatic sanctions, or automatic rewards.

## Decision Filter (≥2/3 required)

Entertain: ✅ (better conduct and reliability improve future match experiences) · Connect: ✅ (participants can provide accountable post-match signals) · Transcend: ✅ (structured private evidence can support future human-reviewed trust decisions)

## Requirements

- **R1 — Independent post-match eligibility.** Feedback is available only for an `ACCEPTED` match after `schedule + 1 hour <= now` **OR** `expireAt <= now`. Eligibility is independent of whether a result exists, is partial, conflicts, or has captain consensus. This requirement supersedes any STG-16 cross-reference that made STG-18 feedback depend on a concordant result; result behavior itself remains unchanged.
- **R2 — Authorized participants.** Only a participant may submit feedback. Regular participation is derived from the user's current membership in the local and visit teams when eligibility is evaluated. A current member of exactly one participating roster evaluates only the opposing team. A substitute recorded in `matches.substitutes` who belongs to neither current roster evaluates both teams in one submission. Outsiders are rejected.
- **R3 — Invalid roster/substitute overlap.** A user who currently belongs to either participating team cannot join that match as a substitute. New overlap must be prevented when accepting a cover; legacy overlap between current roster membership and `matches.substitutes` fails closed for feedback and never receives an inferred precedence.
- **R4 — Dual-roster edge case.** A user who currently belongs to both participating teams cannot submit feedback because every target would create self-evaluation. Result-reporting permissions remain independent. History shows an informational message equivalent to `No puedes evaluar este partido porque perteneces a ambos equipos.` instead of a feedback action.
- **R5 — Shared post-match modal.** Extend the existing result bottom modal rather than creating a second orchestration system. A captain with a pending result action sees result controls plus feedback; a captain with no pending result action and a non-captain participant see feedback only; a feedback-ineligible dual-roster participant sees no feedback section. Feedback uses the same post-match timing/window as the result prompt but stores no feedback-specific prompt receipt. Until feedback is submitted, dismissing the modal permits it to appear again on a later app entry; result-side prompt markers remain independent and unchanged.
- **R6 — Independent section submission.** Result and feedback remain independent writes inside the shared modal. A partial network failure preserves unsent input, locks any successful section, and retries only the failed section. Result APIs and captain consensus semantics remain unchanged.
- **R7 — One immutable feedback submission.** Each user can submit feedback exactly once per match. A regular participant submits one target and a substitute submits both targets atomically. An exact retry is idempotent; a later different payload is rejected. Feedback cannot be edited after successful submission.
- **R8 — Feedback fields.** Each target requires integer stars from `1` to `5`, permits zero to five unique structured tags, and permits one trimmed free comment up to 500 Unicode code points. No stars or tags are preselected. Severe allegation tags require a nonblank explanatory comment.
- **R9 — Stable feedback taxonomy.** Version 1 provides private structured signals without automatic consequences:
  - positive: `RESPECTFUL_CONDUCT`, `FAIR_PLAY`, `PUNCTUAL`, `RELIABLE_ATTENDANCE`, `GOOD_COMMUNICATION`, `WELL_ORGANIZED`, `SAFE_PLAY`;
  - negative: `POOR_CONDUCT`, `NO_SHOW`, `LATE_ARRIVAL`, `LAST_MINUTE_CANCELLATION`, `POOR_COMMUNICATION`, `UNSAFE_PLAY`;
  - severe: `ABUSIVE_LANGUAGE`, `DISCRIMINATION_OR_HARASSMENT`, `CHEATING_OR_SCORE_MANIPULATION`.
- **R10 — Mongo submission model.** Keep the `match_votes` collection but replace mutable per-target votes with one immutable document per `(matchId, userId)`. The document contains deterministic identity, `matchId`, `userId`, `participation` as exactly `LOCAL`, `VISIT`, or `SUBSTITUTE`, a bounded `targets` array, and the standard `createdAt`/`updatedAt` timestamps. It contains no `schemaVersion` or `payloadHash`. Both timestamps are equal on creation and remain unchanged because submissions cannot be edited; exact idempotent retries compare the normalized stored targets directly. Use unique `(matchId, userId)`, account-deletion, and private future team-analysis indexes. No TTL applies.
- **R11 — Legacy disposition.** Existing pre-STG-18 `match_votes` scaffold/test data is not migrated into the trusted model. Startup migration identifies and discards that incompatible per-target legacy shape by its old fields and absence of `targets`, without relying on `schemaVersion`. Interim STG-18 documents that already contain the trusted bounded `targets` array are transformed in place by mapping participation to `LOCAL`/`VISIT`/`SUBSTITUTE`, renaming `submittedAt` to `createdAt`, initializing `updatedAt` to the same value, and removing `schemaVersion`/`payloadHash`. Migration and incompatible-index replacement must be safe and idempotent.
- **R12 — No participant snapshot.** `matches` does not store `participantSnapshot` or any equivalent copied roster structure. Feedback and History derive regular participation from current team membership and substitute participation from `matches.substitutes`. Existing `participantSnapshot` fields are removed by an idempotent migration. The accepted tradeoff is that a user who leaves a team before submitting feedback may lose eligibility, while a user who joins later may become eligible under current-membership rules; STG-18 does not claim historical roster evidence.
- **R13 — Prompt and History state.** The server derives result permissions, feedback targets, and feedback eligibility. History exposes only `AVAILABLE`, `SUBMITTED`, or `INELIGIBLE` plus a stable ineligibility reason such as `DUAL_ROSTER_MEMBERSHIP`; it never exposes raw feedback. Pending feedback remains actionable from History and app entry until a `match_votes` submission exists. No `match_feedback_prompt_receipts` collection, document, repository, index, cleanup, or marker is used.
- **R14 — Privacy.** Raw stars, tags, comments, and author identity are not visible to players, teams, or public clients. Remove or disable the legacy authenticated raw-read/write vote routes. Do not log free comments or raw feedback payloads. Account deletion removes authored feedback; there is no feedback prompt-receipt state to clean.
- **R15 — No automated consequences.** STG-18 does not calculate public ratings, notify target teams, moderate allegations, or automatically sanction, reward, rank, or score users or teams. Those outcomes require separately approved work and human-reviewed policy.
- **R16 — Localization and accessibility.** User-facing modal, tag, validation, History, retry, and ineligibility copy is available through existing localization resources, including English and Spanish, and follows existing form accessibility patterns.

## Acceptance Criteria

- [ ] **AC1:** Given an `ACCEPTED` participating match closed by `schedule + 1h` or `expireAt`, when the user has not submitted feedback, then feedback is available without requiring any result or consensus.
- [ ] **AC2:** Given a user who is currently a member of exactly one participating team, when feedback is presented or submitted, then the only permitted target is the opposing team.
- [ ] **AC3:** Given a user recorded in `matches.substitutes` who currently belongs to neither roster, when feedback is presented or submitted, then both participating teams are required in one atomic submission.
- [ ] **AC4:** Given an outsider or current-roster/substitute overlap, when feedback is requested or submitted, then the API rejects it and the app exposes no actionable feedback form.
- [ ] **AC5:** Given a user who currently belongs to both participating teams, when History renders the match, then no feedback action is available and the dual-roster informational message is shown; any direct submission is rejected.
- [ ] **AC6:** Given a captain with both pending result and feedback actions, when the shared bottom modal opens, then it contains both independent sections; a non-captain participant sees only feedback.
- [ ] **AC7:** Given one section succeeds and the other fails, when the modal handles the response, then the successful section remains complete, the failed section retains its input, and only the failed section can be retried.
- [ ] **AC8:** Given a first valid feedback payload, when submitted, then one immutable `match_votes` document is created with `participation` equal to `LOCAL`, `VISIT`, or `SUBSTITUTE`, and equal `createdAt`/`updatedAt` timestamps. An exact normalized retry compares stored normalized targets and succeeds without changing either timestamp, while a different later payload is rejected. The document contains neither `schemaVersion` nor `payloadHash`.
- [ ] **AC9:** Given stars, tags, and comments, when validation runs, then stars are `1..5`, tags are unique and bounded, comments are at most 500 code points, and severe tags require explanatory comment text.
- [ ] **AC10:** Given any match document after startup migration, when Mongo is inspected, then `participantSnapshot` is absent. Eligibility uses current local/visit team membership plus `matches.substitutes`, and repeated migration runs are no-ops.
- [ ] **AC11:** Given History or any ordinary authenticated API response, when feedback state is returned, then no raw stars, tags, comments, or feedback-author identity is exposed.
- [ ] **AC12:** Given legacy vote endpoints or incompatible old vote data, when STG-18 is active, then legacy routes are unavailable and old scaffold data is not treated as trusted feedback.
- [ ] **AC13:** Given account deletion, when the deletion workflow completes, then authored feedback is deleted without affecting match history. Given API startup after this replan, any legacy `match_feedback_prompt_receipts` collection is dropped idempotently and is never recreated.
- [ ] **AC14:** Given STG-18 completion evidence, when CTO fan-in runs, then API/app behavior, authorization, privacy, migration, idempotency, modal-state, History, localization, and regression checks are mapped truthfully, with any unexecuted validation explicitly disclosed before human closure.

## Out of Scope

- Public or team-visible ratings, raw-feedback readers, aggregate scores, rankings, XP, or reputation UI.
- Automatic sanctions, rewards, notifications, moderation decisions, or allegation adjudication.
- Changing STG-16 captain result reporting, consensus, correction, or result-visibility semantics.
- Importing legacy `match_votes` scaffold/test records as trusted feedback.
- Deployment, release promotion, publication, spend, or outreach.
