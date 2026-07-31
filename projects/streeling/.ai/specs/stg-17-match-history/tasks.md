# Tasks — Private Match History: Shared-Captain Eligibility Correction

Slug: `stg-17-match-history` · Central: `Arzov/arz-org#17` (child of `#46`) · Status: in progress · Validation: **V1 static only**

The CEO-owned `spec.md` is frozen and must remain byte-for-byte unchanged during CTO/developer execution. Tests are required source changes but must not be executed.

## Dependency graph

- **N1 Reopen/replan:** T1–T2.
- **N2 Work start:** T3; depends on N1.
- **N3 API behavior:** T4–T6 and T10–T11; depends on N2 and executes from the shared T4 decision.
- **N4 API regressions:** T7–T9 and T12; depends on N3. Test files are path-disjoint but share frozen helper behavior.
- **N5 Fan-in:** T13–T15; depends on N3–N4.

## Central planning and control plane — CTO

- [ ] **T1 [CTO] MODIFY** `projects/streeling/.ai/specs/stg-17-match-history/plan.md` — record the reopened shared-captain root cause, bounded API-only design, current bases/routes, app read-only finding, V1 evidence boundary, dependency graph, and risks.
- [ ] **T2 [CTO] MODIFY** `projects/streeling/.ai/specs/stg-17-match-history/tasks.md` — replace the closed feature checklist with this atomized correction plan; preserve `spec.md` exactly and commit only the three SDD files needed to retain the CEO edit plus CTO replan, never gitlinks.
- [ ] **T3 [CTO] CONTROL PLANE** — reopen #17 to Todo, record complete reassessment/P1/Target Date 2026-07-31, transition through Ready, verify exact central/API/app bases and prior route history, reject reuse of old `stg/17-match-history` because merged PR #79 conflicts, materialize only central `stg/17-shared-captain-result` and API `fix/stg-17-shared-captain-result` draft-PR routes, record linkage, and set Issue/Project In Progress. No app branch.

## API implementation — `Arzov/stg-api`

- [ ] **T4 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/core/match/matchResultEligibility.kt` — add a shared exactly-one-participating-team captain-side derivation for result actions and submissions; shared captaincy and no captaincy return ineligible.
- [ ] **T5 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/app/match/ReportMatchResultService.kt` — replace `CaptainMode.SHARED` with the shared side derivation, reject a shared captain before result repository access/upsert, and preserve distinct local/visit and terminal behavior.
- [ ] **T6 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/app/match/GetPendingPostMatchPromptService.kt` — use the shared side derivation in `isResultActionEligible`; retain terminal suppression and suppress only the caller's already-reported side for distinct captains. Do not alter feedback behavior.
- [ ] **T10 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/app/match/MarkResultPromptedService.kt` — replace shared `PromptTarget.BOTH` selection with the shared exactly-one-side derivation; reject shared captaincy before marker persistence while preserving distinct LOCAL/VISIT behavior.
- [ ] **T11 [BE] MODIFY** `src/main/kotlin/com/arzov/streeling/ui/match/web/MatchRoutes.kt` — guard retained `GET /match/pending-result-prompts` candidate mapping with the shared side derivation so shared captaincy returns no result prompt response; preserve existing distinct opponent-name and error behavior.

## API regression tests — author, do not execute

- [ ] **T7 [BE] MODIFY** `src/test/kotlin/com/arzov/streeling/app/match/ReportMatchResultServiceTest.kt` — replace shared-captain shortcut/repair tests with direct-submission rejection tests proving zero result reads/upserts and no mutation of an existing historical result; retain distinct-captain and terminal regressions.
- [ ] **T8 [BE] MODIFY** `src/test/kotlin/com/arzov/streeling/app/match/GetPendingPostMatchPromptServiceTest.kt` — prove a shared captain never receives a result action, independently eligible feedback can still produce/mark a feedback-only prompt, and no result prompt marker is written; retain distinct side report/prompt suppression.
- [ ] **T9 [BE] MODIFY** `src/test/kotlin/com/arzov/streeling/ui/match/web/MatchHistoryResponseMappingTest.kt` — prove shared-captain History is never actionable while an existing terminal shared result remains readable with consensus scores; retain distinct-captain side behavior.
- [ ] **T12 [BE] MODIFY** `src/test/kotlin/com/arzov/streeling/app/match/MarkResultPromptedServiceTest.kt` — replace the `BOTH` shortcut regression with shared-captain rejection before marker persistence/clock access; retain distinct LOCAL/VISIT marker tests.

## Fan-in — CTO

- [ ] **T13 [CTO] STATIC REVIEW** — inspect all changed API source/tests plus the app's existing `HistoryScreen` and `MainScreen` server-derived gates; prove retained prompt routes use the shared helper, run targeted searches and `git diff --check` only.
- [ ] **T14 [CTO] COMMIT/PUSH** — create one bounded API fix commit, push without force, and verify local/remote/PR head equality. Do not commit app files, gitlinks, generated files, or unrelated changes.
- [ ] **T15 [CTO] EVIDENCE** — update the draft PRs and Issue with root cause, exact paths, authored-unexecuted tests, static receipts, skipped validation/residual risks, and manual retest steps. Leave #17 In Progress and all PRs draft; no readiness, merge, closure, deletion, deployment, or publication.

## Required evidence

- Issue/Project reopen, Todo → Ready → In Progress, P1, and Target Date `2026-07-31` receipts.
- SDD commit containing the exact CEO `spec.md` edit and CTO `plan.md`/`tasks.md`, with no submodule pointer changes.
- Verified base SHAs, absent/conflict-reviewed refs, branch heads, draft PR topology, and central-only `work:final` label.
- Root cause and exact changed API paths; explicit no-app-change finding.
- Authored test names covering shared-captain API rejection/no persistence, History/unified/retained prompt ineligibility, no legacy prompt-marker persistence, feedback independence, distinct-captain preservation, and historical terminal readability.
- V1 targeted searches and `git diff --check`; every prohibited executable command listed as not run by human instruction.
- Manual retest sequence and residual risk. No merge or terminal closure evidence.
