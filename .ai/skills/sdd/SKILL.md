---
name: sdd
description: "Specification-Driven Delivery for any Arzov department. Use when planning or executing an outcome through intent, delivery plan, evidence, and bounded work packages."
---
# Specification-Driven Delivery (SDD)

- Resolve `.ai/skills/work-management/references/work-management.md` → *Tracking Mode — Before Kickoff*. Issue, numbered spec, route and lifecycle requirements below apply to tracked work. Explicitly untracked tasks retain Intent → Delivery → Evidence → Packages in conversation or an authorized deliverable; never fabricate a number, reuse `org-000`, or create tracking merely because detail becomes durable.
Every operational task gets its central route before clarification and an approved specification before production execution. The Issue is minimum SDD; complex, cross-repository, durable, or high-risk work adds one `spec.md`.

```text
.ai/specs/org-{central-issue-number}-{feature-slug}/spec.md
.ai/projects/{project}/specs/{scope-code}-{central-issue-number}-{feature-slug}/spec.md
```

### Prefix and Number

| Part | Derived from | Rule |
|---|---|---|
| Prefix | Governed domain, not repository prefix | `org`: internal corporate organization/workflow/governance; `arz`: outward-facing Arzov development; `stg`: Streeling |
| Number | The central Issue | Always the GitHub-assigned number, never invented or renumbered |
| Root | Domain | All specs in `arz-org`: organization `.ai/specs/`; projects `.ai/projects/{project}/specs/` |

- Prefix follows the work, not the Issue's `Scope`. An `STG` Issue numbered `123` whose work changes skills produces `.ai/specs/org-123-{feature-slug}/spec.md`.
- One Issue may therefore own specifications under more than one prefix; every one of them carries that same number.
- Historical exception: organization records that predate the Issue-per-specification model use `org-000-{feature-slug}` and are never renumbered.
- Old `projects/{project}/specs/` and `projects/{project}/.ai/specs/` are not active roots; project skills use `.ai/projects/{project}/skills/`.
- Existing folders with separate `spec.md`, `plan.md`, and `tasks.md` remain legacy contracts; do not mechanically convert historical or active work.

## Issue and Spec Boundary

| Record | Owns |
|---|---|
| Central Issue | Objective · Tasks · timeline · open/closed state · Resolution |
| `spec.md` | Durable approved intent · delivery design · evidence contract · work packages |
| `Arzov Work` | `Status` · `Scope` · `Department` · `Priority` · `Target Date` |

## Sections

| Section | Owner | Content |
|---|---|---|
| §1 Intent — WHAT/WHY | CEO | Problem · decision filter · requirements · acceptance · exclusions |
| §2 Delivery Plan — HOW | CEO | Approach · dependencies · risks · artifacts · branch/external-action decision |
| §3 Evidence — PROOF | CEO | Criterion-to-evidence map · technical tests or non-technical review |
| §4 Work Packages — STEPS | CEO | DAG nodes · exact deliverables/paths · executor · envelope link |
| Fan-in | CEO | Scope/evidence reconciliation · human recommendation |
| Closure | Declared human + authorized operator | Acceptance decision · lifecycle/GitHub receipts |
## Gates
1. Task-start kickoff creates the Issue/workspace/routes before clarification.
2. CEO clarifies §1 and investigates current reality inside those routes.
3. §2 cannot be approved until §3 covers every acceptance criterion.
4. §4 derives from approved §1–§3 and contains only executable packages.
5. Implementation uses only approved package IDs and envelopes.
6. if implementation reveals a material contract error → stop and return the Issue/spec to Planning.
7. Declared-human closure and canonical receipts complete work; artifact checkboxes never close an Issue.

## Department Rules

| Work | §3 Evidence |
|---|---|
| Executable Technology behavior | CEO writes executable behavior tests before production implementation; external seams use mocks/fakes |
| Purely declarative Terraform/HCL, YAML/JSON manifests, declarative SQL, policy, configuration | No separate executable tests; static/schema/lint/render/format/validate/dry-run/plan review plus authorized provider evidence; embedded imperative code remains test-first |
| Documentation/configuration | Static review plus applicable parser/runtime validation |
| Growth research/draft | Sources · claim classification · artifact review · approval state |
| Publication/spend/outreach | Exact authorization plus provider receipt and observed outcome |
| Decision/operations | Decision record · stakeholder acceptance · resulting artifact or receipt |

- Do not manufacture executable tests for Markdown, policy, campaigns, copy-only changes, or non-executable artifacts.
- Technology production packages freeze CEO-owned test paths. A test-contract defect returns to CEO replanning.
- Any agent may run required commands when its envelope and runtime permit them. Reports name actual commands/results.

## Lightweight SDD

A bounded, low-risk item may use only Issue Objective and Tasks. Planning still resolves delivery/evidence before production work; durable detail uses `spec.md` or an approved artifact.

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
| §2 Delivery Plan | CEO | draft |
| §3 Evidence | CEO | draft |
| §4 Work Packages | CEO | draft |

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
- The CEO updates shared section/checklist state only after fan-in.
- `spec.md` status is supporting evidence; the central Issue remains canonical.
