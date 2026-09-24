> **Completed record — relocated and renamed 2026-08-06.** Canonical location: `.ai/specs/org-000-work-management/spec.md`. Prior locations: `.ai/specs/history/arz-work-management/spec.md` (2026-07-19) and `projects/arzov/specs/arz-work-management/spec.md` (original). The `history/` subfolder and the `arz-` slug were superseded 2026-08-06 by user-approved option A: completed records live flat under `.ai/specs/org-{feature}/`; the `arz-`→`org-` rename corrects the scope (company work never defaults to ARZ). Renumbered 2026-09-23 under the `org-000` historical exception; prior canonical location `.ai/specs/org-work-management/spec.md`. Body below preserved unchanged except for this banner.

# Spec — Work Management and Human Closure

Slug: `org-000-work-management` · Status: done · Date: 2026-07-18

Terminology update `WOW-TODO-1` (2026-07-18): `Todo`/`state:todo` is the canonical captured, planning-incomplete state; `Ready` remains the planning-gate-passed state.

> **Artifact-storage supersession — 2026-07-19 (`GH-ONLY-11`):** Any Drive/Sheets artifact-storage references below are historical and no longer active guidance. Current artifacts live in central Issue bodies, comments, or attachments, or in approved versioned project repositories. Routine Growth calendars use one Issue artifact/table or durable versioned Markdown/CSV. No external storage integration is active.

## Problem

Arzov needs one understandable operating workflow for code and non-code work. A user must be able to request or plan work, have leaders decompose it into central Issues with target dates, follow progress in the organization Project, review evidence, and explicitly approve closure or reopening. Growth deliverables such as social publication plans must fit the same model without forcing unnecessary repositories, branches, or engineering validation.

## Decision Filter (≥2/3 required)

Entertain: indirect · Connect: ✅ · Transcend: ✅

## Requirements

### R1 — Common Lifecycle

- Define one lifecycle for initiatives and direct executable children: Todo, Ready, In Progress, Review, Done, with Blocked and Cancelled.
- Keep `Arzov/arz-workspace` Issues canonical for scope, owner, acceptance, dependencies, approvals, blockers, evidence, and closure history.
- Use at most one initiative level with direct executable children.
- Treat the organization Project as the planning and portfolio index, not a duplicate Issue body.

### R2 — Planning Gate and Target Date

- Provide a user-facing planning step before work enters Ready.
- Require owner, project, department, acceptance, dependencies, validation/evidence, human gates, and branch/no-branch decision.
- Add one Project `Target Date` field of type DATE for individual Issue completion planning.
- Define Target Date as the intended date by which acceptance should be verified and the Issue closed; it is not a start date, SLA, deployment date, or automatic state transition.
- Record every Target Date change as a human-approved scheduling decision in the Issue timeline.

### R3 — Human-in-the-Loop Closure

- Leaves may submit evidence but never close or reopen Issues.
- Non-code Issues require explicit human acceptance before close.
- Code Issues may close only through a human-approved final PR merge that has the approved closing reference, or through an explicitly authorized repair close after verifying that merge.
- Cancellation closes as not planned with a recorded rationale.
- Reopen requires explicit human approval and returns the work to Todo for scope/date reassessment.
- GitHub operations for comments, lifecycle labels, close, reopen, and Target Date updates must use exact preview, confirmation, runtime `ask`, one command at a time, and postcondition receipts.

### R4 — Code and Non-Code Branch Policy

- Create a branch only when the executable child changes a versioned repository artifact.
- Code and versioned configuration follow the canonical `feat`, `fix`, `chore`, `rel`, `hfx`, and `backport` GitFlow.
- Non-code deliverables stored only in an Issue, Shared Drive, or Shared Sheet require no branch.
- A Growth repository is justified only for durable, reusable, reviewable, or machine-validated artifacts.
- Versioned Growth plans normally use `chore/{issue-id}_{shortname}` from `dev` to `dev`; the PR is evidence and does not close the non-code Issue.

### R5 — Growth Planning

- A social acquisition request uses one initiative and a small set of direct executable children for brief/metrics, audience evidence, calendar/drafts/UTMs, human review, and optional publication/measurement.
- Do not create one Issue per social post; posts remain rows in the approved calendar.
- Planning approval never authorizes publication, spend, outreach, or scaling.
- A planning-only initiative may close after the reviewed plan is accepted, without publication children.
- Publication or measurement acceptance remains open until the human operator supplies evidence.

### R6 — Skill and Documentation

- Add one global work-management skill triggered by requests to plan, create, schedule, review, close, cancel, or reopen work.
- Update CEO, CTO, CGO, SDD, GitFlow, quality, commit, and GitHub-operation policies to reference one canonical workflow rather than duplicate it.
- Add an operator-facing `docs/operations/way-of-working.md` with flow diagrams, decision tables, evidence templates, exact human gates, and examples for code and Growth.
- Keep all technical records and templates in English.

## Acceptance Criteria

- [x] AC1: One canonical work-management skill and reference define the complete request-to-closure lifecycle.
- [x] AC2: The planning gate distinguishes initiatives from direct executable children and code from non-code work.
- [x] AC3: Project policy and preview include one DATE field named `Target Date` with auditable retargeting semantics.
- [x] AC4: Runtime permissions and `github-operations` expose only narrow, confirmed Issue comment/state/close/reopen and Target Date operations to the CTO; CEO/CGO route and leaves remain denied.
- [x] AC5: Non-code closure always requires explicit human acceptance; code closure requires a human-approved final merge or explicitly authorized repair.
- [x] AC6: Reopened work returns to Todo and requires scope, dependency, validation, branch, and Target Date reassessment.
- [x] AC7: Growth documentation clearly defaults social planning to no branch/repo, while defining when a versioned Growth artifact follows `chore` GitFlow.
- [x] AC8: Planning-only Growth work can close after plan acceptance without implying publication, spend, outreach, or measurement.
- [x] AC9: Issue forms/taxonomy and operator docs consistently express owner, approval, evidence, Target Date synchronization, and terminal-state rules.
- [x] AC10: OpenCode config, agent permissions, skill discovery, operation-policy tests, and protected paths validate without product-repository or external-state mutation.

## Out of Scope

- Automatically publishing social content, spending, outreach, or scaling.
- Automatically closing or reopening Issues.
- Creating one Issue per calendar row/post.
- Requiring a Growth repository for routine plans or campaigns.
- Modifying product repositories or submodule pointers.
- Creating/editing the external organization Project or Issues within this local implementation package; those mutations remain separately confirmed operations.
