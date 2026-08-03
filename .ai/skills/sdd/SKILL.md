---
name: sdd
description: "Spec-Driven Development workflow for Arzov. Use when creating, planning, or implementing any feature. Defines the spec → plan → tasks lifecycle, ownership per role (CEO/CTO/Developer), and artifact templates."
---
# Spec-Driven Development (SDD) — Arzov

Every feature moves through three persistent artifacts **before code is written**. Their canonical folder depends on scope:

```
.ai/specs/org-{feature-slug}/                           # company scope
projects/{project}/.ai/specs/{scope-code}-{feature-slug}/  # ordinary ARZ/STG scope
├── spec.md      ← WHAT & WHY   (owner: CEO)
├── plan.md      ← HOW           (owner: CTO)
└── tasks.md     ← STEPS         (written by CTO, executed by Developer)
```

Scope codes are `org` for company work and `arz`/`stg` for ordinary projects. The canonical feature slug is `{scope-code}-{feature-slug}` (for example, `org-responsibility-boundaries` or `stg-team-management`). Company work never defaults to `arz`. `ORG` may also appear as the Organization department code, but `Scope=ORG` and `Department=ORG` are distinct dimensions.

Every specification artifact lives below the applicable `.ai/specs/` root. Company history remains at `.ai/specs/history/`; optional project history lives at `projects/{project}/.ai/specs/history/`. Legacy `projects/{project}/specs/` directories must not exist. Project skills remain independently located under `projects/{project}/.opencode/skills/` — deliberately not renamed alongside `specs/`/`knowledge/`: OpenCode's own skill auto-discovery only recognizes the literal `.opencode/skills/`/`.claude/skills/`/`.agents/skills/` directory names, at any nesting level, so a future approved project skill's runtime-discoverable stub must keep living there even though its canonical content may live under the project's `.ai/` root, mirroring the repo root's own `.opencode/skills/`-stub-points-to-`.ai/skills/`-content pattern. Spec placement neither discovers nor promotes a skill.

SDD records approved product intent and the implementation design. The linked central executable Issue owns operational state, owner, dependencies, evidence, approvals, Target Date, and closure under `.ai/skills/work-management/references/work-management.md`. Do not duplicate that execution record in these artifacts.

## Lifecycle & Gates

| Gate | Rule |
|---|---|
| spec → plan | CTO does not write `plan.md` until `spec.md` status is `approved` |
| plan → tasks | `tasks.md` is derived from an approved `plan.md` |
| tasks → code | Developer implements **only** what is listed in `tasks.md` |
| done | CTO fan-in passes and the applicable human acceptance/closure gate completes → CEO marks the spec `done` |

Status values (top of each file): `draft` → `approved` → `in-progress` → `done`.

**SDD exception:** bug fixes and chores (single concern, no new behavior) skip SDD and go straight to the CTO → Developer flow. Features never skip it.

**Agent-artifact exception:** a change whose objective is an agent, skill, command, plugin, agent runtime/discovery/permission configuration, agent instruction, or agent-system documentation follows the exception in work management and does not require SDD artifacts, a central Issue, Project item, planning gate, or a new branch. It may be made on the currently checked-out branch while retaining normal validation, permission, review, and external-mutation gates.

**Divergence rule:** if implementation reveals the spec/plan was wrong, stop and return the linked child to planning before updating the artifact and continuing. The spec remains the source of approved feature intent; the central Issue remains the operational source of truth.

## Flow

1. **CEO** — captures the request, applies the decision filter, writes `spec.md` at `.ai/specs/org-{feature}/` for company scope or `projects/{project}/.ai/specs/{scope-code}-{feature}/` for an ordinary project, and plans or links the central initiative/direct child before delegating to the CTO.
2. **CTO** — completes the canonical planning gate, investigates the codebase (see `tch-cto-playbook` → *Investigation Methodology*), writes `plan.md` and `tasks.md`, and delegates bounded task IDs.
3. **Developer** — implements only delegated task IDs, writes executable tests first where feasible, states expected Red/Green intent, and reports agent-static evidence using the Human-in-the-Loop Validation Ladder (`V0`-`V3`). The Developer never runs project commands; for `V2`/`V3`, the repository README supplies the exact commands and a human or CI supplies output. The Developer does not update a shared checklist unless that exact path is allowed and never mutates the central Issue. Features normally require human/CI-supplied `V3` evidence before merge approval, or an explicit human waiver at closure with residual risk recorded.
4. **CTO** — verifies fan-in and requests the declared human decision. Only the canonical code/non-code closure gate may close the Issue; the CEO marks the spec done after that verified outcome.

## Repository and Branch Records

`Arzov/arz-org` is company/ORG governance and has permanent `main` only. Planning artifacts and operator context for Arzov Work Issues/tasks use `main`; GitHub Issue/Project operations are not technically branch-bound and still require separate authorization. Its temporary branch is `{scope-code}/{central-issue-number}-{shortname}` from and to `main`. Every linked central operational Issue is indexed after Issue creation in the non-canonical `Arzov Work` Project; that mandatory index never changes the Issue lifecycle.

When a feature changes an artifact in a child/project repository, the approved plan records paired branches for the same central child: the central branch above and the applicable child GitFlow branch (`feat`, `fix`, `chore`, `rel`, `hfx`, or `backport`) under `.ai/skills/tch-cto-playbook/references/gitflow-guide.md`. For cross-repository code work, the central branch is an Issue-scoped coordinator with exactly one empty coordination commit only when it otherwise has no central versioned artifact. At work start every planned branch is created and every PR opens as a draft; child PRs are non-closing and never `work:final`, while the central PR alone links child PR/SHA receipts, carries `work:final` and the approved closing reference, is marked ready only after all participating child PRs merge to planned targets, and closes through human-approved merge to central `main`. Release/hotfix reconciliation to child `dev` participates unless a human-recorded exception applies; after the verified closure receipt, merged branches are deleted per the gitflow guide's Cleanup rules. Central-only versioned work has only the central branch; Issue-only work records `no branch`; central-only non-code/planning work needs no central PR unless it has a versioned central artifact. A local `tasks.md` task ID never supplies a branch name, and paired branches do not authorize submodule-pointer changes.

## Templates

### spec.md

```markdown
# Spec — {Feature Name}

Slug: `{scope-code}-{feature-slug}` · Status: draft · Date: YYYY-MM-DD

Central work: `{initiative/child link or proposed—not created}`

## Problem
{What user/business problem this solves, and for whom.}

## Decision Filter (≥2/3 required)
Entertain: ✅/❌ · Connect: ✅/❌ · Transcend: ✅/❌

## Requirements
- R1: ...
- R2: ...

## Acceptance Criteria
- [ ] AC1: Given ..., when ..., then ...
- [ ] AC2: ...

## Out of Scope
- ...
```

### plan.md

```markdown
# Plan — {Feature Name}

Status: draft · Owner: CTO

Central child: `{Arzov/arz-org#number or proposed—not created}`

## Approach
{Technical design summary — key decisions and why.}

## Affected Repos
| Repo | Central branch | Child branch | Changes |
|---|---|---|---|
| Arzov/arz-org | {scope-code}/{central-issue-number}-{shortname} | — | Central planning/context changes, when versioned work is needed |
| {code}-api | {scope-code}/{central-issue-number}-{shortname} | feat/{scope-code}-{central-issue-number}-{shortname} | ... |
| {code}-app | {scope-code}/{central-issue-number}-{shortname} | feat/{scope-code}-{central-issue-number}-{shortname} | ... |

## Domain Impact
{New/modified entities, endpoints (per API Routing Standards), schema changes.}

## Risks
- {risk} → {mitigation}
```

### tasks.md

```markdown
# Tasks — {Feature Name}

Status: in-progress · Executor: Developer

Central child: `{Arzov/arz-org#number or proposed—not created}`

## {code}-api
- [ ] T1 CREATE `app/{entity}/{UseCase}.kt` — ...
- [ ] T2 MODIFY `ui/{entity}/web/{Entity}Routes.kt` — add `POST /{entity}/{action-verb}`
- [ ] T3 CREATE tests for T1–T2 (coverage ≥95%)

## {code}-app
- [ ] T4 CREATE `infra/{entity}/web/{Entity}WebRepository.kt` — 1:1 with T2
- [ ] T5 ...
```

Task rules: each task = one file (CREATE / MODIFY / DELETE) with exact path and a specific description — never vague ("refactor auth"). Checkboxes are implementation-plan evidence, not Issue lifecycle state; the designated fan-in owner updates shared status unless an envelope explicitly grants the exact file.

Executable tasks use test-first human-in-the-loop TDD: the agent authors the acceptance/regression/characterization test and expected Red/Green intent; a human runs the exact commands from the executable repository README and returns output. `V2`/`V3` remain unverified without that output. Clean ≥95% line, branch, and function coverage is a gate only when fresh human/CI evidence exists.
