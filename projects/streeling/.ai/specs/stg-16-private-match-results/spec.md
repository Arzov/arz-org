# Spec — Private match result reporting and validation

Slug: `stg-16-private-match-results` · Status: draft · Date: 2026-07-28

Central work: `Arzov/arz-org#16` (direct child of `#46`)

## Problem

Streeling has no way to record what actually happened in a match. `Match.status` (`RequestStatus`) only models pre-match acceptance (`PENDING` → `ACCEPTED`); there is no "played"/result concept, no state machine for confirming or disputing an outcome, and no validated-result contract for anything downstream to consume. `#14` ("Introduce a single captain role separate from admin and player", closed/done 2026-07-27) built the authorization primitive this feature needs for exactly this purpose: `Team.captainId` / `Team.isCaptain(userId)` / `Team.isCaptainOrAdmin(userId)` already exist on `stg-api`'s `dev` branch (verified by reading `origin/dev`, since this workspace's checked-out submodule pointer predates the merge). Without a validated match result, `#17` (private match history), `#18` (post-match feedback eligibility), `#19` (player RPG progression), and `#43` (team RPG progression) all remain blocked.

## Decision Filter (≥2/3 required)

Inherited from parent initiative `#46` (Entertain ✅ · Connect ✅ · Transcend ✅), unchanged for this child.

## Requirements

Several requirements below are explicitly **pending product/human approval** — this spec surfaces the open decision rather than silently resolving it. `plan.md` is not written until `spec.md` itself, plus the tagged open items, are human-approved (SDD gate).

- **R1 — Actors (proposed default, pending product approval).** Only the two participating teams' captains (`Team.isCaptain(userId)`, from `#14`) may submit, confirm, or dispute their own team's result for a match they participated in (`match.localId` / `match.visitId`). `Team.isCaptainOrAdmin(userId)` already exists but is proposed to stay **reserved for a later "captain unreachable" correction path** — not the initial submission boundary — pending explicit product confirmation either way.
- **R2 — Concordance rule (already stated in `#16`'s current Issue body; carried here unchanged).** Each match's two captains submit their team's result privately and independently. If the two submitted scores match exactly, the match is confirmed/validated and becomes an eligible input to `#17`, `#18` eligibility, and RPG progression (`#19`, `#43`). If the two submitted scores do not match, the match is marked unresolved/disputed and no XP is granted to anyone.
- **R3 — State machine (proposed, pending product sign-off).** `NOT_REPORTED` → `PARTIALLY_REPORTED` (exactly one side reported) → `CONCORDANT_VALIDATED` (both reported, scores match) **or** `DISCREPANT_UNRESOLVED` (both reported, scores mismatch) → `CORRECTED` (an authorized correction applied after either terminal reporting outcome, subject to R7). No result-state field exists on `Match` today; this is new domain surface, not an extension of `RequestStatus`.
- **R4 — Eligibility window (proposed default, pending product approval).** A match must reach an approved "played" checkpoint before result submission opens. `Match` has no `COMPLETED`/`PLAYED` status today (only `RequestStatus.PENDING`/`ACCEPTED`; the unrelated, currently-unused `MatchStatus` enum in `core/match/vo/MatchStatus.kt` is not wired to anything). Proposed default: the window opens once `match.status == ACCEPTED` and `now >= match.schedule`, and closes after an approved reporting deadline — both the opening condition and the closing deadline require explicit product approval.
- **R5 — Privacy (proposed default, pending privacy/security approval).** Until both captains have reported (or a dispute later resolves), neither captain may see the counterpart's submitted score through any endpoint or response payload — only their own submission and a coarse status (`not-yet-reported` / `awaiting-other-side` / `confirmed` / `disputed`) are visible. Open and unapproved: the exact retention window for a `DISCREPANT_UNRESOLVED` result's raw scores, and whether anyone beyond the two captains (e.g. an admin/support role) may ever see both raw submissions for dispute-resolution purposes.
- **R6 — Idempotency.** Resubmission by the same captain before the other side reports overwrites that captain's own pending submission — it never creates a second competing record. Concurrent/duplicate submissions from the same captain must not double-fire the concordance evaluation. Proposed mechanism (illustrative, not binding until `plan.md`): a single-writer-per-team-per-match upsert keyed by `(matchId, teamId)`.
- **R7 — Corrections (entirely pending product approval).** Whether a `CONFIRMED`/`CONCORDANT_VALIDATED` result can ever be corrected after validation, by whom, within what window, and whether a correction retroactively affects already-granted XP. That retroactive-recompute question is explicitly **out of scope here** and belongs to `#19`/`#43`'s own recomputation handling if and when product approves corrections at all.
- **R8 — Audit (retention pending approval).** Every submit/confirm/dispute/correction action is recorded with actor, timestamp, and before/after value. No retention duration is approved yet. Audit records are never exposed through any public or non-privileged endpoint.
- **R9 — Downstream contract.** Only a `CONCORDANT_VALIDATED` (or later `CORRECTED`-to-concordant) result is a valid input to `#17`, `#18`, `#19`, and `#43`. A `DISCREPANT_UNRESOLVED` result must never leak into any of those three, directly or by inference.

## Acceptance Criteria

- [ ] AC1: Only an authorized captain (R1) of a match's participating team can submit/confirm/dispute a result for that match; every other caller is rejected.
- [ ] AC2: Concordant submissions deterministically transition the match to the validated state and produce the single result record `#17`/`#18`/`#19`/`#43` consume; discrepant submissions deterministically transition to the unresolved state and grant nothing downstream (R2/R3/R9).
- [ ] AC3: The privacy rule (R5) holds under test — querying as either captain before both sides have reported never returns the counterpart's raw score.
- [ ] AC4: Idempotent resubmission (R6) never creates duplicate records or double-fires concordance evaluation, including under concurrent requests.
- [ ] AC5: Every state transition is captured in an audit trail with actor/timestamp/before-after value (R8), itself never publicly exposed.
- [ ] AC6: The eligibility window (R4) is enforced — a submission attempt outside the approved window is rejected deterministically.
- [ ] AC7: `V3` evidence passes (mapped authorization / state-machine / dispute / idempotency / privacy / audit tests, clean line/branch/function coverage for changed executable code) and `fjbarrientosg` explicitly accepts the feature.

## Out of Scope

- Public match results, ratings, or rankings surfaces (owned elsewhere, never by this feature).
- The private match history screen itself (`#17`) and post-match feedback collection (`#18`) — this spec only produces the validated-result contract they consume.
- RPG XP/level calculation and its numeric constants (`#19`, `#43`) — this spec only supplies the `CONCORDANT_VALIDATED` trigger/contract; XP math itself is out of scope.
- Any change to `Team.captainId` / `Team.isCaptain` / `Team.isCaptainOrAdmin` themselves — already shipped by `#14`; this feature only consumes them.
- Resolving R1, R4, R5, R7, and R8's pending items — those are explicit human/product and privacy/security gates this spec surfaces but does not itself decide. `plan.md` and `tasks.md` are not written until this spec plus those open items are approved.
