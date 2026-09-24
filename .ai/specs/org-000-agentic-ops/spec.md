> **Completed record — relocated and renamed 2026-08-06.** Canonical location: `.ai/specs/org-000-agentic-ops/spec.md`. Prior locations: `.ai/specs/history/arz-agentic-ops/spec.md` (2026-07-19) and `projects/arzov/specs/arz-agentic-ops/spec.md` (original). The `history/` subfolder and the `arz-` slug were superseded 2026-08-06 by user-approved option A: completed records live flat under `.ai/specs/org-{feature}/`; the `arz-`→`org-` rename corrects the scope (company work never defaults to ARZ). Renumbered 2026-09-23 under the `org-000` historical exception; prior canonical location `.ai/specs/org-agentic-ops/spec.md`. Body below preserved unchanged except for this banner.

# Spec — Agentic Operations

Slug: `org-000-agentic-ops` · Status: done · Date: 2026-07-18 · Revision: agent-layer-only-loc-dev-prd

> **Superseded on 2026-07-18:** The completed record below is preserved unchanged as historical truth, but its no-GitHub-Project and local Canvas decisions were superseded by the approved `arz-global-work-project` spec. Current policy keeps central Issues canonical and permits exactly one private organization Project as a non-canonical portfolio index.

> **Artifact-storage supersession — 2026-07-19 (`GH-ONLY-11`):** Any Drive/Sheets artifact-storage references below are historical and no longer active guidance. Current artifacts live in central Issue bodies, comments, or attachments, or in approved versioned project repositories. Routine Growth calendars use one Issue artifact/table or durable versioned Markdown/CSV. No external storage integration is active.

## Problem

Arzov's current agent configuration, work tracking, GitFlow documentation, quality rules, and project knowledge are fragmented or inconsistent. Work is not identified through a durable central ID, repeated instructions are not systematically converted into reusable skills, technical execution cannot safely fan out across specialists, and there is no simple local view of company work.

Arzov needs a minimal operating system that centralizes work in GitHub Issues, preserves decision and change history, automates repository GitFlow, supports controlled parallel execution, and initially adds only the Growth leadership needed for social user acquisition.

## Decision Filter (≥2/3 required)

Entertain: indirect · Connect: ✅ · Transcend: ✅

## Approved Operating Decisions

- The initial leaders are CEO, CTO, and CGO only.
- Existing/future executors such as Tech Developer and Growth Social Acquisition Specialist are leaf specialists, not additional leaders.
- All new operational Issues are centralized in `Arzov/arz-workspace`; no GitHub Project is created.
- Astro Canvas runs locally only and reads GitHub data in read-only mode.
- Every repository declares its GitFlow automation under `.github`, using `stg-app` as a reference but not copying its known defects.
- `main` and `dev` are the permanent product-repository branches.
- Temporary repository branches use `feat`, `fix`, `chore`, `rel`, `hfx`, or `backport`, with an Issue ID and shortname.
- Commits follow Conventional Commits with durable context, but no agent may commit unless the user explicitly requests it.
- Project skills live under `projects/{project}/.opencode/skills/` and use only the project code as prefix.
- Repeated work may automatically generate quarantined skill candidates, but promotion to an active skill always requires review.
- TDD, clean coverage, English code/comments, no new duplication, and no dead code are engineering standards.
- No Arzov-wide departmental repositories are created. A project-specific departmental repo is allowed only after a demonstrated operational need.
- Arzov has exactly three environments: LOC, DEV, and PRD.
- LOC is exclusively a local execution environment and must not be provisioned, deployed, or managed by CI or infrastructure automation.
- DEV and PRD are the only environments managed by CI and infrastructure automation.
- This implementation is restricted to the agent layer in `arz-workspace`. Existing product repositories and submodules must not be modified.

## Approved Implementation Slice

This rollout implements only agent definitions, playbooks, skills, agent runtime configuration, project-local agent knowledge structure, and their supporting documentation/spec artifacts in `arz-workspace`.

The following paths are explicitly read-only for this rollout:

- `projects/streeling/stg-app/**`
- `projects/streeling/stg-api/**`
- `projects/streeling/stg-infra/**`
- `projects/arzov/arz-credentials/**`

GitHub Actions, repository GitFlow changes, Issue creation/taxonomy, GitHub rulesets, and Canvas application code remain approved roadmap requirements, but are not implemented in this agent-layer slice.

## Requirements

### R1 — Reproducible Agent Runtime

- Add a schema-valid root OpenCode configuration with explicit default agent, instructions, project skill paths, safe permissions, and supported subagent depth.
- Keep agents thin and make each leader load the appropriate playbook and applicable project skills.
- Protect `.env`, signing keys, service-account files, stores, credentials, and release artifacts from general agent access.
- Remove or quarantine demonstrably unused or dangerous legacy configuration without removing active GitHub, GCP, Terraform, or repository workflows.

### R2 — Leadership and Delegation

- Provide exactly three leaders in the initial rollout: CEO, CTO, and CGO.
- Add a CGO playbook and one `grw-social-acquisition` leaf specialist focused on social networks and potential-user acquisition.
- Do not add Design, Finance, Legal, or Strategy leader agents in this rollout.
- Leaders must model work as a dependency graph and launch all safe, independent ready nodes in parallel.
- Leaf specialists cannot delegate further and cannot stage, commit, amend, push, tag, create PRs, merge, or alter submodule pointers.
- Every delegated work package declares repository, allowed/forbidden writes, dependencies, frozen contracts, acceptance criteria, validation level, and expected evidence.

### R3 — Central GitHub Issues Policy

- Store all new initiative and task Issues in `Arzov/arz-workspace`.
- Do not create or depend on GitHub Projects.
- Define the intended taxonomy, Issue Forms, hierarchy, and ownership behavior in the applicable agent playbooks/references without changing `.github` in this slice.
- Model initiatives with at most one level of executable child Issues.
- Derive the visible work ID from project code and central Issue number.
- Require executing-repository PRs to reference the central child Issue; only the final completing PR may close it.

### R4 — GitFlow Policy for Future GitHub Actions

- Maintain the canonical GitFlow contract in the CTO playbook/reference so future repository workflows can implement it consistently.
- Treat `projects/streeling/stg-app/.github` as a read-only structural reference in this slice.
- Validate the complete branch grammar, Issue ID, shortname, source/target matrix, and release/hotfix version rules.
- Support controlled start-release and start-hotfix operations without automatic merge.
- After a release or hotfix merges into `main`, open at most one idempotent `backport` PR toward `dev`.
- Cleanup may delete only approved ephemeral branches and must explicitly protect `main` and `dev`.
- Add concurrency protection and avoid duplicate sync PRs.
- Keep release-process automation separate from repository-specific deployment.
- Standardize exactly three environments: LOC for local execution only; development prerelease → DEV; release candidate and final release → PRD.
- Preserve or add ruleset documentation/checks so Actions do not become the only branch-protection layer.

### R5 — Commit Skill

- Add one global commit skill, triggered only by commit-message questions or an explicit user request to commit.
- Use Conventional Commits with an English imperative header and durable Context, Changes, and Validation sections.
- Add Decisions, Impact, Issue reference, and spec reference only when applicable.
- Never invent validation, references, co-authors, or test results.
- Explicit commit authorization does not authorize push, tag, PR, merge, deploy, amend, or bypassing hooks.
- If changes are unrelated, secret-bearing, or logically separable, stop or propose atomic commits before acting.

### R6 — Global and Project Skills

- Stable project skills use `projects/{project}/.opencode/skills/{project-code}-{capability}/SKILL.md`.
- Candidate skills use `projects/{project}/.opencode/skill-candidates/{project-code}-{capability}/` and never contain `SKILL.md`.
- Register approved project skill paths explicitly from the root configuration; do not scan all submodules indiscriminately.
- Detect repeated instructions from structured evidence across independent work items and generate only quarantined candidates.
- Classify repetition before promotion: policy, playbook, reference, script/CI, temporary instruction, or contextual skill.
- Require owner, scope, triggers, non-triggers, examples, validation, permissions review, PR, and CI before promotion.
- A project skill may specialize but never weaken company policy, security, TDD, or quality standards.

### R7 — TDD and Engineering Quality

- Add or consolidate a technical quality skill covering Red → Green → Refactor, acceptance tests, characterization tests, coverage, duplication, dead code, lint, warnings, and English-only code/comments.
- Apply TDD to executable behavior, not mechanically to documents, campaigns, or Sheets.
- Require truthful validation evidence and prevent coverage regression.
- Define repo-appropriate exclusions and thresholds centrally enough to avoid conflicting documentation.

### R8 — CGO and Social Acquisition

- The CGO owns Growth strategy, audience, channels, experiments, prioritization, and metrics.
- The Social Acquisition Specialist owns social listening, user-segment research, content pillars, daily campaign calendars, drafts, channel/frequency proposals, initial funnels, UTM proposals, and evidence reports.
- Social publication, paid campaigns, mass outreach, or budget commitments require explicit human approval.
- Growth work is tracked through central Issues and may link to project folders or Google Shared Drive/Sheets.
- Do not add any other Growth specialist in the initial rollout.

### R9 — Local Astro Canvas Policy

- Define the local Canvas contract in agent documentation for a future implementation under `apps/canvas/`; do not create Canvas application code in this slice.
- Run locally on loopback only; do not add hosting, domain, deployment, telemetry, or a remote database.
- Read central Issues, labels, milestones, assignees, parent/child relationships, and linked PR state.
- Keep the sync one-way: GitHub → local Canvas.
- Authenticate through a local read-only GitHub credential without exposing tokens to browser code, logs, repository files, or public environment variables.
- Support startup/manual refresh and a local token-free snapshot cache with visible stale/offline state.
- A malformed Issue must be isolated and displayed as a metadata error rather than breaking the entire Canvas.

### R10 — Specs and Durable Memory

- Keep approved material specs under `projects/{project}/specs/` and version them as decision contracts.
- Use central Issues for state, ownership, and execution progress; do not duplicate that state in specs.
- Treat detailed commits, PRs, tests, ADRs, and Issues as complementary durable memory.
- Small bugs, chores, routine campaigns, and documentation changes may skip a dedicated spec.

## Acceptance Criteria

- [x] AC1: From a clean checkout and documented restart, OpenCode discovers the CEO, CTO, CGO, leaf specialists, global skills, and explicitly registered project skills without loading quarantined candidates.
- [x] AC2: Only CEO, CTO, and CGO are leader agents; no Design, Finance, Legal, or Strategy leader is added.
- [x] AC3: CTO and CGO can fan out at least two independent read/write-safe work packages concurrently, while leaf specialists cannot delegate or mutate Git history.
- [x] AC4: CEO, CTO, and CGO playbooks define the central Issue policy and intended canonical taxonomy without creating a GitHub Project or changing `.github`.
- [x] AC5: Agent instructions consistently describe central parent/child work packages and cross-repository PR linkage as future operational behavior.
- [x] AC6: The CTO GitFlow reference defines the approved `main`/`dev` matrix, ID/shortname grammar, release/hotfix/backport behavior, and future GitHub Actions contract without modifying product repositories.
- [x] AC7: The future release-process contract requires idempotent reconciliation, no auto-merge, permanent-branch protection, and no duplicate backport PR.
- [x] AC8: The `stg-app` reference remains unmodified, while its known validation, cleanup, sync, and two-environment gaps are documented for future repository-level work.
- [x] AC9: The global commit skill proposes a valid detailed Conventional Commit and performs no commit when the user has not explicitly requested one.
- [x] AC10: Explicit commit authorization still leaves push, tag, PR, merge, deploy, amend, and hook bypass unauthorized.
- [x] AC11: A project skill candidate can be generated from structured repeated evidence but is not discoverable until reviewed and promoted into the stable project skill path.
- [x] AC12: Executable changes introduced by this initiative are developed and validated under TDD with truthful test/coverage evidence, English code/comments, and no accepted new dead or duplicated code.
- [x] AC13: CGO and `grw-social-acquisition` can produce a social user-acquisition strategy and day-by-day campaign plan linked from a central Issue without publishing or spending automatically.
- [x] AC14: Agent documentation defines Canvas as local-only, read-only, GitHub-Issues-driven, token-safe, and capable of visible stale/offline state; no Canvas code is added.
- [x] AC15: No deployment workflow, hosting configuration, remote database, Canvas application, or GitHub write permission is introduced.
- [x] AC16: Existing product repositories, workflows, code, submodule pointers, and integrations remain byte-for-byte untouched by this rollout; removed agent-layer legacy/dead configuration is listed with evidence and rollback notes.
- [x] AC17: All documentation and runtime rules use one canonical terminology for departments, branches, validation levels, code language, and ownership.
- [x] AC18: All active runtime and GitFlow documentation consistently defines LOC, DEV, and PRD; LOC is local-only, while only DEV and PRD are managed by CI/infrastructure, and no PRE-PRD environment remains.

## Out of Scope

- Deploying or hosting Canvas.
- Implementing Canvas application code in this slice.
- Creating a GitHub Project.
- Creating or modifying GitHub Issues, labels, forms, milestones, rulesets, Actions, or repository release processes in this slice.
- Modifying any file, Git state, or submodule pointer inside `stg-app`, `stg-api`, `stg-infra`, or `arz-credentials`.
- Creating Arzov-wide department repositories.
- Creating Design, Finance, Legal, or Strategy leader agents.
- Adding more than one Growth specialist.
- Automatic social publishing, ad spend, or outreach.
- Automatic promotion of skill candidates.
- Automatic commits, pushes, merges, releases, or deploys without the separately required authorization and protections.
- Replacing Google Shared Drives with GitHub.
