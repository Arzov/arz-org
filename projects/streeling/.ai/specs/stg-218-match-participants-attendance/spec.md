# Specification — Match Participants and Attendance

Slug: `stg-218-match-participants-attendance`
Central work: `Arzov/arz-org#218`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | draft |
| §2 Delivery Plan | CEO | draft |
| §3 Evidence | CEO | draft |
| §4 Work Packages | CEO | draft |

## 1. Intent — WHAT/WHY

### Problem
Match Info (`MatchDetailScreen`) shows substitutes but has no unified view of who is actually participating in a match (local roster, visiting roster, substitutes) and no way for a participant to signal whether they will attend. Captains and players currently coordinate attendance outside the app, which causes no-shows and disputes that STG-18 feedback tags (`NO_SHOW`, `LATE_ARRIVAL`) already anticipate but cannot be resolved against a source of truth.

### Decision Filter
Entertain: yes (reduces coordination friction and match-day surprises) · Connect: yes (participants get a shared, authoritative view of who is coming) · Transcend: no (informational/coordination feature, not a differentiator)

### Requirements
- R1: The API projects the current participant roster for a match: local-team members, visiting-team members, and substitutes recorded in `matches.substitutes`, each with public identity (name/username/avatar), team (`LOCAL`/`VISIT`/none for a substitute not on either roster), roster status, and current attendance state.
- R2: A new participant (a roster member at match-participant-list read time, or a substitute upon `ACCEPTED` cover) starts at attendance `PENDING`.
- R3: The participant list reflects roster/substitute joins and leaves before match start; a user who leaves a team or a substitute who is expelled/leaves no longer appears and their attendance record is discarded.
- R4: Only current match participants may read the participant/attendance list or attendance state for that match; outsiders are rejected.
- R5: A participant may set only their own attendance; the API rejects a participant trying to set another user's attendance.
- R6: Attendance changes are accepted only until match start (`schedule`); once `schedule <= now`, further attendance changes are rejected. A match with no `schedule` set permits attendance changes.
- R7: Attendance is persisted server-side and returned on every Match Info load/refresh; it is not device-local state.
- R8: When a participant changes their attendance, every other current participant (excluding the actor) is notified.
- R9: Match Info and its API handle loading, empty (no participants beyond the roster), conflict (attendance change after match start / stale write), and error states with localized, accessible UI and messages.
- R10: API and app tests cover authorization (only participants read/write), roster projection (local/visit/substitute correctness), state transitions, persistence across reload, notification fan-out excluding the actor, localization, and accessibility.

### Open Questions (assumption-based until answered)
- Q1: Exact attendance state set beyond `PENDING` — assumed `PENDING` / `CONFIRMED` / `DECLINED`.
- Q2: Notification channel — assumed reuse of the existing `PushNotifier` port (push notification), matching `SubstituteLeftNotification`/`SubstituteExpelledNotification` conventions.
- Q3: Whether a `DECLINED` attendance has any side effect (e.g., freeing a substitute slot) — assumed no automatic side effect; purely informational.
- Q4: Whether pending (not yet `ACCEPTED`) substitutes are included as participants — assumed no, only accepted substitutes.

### Done When
- [ ] AC1: Given a match with a local roster, visiting roster, and accepted substitutes, when any current participant requests the participant list, then it returns every current participant with identity, team, roster status, and attendance state, and no other user can read it.
- [ ] AC2: Given a user newly appearing as a roster member or accepted substitute, when the participant list is read, then that user's attendance is `PENDING` until they change it.
- [ ] AC3: Given a participant who leaves their team or a substitute who is expelled/leaves before match start, when the participant list is read afterward, then that user no longer appears and their attendance record is gone.
- [ ] AC4: Given a participant, when they change their own attendance before `schedule`, then the change persists and is returned on next read; after `schedule`, the change is rejected.
- [ ] AC5: Given a participant attempting to change another user's attendance, when the request is made, then the API rejects it.
- [ ] AC6: Given a participant changes their attendance, when the change succeeds, then every other current participant is notified and the actor is not notified of their own change.
- [ ] AC7: Given Match Info loading/empty/conflict/error states, when they occur, then the app renders localized, accessible UI for each.
- [ ] AC8: Given STG-218 completion evidence, when CEO fan-in runs, then API/app authorization, roster projection, transitions, persistence, notification, localization, and accessibility checks are mapped truthfully, with any unexecuted validation explicitly disclosed before human closure.

### Not Included
- Automatic consequences of `DECLINED` attendance (e.g., auto-inviting a substitute, auto-cancelling the match).
- Changes to substitute invitation/acceptance flow (STG-198) beyond exposing accepted substitutes as participants.
- Historical attendance analytics, reputation, or XP effects.
- Deployment, release promotion, publication, spend, or outreach.

## 2. Delivery Plan — HOW

### Approach
_Pending clarification and investigation; to be completed before Planning approval._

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
| No existing "attendance" concept in `stg-api`/`stg-app` | New domain type, Mongo field(s), and DTOs; additive migration, default `PENDING` for existing in-flight matches |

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

_To be finalized after Planning approval._

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | TBD | none | TBD | TBD |
