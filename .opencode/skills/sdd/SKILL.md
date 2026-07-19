---
name: sdd
description: "Spec-Driven Development workflow for Arzov. Use when creating, planning, or implementing any feature. Defines the spec → plan → tasks lifecycle, ownership per role (CEO/CTO/Developer), and artifact templates."
---
# Spec-Driven Development (SDD) — Arzov

Every feature moves through three persistent artifacts **before code is written**.
They live in the workspace (features usually span multiple repos):

```
projects/{project}/specs/{feature-slug}/
├── spec.md      ← WHAT & WHY   (owner: CEO)
├── plan.md      ← HOW           (owner: CTO)
└── tasks.md     ← STEPS         (written by CTO, executed by Developer)
```

Feature slug: `{project-code}-{feature-slug}` (e.g., `stg-team-management`).

## Lifecycle & Gates

| Gate | Rule |
|---|---|
| spec → plan | CTO does not write `plan.md` until `spec.md` status is `approved` |
| plan → tasks | `tasks.md` is derived from an approved `plan.md` |
| tasks → code | Developer implements **only** what is listed in `tasks.md` |
| done | All tasks checked + CTO review passed → CEO marks spec `done` |

Status values (top of each file): `draft` → `approved` → `in-progress` → `done`.

**Scope exception:** bug fixes and chores (single concern, no new behavior) skip SDD and go straight to the CTO → Developer flow. Features never skip it.

**Divergence rule:** if implementation reveals the spec/plan was wrong, stop, update the artifact, then continue. The specs folder is the source of truth for the feature.

## Flow

1. **CEO** — captures the request, applies the decision filter, writes `spec.md`, delegates to CTO referencing the spec folder.
2. **CTO** — investigates the codebase (see `tch-cto-playbook` → *Investigation Methodology*), writes `plan.md` and `tasks.md`, delegates to Developer referencing the spec folder.
3. **Developer** — implements task by task, checks boxes as tasks are completed, reports back with evidence using the CTO Validation Ladder (`V0`-`V3`). Features normally require `V3` before merge/approval.
4. **CTO** — reviews (adversarial review when triggers apply), marks the feature done, reports to CEO.

## Templates

### spec.md

```markdown
# Spec — {Feature Name}

Slug: `{project-code}-{feature-slug}` · Status: draft · Date: YYYY-MM-DD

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

## Approach
{Technical design summary — key decisions and why.}

## Affected Repos
| Repo | Branch | Changes |
|---|---|---|
| {code}-api | feat/{project-code}-{central-issue-number}-{shortname} | ... |
| {code}-app | feat/{project-code}-{central-issue-number}-{shortname} | ... |

## Domain Impact
{New/modified entities, endpoints (per API Routing Standards), schema changes.}

## Risks
- {risk} → {mitigation}
```

### tasks.md

```markdown
# Tasks — {Feature Name}

Status: in-progress · Executor: Developer

## {code}-api
- [ ] T1 CREATE `app/{entity}/{UseCase}.kt` — ...
- [ ] T2 MODIFY `ui/{entity}/web/{Entity}Routes.kt` — add `POST /{entity}/{action-verb}`
- [ ] T3 CREATE tests for T1–T2 (coverage ≥95%)

## {code}-app
- [ ] T4 CREATE `infra/{entity}/web/{Entity}WebRepository.kt` — 1:1 with T2
- [ ] T5 ...
```

Task rules: each task = one file (CREATE / MODIFY / DELETE) with exact path and a specific description — never vague ("refactor auth").
