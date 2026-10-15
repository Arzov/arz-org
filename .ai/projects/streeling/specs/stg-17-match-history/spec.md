# Spec — Private Match History

Slug: `stg-17-match-history` · Status: approved · Date: 2026-07-31 · Reopened for shared-captain result eligibility

Central work: `Arzov/arz-org#17` (child of `Arzov/arz-org#46`)

## Problem

Streeling users need a durable, private way to review every match they actually played after the match has expired. The previous STG-17 draft incorrectly treated history as only the user's teams' validated/terminal results. The approved scope correction makes history a participation record: team matches and substitute appearances both belong, and result reporting remains available after expiration through the app-entry bottom modal and the history surface when the viewer is an eligible captain.

## Decision Filter (≥2/3 required)

Inherited from parent initiative `Arzov/arz-org#46` and reaffirmed for this child:

Entertain: ✅ (players can relive played matches) · Connect: ✅ (shared match records strengthen team/community memory) · Transcend: ✅ (foundation for future progression/rankings without implementing them here)

## Requirements

- **R1 — Private match-history surface.** Provide an authenticated private history screen reachable from the app navigation. The existing STG-17 navigation decision is a `Historial` bottom-tab entry; this correction changes behavior, data, and rendering, not the route's existence.
- **R2 — Participation scope.** History shows all matches played by the user: matches where one of the user's teams was local/visit **plus** matches where the user participated as a substitute (`Match.substituteIds` / persisted `substitutes`).
- **R3 — Expiration predicate.** A match belongs in history after it has been played/expired: `scheduledAt + 1 hour <= now` **OR** `expiredAt <= now`. In current code, `scheduledAt` maps to `Match.schedule`; `expiredAt` maps to `Match.expireAt`. The two branches are independent OR branches; `expiredAt` is not only a fallback when `scheduledAt` is absent.
- **R4 — Card equivalence.** History renders the match card equivalent to the Matches screen, reusing/extracting that card presentation instead of maintaining a divergent opponent-only history card. The only history-specific additions are result status/display and the result-submission action.
- **R5 — Result action eligibility.** Show the result submission button/action only when the viewer is captain of exactly one participating team, has not already reported for that side, and the existing STG-16 result rules otherwise permit a report. If both participating teams have the same captain, that captain cannot report a result for either side because one person cannot provide independent captain consensus. Substitutes who are not captain of exactly one participating team can see their played match but cannot report its result.
- **R6 — Final result visibility.** Show a visible final result only when both captains have decided and both decisions match. If the captain decisions conflict, show the existing product terminology equivalent to `Sin consenso` / no consensus and no final score. If the result is missing or partial, do not show a final score.
- **R7 — App-entry bottom modal.** Any expired match, whether expired by `scheduledAt + 1h` or by `expiredAt`, can be reported through the app-entry bottom modal only when the viewer is captain of exactly one participating team and has not already reported for that side. A match whose teams share the same captain never exposes a result section in the app-entry modal. This extends the existing STG-16 prompt candidate logic; it does not create a new result-write endpoint.
- **R8 — Existing result semantics preserved except shared captain.** STG-16 remains the write authority: no corrections after terminal states and score/outcome is accepted only through independent captain reports that reach consensus. The previously supported shared-captain shortcut is superseded: when local and visit teams have the same captain, result submission is ineligible and a direct API attempt is rejected. Existing historical terminal results are not rewritten or removed.
- **R9 — Privacy and access control.** A caller sees only matches they participated in through their teams or as a substitute. No public history, admin backdoor, post-match vote data, or unrelated analytics are added.
- **R10 — Pagination and retention.** History ordering is deterministic and most-recent-first, with stable secondary ordering. History is retained for matches that must remain reportable/displayable; TTL behavior must not delete records required for this feature or STG-16 result reporting.

## Acceptance Criteria

- [ ] AC1: Given an authenticated user whose team played an expired match, when they open history or call the history endpoint, then that match appears.
- [ ] AC2: Given an authenticated user who participated in an expired match as a substitute, when they open history or call the history endpoint, then that match appears even if none of their teams was local or visit.
- [ ] AC3: Given a match that has not expired by either `scheduledAt + 1h` or `expiredAt`, when the user views history, then it does not appear.
- [ ] AC4: Given a match expired by `scheduledAt + 1h`, when a viewer is captain of exactly one participating team and has not reported for that side, then the existing report-result bottom modal/action can be reached.
- [ ] AC5: Given a match expired by `expiredAt`, when a viewer is captain of exactly one participating team and has not reported for that side, then the existing report-result bottom modal/action can be reached.
- [ ] AC6: Given a viewer who is captain of exactly one participating team, when a non-terminal expired match is rendered, then the result submission button/action is visible only until that side reports; when the viewer is not captain or both teams share that captain, it is hidden.
- [ ] AC7: Given matching captain decisions, history shows the agreed final result/score; given conflicting captain decisions, it shows `Sin consenso` / no consensus with no score; given missing/partial decisions, it shows no final score.
- [ ] AC8: History cards are visually/structurally equivalent to the Matches screen cards, with only the result display/action added for history.
- [ ] AC9: Given a match the user did not participate in as a team member or substitute, the history endpoint never returns it.
- [ ] AC10: Pagination is deterministic under boundary conditions and concurrent writes.
- [ ] AC11: `V3` evidence passes for API/app changes, with ≥95% clean line/branch/function coverage on changed executable code, and `fjbarrientosg` explicitly accepts the feature before closure.
- [ ] AC12: Given local and visit teams with the same captain, when result eligibility is derived for History or the app-entry prompt, then no result action/section is returned; when that captain calls the result endpoint directly, then the API rejects the attempt without writing either report. Existing historical terminal results remain readable.

## Out of Scope

- Public match history, rankings, XP/progression, aggregate statistics, or analytics.
- Post-match feedback/ratings (`MatchVote` / `VoteOnMatchService`).
- A new result-write endpoint or result-correction flow; STG-16 report-result semantics remain authoritative.
- Publication, deployment, spend, outreach, or release promotion.
