> **Completed record — relocated and renamed 2026-08-06.** Canonical location: `.ai/specs/org-000-work-management/tasks.md`. Prior locations: `.ai/specs/history/arz-work-management/tasks.md` (2026-07-19) and `projects/arzov/specs/arz-work-management/tasks.md` (original). The `history/` subfolder and the `arz-` slug were superseded 2026-08-06 by user-approved option A: completed records live flat under `.ai/specs/org-{feature}/`; the `arz-`→`org-` rename corrects the scope (company work never defaults to ARZ). Renumbered 2026-09-23 under the `org-000` historical exception; prior canonical location `.ai/specs/org-work-management/tasks.md`. Body below preserved unchanged except for this banner.

# Tasks — Work Management and Human Closure

Status: done · Executor: Technology · Fan-in owner: CTO

Terminology update `WOW-TODO-1` (2026-07-18): completed task descriptions use the current `Todo`/`state:todo` intake-state contract; `Ready` remains planning-gate-passed.

> **Artifact-storage supersession — 2026-07-19 (`GH-ONLY-11`):** Any Drive/Sheets artifact-storage references below are historical and no longer active guidance. Current artifacts live in central Issue bodies, comments, or attachments, or in approved versioned project repositories. Routine Growth calendars use one Issue artifact/table or durable versioned Markdown/CSV. No external storage integration is active.

## N0 — CTO Plan and Dependency Graph

- [x] T1 CREATE `projects/arzov/specs/arz-work-management/plan.md` — record findings, architecture, dependency graph, frozen contracts, validation, risks, and rollback.
- [x] T2 CREATE `projects/arzov/specs/arz-work-management/tasks.md` — atomize implementation by exact path and reserve shared fan-in ownership for the CTO.

## N1 — Canonical Workflow and Global Policy References

- [x] T3 CREATE `.opencode/skills/work-management/SKILL.md` — define exact triggers/non-triggers and route all request, planning, scheduling, review, closure, cancellation, and reopen work to one canonical reference.
- [x] T4 CREATE `.opencode/skills/work-management/references/work-management.md` — define the complete planning gate, lifecycle, Target Date, evidence, branch decision, Growth path, human closure/cancellation/reopen gates, and templates.
- [x] T5 MODIFY `.opencode/skills/core/references/work-tracking.md` — add `state:cancelled`, Target Date Project metadata, terminal semantics, and a canonical workflow link without duplicating the workflow.
- [x] T6 MODIFY `.opencode/skills/core/references/standards.md` — point central operational work to the canonical workflow.
- [x] T7 MODIFY `.opencode/skills/core/SKILL.md` — index the canonical work-management reference/skill.
- [x] T8 MODIFY `.opencode/skills/org-ceo-playbook/SKILL.md` — reference the canonical workflow and retain CEO planning/approval routing only.
- [x] T9 MODIFY `.opencode/skills/tch-cto-playbook/SKILL.md` — reference the canonical workflow and retain Technology planning/fan-in responsibilities only.
- [x] T10 MODIFY `.opencode/skills/grw-cgo-playbook/SKILL.md` — reference the canonical workflow and retain Growth-specific no-branch/publication gates only.
- [x] T11 MODIFY `.opencode/skills/grw-social-acquisition-playbook/SKILL.md` — reference the canonical workflow for evidence submission while preserving leaf mutation prohibitions.
- [x] T12 MODIFY `.opencode/skills/tch-developer-playbook/SKILL.md` — reference the canonical workflow for evidence submission while preserving leaf mutation prohibitions.
- [x] T13 MODIFY `.opencode/skills/sdd/SKILL.md` — connect spec/plan/tasks to canonical central-Issue lifecycle and human closure without duplicating execution state.
- [x] T14 MODIFY `.opencode/skills/tch-cto-playbook/references/gitflow-guide.md` — define branch-only-for-versioned-artifact and final-code-closure linkage by reference.
- [x] T15 MODIFY `.opencode/skills/tch-quality/SKILL.md` — connect truthful evidence to the review gate and prohibit validation from implying closure.
- [x] T16 MODIFY `.opencode/skills/commit/SKILL.md` — state that commit authorization/evidence never implies Issue closure or lifecycle mutation.

## N2 — Agent Permissions and GitHub Operation Procedure

- [x] T17 MODIFY `.opencode/agents/tch-cto.md` — add only exact Issue comment/edit/close/reopen and Target Date DATE field/item command shapes behind `ask`, preserving broad/generic denies.
- [x] T18 MODIFY `.opencode/agents/org-ceo.md` — reference canonical work management and route exact external operations to the CTO.
- [x] T19 MODIFY `.opencode/agents/grw-cgo.md` — reference canonical work management and preserve no Bash/GitHub/publication authority.
- [x] T20 MODIFY `.opencode/agents/tch-developer.md` — reference canonical evidence/closure boundaries while retaining leaf denials.
- [x] T21 MODIFY `.opencode/agents/grw-social-acquisition.md` — reference canonical evidence/closure boundaries while retaining leaf denials.
- [x] T22 MODIFY `.opencode/skills/github-operations/SKILL.md` — specify exact authorization, preview, command, transition, Target Date, close/cancel/reopen, and receipt procedures and keep unlisted/generic/destructive commands forbidden.
- [x] T23 CREATE `.github/scripts/work-management-permissions.test.mjs` — test deny-by-default/last-match command resolution, role boundaries, exact allowlisted shapes, and forbidden generic/destructive variants using TDD.

## N3 — Taxonomy, Issue Forms, and Executable Contracts

- [x] T24 MODIFY `.github/issue-taxonomy.json` — add `state:cancelled`, transition/terminal metadata, planning requirements, Target Date semantics, closure gates, and reopen-to-Todo metadata.
- [x] T25 MODIFY `.github/scripts/sync-labels.mjs` — validate the expanded lifecycle/terminal taxonomy contract without changing synchronization scope.
- [x] T26 MODIFY `.github/scripts/sync-labels.test.mjs` — add TDD coverage for cancelled state, transition/terminal metadata, and invalid lifecycle drift.
- [x] T27 MODIFY `.github/scripts/artifact-contracts.test.mjs` — assert all forms express owner, planning, evidence, Target Date synchronization, branch decision, and terminal/human gates.
- [x] T28 MODIFY `.github/ISSUE_TEMPLATE/initiative.yml` — add project/department, planning acceptance/dependencies/evidence, Target Date, and terminal approval fields while keeping the initiative non-executable.
- [x] T29 MODIFY `.github/ISSUE_TEMPLATE/feature.yml` — add accountable owner, department, validation/evidence, branch decision, Target Date sync, and code closure/reopen gates.
- [x] T30 MODIFY `.github/ISSUE_TEMPLATE/task.yml` — add accountable owner, department, validation/evidence, branch decision, Target Date sync, and code/non-code closure/reopen gates.
- [x] T31 MODIFY `.github/ISSUE_TEMPLATE/bug.yml` — add accountable owner, department, validation/evidence, branch decision, Target Date sync, and repair closure/reopen gates.
- [x] T32 MODIFY `.github/ISSUE_TEMPLATE/chore.yml` — add accountable owner, department, validation/evidence, branch decision, Target Date sync, and code/non-code closure/reopen gates.
- [x] T33 MODIFY `.github/ISSUE_TEMPLATE/campaign.yml` — default routine plans to Issue/Shared Sheet/Drive, add owner/dependencies/evidence/Target Date/no-branch, planning-only acceptance, and separate publication/measurement gates.
- [x] T34 MODIFY `.github/ISSUE_TEMPLATE/decision.yml` — add accountable owner, department, dependencies/evidence, Target Date/no-branch, and explicit human acceptance/reopen gates.
- [x] T35 MODIFY `.github/ISSUE_TEMPLATE/skill-candidate.yml` — add accountable owner, department, dependencies/evidence, Target Date/branch decision, promotion distinction, and explicit human acceptance/reopen gates.

## N4 — Operator and Arzov Project Documentation

- [x] T36 CREATE `docs/operations/way-of-working.md` — provide request-to-closure diagrams, decision tables, evidence templates, human gates, code example, Growth example, cancellation, reopening, and no-external-mutation warning.
- [x] T37 MODIFY `docs/operations/github-project-preview.md` — add one DATE `Target Date` field, exact non-executed field/item command shapes, audit comment ordering, receipts, and manual view display steps.
- [x] T38 MODIFY `docs/operations/work-tracking.md` — summarize lifecycle, cancelled/terminal semantics, Target Date, and canonical workflow links.
- [x] T39 MODIFY `docs/operations/github-cli.md` — summarize the expanded narrow CTO-only Issue lifecycle and Target Date command surface.
- [x] T40 MODIFY `docs/AGENTS.md` — reference canonical work management, human closure, and leaf evidence-only behavior.
- [x] T41 MODIFY `docs/SKILLS.md` — add work-management discovery/trigger mapping and narrow GitHub-operation boundaries.
- [x] T42 MODIFY `README.md` — link the operator way of working and canonical workflow.
- [x] T43 MODIFY `projects/arzov/.opencode/skills/arz-operations/SKILL.md` — specialize the global workflow for Arzov operations without duplicating or broadening it.

## N5 — CTO Fan-In and Adversarial Review

- [x] T44 REVIEW N1–N4 paths and evidence — verify no overlap, unrelated-change loss, frozen-contract drift, or external mutation.
- [x] T45 VALIDATE V2 executable contracts — run targeted Node tests and clean coverage checks for changed scripts.
- [x] T46 VALIDATE OpenCode — verify version 1.18.3+, config, all five agents, global/project skill discovery, and permission resolution.
- [x] T47 VALIDATE static artifacts — parse JSON/YAML, inspect active terminology/canonical links, run candidate tests only if touched, prove protected paths unchanged, and run `git diff --check`.
- [x] T48 ADVERSARIAL REVIEW AC1–AC10 — challenge command wildcards, state/open-status divergence, Target Date audit order, Growth over-engineering, human gates, and rollback.
- [x] T49 UPDATE this checklist only after evidence is verified and report restart instructions, skipped checks, blockers, and AC status.

## Fan-In Evidence

- V2 contracts: 22/22 permission and taxonomy tests passed; 7/7 targeted config/agent/form/YAML tests passed.
- Clean changed-executable coverage for `.github/scripts/sync-labels.mjs`: 100% lines, 95.65% branches, 100% functions.
- OpenCode: version 1.18.3; `debug config`, `debug agent tch-cto`, and `debug skill` completed; required global/project skills were present and no candidate location was discovered.
- Permission resolution: seven approved Issue/Target Date shapes resolved to `ask`; tested generic/destructive/clear near-misses resolved to `deny`; CEO, CGO, and leaves remain denied.
- Static/protected paths: Issue Forms parsed as YAML, taxonomy/config parsed as JSON, canonical links and active terminology were reviewed, protected product/credentials/submodule paths had no status or raw diff, and `git diff --check` passed.
- Adversarial assessment: **safe to proceed locally**. Command wildcards remain constrained by deny-first/ask-only runtime rules plus exact procedural validation; multi-command terminal/date procedures fail closed and report partial state; Project metadata cannot replace Issue history; routine Growth remains no-branch and planning-only by default. No external state was changed.
- Skipped: product builds (out of scope); candidate tests (candidate generator/candidates untouched); full artifact suite (contains an unrelated product-workflow assertion outside this package). OpenCode must be fully restarted before relying on changed runtime files.
