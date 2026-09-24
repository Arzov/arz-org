> **Completed record — relocated and renamed 2026-08-06.** Canonical location: `.ai/specs/org-000-agentic-ops/plan.md`. Prior locations: `.ai/specs/history/arz-agentic-ops/plan.md` (2026-07-19) and `projects/arzov/specs/arz-agentic-ops/plan.md` (original). The `history/` subfolder and the `arz-` slug were superseded 2026-08-06 by user-approved option A: completed records live flat under `.ai/specs/org-{feature}/`; the `arz-`→`org-` rename corrects the scope (company work never defaults to ARZ). Renumbered 2026-09-23 under the `org-000` historical exception; prior canonical location `.ai/specs/org-agentic-ops/plan.md`. Body below preserved unchanged except for this banner.

# Plan — Agentic Operations (`agent-layer-only-loc-dev-prd`)

Status: approved · Owner: CTO · Base validation: V3 · Environment correction: V1 · Date: 2026-07-18

## TL;DR

Keep the completed OpenCode agent-layer slice intact and apply only the approved terminology correction across active agent policy and supporting workspace documentation. The canonical model is exactly LOC, DEV, and PRD: LOC is local execution only and is never provisioned, deployed, or managed by CI/infrastructure; only DEV and PRD exist in CI/infrastructure; development prereleases target DEV, while release candidates and final releases target PRD.

## Alignment with Mission and Vision

The slice strengthens connection through durable central work context and enables scalable execution through controlled parallel specialists. It is reversible, local-first, and intentionally avoids product, GitHub, deployment, and external-state mutations.

## Findings

- The approved spec is revision `agent-layer-only-loc-dev-prd` and explicitly limits this continuation to agent-layer/config/supporting documentation plus CTO-owned plan/tasks.
- The worktree was already dirty before this execution. It included pre-existing changes under allowed agent-layer paths plus pre-existing untracked `.github/**` and `apps/canvas/**` artifacts. Those out-of-scope paths are preserved and excluded from every work package; their presence is not evidence that this slice created or approved them.
- Protected repositories were clean at the execution baseline: `stg-app` at `6afa90b0495a6845417944ac1f05bd76d5345b21`, `stg-api` at `00b1105b445eb5db6b186fc544d8d326895a13ef`, `stg-infra` at `d5a1028ebfc9c9f43d2b7178057bcf49f63ac091`, and `arz-credentials` at `75940cea397c16c60f02de84201616a1fa98d5c9`.
- The completed slice consistently maps development prereleases to DEV and release candidates/final releases to PRD, but several active references incorrectly call DEV and PRD the complete environment model or omit LOC.
- `projects/streeling/README.md` incorrectly describes LOC as Terraform-managed infrastructure even though LOC must remain local execution only.
- The published OpenCode schema fetched from `https://opencode.ai/config.json` on 2026-07-18 confirms `default_agent`, `subagent_depth`, `instructions`, `skills.paths`, ordered permission maps, and agent modes used by this design. The installed OpenCode 1.18.1 predates `subagent_depth` support and rejects the published field; OpenCode 1.18.3 resolves the final config and discovery successfully. Restart must therefore use 1.18.3 or newer.

## Approach

1. Freeze this revised plan and its atomized correction task list before implementation.
2. Use one root `opencode.json` with the published schema, `org-ceo` as the primary default, depth two for CEO → leader → leaf execution, explicit approved project-skill paths, disabled sharing, and deny-first secret/artifact boundaries.
3. Keep exactly three leaders (`org-ceo`, `tch-cto`, `grw-cgo`) and two non-delegating leaves (`tch-developer`, `grw-social-acquisition`). Leaders fan out path-disjoint ready nodes through complete work-package envelopes; leaves cannot mutate Git/GitHub history or external state.
4. Keep stable company behavior in global playbooks/references, Arzov-specific context under `projects/arzov/.opencode/skills/arz-*`, and generated candidates under a non-discoverable quarantine without `SKILL.md`.
5. Make the central Issue taxonomy/hierarchy, future GitFlow Actions/ruleset behavior, future local Canvas security model, and LOC/DEV/PRD model durable agent policies only. Do not create or alter operational artifacts.
6. Apply the environment correction as one serialized Developer package because terminology spans shared active references; keep CTO-owned plan/tasks and fan-in separate.
7. Validate the correction at V1 through comprehensive targeted terminology searches, diff review, and before/after protected-path/submodule evidence. Do not repeat the unchanged completed slice's V3 runtime/tests.

## Affected Repository

| Repository | Branch/Git policy | Allowed changes |
|---|---|---|
| `Arzov/arz-workspace` | Existing `main` worktree only; no branch, stage, commit, push, tag, PR, merge, release, or deploy operation. | Active `.opencode/**` policy, root/supporting Markdown, `projects/arzov/.opencode/**`, `projects/arzov/README.md`, `projects/streeling/README.md`, and this plan/tasks pair. |

The following remain strictly read-only: `projects/streeling/stg-app/**`, `projects/streeling/stg-api/**`, `projects/streeling/stg-infra/**`, `projects/arzov/arz-credentials/**`, `.github/**`, and `apps/canvas/**`.

## Frozen Contracts

### Runtime and leadership

- Exactly three leaders: CEO, CTO, CGO. No Design, Finance, Legal, or Strategy leader.
- Only `tch-developer` and `grw-social-acquisition` are initial leaves.
- Root depth is two; leaf `task` permission is denied.
- Every delegation declares repository, allowed/forbidden writes, dependencies, frozen contracts, acceptance criteria, validation level, evidence, and external-mutation boundary.

### Central work policy

- All future operational Issues live in `Arzov/arz-workspace`; no GitHub Project is used.
- Initiatives may have one level of executable child Issues only.
- Visible IDs derive from uppercase project code plus central Issue number; branches use the lowercase token.
- Executing-repository PRs reference the central child; only the final completing PR may close it.
- Taxonomy, forms, labels, Issues, and automation are documented future behavior only in this slice.

### Future GitFlow and environments

- Permanent branches: `main`, `dev`; temporary prefixes: `feat`, `fix`, `chore`, `rel`, `hfx`, `backport`.
- Starts create branches only; no automatic merge. Reconciliation is idempotent and opens at most one backport PR. Cleanup protects `main` and `dev` and accepts only approved ephemeral branches.
- Future Actions remain separate from repository deployment.
- Exactly three environments exist: LOC, DEV, and PRD.
- LOC is local execution only and must never be provisioned, deployed, or managed by CI/infrastructure.
- Only DEV and PRD exist in CI/infrastructure: `-dev.N` → DEV; `-rc.N` and final releases → PRD.

### Future local Canvas

- Future implementation location is `apps/canvas/`, but no file there is created or changed now.
- Canvas is loopback-only, read-only GitHub → local state, token-safe, telemetry-free, deployment-free, and remote-database-free.
- A local token-free snapshot may support startup/manual refresh with visible stale/offline state; malformed Issues are isolated.

## Dependency Graph and Delegation

| Node | Owner | Depends on | Writable surface | Parallel-safe with |
|---|---|---|---|---|
| P0 Plan/tasks | CTO | Approved spec | `plan.md`, `tasks.md` | — |
| P1 Agent definitions | Developer A | P0 | `.opencode/agents/*.md` | P2–P4 |
| P2 Growth playbooks | Developer B | P0 | Growth skill folders | P1, P3, P4 |
| P3 Technology quality/commit | Developer C | P0 | commit/quality skills and developer playbook | P1, P2, P4 |
| P4 Project-skill lifecycle | Developer D | P0 | candidate script/tests, Arzov project skill/quarantine docs, `docs/SKILLS.md` | P1–P3 |
| P5 Runtime and policy integration | CTO | P0; frozen contracts | root config, shared/CEO/CTO standards, operations docs, README/AGENTS | P1–P4 only on disjoint files |
| P6 Fan-in and V3 | CTO | P1–P5 | `tasks.md` plus corrective files if needed | — |
| P7 Environment correction plan/tasks | CTO | Approved revised spec; completed P6 | `plan.md`, `tasks.md` | — |
| P8 Environment terminology correction | Developer | P7 | Exact active policy/supporting files listed in `tasks.md` | serialized package |
| P9 Correction fan-in and V1 | CTO | P8 | `tasks.md` only if evidence passes | — |

## Risks and Mitigations

- **HIGH — pre-existing forbidden artifacts could be mistaken for this slice's work.** Mitigation: baseline them before delegation, forbid all writes, compare path status/diffs and submodule pointers after validation, and report them as pre-existing/unmodified rather than acceptance evidence.
- **HIGH — permissive agent shells could mutate Git or external systems.** Mitigation: leaf `task` denial, explicit Bash/GitHub mutation denials, complete envelopes, and resolved-permission inspection.
- **MEDIUM — documentation could accidentally activate future GitHub/Canvas work.** Mitigation: label every operational contract as future-only and remove links/claims that make `.github` or `apps/canvas` artifacts authoritative in this slice.
- **MEDIUM — OpenCode config/frontmatter drift.** Mitigation: use the fetched published schema and OpenCode 1.18.3 config/agent/skill discovery rather than inferred shapes; document the installed 1.18.1 incompatibility instead of weakening required delegation depth.
- **MEDIUM — parallel writers could overwrite prior user changes.** Mitigation: path-disjoint packages, no shared checklist edits by leaves, preserve unrelated changes, and CTO fan-in review.
- **MEDIUM — protected operational artifacts contain a separately scoped stale environment mapping.** Mitigation: do not touch or treat those artifacts as active agent-layer authority; prove they and all submodule pointers are unchanged, and leave their correction to an authorized repository/CI slice.

## Adversarial Assessment

**Assessment:** ⚠️ Bounded but sensitive.

The design is safe only if out-of-scope dirty paths are treated as immutable, future operational behavior is not represented as already deployed, and permission ordering is verified in the resolved runtime. Proceed with no Git/external mutations and block acceptance on any protected-path delta.

**Correction assessment:** ✅ Safe. The final correction is documentation/policy-only, every implementation write matches an atomized P8 path, targeted terminology review passes, and protected-path diffs/submodule pointers match the captured baseline. The known stale mapping under the forbidden operational surface remains separately scoped and is not active agent-layer authority.

## Success Metrics

- OpenCode 1.18.3 or newer resolves a schema-valid config and discovers exactly the intended custom agents and active skills after restart, while candidate folders remain undiscoverable.
- Exactly three leaders and two leaves satisfy delegation and permission contracts.
- Active agent/runtime and supporting documentation consistently declares exactly LOC, DEV, and PRD, with LOC local-only and only DEV/PRD managed by CI/infrastructure.
- Development prereleases map to DEV; release candidates and final releases map to PRD; no additional environment is introduced in the allowed active surface.
- Central Issues, future GitFlow Actions/rulesets, and future Canvas are fully specified as policy with no implementation action in their forbidden paths.
- Candidate-generation executable behavior passes clean V3 tests/coverage at ≥95% lines, branches, and functions.
- Protected product paths, Git state, submodule pointers, `.github/**`, and `apps/canvas/**` have no execution-attributable delta.
