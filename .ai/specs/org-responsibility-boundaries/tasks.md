# Tasks — Company and Project Responsibility Boundaries

Status: done · Executor: CTO direct recovery and `SPEC-ROOTS-4`; no delegation

Work items: `BOUNDARY-MIGRATION-2-RECOVERY`, `SPEC-ROOTS-4` · Validation: FAST V1 · External mutation: none

The CTO reconciled this checklist from the recovered worktree and direct validation evidence. No package was delegated in recovery.

## N1 — Runtime, Agents, and Global SDD

- [x] T01 MODIFY `opencode.json` — remove privileged ARZ skill discovery while preserving schema/runtime/protection contracts.
- [x] T02 MODIFY `.opencode/agents/org-ceo.md` — allow canonical root company specs and ordinary project specs; keep protected-path denies.
- [x] T03 MODIFY `.opencode/agents/tch-cto.md` — migrate portfolio and narrow Issue/field permission wording from Project identity to Scope identity.
- [x] T04 MODIFY `.opencode/agents/grw-cgo.md` — use the target Scope portfolio contract without changing delegation or mutation boundaries.
- [x] T05 MODIFY `.opencode/agents/tch-developer.md` — use the target Scope portfolio contract/evidence terminology without broadening permissions.
- [x] T06 MODIFY `.opencode/agents/grw-social-acquisition.md` — use scope identity and preserve evidence-only restrictions.
- [x] T07 MODIFY `.opencode/skills/sdd/SKILL.md` — route company `org-*` specs to root and ordinary project specs to peer project folders.
- [x] T08 MODIFY `.opencode/skills/org-ceo-playbook/SKILL.md` — define CEO ownership/routing for root company and ordinary project specs.
- [x] T09 MODIFY `.opencode/skills/core/references/standards.md` — define company scope identity and distinguish scope codes from department codes.
- [x] T10 MODIFY `.opencode/skills/core/references/work-tracking.md` — make Scope identity and portfolio metadata canonical terminology.
- [x] T11 MODIFY `.opencode/skills/work-management/references/work-management.md` — use scope planning/branch identity and Scope portfolio columns; remove active Shared Sheet/Drive guidance.
- [x] T12 MODIFY `.opencode/skills/tch-cto-playbook/references/engineering-standards.md` — define visible/branch IDs from scope code.
- [x] T13 MODIFY `.opencode/skills/tch-cto-playbook/references/gitflow-guide.md` — preserve grammar with scope-code semantics.
- [x] T14 MODIFY `.opencode/skills/tch-cto-playbook/SKILL.md` — align Technology work/repository terminology with scope without changing architecture policy.
- [x] T15 MODIFY `.opencode/skills/grw-cgo-playbook/SKILL.md` — remove active Shared Sheet/Drive guidance and use scope identity.
- [x] T16 MODIFY `.opencode/skills/grw-social-acquisition-playbook/SKILL.md` — migrate UTM/branch identity to scope code and remove active Shared Sheet/Drive guidance.
- [x] T17 MODIFY `.opencode/skills/github-operations/SKILL.md` — target Scope field/options and document the unsupported rename boundary.
- [x] T18 MODIFY `.opencode/scripts/skill-candidate.test.mjs` — replace company examples that classify governance as ARZ while preserving ordinary project candidate behavior.

## N2 — Company Specification History

T28–T37 record the completed recovery-era redirect step. `SPEC-ROOTS-4` supersedes those stubs with the T98–T108 README-only legacy structure while preserving root company history.

- [x] T19 CREATE `.opencode/specs/history/arz-agentic-ops/spec.md` — preserve historical body/identifier with relocation banner.
- [x] T20 CREATE `.opencode/specs/history/arz-agentic-ops/plan.md` — preserve historical body/identifier with relocation banner.
- [x] T21 CREATE `.opencode/specs/history/arz-agentic-ops/tasks.md` — preserve historical body/identifier with relocation banner.
- [x] T22 CREATE `.opencode/specs/history/arz-global-work-project/spec.md` — preserve historical body/identifier with relocation banner.
- [x] T23 CREATE `.opencode/specs/history/arz-global-work-project/plan.md` — preserve historical body/identifier with relocation banner.
- [x] T24 CREATE `.opencode/specs/history/arz-global-work-project/tasks.md` — preserve historical body/identifier with relocation banner.
- [x] T25 CREATE `.opencode/specs/history/arz-work-management/spec.md` — preserve historical body/identifier with relocation banner.
- [x] T26 CREATE `.opencode/specs/history/arz-work-management/plan.md` — preserve historical body/identifier with relocation banner.
- [x] T27 CREATE `.opencode/specs/history/arz-work-management/tasks.md` — preserve historical body/identifier with relocation banner.
- [x] T28 REPLACE `projects/arzov/specs/arz-agentic-ops/spec.md` — leave a non-authoritative redirect only.
- [x] T29 REPLACE `projects/arzov/specs/arz-agentic-ops/plan.md` — leave a non-authoritative redirect only.
- [x] T30 REPLACE `projects/arzov/specs/arz-agentic-ops/tasks.md` — leave a non-authoritative redirect only.
- [x] T31 REPLACE `projects/arzov/specs/arz-global-work-project/spec.md` — leave a non-authoritative redirect only.
- [x] T32 REPLACE `projects/arzov/specs/arz-global-work-project/plan.md` — leave a non-authoritative redirect only.
- [x] T33 REPLACE `projects/arzov/specs/arz-global-work-project/tasks.md` — leave a non-authoritative redirect only.
- [x] T34 REPLACE `projects/arzov/specs/arz-work-management/spec.md` — leave a non-authoritative redirect only.
- [x] T35 REPLACE `projects/arzov/specs/arz-work-management/plan.md` — leave a non-authoritative redirect only.
- [x] T36 REPLACE `projects/arzov/specs/arz-work-management/tasks.md` — leave a non-authoritative redirect only.
- [x] T37 CREATE the former legacy-root responsibility-boundaries pointer — leave a non-authoritative redirect to the active canonical root spec.
- [x] T38 DELETE `projects/arzov/.opencode/skills/arz-operations/SKILL.md` — remove the non-project global operations skill.

## N3 — Central Contracts, Forms, GitFlow, and Tests

- [x] T39 MODIFY `.github/issue-taxonomy.json` — register the three approved scope codes, derive IDs from scope code, require scope, and define `scope:*` labels.
- [x] T40 MODIFY `.github/gitflow/contract.json` — rename project-code/label keys to scope-code/`scope:` while preserving branch grammar.
- [x] T41 MODIFY `.github/scripts/sync-labels.mjs` — validate the exact scope taxonomy and no active Shared Sheet/Drive storage contract.
- [x] T42 MODIFY `.github/scripts/sync-labels.test.mjs` — TDD scope taxonomy, labels, and stale-project rejection.
- [x] T43 MODIFY `.github/scripts/release-process.mjs` — parse scope codes and verify matching `scope:*` central labels.
- [x] T44 MODIFY `.github/scripts/release-process.test.mjs` — TDD company/ARZ/STG branch IDs and scope-label validation; targeted tests passed, while coverage was intentionally skipped under FAST V1.
- [x] T45 MODIFY `.github/scripts/artifact-contracts.test.mjs` — enforce root discovery, root specs/history, redirects, peer projects, forms, docs, and Scope portfolio contracts.
- [x] T46 MODIFY `.github/scripts/work-management-permissions.test.mjs` — enforce only the target Scope field-create shape and forbidden legacy Project identity shape.
- [x] T47 MODIFY `.github/ISSUE_TEMPLATE/initiative.yml` — collect required `scope_code` and remove active Shared Sheet/Drive guidance.
- [x] T48 MODIFY `.github/ISSUE_TEMPLATE/feature.yml` — collect required `scope_code` and use repository/Issue artifact wording.
- [x] T49 MODIFY `.github/ISSUE_TEMPLATE/task.yml` — collect required `scope_code` and use repository/Issue artifact wording.
- [x] T50 MODIFY `.github/ISSUE_TEMPLATE/bug.yml` — collect required `scope_code` and use repository/Issue artifact wording.
- [x] T51 MODIFY `.github/ISSUE_TEMPLATE/chore.yml` — collect required `scope_code` and use repository/Issue artifact wording.
- [x] T52 MODIFY `.github/ISSUE_TEMPLATE/campaign.yml` — collect required `scope_code` and remove active Shared Sheet/Drive guidance.
- [x] T53 MODIFY `.github/ISSUE_TEMPLATE/decision.yml` — collect required `scope_code` and use canonical artifact wording.
- [x] T54 MODIFY `.github/ISSUE_TEMPLATE/skill-candidate.yml` — collect required `scope_code` and preserve quarantine gates.
- [x] T55 MODIFY `.github/pull_request_template.md` — derive visible ID from scope code.
- [x] T56 MODIFY `.github/workflows/release-process.reusable.yml` — rename explicit start input/environment/CLI option to scope code.
- [x] T57 MODIFY `.github/workflows/quality.yml` — run the complete relevant test/coverage set including permission and artifact contracts.

## N4 — Active Documentation and Peer Projects

- [x] T58 MODIFY `README.md` — declare root company governance, peer projects, Scope portfolio field, and root company spec paths.
- [x] T59 MODIFY `docs/AGENTS.md` — update CEO permissions, Scope portfolio columns, and company-spec SDD routing.
- [x] T60 MODIFY `docs/SKILLS.md` — remove active ARZ discovery claims and describe unprivileged project-skill approval/discovery.
- [x] T61 MODIFY `docs/operations/work-tracking.md` — define scope identity and target Scope portfolio field.
- [x] T62 MODIFY `docs/operations/way-of-working.md` — use scope planning and remove active Shared Sheet/Drive guidance.
- [x] T63 MODIFY `docs/operations/gitflow.md` — define branch token as scope code while preserving grammar.
- [x] T64 MODIFY `docs/operations/rulesets.md` — align validation terminology with scope labels/codes.
- [x] T65 MODIFY `docs/operations/github-cli.md` — describe target Scope field and pending human-only rename boundary.
- [x] T66 MODIFY `docs/operations/github-project-preview.md` — add exact pending manual UI field/option migration steps and preserve historical preview as history only.
- [x] T67 MODIFY `projects/arzov/README.md` — present ARZ as an ordinary peer project only.
- [x] T68 MODIFY `projects/streeling/README.md` — present STG with the same scope/project framing as ARZ.
- [x] T69 MODIFY `projects/arzov/.opencode/skill-candidates/README.md` — remove privileged registration claims; preserve quarantine and manual promotion rules.

## N5 — CTO Recovery Fan-In and FAST V1 Evidence

- [x] T70 VERIFY one OpenCode root config diagnostic and one targeted skill-discovery diagnostic.
- [x] T71 VERIFY skill discovery excludes deleted ARZ operations, candidates, company specs, and history.
- [x] T72 VERIFY changed JSON/YAML parsing and one targeted Node test command for the changed release/taxonomy scripts; coverage and full suites intentionally skipped under FAST V1.
- [x] T73 VERIFY active-governance terminology scans, historical-body preservation, links, redirects, and peer-project README checks.
- [x] T74 VERIFY `git diff --check`, protected paths, and unchanged submodule hashes/status; run no product builds.
- [x] T75 RECORD AC1–AC10 mapping, pending external UI evidence, no blockers, and OpenCode restart instructions.

## Recovery Evidence

- OpenCode: root configuration resolved; discovered skill locations were root `.opencode/skills/**` plus the built-in customization skill, with no ARZ project skill, candidate, spec, or history location.
- Parsing: changed JSON and all root `.github` YAML parsed successfully.
- Targeted executable validation: `node --test .github/scripts/release-process.test.mjs .github/scripts/sync-labels.test.mjs` passed 49/49.
- Static checks: active scope/reference scans found only deliberate rejection fixtures or explicitly labeled historical evidence; all 10 redirect targets resolved; all 9 relocated historical bodies matched their prior tracked bodies after the relocation banner.
- Safety: `git diff --check` passed; protected submodule status showed unchanged recorded commits; no product build, external GitHub mutation, commit, push, PR, release, or deployment ran.
- Pending external UI evidence: ensure the existing identity field is `Scope`, set options to exactly `ORG`, `ARZ`, and `STG`, and verify the sole `Portfolio` table view and exact seven visible columns.
- Runtime note: quit and restart OpenCode to load the changed runtime, agent, and skill files.

## N6 — `SPEC-ROOTS-4` Applicable Spec Roots

- [x] T76 MODIFY the canonical responsibility-boundaries `spec.md` — record the approved consistency amendment and evidence-gated AC11–AC15.
- [x] T77 MODIFY `.opencode/agents/org-ceo.md` — move ordinary-project spec permission and ownership to project `.opencode/specs/` roots.
- [x] T78 MODIFY `.opencode/skills/sdd/SKILL.md` — define company/project active and history roots and forbid legacy spec artifacts.
- [x] T79 MODIFY `.opencode/skills/org-ceo-playbook/SKILL.md` — route project `spec.md` creation to the project `.opencode/specs/` root.
- [x] T80 MODIFY `.opencode/skills/tch-cto-playbook/SKILL.md` — correct the project SDD delegation example path.
- [x] T81 MODIFY `.opencode/skills/commit/SKILL.md` — constrain cited spec paths to applicable `.opencode/specs/` roots.
- [x] T82 MODIFY `.opencode/skills/core/references/standards.md` — state the canonical company/project spec-root boundary.
- [x] T83 MODIFY `.opencode/skills/core/references/work-tracking.md` — constrain form spec links to canonical roots.
- [x] T84 MODIFY `.opencode/skills/work-management/references/work-management.md` — add canonical active/history SDD locations without changing lifecycle.
- [x] T85 MODIFY `.opencode/skills/github-operations/SKILL.md` — reject legacy spec links during reviewed Issue operations.
- [x] T86 MODIFY `.github/ISSUE_TEMPLATE/feature.yml` — provide exact company and project spec-link paths.
- [x] T87 MODIFY `.github/scripts/artifact-contracts.test.mjs` — enforce canonical roots, legacy absence, permissions, forms, and peer README paths.
- [x] T88 MODIFY `README.md` — document applicable `.opencode/specs/` roots and legacy pointer limit.
- [x] T89 MODIFY `docs/AGENTS.md` — update SDD routing and forbid legacy spec artifacts.
- [x] T90 MODIFY `docs/SKILLS.md` — keep project spec placement independent from project-skill discovery.
- [x] T91 MODIFY `docs/operations/way-of-working.md` — add canonical feature spec links to the planning gate.
- [x] T92 MODIFY `docs/operations/work-tracking.md` — align form/link guidance.
- [x] T93 MODIFY `docs/operations/github-cli.md` — align reviewed spec-link guidance without authorizing GitHub mutation.
- [x] T94 MODIFY `projects/arzov/README.md` — route ARZ specs/history to project `.opencode/specs/`.
- [x] T95 MODIFY `projects/streeling/README.md` — route STG specs/history to project `.opencode/specs/`.
- [x] T96 CREATE `projects/arzov/.opencode/specs/README.md` — document the canonical ARZ spec root and skill independence.
- [x] T97 CREATE `projects/streeling/.opencode/specs/README.md` — document the canonical STG spec root and skill independence.
- [x] T98 CREATE `projects/arzov/specs/README.md` — retain only a non-spec legacy pointer.
- [x] T99 DELETE `projects/arzov/specs/arz-agentic-ops/spec.md` — remove the legacy company-history redirect artifact.
- [x] T100 DELETE `projects/arzov/specs/arz-agentic-ops/plan.md` — remove the legacy company-history redirect artifact.
- [x] T101 DELETE `projects/arzov/specs/arz-agentic-ops/tasks.md` — remove the legacy company-history redirect artifact.
- [x] T102 DELETE `projects/arzov/specs/arz-global-work-project/spec.md` — remove the legacy company-history redirect artifact.
- [x] T103 DELETE `projects/arzov/specs/arz-global-work-project/plan.md` — remove the legacy company-history redirect artifact.
- [x] T104 DELETE `projects/arzov/specs/arz-global-work-project/tasks.md` — remove the legacy company-history redirect artifact.
- [x] T105 DELETE `projects/arzov/specs/arz-work-management/spec.md` — remove the legacy company-history redirect artifact.
- [x] T106 DELETE `projects/arzov/specs/arz-work-management/plan.md` — remove the legacy company-history redirect artifact.
- [x] T107 DELETE `projects/arzov/specs/arz-work-management/tasks.md` — remove the legacy company-history redirect artifact.
- [x] T108 DELETE the legacy responsibility-boundaries redirect artifact — remove the active-spec legacy redirect artifact.
- [x] T109 VERIFY FAST V1 — run the approved config, scan, link, parse, targeted test, diff, and protected-submodule checks only.
- [x] T110 MODIFY the canonical responsibility-boundaries `tasks.md` — record verified evidence and reconcile only AC11–AC15 after checks pass.
- [x] T111 MODIFY the canonical responsibility-boundaries `plan.md` — record findings, dependency graph, risks, and FAST V1 strategy for the approved amendment.

## `SPEC-ROOTS-4` Evidence

- OpenCode: `opencode debug config` resolved successfully once and showed CEO write access at `projects/*/.opencode/specs/**` with legacy project spec roots excluded.
- Structure: targeted scans found no `spec.md`, `plan.md`, or `tasks.md` under legacy project `specs/` roots; the ARZ legacy root contains only `README.md`, and no genuine ARZ/STG project spec artifact required migration.
- Preservation and independence: all nine completed company-history artifacts remain under `.opencode/specs/history/`; project spec-root READMEs keep project `.opencode/skills/` separate, and `opencode.json` received no broad project-skill discovery path.
- Parsing and links: `opencode.json` and the touched feature Form parsed; nine targeted Markdown files had no broken local link.
- Targeted executable check: `node --test .github/scripts/artifact-contracts.test.mjs` ran once. The new applicable-spec-root subtest and 11 other subtests passed; one unrelated pre-existing product-submodule workflow-contract subtest failed because protected `stg-api` still exposes its legacy local release workflow. This task did not and could not modify that submodule.
- Safety: `git diff --check` passed. Protected submodule hashes remained `75940cea397c16c60f02de84201616a1fa98d5c9`, `00b1105b445eb5db6b186fc544d8d326895a13ef`, `6afa90b0495a6845417944ac1f05bd76d5345b21`, and `d5a1028ebfc9c9f43d2b7178057bcf49f63ac091` before and after; no product build or external mutation ran.
- Runtime note: quit and restart OpenCode to load the changed agent and skill files.

## N7 — `SCOPE-ORG-6` Coordinated Scope-Code Migration

- [x] T112 MOVE active company specifications to `.opencode/specs/org-responsibility-boundaries/` and `.opencode/specs/org-llm-wiki/`; update active slugs, IDs, and links.
- [x] T113 MODIFY active root agents, global skills, canonical references, README/docs, and project README pointers — use `ORG`/`org` for company scope and distinguish `Scope=ORG` from `Department=ORG`.
- [x] T114 MODIFY `.github/**` taxonomy, GitFlow contract, scripts, forms, workflow text, templates, and tests — use `scope:org`, `ORG-*`, and `org-*` consistently.
- [x] T115 MODIFY company and project knowledge frontmatter, schemas, indexes, manifests, and logs — use ORG scope and current spec paths while preserving project isolation.
- [x] T116 MODIFY `docs/operations/github-project-preview.md` — document the exact human-only field/option migration to `Scope=ORG|ARZ|STG` without claiming external completion.
- [x] T117 VERIFY FAST V1 — OpenCode config/skill discovery once, targeted active-code/path scans, spec/knowledge links, JSON/YAML parsing, one targeted contract-test command, `git diff --check`, and protected submodule status.

## `SCOPE-ORG-6` Evidence

- OpenCode: `opencode debug config && opencode debug skill` ran once and exited 0. The resolved runtime retained `org-ceo`, `subagent_depth: 2`, CEO permission for `.opencode/specs/org-*/**`, and discovery of `knowledge-management`; its resolved active content contained no superseded scope token.
- Targeted scans: active agents, skills, knowledge, active specs, `.github`, docs, project READMEs, and root README contained no superseded company scope path, label, ID, branch token, or contract usage. The only non-history text matches are the two explicitly labeled legacy-option references required by the exact human UI migration in `docs/operations/github-project-preview.md`.
- Paths and parsing: the active spec root contains only `org-responsibility-boundaries`, `org-llm-wiki`, and `history`; a targeted checker validated all 19 knowledge files, frontmatter scopes, source paths, active spec paths, and relative links. A separate static parse validated 3 JSON and 11 YAML files.
- Targeted contract command: `node --test --test-name-pattern='root OpenCode configuration|taxonomy and all eight Issue Forms|all Issue Forms parse|target portfolio identity|all specification artifacts' .github/scripts/artifact-contracts.test.mjs` passed 5/5 with no skips or failures.
- Safety: `git diff --check` passed. Protected submodule pointers remained `75940cea397c16c60f02de84201616a1fa98d5c9`, `00b1105b445eb5db6b186fc544d8d326895a13ef`, `6afa90b0495a6845417944ac1f05bd76d5345b21`, and `d5a1028ebfc9c9f43d2b7178057bcf49f63ac091`. No product build, coverage, full suite, external mutation, commit, push, PR, release, or deployment ran.
