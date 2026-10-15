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
| Governance alignment | Active-reference search, diff and link review | V1 passed; CEO implementation, worker review |
| Project options | Field readback with original IDs retained | Six options verified by CEO |
| Existing assignments | Before/after item-ID and Department comparison | All 135 pairs identical |
| Delivery | Open PR to `dev`; no merge or closure | PR #265; human closure pending |

## 4. Work Packages

| Package | Executor | Depends on | Writes / output |
|---|---|---|---|
| K1 | CEO | None | Central kickoff and route |
| R1 | Worker | K1 | Read-only active-reference audit |
| I1 | CEO | R1 | Canonical and runtime-reference edits |
| P1 | CEO | K1 | Serialized Project Department update |
| F1 | CEO | I1, P1 | Static/provider evidence and PR fan-in |

Parallelism: read-only reference audit may overlap CEO provider inspection; shared Git and Project mutations remain serialized.

## Fan-In — 2026-10-14

| Artifact | Change | Validation |
|---|---|---|
| `.ai/skills/core/references/standards.md` | Canonical six-department table; separate Project codes and folder segments | V1 |
| `AGENTS.md`, `README.md`, `.ai/skills/org-ceo-playbook/SKILL.md` | Replace stale catalog copies with canonical links; classification-not-agent boundary retained | V1 |
| `.ai/skills/core/references/work-tracking.md`, `.ai/skills/work-management/references/work-management.md`, `.ai/skills/github-operations/SKILL.md` | Align accepted Project values | V1 |
| `.ai/projects/{arzov,streeling}/README.md` | Link department owner | V1 |
| `.ai/skills/core/references/google-drive.md` | Document new lowercase segments; no Drive operation; original authorization gates retained | V1 |
| `Arzov Work` Project #6 | Extend existing Department field in place | Provider readback |

### Provider Receipt

Project: `PVT_kwDOA8SQBs4BdzJG` · Department field: `PVTSSF_lADOA8SQBs4BdzJGzhYSEB4`.

| Option | ID | Description |
|---|---|---|
| `TCH` | `fb5694fc` | Empty, unchanged |
| `GRW` | `c30373fb` | Empty, unchanged |
| `DSN` | `c75d3f99` | Design |
| `LGL` | `09db06b5` | Legal |
| `FIN` | `588227b6` | Finance |
| `STR` | `adfbf866` | Strategy |

All colors `GRAY`; original names, IDs, colors and descriptions preserved. CEO executed `gh api graphql` with `updateProjectV2Field`, passing both existing option IDs plus four new options; subsequent field query returned the six rows above. Before/after item snapshots, captured in shell memory with the following command, compared equal with `test "$before" = "$after"`; observed item count 135:

```sh
gh project item-list 6 --owner Arzov --limit 1000 --format json --jq '[.items[] | {id, department: (.department // null)}] | sort_by(.id)'
```

### Static Evidence and Limits

- CEO: `git diff --check`, `git diff --stat`, `git diff`, active-reference `git grep`; no whitespace errors or stale two-option active catalogs found.
- Worker: read-only initial audit and subsequent diff review; eight replacement links resolve to existing files/headings; historical records, agent definitions and runtime permissions unchanged.
- Conservation: 14 prior logical catalog/layout sites mapped to 14 replacements; four authorized department memberships added. No unrelated rule removed. Additive amendment requested by the human, not a successful compaction pass; strict line/word shrink not achieved.
- Native worker counts before → after (lines/words): standards `114/1445 → 118/1493`; GitHub operations `250/2520 → 250/2524`; Drive `112/1183 → 112/1183`; work tracking `61/852 → 61/852`; playbook `70/688 → 70/683`; work management `231/2344 → 231/2343`; AGENTS `63/660 → 63/655`; root README `100/1300 → 100/1298`; Arzov README `35/247 → 35/245`; Streeling README `71/744 → 71/742`.
- Declarative Markdown only; separate executable tests/builds not applicable. V2 unverified. V3 unverified.
- Client reload/discovery not tested; after merge/update, reload affected clients to pick up changed guidance. OpenCode requires quit/restart.
- Merge, Issue closure, Drive mutation, publication, deployment, spend and outreach: NOT PERFORMED.
