> **Completed record — relocated and renamed 2026-08-06.** Canonical location: `.ai/specs/org-000-work-management/plan.md`. Prior locations: `.ai/specs/history/arz-work-management/plan.md` (2026-07-19) and `projects/arzov/specs/arz-work-management/plan.md` (original). The `history/` subfolder and the `arz-` slug were superseded 2026-08-06 by user-approved option A: completed records live flat under `.ai/specs/org-{feature}/`; the `arz-`→`org-` rename corrects the scope (company work never defaults to ARZ). Renumbered 2026-09-23 under the `org-000` historical exception; prior canonical location `.ai/specs/org-work-management/plan.md`. Body below preserved unchanged except for this banner.

# Plan — Work Management and Human Closure

Status: approved · Owner: CTO · Date: 2026-07-18

Terminology update `WOW-TODO-1` (2026-07-18): `Todo`/`state:todo` is the canonical captured, planning-incomplete state; `Ready` remains the planning-gate-passed state.

> **Artifact-storage supersession — 2026-07-19 (`GH-ONLY-11`):** Any Drive/Sheets artifact-storage references below are historical and no longer active guidance. Current artifacts live in central Issue bodies, comments, or attachments, or in approved versioned project repositories. Routine Growth calendars use one Issue artifact/table or durable versioned Markdown/CSV. No external storage integration is active.

## Approach

Implement one local, policy-only request-to-closure workflow without mutating GitHub or product repositories. The global `work-management` skill will be the trigger entrypoint and its reference will be the canonical lifecycle contract. Existing role, SDD, GitFlow, quality, commit, GitHub-operation, project, and operator documents will point to that contract and retain only role-specific rules.

The machine-readable taxonomy and Issue Forms will encode the planning gate, `state:cancelled`, explicit transition/terminal metadata, Target Date synchronization, evidence, and human approval requirements. The CTO runtime will remain deny-by-default while adding only exact `gh issue comment/edit/close/reopen` and Project DATE field/item shapes behind `ask`. All mutations will still require current authorization, concrete preview, confirmation, one command at a time, and a postcondition receipt; this implementation executes none of them.

## Findings

- The approved spec defines AC1–AC10 and freezes one initiative level, direct executable children, human closure/reopen, branch/no-branch, and Growth boundaries.
- `.opencode/skills/core/references/work-tracking.md` is the current central-work reference but lacks the complete planning-to-closure workflow, cancellation, Target Date, and reopen reassessment.
- `.github/issue-taxonomy.json` has six lifecycle labels and no transition or terminal metadata; eight Issue Forms exist but do not consistently collect owner, validation/evidence, branch decision, Target Date, and closure gates.
- `.opencode/agents/tch-cto.md` deny-by-default permissions currently allow Issue creation and Project single-select operations but explicitly do not allow comment/edit/close/reopen or DATE updates.
- `.opencode/skills/github-operations/SKILL.md` currently forbids the new Issue lifecycle operations and defines only three custom Project fields.
- The Project preview and work-tracking operator overview omit `Target Date`.
- Existing Node contract tests validate taxonomy, forms, runtime boundaries, and label synchronization and can be extended without product builds.

## Architecture and Ownership

| Node | Owner | Paths | Dependencies |
|---|---|---|---|
| N0 | CTO | `plan.md`, `tasks.md` | Approved spec |
| N1 | Developer | Global workflow skill/reference and role-policy references under `.opencode/skills/**` | N0 |
| N2 | Developer | `.opencode/agents/**`, CTO command permissions, `github-operations`, operation-policy tests | N0 |
| N3 | Developer | `.github/issue-taxonomy.json`, all Issue Forms, taxonomy/form contract tests | N0 |
| N4 | Developer | Operator/project documentation, README, Arzov project skill | N0 |
| N5 | CTO | Fan-in, shared task status, adversarial review, non-duplicative validation | N1–N4 |

N1–N4 are path-disjoint and may run concurrently. The CTO is the sole owner of this plan, `tasks.md`, acceptance reconciliation, and final adversarial review.

## Affected Repository

| Repository | Branch | Changes |
|---|---|---|
| `Arzov/arz-workspace` | None created | Local policy, agent, documentation, Issue contract, and tests only |

## Frozen Decisions

- Exactly one initiative level with direct executable children; Issues remain canonical and the one private organization Project remains planning/portfolio metadata only.
- `Target Date` is a DATE planning field for intended acceptance verification and Issue closure; every change is human-approved and recorded in the Issue timeline. It causes no automatic transition.
- Non-code closure requires explicit human acceptance. Code closure requires a human-approved final merge with the approved closing reference or a separately authorized repair close after merge verification.
- Cancellation closes as not planned with rationale. Reopen requires explicit human approval, returns to Todo, and reassesses scope, dependencies, validation, branch need, and Target Date.
- A branch exists only when a versioned repository artifact changes. Routine Growth plans default to an Issue, Shared Sheet, or Shared Drive; publication, spend, outreach, and scaling remain separate human gates.
- Leaves never mutate Git, GitHub, publication, deployment, or external state. LOC is local-only; CI/infrastructure manage DEV and PRD only.

## Validation Strategy

- Executable permission/taxonomy/form contracts: V2 with Node tests, including TDD evidence for changed behavior and clean coverage where the targeted suite supports it.
- Markdown and policy text: V1 static review for canonical links, active terminology, non-duplication, and frozen-contract consistency.
- Fan-in: OpenCode 1.18.3 version/config/agent/skill discovery, JSON/YAML parsing, permission resolution, Issue contract tests, candidate tests only if touched, protected-path/status proof, and `git diff --check`.
- No product builds, GitHub mutation, Git mutation, deployment, publication, or credential access.

## Risks and Mitigations

- **HIGH — broad shell wildcard accidentally authorizes extra GitHub mutations.** Keep `gh *` denied before exact command shapes, test last-match resolution, and retain procedural target/ID validation.
- **HIGH — Project metadata becomes a second lifecycle source.** Keep lifecycle/retarget evidence in the Issue timeline and use Project only for the DATE value and portfolio metadata.
- **MEDIUM — duplicated workflow prose drifts across playbooks.** Put the complete workflow in one reference; role documents link to it and state only role-specific boundaries.
- **MEDIUM — terminal labels and GitHub open/closed state diverge.** Define ordered terminal procedures and receipts; no automatic transition or close.
- **MEDIUM — routine Growth work is over-engineered.** Make no-branch Issue/Sheet/Drive the default and require durable/versioned/machine-validated justification for a repository.
- **LOW — current OpenCode session does not reload new skills/permissions.** Require a full OpenCode restart and post-restart discovery checks.

## Rollback

All changes are local files. Revert only the bounded files from this package; no external state requires rollback because this package performs no GitHub, Git, Project, Issue, label, repository, publication, or deployment mutation.
