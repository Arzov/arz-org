---
name: sdd
description: "Specification-Driven Delivery for any Arzov department. Use when planning or executing an outcome through intent, delivery plan, evidence, and bounded work packages."
---
# Specification-Driven Delivery (SDD)

Every operational task has an approved specification before execution. The simple central Issue is the minimum SDD artifact; complex, cross-repository, durable, or high-risk work adds one persistent `spec.md`.

```text
.ai/specs/org-{feature-slug}/spec.md
projects/{project}/.ai/specs/{scope-code}-{feature-slug}/spec.md
```

- Company scope = `org`; ordinary projects = `arz` or `stg`.
- Company work never defaults to `arz`.
- Legacy `projects/{project}/specs/` is not a specification root.
- Existing folders with separate `spec.md`, `plan.md`, and `tasks.md` remain legacy contracts; do not mechanically convert historical or active work.

## Issue and Spec Boundary

| Record | Owns |
|---|---|
| Central Issue | Goal · lifecycle · owner · dependencies · acceptance · approvals · blockers · evidence · priority · Target Date |
| `spec.md` | Durable approved intent · delivery design · evidence contract · work packages |
| Project index | Portfolio metadata only |

## Sections

| Section | Owner | Content |
|---|---|---|
| §1 Intent — WHAT/WHY | CEO | Problem · decision filter · requirements · acceptance · exclusions |
| §2 Delivery Plan — HOW | Accountable leader | Approach · dependencies · risks · artifacts · branch/external-action decision |
| §3 Evidence — PROOF | Accountable leader | Criterion-to-evidence map · technical tests or non-technical review |
| §4 Work Packages — STEPS | Accountable leader | DAG nodes · exact deliverables/paths · executor · envelope link |
| Fan-in | Accountable leader | Scope/evidence reconciliation · human recommendation |
| Closure | Declared human + authorized operator | Acceptance decision · lifecycle/GitHub receipts |

## Gates

1. CEO approves §1 after clarification and decision-filter review.
2. Accountable leader investigates current reality before §2.
3. §2 cannot be approved until §3 covers every acceptance criterion.
4. §4 derives from approved §1–§3 and contains only executable packages.
5. Implementation uses only approved package IDs and envelopes.
6. if implementation reveals a material contract error → stop and return the Issue/spec to Planning.
7. Human review and canonical closure complete the work; an artifact checkbox never closes an Issue.

## Department Rules

| Work | §3 Evidence |
|---|---|
| Executable Technology behavior | CTO writes executable behavior tests before production implementation; external seams use mocks/fakes |
| Purely declarative Terraform/HCL, YAML/JSON manifests, declarative SQL, policy, configuration | No separate executable tests; static/schema/lint/render/format/validate/dry-run/plan review plus authorized provider evidence; embedded imperative code remains test-first |
| Documentation/configuration | Static review plus applicable parser/runtime validation |
| Growth research/draft | Sources · claim classification · artifact review · approval state |
| Publication/spend/outreach | Exact authorization plus provider receipt and observed outcome |
| Decision/operations | Decision record · stakeholder acceptance · resulting artifact or receipt |

- Do not manufacture executable tests for Markdown, policy, campaigns, copy-only changes, or non-executable artifacts.
- Technology production packages freeze CTO-owned test paths. A test-contract defect returns to CTO replanning.
- Any agent may run required commands when its envelope and runtime permit them. Reports name actual commands/results.

## Lightweight SDD

A bounded, low-risk work item may keep all four sections in the simple central Issue body. It never skips Planning; it only skips a separate `spec.md`.

Use a separate `spec.md` when any applies:

- new product behavior;
- multiple repositories or departments;
- architecture, security, privacy, data/schema, infrastructure, publication, or spend risk;
- a durable reusable design/evidence contract;
- more detail than a simple Issue can keep readable.

## Template — `spec.md`

````markdown
# Specification — {Outcome Name}

Slug: `{scope-code}-{slug}`
Central work: `{Arzov/arz-org#number}`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | draft |
| §2 Delivery Plan | {leader} | draft |
| §3 Evidence | {leader} | draft |
| §4 Work Packages | {leader} | draft |

## 1. Intent — WHAT/WHY

### Problem
{Problem, affected people, and why now.}

### Decision Filter
Entertain: yes/no · Connect: yes/no · Transcend: yes/no

### Requirements
- R1: ...

### Done When
- [ ] AC1: ...

### Not Included
- ...

## 2. Delivery Plan — HOW

### Approach
{Main approach and key decisions.}

### Artifacts and External Actions
| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| ... | ... | ... |

### Dependencies and Risks
| Dependency/risk | Mitigation or evidence |
|---|---|
| ... | ... |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1 | test/review/receipt | ... | V0/V1/V2/V3 |

### Technology Tests

Executable applicability: yes/no

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | acceptance/regression/characterization | ... | ... | ... |

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | ... | none | ... | complete 10-field package |
````

## Status

- Section status: `draft` → `approved` → `in-progress` → `done`.
- The accountable leader updates shared section/checklist state only after fan-in.
- `spec.md` status is supporting evidence; the central Issue remains canonical.
