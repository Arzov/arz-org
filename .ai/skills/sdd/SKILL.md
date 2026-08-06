---
name: sdd
description: "Spec-Driven Development workflow for Arzov. Use when creating, planning, testing, or implementing any feature. Defines the unified spec.md artifact (spec → plan → tests → tasks), ownership per role (CEO/CTO/Developer), gates, and the artifact template."
---
# Spec-Driven Development (SDD) — Arzov

Every feature is designed in **one persistent artifact, `spec.md`, before code is written**. Its four sections carry WHAT/WHY, HOW, PROOF, and STEPS. Its canonical folder depends on scope:

```
.ai/specs/org-{feature-slug}/spec.md                            # company scope
projects/{project}/.ai/specs/{scope-code}-{feature-slug}/spec.md  # ordinary ARZ/STG scope
```

This file is written in the format contract of `.ai/skills/core/references/writing-style.md`, which is mandatory for it and for every artifact it defines.

## Identity and Placement

- Scope codes are `org` for company work and `arz`/`stg` for ordinary projects.
- The canonical feature slug is `{scope-code}-{feature-slug}`, for example `org-responsibility-boundaries` or `stg-team-management`.
- Company work never defaults to `arz`.
- `Scope=ORG` and `Department=ORG` are distinct dimensions; the field or record context is mandatory.
- Every specification artifact lives below the applicable `.ai/specs/` root.
- Company history remains at `.ai/specs/history/`; optional project history lives at `projects/{project}/.ai/specs/history/`.
- Legacy `projects/{project}/specs/` directories must not exist.
- Project skill runtime stubs remain at `projects/{project}/.opencode/skills/`, because OpenCode skill auto-discovery only recognizes the literal `.opencode/skills/`, `.claude/skills/`, and `.agents/skills/` directory names; canonical content may still live under the project's `.ai/` root.
- Spec placement neither discovers nor promotes a skill.

## Boundary Against the Central Issue

- `spec.md` records approved product intent, the implementation design, and the test contract.
- The linked central executable Issue owns operational state, owner, dependencies, evidence, approvals, Target Date, and closure under `.ai/skills/work-management/references/work-management.md`.
- No agent duplicates that execution record inside `spec.md`.

## Section Ownership and Write Rule

| Section | Content | Owner | Executor |
|---|---|---|---|
| §1 Spec | WHAT & WHY | CEO | — |
| §2 Plan | HOW | CTO | — |
| §3 Tests | PROOF | CTO | — |
| §4 Tasks | STEPS | CTO authors | Developer implements |

- The Developer never writes `spec.md`, not even the §4 checkboxes; the CTO marks them at fan-in.
- No envelope grants a leaf write access to `spec.md`.
- Status values per section are `draft` → `approved` → `in-progress` → `done`.

## Lifecycle & Gates

| Gate | Rule |
|---|---|
| §1 → §2 | The CTO does not write §2 until §1 status is `approved` |
| §3 completeness | §2 does not reach `approved` without a complete §3 |
| §2 → §4 | §4 is derived from an approved §2 |
| §4 → code | The Developer implements **only** the task IDs listed in §4 |
| done | CTO fan-in passes and the applicable human acceptance/closure gate completes → the CEO marks the spec `done` |

## Exceptions and Divergence

- **SDD exception:** bug fixes and chores (single concern, no new behavior) skip SDD and go straight to the CTO → Developer flow. Features never skip it.
- **Agent-artifact exception:** a change whose objective is an agent, skill, command, plugin, agent runtime/discovery/permission configuration, agent instruction, or agent-system documentation requires no SDD artifact, no central Issue, no Project item, no planning gate, and no new branch. It may be made on the currently checked-out branch and retains normal validation, permission, review, and external-mutation gates.
- **Divergence rule:** if implementation reveals §1 or §2 was wrong, stop and return the linked child to planning before updating the artifact and continuing. `spec.md` remains the source of approved feature intent; the central Issue remains the operational source of truth.
- **Legacy detection:** if the spec folder contains `plan.md` or `tasks.md`, it is the pre-unification format. Read all three files as the contract and do not convert it.

## Flow

1. **CEO** — captures the request, applies the decision filter, writes §1 at `.ai/specs/org-{feature}/spec.md` for company scope or `projects/{project}/.ai/specs/{scope-code}-{feature}/spec.md` for an ordinary project, and plans or links the central initiative/direct child before delegating to the CTO.
2. **CTO** — completes the canonical planning gate, investigates the codebase (`tch-cto-playbook` → *Investigation Methodology*), writes §2, §3, and §4, and delegates bounded task IDs.
3. **Developer** — implements only delegated task IDs, writes the executable tests of §3 first where feasible, states expected Red/Green intent, and reports agent-static evidence using the Human-in-the-Loop Validation Ladder (`V0`-`V3`). The Developer never runs project commands. For `V2`/`V3` the repository README supplies the exact commands and a human or CI supplies output. The Developer never mutates the central Issue. Features normally require human/CI-supplied `V3` evidence before merge approval, or an explicit human waiver at closure with residual risk recorded.
4. **CTO** — verifies fan-in, marks the §4 checkboxes, and requests the declared human decision. Only the canonical code/non-code closure gate may close the Issue; the CEO marks the spec done after that verified outcome.

## Repository and Branch Records

- `Arzov/arz-org` is company/ORG governance and has permanent `main` only.
- Planning artifacts and operator context for Arzov Work Issues/tasks use `main`.
- GitHub Issue/Project operations are not technically branch-bound and still require separate authorization.
- The central temporary branch is `{scope-code}/{central-issue-number}-{shortname}`, from and to `main`.
- Every linked central operational Issue is indexed after Issue creation in the non-canonical `Arzov Work` Project; that mandatory index never changes the Issue lifecycle.
- If a feature changes an artifact in a child/project repository → §2 records the paired central branch and the applicable child GitFlow branch (`feat`, `fix`, `chore`, `rel`, `hfx`, `backport`) under `.ai/skills/tch-cto-playbook/references/gitflow-guide.md`.
- For cross-repository code work the central branch is an Issue-scoped coordinator, and it carries exactly one empty coordination commit only when it otherwise has no central versioned artifact.
- At work start every planned branch is created and every PR opens as a draft.
- Child PRs are non-closing and never `work:final`.
- The central PR alone links child PR/SHA receipts and carries `work:final` plus the approved closing reference.
- The central PR is marked ready only after all participating child PRs merge to planned targets.
- The central PR closes through human-approved merge to central `main`.
- Release/hotfix reconciliation to child `dev` participates unless a human-recorded exception applies.
- After the verified closure receipt, merged branches are deleted per the gitflow guide's Cleanup rules.
- Central-only versioned work has only the central branch; Issue-only work records `no branch`; central-only non-code/planning work needs no central PR unless it has a versioned central artifact.
- A §4 task ID never supplies a branch name.
- Paired branches do not authorize submodule-pointer changes.

## Template — `spec.md`

````markdown
# Spec — {Feature Name}

Slug: `{scope-code}-{feature-slug}` · Date: YYYY-MM-DD
Central work: `{Arzov/arz-org#number or proposed—not created}`

| Section | Owner | Status | Gate to leave `draft` |
|---|---|---|---|
| §1 Spec | CEO | draft | Decision filter ≥2/3 recorded |
| §2 Plan | CTO | draft | §1 `approved` and §3 complete |
| §3 Tests | CTO | draft | Every AC in §1 covered by ≥1 row |
| §4 Tasks | CTO / Developer | draft | §2 `approved` |

## 1. Spec — WHAT & WHY (owner: CEO)

### Problem
{What user/business problem this solves, and for whom.}

### Decision Filter (≥2/3 required)
Entertain: ✅/❌ · Connect: ✅/❌ · Transcend: ✅/❌

### Requirements
- R1: ...

### Acceptance Criteria
- [ ] AC1: Given ..., when ..., then ...

### Out of Scope
- ...

## 2. Plan — HOW (owner: CTO)

### Approach
{Technical design summary — key decisions and why.}

### Affected Repos
| Repo | Central branch | Child branch | Changes |
|---|---|---|---|
| Arzov/arz-org | {scope-code}/{central-issue-number}-{shortname} | — | Central planning/context changes, when versioned work is needed |
| {code}-api | {scope-code}/{central-issue-number}-{shortname} | feat/{scope-code}-{central-issue-number}-{shortname} | ... |

### Domain Impact
{New/modified entities, endpoints (per API Routing Standards), schema changes.}

### Risks
- {risk} → {mitigation}

## 3. Tests — PROOF (owner: CTO)

Executable applicability: yes/no
Feature validation level: `V0`/`V1`/`V2`/`V3` — this value populates field 8 of the work-package envelope.

### Test Matrix
| ID | Covers | Type | Level | Test file |
|---|---|---|---|---|
| TT1 | AC1 | acceptance | V3 | `{exact path}` |
| TT2 | R2 | regression | V2 | `{exact path}` |

### Expected Outcome
| ID | Expected Red | Evidence source |
|---|---|---|
| TT1 | {failing assertion before implementation} | human/CI |

### Non-Executable Criteria
- {criterion} → {agent-static check that proves it}

### Human Commands (cited verbatim from the executable repository README)
```
{exact command}
```

## 4. Tasks — STEPS (author: CTO · executor: Developer)

### {code}-api
- [ ] T1 CREATE `app/{entity}/{UseCase}.kt` — ...
- [ ] T2 MODIFY `ui/{entity}/web/{Entity}Routes.kt` — add `POST /{entity}/{action-verb}`
- [ ] T3 CREATE tests TT1–TT2 (coverage ≥95%)

### {code}-app
- [ ] T4 CREATE `infra/{entity}/web/{Entity}WebRepository.kt` — 1:1 with T2
````

## Section Rules

**§3 Tests.** §3 is the per-feature instance of the company test contract. It never redefines the escalation ladder or the loop it instantiates.

| Concept | Canonical owner |
|---|---|
| `V0`-`V3` Human-in-the-Loop Validation Ladder | `.ai/skills/tch-cto-playbook/references/engineering-standards.md` |
| Test-First Human-in-the-Loop Red-Green-Refactor | `.ai/skills/tch-quality/references/quality-gates.md` |

- Every Acceptance Criterion in §1 is covered by at least one §3 row.
- `Type` is one of `acceptance`, `unit`, `regression`, `characterization`.
- If executable applicability is `no` → the Test Matrix is empty and every criterion appears under *Non-Executable Criteria* with its agent-static check.
- Commands are cited verbatim from the executable repository README; no agent invents a command.
- The agent authors the test and the expected Red/Green intent; a human runs the exact README commands and returns output.
- Without that output, `V2 unverified` and `V3 unverified` stand.
- Clean ≥95% line, branch, and function coverage is a gate only when fresh human/CI evidence exists.

**§4 Tasks.** Each task is one file (`CREATE`, `MODIFY`, or `DELETE`) with an exact path and a specific description; a vague task such as "refactor auth" is invalid. Checkboxes are implementation-plan evidence, not Issue lifecycle state, and only the CTO marks them.
