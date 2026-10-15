# Specification — Expand Departments

Central work: `Arzov/arz-org#264` · accountable: CEO · approver: requesting human.

## 1. Intent

| Concern | Contract |
|---|---|
| Goal | Add Design `DSN`, Legal `LGL`, Finance `FIN`, Strategy `STR`; retain Technology `TCH` and Growth `GRW` |
| Authorization | Explicit user request; bounded additive governance and Project update |
| Decision filter | Assumption-based: Connect through shared ownership vocabulary; Transcend through durable operational classification; Entertain not directly applicable |
| Acceptance | Six departments in canonical catalog, active references, and Project `Department`; original option IDs and existing assignments preserved |
| Exclusions | No new agents, skills, permissions, existing Issue reclassification, Drive mutation, merge, or closure |

## 2. Delivery Plan

1. Create central Issue, Project metadata, isolated route and immediate PR.
2. Audit active governance and runtime references; preserve historical specs.
3. Extend the canonical catalog and synchronize active references.
4. Add Project options while retaining existing IDs, names, colors and descriptions; verify existing assignments.
5. Static review, provider readback, PR evidence; await human closure.

| Concern | Boundary |
|---|---|
| Route | `chore/org-264-expand-departments` → `dev`; central completing PR only |
| Dependencies | None; authenticated GitHub Project access verified |
| Risk | Field update API may replace omitted options; submit existing IDs and verify assignment preservation |
| Validation | Declarative Markdown only; static diff/reference review and GitHub receipts, no separate executable tests |

## 3. Evidence

| Criterion | Required evidence | State |
|---|---|---|
| Governance alignment | Active-reference search and diff review | Pending |
| Project options | Field readback with original IDs retained | Pending |
| Existing assignments | Before/after item-ID and Department comparison | Pending |
| Delivery | Open PR to `dev`; no merge or closure | Pending |

## 4. Work Packages

| Package | Executor | Depends on | Writes / output |
|---|---|---|---|
| K1 | CEO | None | Central kickoff and route |
| R1 | Worker | K1 | Read-only active-reference audit |
| I1 | CEO | R1 | Canonical and runtime-reference edits |
| P1 | CEO | K1 | Serialized Project Department update |
| F1 | CEO | I1, P1 | Static/provider evidence and PR fan-in |

Parallelism: read-only reference audit may overlap CEO provider inspection; shared Git and Project mutations remain serialized.
