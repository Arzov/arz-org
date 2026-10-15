# Plan — Private Match History: Shared-Captain Eligibility Correction

Slug: `stg-17-match-history` · Central: `Arzov/arz-org#17` (child of `#46`) · Status: approved replan / work start authorized

## Reopen decision and bounded outcome

- Human decision: reopen STG-17 because the merged implementation still treats one user who captains both participating teams as eligible to submit both sides of a result.
- Priority: `P1`. Target Date: `2026-07-31`. Owner and acceptance approver: `fjbarrientosg`. Department: `TCH`; Scope: `STG`.
- Corrected outcome: a shared captain receives no History result action and no result section in the app-entry bottom modal; a direct result submission is rejected before result persistence. Existing terminal results remain readable.
- Exclusions: STG-18 feedback behavior/storage, historical-result rewriting, distinct-captain score/consensus behavior, submodule pointers, database mutation, deployment, publication, merge, and closure.

## Investigation findings

- `core/match/matchResultEligibility.kt` centralizes the accepted-match reporting time/window predicates but does not centralize the exactly-one-team captain rule.
- `app/match/GetPendingPostMatchPromptService.kt:isResultActionEligible` currently returns true when the caller captains both teams and both side reports are absent. The same helper feeds History response mapping and the unified app-entry prompt.
- `app/match/ReportMatchResultService.kt` derives `CaptainMode.SHARED` and calls `MatchResult.applySharedCaptainReport`, which writes both reports in one persistence operation.
- `ui/match/web/MatchRoutes.kt` derives History `canReportResult` through `isResultActionEligible`; no separate route rule is required if that shared helper is corrected.
- Static fan-in found two retained STG-16 HTTP surfaces that the current app no longer calls: `GET /match/pending-result-prompts` can return a shared-captain candidate, and `POST /match/mark-result-prompted` delegates to `MarkResultPromptedService`, which still maps shared captaincy to `PromptTarget.BOTH`. The approved “ineligible everywhere” rule requires both legacy surfaces to consume the same exactly-one-side decision even though no app change is needed.
- `stg-app` already treats server metadata as authoritative: `HistoryScreen` renders the action from `entry.canReportResult`, and `MainScreen` passes `prompt.canReportResult` to `MatchResultPromptBottomSheet.showResultSection`. Static inspection proves no app product change is needed.
- Historical result display is derived from persisted `MatchResult` state/reports independently from current reportability, so terminal shared-captain results can remain readable while new submissions become ineligible.

## Approach

1. Add one shared API-domain helper in `matchResultEligibility.kt` that derives a result-reporting side only when the caller captains exactly one participating team.
2. Make `ReportMatchResultService` use that helper before reading or upserting result persistence; reject both shared captaincy and no captaincy with the existing authorization error contract.
3. Make `isResultActionEligible` use the same helper, preserving terminal-state and own-side prior-report suppression for distinct captains.
4. Guard retained `GET /match/pending-result-prompts` response mapping with the same side derivation so a shared-captain candidate produces no result prompt response.
5. Make retained `MarkResultPromptedService` reject shared captaincy before `markPrompted`; preserve LOCAL/VISIT markers for distinct captains. Keep STG-18 unified prompt-marker and feedback logic unchanged so independently eligible feedback may still be shown/marked.
6. Replace shared-captain shortcut tests with regression tests for History, unified and retained app-entry prompt paths, direct service rejection/no writes, distinct-captain behavior, and historical terminal-result readability.

## Affected repositories and routes

| Repository | Source / target | Route | Change |
|---|---|---|---|
| `Arzov/arz-org` | `main` / `main` | `stg/17-shared-captain-result` | Reopened SDD planning and central final coordination; no gitlink changes |
| `Arzov/stg-api` | `dev` / `dev` | `fix/stg-17-shared-captain-result` | Eligibility helper, direct-write guard, prompt/history derivation, focused tests |
| `Arzov/stg-app` | read-only | no route | Static inspection only; existing server-derived gates already satisfy the corrected contract |

Verified permanent bases at replan preflight on 2026-07-31:

- central `main`: `339ac7a470e68a7e688f2747f905638c1f7609f9`;
- API `dev`: `a1a401980b57391615dc2ab4c965f6bca30397f6`;
- app `dev`: `a03d89cf7ba1d41d9b9709e1e0886b6be35e1a66`.

The previous STG-17 branches were deleted after closure, but the old central route `stg/17-match-history` still has merged PR #79. The canonical idempotency gate treats a merged matching PR as a conflict, so the reopened correction uses the specific new central shortname `stg/17-shared-captain-result`; both new central/API routes have no prior ref or PR.

## Dependency graph

1. **N1 — Reopen and planning:** Issue returns to Todo; reassessment, P1, Target Date, branch decision, and V1 evidence boundary are recorded; SDD plan/tasks are committed to central `main` without gitlinks.
2. **N2 — Work start:** after N1, transition through Ready, verify bases/refs/PR history, create central `stg/17-shared-captain-result` and API `fix/stg-17-shared-captain-result`, push, open draft PRs, apply central `work:final`, record linkage, and set In Progress.
3. **N3 — API behavior:** after N2, implement the shared helper, direct-service guard, unified prompt/History derivation, retained prompt-response guard, and retained prompt-marker guard.
4. **N4 — API regressions:** after N3, author focused direct/prompt/History/marker tests without executing them.
5. **N5 — CTO fan-in:** after N3–N4, inspect diffs, run static searches and `git diff --check`, commit/push the bounded API change, update draft PR/Issue evidence, and leave all work open.

## Validation plan

Validation level for this reopened correction: **V1 targeted static**, by explicit human instruction.

- Author regression tests, but do not execute Gradle, tests, builds, compilation, lint, coverage, API/app, Docker, or Mongo commands.
- Review exact changed files and imports; search for the shared-captain rejection path, exactly-one-side eligibility, own-side report suppression, server-derived `canReportResult`, prompt `showResultSection`, feedback independence, and terminal result mapping.
- Run only `git diff --check` and read-only Git/GitHub receipts.
- The unexecuted tests and absent compile/runtime/coverage evidence remain explicit residual risk. This work cannot claim the spec's historical V3 criterion or recommend merge/closure from V1 alone.

## Risks and mitigations

- **Eligibility drifts across direct writes and read metadata** → both paths consume the same exactly-one-side helper.
- **Shared-captain rejection occurs after a persistence read/write** → derive/reject the side before result repository access; assert zero persistence calls.
- **Distinct-captain suppression regresses** → preserve own-side report checks and retain focused local/visit tests.
- **Feedback is accidentally suppressed** → do not alter feedback derivation; test a shared captain with independently available feedback returns a feedback-only prompt and writes no result prompt marker.
- **Retained STG-16 routes bypass the corrected helper** → guard both the legacy prompt response and marker service with the same side derivation; statically prove `PromptTarget.BOTH` is no longer selected by application services.
- **A shared legacy candidate hides an older eligible candidate** → accepted bounded behavior is fail-closed/no result prompt from the retained endpoint; do not broaden the repository contract or reintroduce app usage in this correction.
- **Historical terminal results disappear** → leave result storage/read mapping unchanged and assert terminal score/state remain visible while `canReportResult` is false.
- **App duplicates eligibility** → no app change; static evidence confirms History and app-entry modal trust server fields.
- **Compilation/runtime defect remains hidden** → disclose all skipped executable validation and keep PRs draft, Issue open, and no merge/closure.
