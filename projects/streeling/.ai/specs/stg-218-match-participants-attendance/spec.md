# Specification — Match Participants and Attendance

Slug: `stg-218-match-participants-attendance`
Central work: `Arzov/arz-org#218`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CEO | approved |
| §3 Evidence | CEO | approved |
| §4 Work Packages | CEO | approved |

## 1. Intent — WHAT/WHY

### Problem
Match Info (`MatchDetailScreen`) shows substitutes but has no unified view of who is actually participating in a match (local roster, visiting roster, substitutes) and no way for a participant to signal whether they will attend. Captains and players currently coordinate attendance outside the app, which causes no-shows and disputes that STG-18 feedback tags (`NO_SHOW`, `LATE_ARRIVAL`) already anticipate but cannot be resolved against a source of truth.

### Decision Filter
Entertain: yes (reduces coordination friction and match-day surprises) · Connect: yes (participants get a shared, authoritative view of who is coming) · Transcend: no (informational/coordination feature, not a differentiator)

### Requirements
- R1: The API projects the current participant roster for a match: local-team members, visiting-team members, and substitutes recorded in `matches.substitutes` with status `ACCEPTED`, each with public identity (name/username/avatar), team (`LOCAL`/`VISIT`/none for a substitute), roster status, and current attendance state.
- R2: A new participant (a roster member at match-participant-list read time, or a substitute upon becoming `ACCEPTED`) starts at attendance `NOT_CONFIRMED`. Attendance states are exactly `NOT_CONFIRMED`, `CONFIRMED` — `NOT_CONFIRMED` is both the implicit default and a valid explicit write (the app exposes this as a two-state switch).
- R3: The participant list reflects roster/substitute joins and leaves before match start; a user who leaves a team or a substitute who is expelled/leaves no longer appears and their attendance record is discarded.
- R4: Only current match participants may read the participant/attendance list or attendance state for that match; outsiders are rejected.
- R5: A participant may set only their own attendance, toggling between `CONFIRMED` and `NOT_CONFIRMED` (a switch in the app); the API rejects a participant trying to set another user's attendance. Neither value has an automatic side effect (no auto-invite, no roster/substitute change); it is informational only.
- R6: Attendance changes are accepted only until match start (`schedule`); once `schedule <= now`, further attendance changes are rejected. A match with no `schedule` set permits attendance changes.
- R7: Attendance is persisted server-side and returned on every Match Info load/refresh; it is not device-local state.
- R8: When a participant changes their attendance, every other current participant (excluding the actor) receives a push notification, following the existing `PushNotifier` port pattern used by `SubstituteLeftNotification`/`SubstituteExpelledNotification`.
- R9: Match Info and its API handle loading, empty (no participants beyond the roster), conflict (attendance change after match start / stale write), and error states with localized, accessible UI and messages.
- R10: API and app tests cover authorization (only participants read/write), roster projection (local/visit/substitute correctness), state transitions, persistence across reload, notification fan-out excluding the actor, localization, and accessibility.

Resolved with the human: attendance is a two-state switch, `NOT_CONFIRMED`/`CONFIRMED` (an earlier three-state `PENDING`/`CONFIRMED`/`DECLINED` design was simplified after initial implementation, before human review of the UI); notifications are push via the existing `PushNotifier` port; substitutes have no invitation flow yet, so any substitute present in `matches.substitutes` is already `ACCEPTED` and is the only substitute participation to project.

### Done When
- [ ] AC1: Given a match with a local roster, visiting roster, and accepted substitutes, when any current participant requests the participant list, then it returns every current participant with identity, team, roster status, and attendance state, and no other user can read it.
- [ ] AC2: Given a user newly appearing as a roster member or accepted substitute, when the participant list is read, then that user's attendance is `NOT_CONFIRMED` until they change it.
- [ ] AC3: Given a participant who leaves their team or a substitute who is expelled/leaves before match start, when the participant list is read afterward, then that user no longer appears and their attendance record is gone.
- [ ] AC4: Given a participant, when they change their own attendance before `schedule`, then the change persists and is returned on next read; after `schedule`, the change is rejected.
- [ ] AC5: Given a participant attempting to change another user's attendance, when the request is made, then the API rejects it.
- [ ] AC6: Given a participant changes their attendance, when the change succeeds, then every other current participant is notified and the actor is not notified of their own change.
- [ ] AC7: Given Match Info loading/empty/conflict/error states, when they occur, then the app renders localized, accessible UI for each.
- [ ] AC8: Given STG-218 completion evidence, when CEO fan-in runs, then API/app authorization, roster projection, transitions, persistence, notification, localization, and accessibility checks are mapped truthfully, with any unexecuted validation explicitly disclosed before human closure.

### Not Included
- Automatic consequences of `NOT_CONFIRMED` attendance (e.g., auto-inviting a substitute, auto-cancelling the match).
- Changes to substitute invitation/acceptance flow (STG-198) beyond exposing accepted substitutes as participants.
- Historical attendance analytics, reputation, or XP effects.
- Deployment, release promotion, publication, spend, or outreach.

## 2. Delivery Plan — HOW

### Approach
API: add an `AttendanceStatus` value object (`NOT_CONFIRMED`/`CONFIRMED`) and an `attendance: Map<Id, AttendanceStatus>` (or equivalent per-participant record) on `Match`, keyed by userId, defaulting new keys to `NOT_CONFIRMED`. Add a `MatchParticipantsService`/route that projects local roster + visiting roster + accepted substitutes into one participant list with identity, team, roster status, and attendance, using the same current-membership resolution pattern as `classifyFeedbackParticipation`. Add a `SetAttendanceService` that authorizes the actor is a current participant and the target of the change, rejects after `schedule`, persists the change, and notifies every other current participant through `PushNotifier` (new `AttendanceChangedNotification`, following `SubstituteLeftNotification`'s shape). No `participantSnapshot`-style copy: attendance/participation stay derived from current membership plus `matches.substitutes`, consistent with STG-18's R12 precedent.

App: extend `MatchDetailScreen` (or a new participants section within it) to render the participant list with attendance state and a two-state switch control for the current user's own attendance, with a read-only status tag below the switch, backed by the new API. Handle loading/empty/conflict/error states with existing localization/accessibility patterns.

Sequencing: API (W1) ships first since the app depends on its contract; app work (W2) can start once the API contract (DTOs/routes) is fixed, even before the API PR merges, by coding against the agreed shape.

### Artifacts and External Actions
| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| API participant/attendance domain, routes, persistence, notifications | `Arzov/stg-api` | `feat/stg-218-match-participants-attendance` → `dev` |
| App Match Info participant/attendance UI | `Arzov/stg-app` | `feat/stg-218-match-participants-attendance` → `dev` |
| Central coordination/spec | `Arzov/arz-org` | `stg/218-match-participants-attendance` → `main` |

### Dependencies and Risks
| Dependency/risk | Mitigation or evidence |
|---|---|
| STG-198 (invite/search substitutes from Match Info) is open and touches the same screen/roster surface | Sequence or coordinate to avoid merge conflicts; confirm with human before either starts if both are active |
| No existing "attendance" concept in `stg-api`/`stg-app` | New domain type, Mongo field(s), and DTOs; additive migration, default `NOT_CONFIRMED` for existing in-flight matches |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1, AC4, AC5 | API behavior tests | `stg-api` test suite | V2 |
| E2 | AC2, AC3 | API behavior tests | `stg-api` test suite | V2 |
| E3 | AC6 | API behavior tests (mocked notifier) | `stg-api` test suite | V2 |
| E4 | AC7 | App behavior/UI tests | `stg-app` test suite | V2 |
| E5 | AC8 | CEO fan-in report | Issue #218 | V1 |

### Technology Tests
Executable applicability: yes

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | acceptance | `stg-api` participant/attendance service tests | Fails before domain/service exists | Mongo repository fake, `PushNotifier` mock |
| TT2 | acceptance | `stg-app` Match Info participant/attendance UI tests | Fails before UI exists | API client fake |

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | org-worker | none | `stg-api`: `AttendanceStatus` VO, `Match` attendance map, participant-projection service/route, `SetAttendanceService`, `AttendanceChangedNotification`, Mongo persistence, behavior tests (TT1) on `feat/stg-218-match-participants-attendance` in the `stg-api` worktree at `.ai/.worktrees/STG-218-match-participants-attendance/stg-api` | Test-first; mock `PushNotifier`, fake Mongo repository; PR `Arzov/stg-api#46` |
| W2 | org-worker | W1 (contract) | `stg-app`: Match Info participant/attendance UI, API client calls, loading/empty/conflict/error states, behavior tests (TT2) on `feat/stg-218-match-participants-attendance` in the `stg-app` worktree at `.ai/.worktrees/STG-218-match-participants-attendance/stg-app` | Test-first; fake API client; PR `Arzov/stg-app#40` |
