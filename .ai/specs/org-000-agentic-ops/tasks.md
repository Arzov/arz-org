> **Completed record — relocated and renamed 2026-08-06.** Canonical location: `.ai/specs/org-000-agentic-ops/tasks.md`. Prior locations: `.ai/specs/history/arz-agentic-ops/tasks.md` (2026-07-19) and `projects/arzov/specs/arz-agentic-ops/tasks.md` (original). The `history/` subfolder and the `arz-` slug were superseded 2026-08-06 by user-approved option A: completed records live flat under `.ai/specs/org-{feature}/`; the `arz-`→`org-` rename corrects the scope (company work never defaults to ARZ). Renumbered 2026-09-23 under the `org-000` historical exception; prior canonical location `.ai/specs/org-agentic-ops/tasks.md`. Body below preserved unchanged except for this banner.

# Tasks — Agentic Operations (`agent-layer-only-loc-dev-prd`)

Status: done · Executor: CTO-coordinated Developer · Base validation: V3 · Environment correction: V1

The CTO owns this checklist. Leaf agents must not edit it. Each task changes one exact file and remains inside the approved agent-layer surface.

## P0 — CTO Planning

- [x] T1 REPLACE `projects/arzov/specs/arz-agentic-ops/plan.md` — derive the agent-layer-only architecture, frozen contracts, dependency graph, protected-path baseline, and V3 strategy from the approved revised spec.
- [x] T2 REPLACE `projects/arzov/specs/arz-agentic-ops/tasks.md` — remove product, `.github`, external-state, and Canvas-code tasks; atomize only the approved agent-layer slice.

## P1 — Thin Agent Definitions (Developer A)

- [x] T3 MODIFY `.opencode/agents/org-ceo.md` — keep a thin primary CEO, allow only CTO/CGO delegation, and load central work/delegation policy.
- [x] T4 MODIFY `.opencode/agents/tch-cto.md` — keep a thin Technology leader, allow only Developer delegation, and require path-disjoint fan-out/fan-in.
- [x] T5 MODIFY `.opencode/agents/tch-developer.md` — enforce non-delegation and deny Git/GitHub/external mutation while preserving bounded implementation capability.
- [x] T6 MODIFY `.opencode/agents/grw-cgo.md` — keep the only Growth leader and allow only Social Acquisition delegation through complete envelopes.
- [x] T7 MODIFY `.opencode/agents/grw-social-acquisition.md` — enforce a non-delegating, non-publishing, non-spending, non-outreach Growth leaf.

## P2 — Growth Skills (Developer B)

- [x] T8 MODIFY `.opencode/skills/grw-cgo-playbook/SKILL.md` — define strategy, audience, channels, experiments, prioritization, metrics, central Issue policy, fan-out/fan-in, and approval gates.
- [x] T9 MODIFY `.opencode/skills/grw-social-acquisition-playbook/SKILL.md` — define listening, segment research, pillars, daily calendars, drafts, funnels, UTM proposals, evidence, and strict non-execution boundaries.

## P3 — Technology Quality and Commit Skills (Developer C)

- [x] T10 MODIFY `.opencode/skills/commit/SKILL.md` — keep the single narrow commit trigger, detailed Conventional Commit format, truthful evidence, atomicity checks, and authorization boundaries.
- [x] T11 MODIFY `.opencode/skills/tch-quality/SKILL.md` — consolidate the executable-behavior TDD and V2/V3 quality trigger without applying TDD mechanically to documents or Growth content.
- [x] T12 MODIFY `.opencode/skills/tch-quality/references/quality-gates.md` — define Red/Green/Refactor, acceptance/characterization tests, clean ≥95% coverage, exclusions, lint/warnings, duplication, dead code, English, and truthful evidence.
- [x] T13 MODIFY `.opencode/skills/tch-developer-playbook/SKILL.md` — align the Technology leaf with the quality skill, complete envelopes, shared-checklist ownership, and Git/external mutation boundaries.

## P4 — Project-Skill Lifecycle (Developer D)

- [x] T14 MODIFY `.opencode/scripts/skill-candidate.mjs` — generate only quarantined contextual-skill proposals from structured evidence across at least three independent work items; never create `SKILL.md` or auto-promote.
- [x] T15 MODIFY `.opencode/scripts/skill-candidate.test.mjs` — cover classification, independent evidence, naming, quarantine, path safety, permission metadata, CLI behavior, and non-discovery.
- [x] T16 MODIFY `projects/arzov/.opencode/skills/arz-operations/SKILL.md` — provide stable Arzov project context for agentic operations, central Issues, future GitFlow, and future local Canvas without weakening company policy.
- [x] T17 MODIFY `projects/arzov/.opencode/skill-candidates/README.md` — define non-discoverable quarantine and manual owner/security/PR/CI promotion.
- [x] T18 MODIFY `docs/SKILLS.md` — document active global/project discovery, candidate quarantine, project-code prefixes, lifecycle, and agent mappings.

## P5 — CTO Runtime and Policy Integration

- [x] T19 MODIFY `opencode.json` — validate against the published schema; set the default leader, instructions, explicit project skill path, depth, disabled sharing, and ordered least-privilege secret/artifact permissions.
- [x] T20 MODIFY `.opencode/skills/core/references/standards.md` — keep canonical English terminology, exactly three leaders, delegation reference, central work reference, and the then-approved environment wording.
- [x] T21 MODIFY `.opencode/skills/core/references/delegation-contract.md` — require dependency graphs, full envelopes, path-disjoint parallelism, leaf Git/external mutation prohibition, and truthful fan-in evidence.
- [x] T22 CREATE `.opencode/skills/core/references/work-tracking.md` — define the intended central Issue taxonomy, hierarchy, ownership, visible IDs, PR linkage, and future Issue Forms/labels without changing GitHub.
- [x] T23 MODIFY `.opencode/skills/org-ceo-playbook/SKILL.md` — route only to CTO/CGO, load central work policy, and keep specs as decisions rather than duplicated execution state.
- [x] T24 MODIFY `.opencode/skills/tch-cto-playbook/SKILL.md` — load the corrected GitFlow/work policy, enforce complete Developer envelopes, and preserve approved tag intent.
- [x] T25 MODIFY `.opencode/skills/tch-cto-playbook/references/engineering-standards.md` — make the agent reference, not `.github`, authoritative for the future GitFlow contract and preserve quality/validation gates.
- [x] T26 MODIFY `.opencode/skills/tch-cto-playbook/references/gitflow-guide.md` — define complete grammar/matrix/start/reconcile/cleanup/concurrency/ruleset policy for future Actions and map development to DEV plus RC/final to PRD.
- [x] T27 MODIFY `README.md` — describe the reproducible runtime, exact leadership graph, durable work, environment terminology, and future-only Canvas/GitFlow boundaries.
- [x] T28 MODIFY `docs/AGENTS.md` — document resolved role ownership, permissions, dependency-graph envelopes, fan-in, and future operational behavior.
- [x] T29 MODIFY `docs/operations/work-tracking.md` — present central Issues/taxonomy/forms as intended policy only and point to the canonical agent reference.
- [x] T30 MODIFY `docs/operations/gitflow.md` — present future Actions/ruleset behavior only, document read-only `stg-app` defects, and preserve the then-approved tag mapping.
- [x] T31 MODIFY `docs/operations/rulesets.md` — document future defense-in-depth requirements and administrator follow-up without creating/changing rulesets, labels, secrets, or workflows.
- [x] T32 CREATE `docs/operations/canvas.md` — document the future loopback-only, read-only, token-safe Canvas contract with snapshot/offline/malformed-item behavior and no code/deployment.
- [x] T33 MODIFY `docs/operations/legacy-config-removal.md` — list legacy/dead agent-layer disposition for this revision, evidence, impact, and rollback without touching files outside the approved surface.
- [x] T34 MODIFY `.opencode/skills/sdd/SKILL.md` — replace the legacy feature-branch template with the canonical central-Issue `feat/*` grammar.
- [x] T35 MODIFY `.opencode/skills/core/SKILL.md` — index the canonical standards, delegation, and central-work references without presenting `core` as an executable workflow skill.

## P6 — CTO Fan-In and V3

- [x] T36 REVIEW all returned files — verify package scopes, frozen contracts, no overwritten unrelated changes, no duplicate policy source, and English-only active operational text.
- [x] T37 VALIDATE OpenCode config — resolve `opencode.json` with a schema-compatible OpenCode release against the fetched published schema and verify default agent, depth, instructions, skill path, and ordered permissions.
- [x] T38 VALIDATE agent/frontmatter discovery — list/debug all five custom agents, prove exactly three leaders/two leaves, selective leader delegation, and leaf `task` denial plus Git/GitHub mutation denial.
- [x] T39 VALIDATE skill/frontmatter discovery — list active global/project skills, verify expected names/folder alignment, and prove candidate directories are absent from discovery.
- [x] T40 VALIDATE candidate behavior — run clean Node tests and coverage for `.opencode/scripts/skill-candidate.mjs` with ≥95% lines, branches, and functions.
- [x] T41 VALIDATE policy terminology — verify the completed slice's then-approved terminology and leadership model.
- [x] T42 PROVE scope preservation — compare before/after HEAD, status, diffs, and submodule pointers for all four protected repositories; compare root status for `.github/**` and `apps/canvas/**`; report pre-existing changes separately.
- [x] T43 ADVERSARIALLY REVIEW acceptance — assess permission bypasses, accidental operational claims, forbidden-path deltas, candidate discovery, future GitFlow idempotency/cleanup, Canvas token safety, and remaining blockers.
- [x] T44 UPDATE `projects/arzov/specs/arz-agentic-ops/tasks.md` — mark only CTO-verified tasks complete and retain blockers with truthful evidence.

## Validation Note

OpenCode 1.18.3 resolved the published-schema config and discovered the final agent/skill set. The machine's pre-existing global OpenCode 1.18.1 binary rejects the required `subagent_depth` field; use 1.18.3 or newer and restart. No GitHub, Git history, product-repository, submodule-pointer, Canvas, release, or deployment mutation was performed.

## P7 — CTO Environment-Correction Planning

- [x] T45 MODIFY `projects/arzov/specs/arz-agentic-ops/plan.md` — derive the LOC/DEV/PRD correction, serialized write strategy, V1 evidence, and protected-path boundary from revision `agent-layer-only-loc-dev-prd`.
- [x] T46 MODIFY `projects/arzov/specs/arz-agentic-ops/tasks.md` — add one-file correction tasks and correction-specific V1 fan-in without reopening unchanged completed-slice work.

## P8 — Environment Terminology Correction (Developer)

- [x] T47 MODIFY `.opencode/skills/core/references/standards.md` — declare exactly LOC, DEV, and PRD; make LOC local execution only; reserve CI/infrastructure management for DEV/PRD; preserve DEV prerelease and PRD RC/final mappings.
- [x] T48 MODIFY `.opencode/skills/org-ceo-playbook/SKILL.md` — make the project README template list LOC, DEV, and PRD consistently without implying LOC deployment or infrastructure management.
- [x] T49 MODIFY `.opencode/skills/tch-cto-playbook/SKILL.md` — make the canonical three-environment model and the DEV/PRD-only CI tag mapping explicit.
- [x] T50 MODIFY `.opencode/skills/tch-cto-playbook/references/engineering-standards.md` — state that LOC is local-only and only DEV/PRD are managed by CI/infrastructure while preserving exact tag intent.
- [x] T51 MODIFY `.opencode/skills/tch-cto-playbook/references/gitflow-guide.md` — replace two-environment/no-third claims with the exact LOC/DEV/PRD model and reframe the read-only `stg-app` finding around exact tag validation.
- [x] T52 MODIFY `projects/arzov/.opencode/skills/arz-operations/SKILL.md` — align active project context with LOC local-only and DEV/PRD CI/infrastructure ownership.
- [x] T53 MODIFY `README.md` — define all three environments and the local-only versus CI/infrastructure boundary under canonical terminology.
- [x] T54 MODIFY `docs/AGENTS.md` — correct the active runtime operations boundary to LOC/DEV/PRD.
- [x] T55 MODIFY `docs/operations/gitflow.md` — document all three environments, exact DEV/PRD tag mappings, and the local-only LOC exclusion from future workflows/infrastructure.
- [x] T56 MODIFY `projects/arzov/README.md` — normalize the existing environment names to canonical uppercase LOC, DEV, and PRD.
- [x] T57 MODIFY `projects/streeling/README.md` — remove the claim that Terraform manages LOC and normalize the three environment names while leaving every Streeling submodule untouched.

## P9 — CTO Correction Fan-In and V1

- [x] T58 VALIDATE terminology — comprehensively search the allowed active agent/runtime/supporting-documentation surface for two-environment claims, omitted LOC boundaries, retired environment names, and incorrect RC/final mappings.
- [x] T59 REVIEW correction diff — verify every changed content file is listed in P7/P8, preserves unrelated completed-slice work, and changes documentation/policy only.
- [x] T60 PROVE protected scope — compare protected-path diffs and all submodule pointers with the captured baseline; report pre-existing forbidden artifacts separately and do not modify them.
- [x] T61 MODIFY `projects/arzov/specs/arz-agentic-ops/tasks.md` — mark P8/P9 complete only after the CTO verifies V1 evidence and no protected-path delta.

## Environment-Correction Validation Note

V1 targeted static validation passed. The Developer's exact-file scanner found zero active allowed-surface two-environment/no-third claims, retired environment names, non-canonical environment casing, incorrect prerelease/RC/final mappings, or LOC-as-Terraform wording. CTO targeted searches independently found no retired/two-environment claims under active `.opencode/**`, `docs/**`, or `projects/arzov/.opencode/**`; positive reads confirmed the LOC/DEV/PRD boundary and tag mapping. `git diff --check` passed. No build, test, coverage, Gradle, OpenCode discovery, or schema command was run because no executable or runtime-schema behavior changed.

The protected-path diff was empty. Final submodule pointers match the baseline exactly: `arz-credentials` `75940cea397c16c60f02de84201616a1fa98d5c9`, `stg-api` `00b1105b445eb5db6b186fc544d8d326895a13ef`, `stg-app` `6afa90b0495a6845417944ac1f05bd76d5345b21`, and `stg-infra` `d5a1028ebfc9c9f43d2b7178057bcf49f63ac091`. Root `.github/**` and `apps/canvas/**` retain their pre-existing untracked status and were excluded from all writes. No Git/GitHub, external-state, release, deployment, infrastructure, or submodule mutation occurred.
